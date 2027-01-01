import type { DatabaseSync } from "node:sqlite";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  analyzeConfigDigestImport,
  CONFIG_SCHEMA_VERSION,
  ENGINE_VERSION,
  signConfigDigest,
} from "@dev-centr/graphwiki/config-digest";
import {
  DEFAULT_SITE_CONFIG,
  extractOverrides,
  mergeSiteConfig,
  type DocumentFormat,
  type WikiSiteConfig,
} from "@dev-centr/graphwiki/site-config";
import {
  beginOAuthAuthorization,
  buildOAuthStateCookie,
  clearOAuthStateCookie,
  completeOAuthSignup,
  exchangeOAuthCallback,
  findOAuthProvider,
  getPendingOAuthSignup,
  getPublicOAuthProviders,
  handleOAuthIdentity,
  OAuthSignupError,
  readOAuthStateCookie,
} from "@dev-centr/graphwiki/oauth";
import { getArticleOfTheDay } from "@dev-centr/graphwiki/featured-daily";
import { renderWikiMarkup as renderCoreMarkup } from "@dev-centr/graphwiki/render";
import {
  buildSessionCookie,
  clearSessionCookie,
  consumePasswordResetToken,
  createPasswordResetToken,
  createSession,
  hashPassword,
  resolveAuth,
  verifyPassword,
} from "./auth.ts";
import { renderAtomFeed, renderRssFeed } from "./feeds.ts";
import { APPROVAL_CAPABILITIES, FederationService, PERMISSIONLESS_CAPABILITIES } from "./federation.ts";
import { GraphRepository } from "./graph.ts";
import { AdminNotifier } from "./notifier.ts";
import { renderWikiMarkup } from "./render.ts";
import { openMsWikiDb, slugifyTitle } from "./schema.ts";
import { seedMsWikiDatabase } from "./seed-ms.ts";

const WORKER_DB_KEY = "__MSWIKI_DB__";

let singletonDb: DatabaseSync | null = null;

export function setMsWikiDb(db: DatabaseSync): void {
  (globalThis as Record<string, unknown>)[WORKER_DB_KEY] = db;
}

export function getDb(): DatabaseSync {
  const injected = (globalThis as Record<string, unknown>)[WORKER_DB_KEY] as DatabaseSync | undefined;
  if (injected) return injected;
  if (!singletonDb) {
    singletonDb = openMsWikiDb();
    seedMsWikiDatabase(singletonDb);
  }
  return singletonDb;
}

function json(data: unknown, status = 200, headers?: Record<string, string>): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...(headers ?? {}) },
  });
}

function sanitizeFts(raw: string): string {
  const terms = raw
    .replace(/[^\p{L}\p{N}_\-:]/gu, " ")
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 8);
  if (!terms.length) return "";
  return terms.map((t) => `"${t.replace(/"/g, "")}"*`).join(" ");
}

function getSiteName(): string {
  return process.env.MSWIKI_SITE_NAME || "MSWiki";
}

function getPublicUrl(req: Request): string {
  if (process.env.MSWIKI_PUBLIC_URL) return process.env.MSWIKI_PUBLIC_URL.replace(/\/$/, "");
  return new URL(req.url).origin;
}

export async function handleApiRequest(
  req: Request,
  opts?: { db?: DatabaseSync; fetchImpl?: typeof fetch }
): Promise<Response | null> {
  const url = new URL(req.url);
  const path = url.pathname;
  const method = req.method.toUpperCase();

  // Fast exit for non-API / non-meta routes so SSR handles pages
  if (
    !path.startsWith("/api/") &&
    !path.startsWith("/feeds/") &&
    path !== "/healthz" &&
    path !== "/robots.txt" &&
    path !== "/sitemap.xml" &&
    path !== "/.well-known/wiki-federation.json" &&
    path !== "/.well-known/design-system.kdl"
  ) {
    return null;
  }

  const db = opts?.db ?? getDb();
  const graph = new GraphRepository(db);
  const notifier = new AdminNotifier(db, opts?.fetchImpl);
  const fed = new FederationService(db, notifier);
  const auth = resolveAuth(req, db);
  const pubUrl = getPublicUrl(req);
  const isHttps = url.protocol === "https:";
  const siteName = getSiteName();

  if (path === "/healthz") {
    const pages = (db.prepare("SELECT COUNT(*) AS c FROM pages WHERE is_deleted = 0").get() as any).c;
    const nodes = (db.prepare("SELECT COUNT(*) AS c FROM graph_nodes").get() as any).c;
    return json({ ok: true, engine: "mswiki-solid2", pages, nodes });
  }

  if (path === "/robots.txt") {
    return new Response(`User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ${pubUrl}/sitemap.xml\n`, {
      status: 200,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  if (path === "/sitemap.xml") {
    const pages = db.prepare("SELECT slug, updated_at FROM pages WHERE is_deleted = 0").all() as any[];
    const staticUrls = ["/", "/about", "/explore", "/federation"]
      .map((p) => `  <url><loc>${pubUrl}${p}</loc></url>`)
      .join("\n");
    const pageUrls = pages
      .map((p) => `  <url><loc>${pubUrl}/wiki/${encodeURIComponent(p.slug)}</loc><lastmod>${String(p.updated_at).slice(0, 10)}</lastmod></url>`)
      .join("\n");
    return new Response(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${staticUrls}\n${pageUrls}\n</urlset>`,
      { status: 200, headers: { "Content-Type": "application/xml; charset=utf-8" } }
    );
  }

  if (path === "/.well-known/wiki-federation.json") {
    return json(fed.getWellKnownDescriptor(pubUrl, siteName));
  }

  if (path === "/.well-known/design-system.kdl") {
    const kdlPath = join(process.cwd(), "public", ".well-known", "design-system.kdl");
    if (existsSync(kdlPath)) {
      return new Response(readFileSync(kdlPath, "utf8"), {
        status: 200,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
    }
    return new Response("Not found", { status: 404 });
  }

  // --- Site Config & Version-Signed Config Digests (powered by @dev-centr/graphwiki) ---
  const mswikiBaseConfig: WikiSiteConfig = mergeSiteConfig(DEFAULT_SITE_CONFIG, {
    siteName: "MSWiki",
    eyebrowText: "UNOFFICIAL",
    heroTitle: "The Microsoft ecosystem, mapped.",
    heroSubtitle:
      "Deep technical notes on Windows OS internals, WinSxS servicing, Registry schemas, Group Policy ADMX templates, ViVe feature flags, Entra ID, Intune, Phone Link, and community reverse-engineering — an unofficial, graph-powered wiki.",
    searchPlaceholder: "Try WinSxS, ViVe, Entra ID, ADMX, Phone Link…",
    iconPreset: "graph-quad",
    accentPrimary: "#005a9e",
    accentHeroBase: "#004b87",
    uiSkin: "modern",
    showFederationBanner: true,
    footerDisclaimer:
      "Community-maintained Microsoft ecosystem compendium. Not affiliated with, sponsored by, or endorsed by Microsoft Corporation.",
    aboutUrl: "/about",
    demoMode: false,
  });
  const readStoredOverrides = (): Partial<WikiSiteConfig> => {
    const row = db.prepare("SELECT value FROM wiki_settings WHERE key = 'site_config_overrides'").get() as { value: string } | undefined;
    if (!row?.value) return {};
    try {
      const p = JSON.parse(row.value);
      return p && typeof p === "object" ? (p as Partial<WikiSiteConfig>) : {};
    } catch {
      return {};
    }
  };
  const writeStoredOverrides = (overrides: Partial<WikiSiteConfig>) => {
    db.prepare(
      "INSERT INTO wiki_settings (key, value) VALUES ('site_config_overrides', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    ).run(JSON.stringify(overrides));
  };

  if (path === "/api/v1/site/config" && method === "GET") {
    const overrides = readStoredOverrides();
    return json({
      config: mergeSiteConfig(mswikiBaseConfig, overrides),
      baseConfig: mswikiBaseConfig,
      overrides,
      engineVersion: ENGINE_VERSION,
      schemaVersion: CONFIG_SCHEMA_VERSION,
      demoMode: false,
      isDemoAdmin: false,
    });
  }

  if (path === "/api/v1/site/config" && method === "PUT") {
    if (auth.role !== "admin") return json({ error: "Admin sign-in required." }, 403);
    const body = (await req.json().catch(() => ({}))) as Partial<WikiSiteConfig>;
    const merged = mergeSiteConfig(mswikiBaseConfig, { ...readStoredOverrides(), ...body });
    const nextOverrides = extractOverrides(mswikiBaseConfig, merged);
    writeStoredOverrides(nextOverrides);
    return json({ ok: true, config: merged, overrides: nextOverrides });
  }

  if (path === "/api/v1/config/digest/export" && method === "POST") {
    if (auth.role !== "admin") return json({ error: "Admin sign-in required." }, 403);
    const body = (await req.json().catch(() => ({}))) as { overrides?: Record<string, unknown> };
    const sourceOverrides =
      body.overrides && typeof body.overrides === "object" ? body.overrides : readStoredOverrides();
    const digest = signConfigDigest(sourceOverrides, {
      signingSecret: process.env.CONFIG_SIGNING_SECRET,
      source: siteName,
    });
    return json({ ok: true, digest });
  }

  if (path === "/api/v1/config/digest/inspect" && method === "POST") {
    const body = (await req.json().catch(() => ({}))) as { digest?: unknown };
    const effective = mergeSiteConfig(mswikiBaseConfig, readStoredOverrides());
    const analysis = analyzeConfigDigestImport(body.digest ?? body, effective, {
      signingSecret: process.env.CONFIG_SIGNING_SECRET,
    });
    return json(analysis, analysis.signatureStatus === "malformed" ? 400 : 200);
  }

  if (path === "/api/v1/config/digest/apply" && method === "POST") {
    if (auth.role !== "admin") return json({ error: "Admin sign-in required." }, 403);
    const body = (await req.json().catch(() => ({}))) as { digest?: unknown };
    const currentOverrides = readStoredOverrides();
    const effective = mergeSiteConfig(mswikiBaseConfig, currentOverrides);
    const analysis = analyzeConfigDigestImport(body.digest ?? body, effective, {
      signingSecret: process.env.CONFIG_SIGNING_SECRET,
    });
    if (!analysis.canApply) {
      return json({ error: "Config digest cannot be applied due to signature or version incompatibility.", analysis }, 400);
    }
    const merged = mergeSiteConfig(mswikiBaseConfig, { ...currentOverrides, ...analysis.sanitizedOverrides });
    const nextOverrides = extractOverrides(mswikiBaseConfig, merged);
    writeStoredOverrides(nextOverrides);
    return json({ ok: true, config: merged, overrides: nextOverrides, analysis });
  }

  // --- Overview & Search ---
  if (path === "/api/v1/overview" && method === "GET") {
    const dateParam = url.searchParams.get("date") || undefined;
    const articleOfTheDay = getArticleOfTheDay(db, dateParam);
    const pageCount = (db.prepare("SELECT COUNT(*) AS c FROM pages WHERE is_deleted = 0").get() as any).c;
    const nodeCount = (db.prepare("SELECT COUNT(*) AS c FROM graph_nodes").get() as any).c;
    const edgeCount = (db.prepare("SELECT COUNT(*) AS c FROM graph_edges").get() as any).c;
    const claimCount = (db.prepare("SELECT COUNT(*) AS c FROM claim_provenance").get() as any).c;
    const peerCount = (db.prepare("SELECT COUNT(*) AS c FROM federated_peers WHERE status = 'active'").get() as any).c;
    const recentClaims = db
      .prepare(
        `SELECT cp.*, p.slug AS page_slug, p.full_title AS page_title
         FROM claim_provenance cp LEFT JOIN pages p ON p.id = cp.page_id
         ORDER BY cp.observed_at DESC, cp.id DESC LIMIT 6`
      )
      .all();
    const badges = graph.listBadges();
    const featured = db
      .prepare("SELECT slug, title, summary, categories_json, updated_at FROM pages WHERE is_deleted = 0 ORDER BY id ASC LIMIT 12")
      .all()
      .map((r: any) => ({ ...r, categories: JSON.parse(r.categories_json || "[]") }));
    return json(
      {
        stats: { pages: pageCount, nodes: nodeCount, edges: edgeCount, claims: claimCount, peers: peerCount },
        articleOfTheDay,
        featured,
        recentClaims,
        badges,
        slices: graph.listSlices(),
        unreadNotifications: auth.role === "admin" ? notifier.countUnread() : 0,
      },
      200,
      {
        "Cache-Control":
          auth.role === "admin" ? "private, no-store" : "public, max-age=60, stale-while-revalidate=300",
      }
    );
  }

  if (path === "/api/v1/search" && method === "GET") {
    const q = (url.searchParams.get("q") || "").trim();
    if (!q) return json({ query: q, results: [] });
    const fts = sanitizeFts(q);
    if (!fts) return json({ query: q, results: [] });
    const rows = db
      .prepare(
        `SELECT p.slug, p.title, p.summary, p.categories_json, gn.node_key, gn.entity_kind,
                snippet(pages_fts, 3, '', '', '…', 24) AS snippet
         FROM pages_fts
         JOIN pages p ON p.slug = pages_fts.slug
         LEFT JOIN graph_nodes gn ON gn.page_id = p.id
         WHERE pages_fts MATCH ?
         LIMIT 20`
      )
      .all(fts) as any[];
    return json({
      query: q,
      results: rows.map((r) => ({ ...r, categories: JSON.parse(r.categories_json || "[]") })),
    });
  }

  // --- Pages CRUD ---
  if (path === "/api/v1/pages" && method === "GET") {
    const rows = db
      .prepare(
        `SELECT p.slug, p.title, p.summary, p.categories_json, p.updated_at, gn.node_key, gn.entity_kind, gn.entry_point_tier
         FROM pages p LEFT JOIN graph_nodes gn ON gn.page_id = p.id
         WHERE p.is_deleted = 0 ORDER BY p.title ASC`
      )
      .all()
      .map((r: any) => ({ ...r, categories: JSON.parse(r.categories_json || "[]") }));
    return json({ pages: rows });
  }

  const pageHistoryMatch = path.match(/^\/api\/v1\/pages\/([^/]+)\/history$/);
  if (pageHistoryMatch && method === "GET") {
    const slug = decodeURIComponent(pageHistoryMatch[1]);
    const page = db.prepare("SELECT id, slug, title FROM pages WHERE slug = ?").get(slug) as any;
    if (!page) return json({ error: "Page not found" }, 404);
    const revisions = db
      .prepare("SELECT id, summary, author_name, source_kind, size_bytes, size_delta, created_at FROM revisions WHERE page_id = ? ORDER BY id DESC LIMIT 50")
      .all(page.id);
    return json({ page, revisions });
  }

  const pageMatch = path.match(/^\/api\/v1\/pages\/([^/]+)$/);
  if (pageMatch) {
    const slug = decodeURIComponent(pageMatch[1]);
    if (method === "GET") {
      const page = db.prepare("SELECT * FROM pages WHERE slug = ? AND is_deleted = 0").get(slug) as any;
      if (!page) return json({ error: "Page not found" }, 404);
      const rev = page.latest_rev_id
        ? (db.prepare("SELECT id, raw_content, summary, author_name, created_at FROM revisions WHERE id = ?").get(page.latest_rev_id) as any)
        : null;
      const node = graph.getNodeByPageId(Number(page.id));
      const ego = node ? graph.getEgoGraph(node.node_key) : null;
      const claims = graph.listClaims({ pageId: Number(page.id), nodeId: node?.id });
      const badges = graph.listBadges();
      return json({
        page: {
          ...page,
          toc: JSON.parse(page.rendered_toc_json || "[]"),
          categories: JSON.parse(page.categories_json || "[]"),
          raw_content: rev?.raw_content ?? "",
          latest_author: rev?.author_name ?? "MSWiki Seed",
        },
        ego,
        claims,
        badges,
      });
    }
    if (method === "PUT") {
      if (auth.via === "none") return json({ error: "Sign in required to edit pages" }, 401);
      const body = (await req.json().catch(() => ({}))) as any;
      const effectiveSiteCfg = mergeSiteConfig(mswikiBaseConfig, readStoredOverrides());
      const enabledFormats = effectiveSiteCfg.enabledFormats?.length
        ? effectiveSiteCfg.enabledFormats
        : (["markdown"] as DocumentFormat[]);
      const requestedFormat = String(body.contentModel || enabledFormats[0] || "markdown").trim().toLowerCase() as DocumentFormat;
      if (!enabledFormats.includes(requestedFormat)) {
        return json({ error: `Document format "${requestedFormat}" is disabled on this wiki.` }, 400);
      }
      const content = String(body.content ?? "");
      const title = String(body.title || slug.replace(/_/g, " ")).trim();
      const summary = String(body.summary || "Web edit").slice(0, 240);
      const normSlug = slugifyTitle(slug);

      const knownSlugs = new Set((db.prepare("SELECT slug FROM pages").all() as any[]).map((r) => r.slug));
      knownSlugs.add(normSlug);
      const peerMap = fed.getPrefixBaseMap();
      const renderOpts = {
        knownSlugs,
        peerMap,
        resolveRemote: (prefix: string, target: string) => {
          const r = fed.resolveRemoteTarget(prefix, target);
          return r.remoteUrl ? { remoteUrl: r.remoteUrl, remoteTitle: r.remoteTitle, drifted: r.drifted } : null;
        },
      };
      const rendered =
        requestedFormat === "centrmark"
          ? renderCoreMarkup(content, { contentModel: "centrmark", ...renderOpts })
          : renderWikiMarkup(content, renderOpts);
      const sizeBytes = Buffer.byteLength(content);
      const now = new Date().toISOString();

      let page = db.prepare("SELECT id, latest_rev_id FROM pages WHERE slug = ?").get(normSlug) as any;
      const isNew = !page;
      let delta = sizeBytes;
      if (!page) {
        const ins = db
          .prepare(
            `INSERT INTO pages (slug, title, full_title, content_model, rendered_html, rendered_toc_json, plain_text, summary, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(normSlug, title, title, requestedFormat, rendered.html, JSON.stringify(rendered.toc), rendered.plainText, String(body.pageSummary || ""), now);
        page = { id: Number(ins.lastInsertRowid), latest_rev_id: null };
        graph.upsertNode({ nodeKey: `page:${normSlug}`, pageId: page.id, entityKind: "concept", displayName: title });
      } else {
        const prev = page.latest_rev_id
          ? (db.prepare("SELECT size_bytes FROM revisions WHERE id = ?").get(page.latest_rev_id) as any)
          : null;
        delta = sizeBytes - Number(prev?.size_bytes ?? 0);
      }

      const revInfo = db
        .prepare(
          `INSERT INTO revisions (page_id, parent_rev_id, content_model, raw_content, summary, author_name, author_id, source_kind, size_bytes, size_delta)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(page.id, page.latest_rev_id, requestedFormat, content, summary, auth.username, auth.id, auth.via === "bearer" ? "agent" : "human", sizeBytes, delta);

      db.prepare(
        "UPDATE pages SET title = ?, full_title = ?, content_model = ?, latest_rev_id = ?, rendered_html = ?, rendered_toc_json = ?, plain_text = ?, updated_at = ? WHERE id = ?"
      ).run(title, title, requestedFormat, Number(revInfo.lastInsertRowid), rendered.html, JSON.stringify(rendered.toc), rendered.plainText, now, page.id);

      db.prepare("DELETE FROM pages_fts WHERE slug = ?").run(normSlug);
      db.prepare("INSERT INTO pages_fts (slug, title, categories, body) VALUES (?, ?, '', ?)").run(normSlug, title, rendered.plainText);

      const ident = fed.ensurePageIdentity(Number(page.id), normSlug);
      const ev = fed.recordChangeEvent({
        eventType: isNew ? "page.created" : "page.updated",
        entityUuid: ident.pageUuid,
        slug: normSlug,
        title,
        summary,
      });
      await fed.dispatchWebhooksForEvent(ev, opts?.fetchImpl).catch(() => {});

      return json({ ok: true, slug: normSlug, uuid: ident.pageUuid, revId: Number(revInfo.lastInsertRowid), contentModel: requestedFormat });
    }
  }

  const pageMoveMatch = path.match(/^\/api\/v1\/pages\/([^/]+)\/move$/);
  if (pageMoveMatch && method === "POST") {
    if (auth.via === "none") return json({ error: "Sign in required to move pages" }, 401);
    const oldSlug = decodeURIComponent(pageMoveMatch[1]);
    const body = (await req.json().catch(() => ({}))) as any;
    const rawTo = String(body.to || body.newSlug || "").trim();
    if (!rawTo) return json({ error: "Target slug 'to' is required" }, 400);
    const newSlug = slugifyTitle(rawTo);
    const newTitle = String(body.newTitle || rawTo.replace(/_/g, " ")).trim();
    const page = db.prepare("SELECT * FROM pages WHERE slug = ? AND is_deleted = 0").get(oldSlug) as any;
    if (!page) return json({ error: "Page not found" }, 404);
    const existingTarget = db.prepare("SELECT id FROM pages WHERE slug = ? AND id != ?").get(newSlug, page.id) as any;
    if (existingTarget) return json({ error: `Target slug "${newSlug}" already exists` }, 409);

    const now = new Date().toISOString();
    const ident = fed.recordPreviousSlug(Number(page.id), oldSlug);
    db.prepare("UPDATE pages SET slug = ?, title = ?, full_title = ?, updated_at = ? WHERE id = ?").run(
      newSlug,
      newTitle,
      newTitle,
      now,
      page.id
    );
    db.prepare("DELETE FROM pages_fts WHERE slug = ?").run(oldSlug);
    db.prepare("INSERT INTO pages_fts (slug, title, categories, body) VALUES (?, ?, '', ?)").run(
      newSlug,
      newTitle,
      String(page.plain_text || "")
    );
    const ev = fed.recordChangeEvent({
      eventType: "page.renamed",
      entityUuid: ident.pageUuid,
      slug: newSlug,
      oldSlug,
      title: newTitle,
      summary: String(body.summary || `Moved from ${oldSlug} to ${newSlug}`),
    });
    await fed.dispatchWebhooksForEvent(ev, opts?.fetchImpl).catch(() => {});
    return json({ ok: true, uuid: ident.pageUuid, from: oldSlug, to: newSlug, previousSlugs: ident.previousSlugs });
  }

  // --- Graph & Slices ---
  if (path === "/api/v1/graph/slices" && method === "GET") {
    return json({ slices: graph.listSlices() }, 200, {
      "Cache-Control": "public, max-age=60, stale-while-revalidate=300",
    });
  }
  const sliceMatch = path.match(/^\/api\/v1\/graph\/slice\/([^/]+)$/);
  if (sliceMatch && method === "GET") {
    const tree = graph.getSliceTree(decodeURIComponent(sliceMatch[1]));
    if (!tree) return json({ error: "Slice not found" }, 404);
    return json(tree);
  }
  const egoMatch = path.match(/^\/api\/v1\/graph\/ego\/(.+)$/);
  if (egoMatch && method === "GET") {
    const ego = graph.getEgoGraph(decodeURIComponent(egoMatch[1]));
    if (!ego) return json({ error: "Node not found" }, 404);
    return json(ego);
  }
  if (path === "/api/v1/graph/nodes" && method === "GET") {
    return json(
      {
        nodes: graph.listNodes({
          kind: url.searchParams.get("kind") || undefined,
          tier: url.searchParams.get("tier") ? Number(url.searchParams.get("tier")) : undefined,
        }),
      },
      200,
      { "Cache-Control": "public, max-age=60, stale-while-revalidate=300" }
    );
  }
  if (path === "/api/v1/graph/nodes" && method === "POST") {
    if (auth.via === "none") return json({ error: "Auth required" }, 401);
    const body = (await req.json().catch(() => ({}))) as any;
    if (!body.nodeKey || !body.displayName) return json({ error: "nodeKey and displayName required" }, 400);
    return json({ node: graph.upsertNode(body) }, 201);
  }
  if (path === "/api/v1/graph/edges" && method === "POST") {
    if (auth.via === "none") return json({ error: "Auth required" }, 401);
    const body = (await req.json().catch(() => ({}))) as any;
    try {
      graph.addEdge(body);
      return json({ ok: true }, 201);
    } catch (err) {
      return json({ error: err instanceof Error ? err.message : String(err) }, 400);
    }
  }

  // --- Provenance & Badges ---
  if (path === "/api/v1/provenance/claims" && method === "GET") {
    return json({
      claims: graph.listClaims({
        pageId: url.searchParams.get("pageId") ? Number(url.searchParams.get("pageId")) : undefined,
        scopeKey: url.searchParams.get("scopeKey") || undefined,
      }),
    });
  }
  if (path === "/api/v1/provenance/claims" && method === "POST") {
    if (auth.via === "none") return json({ error: "Sign in required to submit claims" }, 401);
    const body = (await req.json().catch(() => ({}))) as any;
    if (!body.claimSummary || !body.scopeKey) return json({ error: "claimSummary and scopeKey are required" }, 400);
    const claim = graph.addClaim({
      pageId: body.pageId ? Number(body.pageId) : null,
      nodeId: body.nodeId ? Number(body.nodeId) : null,
      claimSummary: String(body.claimSummary),
      scopeKey: String(body.scopeKey),
      scopeLabel: body.scopeLabel ? String(body.scopeLabel) : undefined,
      verificationStatus: body.verificationStatus || "observed",
      reproducibleSnippet: body.reproducibleSnippet ? String(body.reproducibleSnippet) : "",
      sourceUrl: body.sourceUrl ? String(body.sourceUrl) : "",
      authorName: auth.username,
      authorTier: auth.role === "admin" ? "maintainer" : "community",
    });
    return json({ claim }, 201);
  }
  if (path === "/api/v1/provenance/badges" && method === "GET") {
    return json({ badges: graph.listBadges() });
  }

  // --- Layer 1: Permissionless Public UUID Map, Delta Cursor, Atom/RSS Feeds & WebSub Webhooks ---
  if (path === "/api/v1/federation/uuid-map" && method === "GET") {
    const { map, etag } = fed.buildUuidMap(pubUrl, siteName);
    if (req.headers.get("if-none-match") === etag) {
      return new Response(null, { status: 304, headers: { ETag: etag } });
    }
    return json(map, 200, { ETag: etag, "Cache-Control": "public, max-age=30" });
  }
  if (path === "/api/v1/federation/uuid-map/changes" && method === "GET") {
    const sinceRaw = url.searchParams.get("since");
    const typesRaw = url.searchParams.get("types");
    const types = typesRaw ? typesRaw.split(",").map((t) => t.trim()).filter(Boolean) : undefined;
    const events = fed.listChangeEvents({
      since: sinceRaw !== null ? Number(sinceRaw) : undefined,
      types,
      limit: url.searchParams.get("limit") ? Number(url.searchParams.get("limit")) : 200,
    });
    return json({
      protocolVersion: "1.1",
      coreModelVersion: fed.getCoreModelVersion(),
      latestCursor: fed.getLatestCursor(),
      events,
    });
  }
  if (path === "/feeds/uuid-map.atom" && method === "GET") {
    const events = fed.listChangeEvents({ limit: 80 });
    const xml = renderAtomFeed({
      id: `${pubUrl}/feeds/uuid-map.atom`,
      title: `${siteName} — UUID Map & Core Model Changes`,
      subtitle: "Permissionless feed of page renames, deletions, UUID updates, and core-model version bumps.",
      selfUrl: `${pubUrl}/feeds/uuid-map.atom`,
      alternateUrl: `${pubUrl}/federation`,
      items: events.map((ev) => ({
        id: `urn:uuid:${ev.event_uuid}`,
        title: `[${ev.event_type}] ${ev.title || ev.slug || ev.entity_uuid || "change"}`,
        link: ev.slug ? `${pubUrl}/wiki/${encodeURIComponent(ev.slug)}` : `${pubUrl}/federation`,
        summary: ev.summary || (ev.old_slug ? `Renamed from ${ev.old_slug} to ${ev.slug} (uuid: ${ev.entity_uuid})` : `Model ${ev.model_version}`),
        updatedAt: ev.created_at,
        category: ev.event_type,
      })),
    });
    return new Response(xml, { status: 200, headers: { "Content-Type": "application/atom+xml; charset=utf-8" } });
  }
  if (path === "/feeds/changes.rss" && method === "GET") {
    const events = fed.listChangeEvents({ limit: 60 });
    const xml = renderRssFeed({
      title: `${siteName} — Recent Changes & Core Model Feed`,
      description: "RSS 2.0 stream of public wiki changes, renames, and core-model updates.",
      link: `${pubUrl}/`,
      selfUrl: `${pubUrl}/feeds/changes.rss`,
      items: events.map((ev) => ({
        id: `urn:uuid:${ev.event_uuid}`,
        title: `[${ev.event_type}] ${ev.title || ev.slug || ev.model_version}`,
        link: ev.slug ? `${pubUrl}/wiki/${encodeURIComponent(ev.slug)}` : `${pubUrl}/federation`,
        summary: ev.summary || `${ev.event_type} (model ${ev.model_version})`,
        updatedAt: ev.created_at,
        category: ev.event_type,
      })),
    });
    return new Response(xml, { status: 200, headers: { "Content-Type": "application/rss+xml; charset=utf-8" } });
  }
  const pageFeedMatch = path.match(/^\/feeds\/page\/([^/]+)$/);
  if (pageFeedMatch && method === "GET") {
    const rawId = decodeURIComponent(pageFeedMatch[1]).replace(/\.atom$/i, "");
    let page = db.prepare("SELECT * FROM pages WHERE slug = ?").get(rawId) as any;
    let pageUuid = "";
    if (!page) {
      const ident = db.prepare("SELECT page_id, page_uuid FROM page_identities WHERE page_uuid = ?").get(rawId) as any;
      if (ident) {
        pageUuid = ident.page_uuid;
        page = db.prepare("SELECT * FROM pages WHERE id = ?").get(ident.page_id) as any;
      }
    }
    if (!page) return new Response("Page not found", { status: 404 });
    if (!pageUuid) pageUuid = fed.ensurePageIdentity(Number(page.id), String(page.slug)).pageUuid;
    const events = fed.listChangeEvents({ entityUuid: pageUuid, limit: 40 });
    const xml = renderAtomFeed({
      id: `urn:uuid:${pageUuid}`,
      title: `${page.full_title} — ${siteName} Page Feed`,
      subtitle: `Change feed for page UUID ${pageUuid}`,
      selfUrl: `${pubUrl}/feeds/page/${encodeURIComponent(pageUuid)}.atom`,
      alternateUrl: `${pubUrl}/wiki/${encodeURIComponent(page.slug)}`,
      updatedAt: events[0]?.created_at || page.updated_at,
      items: events.map((ev) => ({
        id: `urn:uuid:${ev.event_uuid}`,
        title: `[${ev.event_type}] ${ev.title || page.full_title}`,
        link: `${pubUrl}/wiki/${encodeURIComponent(ev.slug || page.slug)}`,
        summary: ev.summary || (ev.old_slug ? `Renamed from ${ev.old_slug} to ${ev.slug}` : ev.event_type),
        updatedAt: ev.created_at,
        category: ev.event_type,
      })),
    });
    return new Response(xml, { status: 200, headers: { "Content-Type": "application/atom+xml; charset=utf-8" } });
  }
  if (path === "/api/v1/federation/webhooks/subscribe" && method === "POST") {
    const body = (await req.json().catch(() => ({}))) as any;
    if (!body.callbackUrl) return json({ error: "callbackUrl is required" }, 400);
    try {
      const sub = await fed.subscribeWebhook({
        callbackUrl: String(body.callbackUrl),
        topics: Array.isArray(body.topics) ? body.topics.map(String) : undefined,
        secret: body.secret ? String(body.secret) : undefined,
        fetchImpl: opts?.fetchImpl,
        skipVerify: Boolean(body.skipVerify),
      });
      return json({ ok: true, id: sub.id, callbackUrl: sub.callbackUrl, topics: sub.topics, status: sub.status }, 201);
    } catch (err) {
      return json({ error: err instanceof Error ? err.message : String(err) }, 400);
    }
  }
  if (path === "/api/v1/federation/webhooks/unsubscribe" && method === "POST") {
    const body = (await req.json().catch(() => ({}))) as any;
    if (!body.callbackUrl) return json({ error: "callbackUrl is required" }, 400);
    return json({ ok: fed.unsubscribeWebhook(String(body.callbackUrl)) });
  }
  if (path === "/api/v1/federation/subscribers/notify" && method === "POST") {
    const body = (await req.json().catch(() => ({}))) as any;
    if (!body.baseUrl) return json({ error: "baseUrl is required" }, 400);
    try {
      const result = await fed.receiveSubscriberNotification({
        baseUrl: String(body.baseUrl),
        displayName: body.displayName ? String(body.displayName) : undefined,
        prefix: body.prefix !== undefined ? String(body.prefix) : undefined,
        descriptorUrl: body.descriptorUrl ? String(body.descriptorUrl) : undefined,
        action: body.action === "unsubscribe" ? "unsubscribe" : "subscribe",
        reviewUrlBase: `${pubUrl}/federation`,
      });
      return json({ ok: true, ...result }, result.action === "unsubscribed" ? 200 : 201);
    } catch (err) {
      return json({ error: err instanceof Error ? err.message : String(err) }, 400);
    }
  }
  if (path === "/api/v1/federation/subscribers" && method === "GET") {
    return json(fed.getSubscriptionBuckets(), 200, {
      "Cache-Control": "public, max-age=60, stale-while-revalidate=300",
    });
  }
  if (path === "/api/v1/federation/subscriptions" && method === "GET") {
    return json({ subscriptions: fed.listSubscriptions(url.searchParams.get("footer") === "1") }, 200, {
      "Cache-Control": "public, max-age=60, stale-while-revalidate=300",
    });
  }
  if (path === "/api/v1/federation/subscriptions" && method === "POST") {
    if (auth.role !== "admin") return json({ error: "Admin required" }, 403);
    const body = (await req.json().catch(() => ({}))) as any;
    if (!body.baseUrl || !body.prefix) return json({ error: "baseUrl and prefix are required" }, 400);
    try {
      const localPrefix = String(body.localPrefix || siteName)
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_-]/g, "")
        .slice(0, 24);
      const res = await fed.createOneWaySubscription({
        baseUrl: String(body.baseUrl),
        prefix: String(body.prefix),
        displayName: body.displayName ? String(body.displayName) : undefined,
        listingKind: body.listingKind ? String(body.listingKind) : undefined,
        showInFooter: Boolean(body.showInFooter),
        registerWebhook: Boolean(body.registerWebhook),
        localPublicUrl: pubUrl,
        localSiteName: siteName,
        localPrefix,
        fetchImpl: opts?.fetchImpl,
        skipWebhookVerify: Boolean(body.skipWebhookVerify),
      });
      return json(res, 201);
    } catch (err) {
      return json({ error: err instanceof Error ? err.message : String(err) }, 400);
    }
  }
  const subSyncMatch = path.match(/^\/api\/v1\/federation\/subscriptions\/([^/]+)\/sync$/);
  if (subSyncMatch && method === "POST") {
    if (auth.role !== "admin") return json({ error: "Admin required" }, 403);
    try {
      return json(await fed.syncSubscription(decodeURIComponent(subSyncMatch[1]), opts?.fetchImpl));
    } catch (err) {
      return json({ error: err instanceof Error ? err.message : String(err) }, 400);
    }
  }
  const subDelMatch = path.match(/^\/api\/v1\/federation\/subscriptions\/([^/]+)$/);
  if (subDelMatch && method === "DELETE") {
    if (auth.role !== "admin") return json({ error: "Admin required" }, 403);
    const ok = await fed.deleteSubscriptionAndNotify(decodeURIComponent(subDelMatch[1]), {
      localPublicUrl: pubUrl,
      fetchImpl: opts?.fetchImpl,
    });
    return ok ? json({ ok: true }) : json({ error: "Subscription not found" }, 404);
  }
  if (path === "/api/v1/federation/resolve" && method === "GET") {
    const prefix = url.searchParams.get("prefix") || "";
    const target = url.searchParams.get("target") || "";
    if (!prefix || !target) return json({ error: "prefix and target are required" }, 400);
    return json(fed.resolveRemoteTarget(prefix, target));
  }
  const whRecvMatch = path.match(/^\/api\/v1\/federation\/webhooks\/receive\/([^/]+)$/);
  if (whRecvMatch && method === "GET") {
    const challenge = url.searchParams.get("hub.challenge") || "";
    if (!challenge) return new Response("Missing hub.challenge", { status: 400 });
    return new Response(challenge, { status: 200, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }
  if (whRecvMatch && method === "POST") {
    const rawBody = await req.text();
    const sig = req.headers.get("x-wiki-signature-256");
    try {
      return json(fed.receiveSubscriptionWebhook(decodeURIComponent(whRecvMatch[1]), rawBody, sig));
    } catch (err) {
      return json({ error: err instanceof Error ? err.message : String(err) }, 401);
    }
  }
  if (path === "/api/v1/federation/core-model/bump" && method === "POST") {
    if (auth.role !== "admin") return json({ error: "Admin required" }, 403);
    const body = (await req.json().catch(() => ({}))) as any;
    if (!body.version) return json({ error: "version is required" }, 400);
    try {
      return json(await fed.bumpCoreModelVersion({ version: String(body.version), summary: String(body.summary || ""), fetchImpl: opts?.fetchImpl }));
    } catch (err) {
      return json({ error: err instanceof Error ? err.message : String(err) }, 400);
    }
  }

  // --- Federation v1.1 (Layer 2 + UI summary) ---
  if (path === "/api/v1/federation/peers" && method === "GET") {
    const buckets = fed.getSubscriptionBuckets();
    return json({
      protocolVersion: "1.1",
      coreModelVersion: fed.getCoreModelVersion(),
      capabilityMatrix: {
        permissionless: PERMISSIONLESS_CAPABILITIES,
        approvalRequired: APPROVAL_CAPABILITIES,
      },
      subscriptions: fed.listSubscriptions(false),
      friends: buckets.friends,
      subscribedTo: buckets.subscribedTo,
      subscribers: buckets.subscribers,
      webhookCount: fed.listWebhookSubscribers().length,
      peers: fed.listPeers(auth.role === "admin"),
      cachedSlugs: fed.listCachedSlugs(100),
      descriptorUrl: `${pubUrl}/.well-known/wiki-federation.json`,
      tiers: notifier.configuredTiers(),
    });
  }
  if (path === "/api/v1/federation/handshakes" && method === "GET") {
    if (auth.role !== "admin") return json({ error: "Admin required" }, 403);
    return json({ handshakes: fed.listHandshakes() });
  }
  if (path === "/api/v1/federation/handshake/request" && method === "POST") {
    const body = (await req.json().catch(() => ({}))) as any;
    if (!body.peerUrl || !body.proposedPrefix) return json({ error: "peerUrl and proposedPrefix required" }, 400);
    try {
      const hs = await fed.receiveInbound({
        handshakeId: body.handshakeId,
        peerUrl: String(body.peerUrl),
        peerName: String(body.peerName || body.peerUrl),
        proposedPrefix: String(body.proposedPrefix),
        callbackUrl: body.callbackUrl,
        challengeNonce: body.challengeNonce,
        requesterNote: body.requesterNote,
        requestedScopes: Array.isArray(body.requestedScopes) ? body.requestedScopes.map(String) : undefined,
        reviewUrlBase: `${pubUrl}/federation`,
      });
      return json({ ok: true, handshake: { id: hs.id, status: hs.status, requestedScopes: hs.requested_scopes } }, 202);
    } catch (err) {
      return json({ error: err instanceof Error ? err.message : String(err) }, 400);
    }
  }
  if (path === "/api/v1/federation/handshake/outbound" && method === "POST") {
    if (auth.role !== "admin") return json({ error: "Admin sign-in required" }, 403);
    const body = (await req.json().catch(() => ({}))) as any;
    if (!body.targetPeerUrl) return json({ error: "targetPeerUrl is required" }, 400);
    try {
      const hs = await fed.sendOutbound({
        localPublicUrl: pubUrl,
        localSiteName: siteName,
        targetPeerUrl: String(body.targetPeerUrl),
        proposedPrefixForTarget: body.proposedPrefixForTarget,
        requestedScopes: Array.isArray(body.requestedScopes) ? body.requestedScopes.map(String) : undefined,
        note: body.note,
        fetchImpl: opts?.fetchImpl,
        skipDiscovery: Boolean(body.skipDiscovery),
      });
      return json({ handshake: hs }, 201);
    } catch (err) {
      return json({ error: err instanceof Error ? err.message : String(err) }, 400);
    }
  }
  const hsApproveMatch = path.match(/^\/api\/v1\/federation\/handshake\/([^/]+)\/approve$/);
  if (hsApproveMatch && method === "POST") {
    if (auth.role !== "admin") return json({ error: "Admin required" }, 403);
    const body = (await req.json().catch(() => ({}))) as any;
    try {
      const res = await fed.approveHandshake({
        id: decodeURIComponent(hsApproveMatch[1]),
        adminUser: auth.username,
        localPublicUrl: pubUrl,
        localSiteName: siteName,
        grantedScopes: Array.isArray(body.grantedScopes) ? body.grantedScopes.map(String) : undefined,
        fetchImpl: opts?.fetchImpl,
        skipCallback: Boolean(body.skipCallback),
      });
      return json(res);
    } catch (err) {
      return json({ error: err instanceof Error ? err.message : String(err) }, 400);
    }
  }
  const hsRejectMatch = path.match(/^\/api\/v1\/federation\/handshake\/([^/]+)\/reject$/);
  if (hsRejectMatch && method === "POST") {
    if (auth.role !== "admin") return json({ error: "Admin required" }, 403);
    return json({ handshake: fed.rejectHandshake(decodeURIComponent(hsRejectMatch[1]), auth.username) });
  }
  if (path === "/api/v1/federation/handshake/complete" && method === "POST") {
    const body = (await req.json().catch(() => ({}))) as any;
    try {
      const peer = fed.completeOutbound(body);
      return json({ ok: true, peer });
    } catch (err) {
      return json({ error: err instanceof Error ? err.message : String(err) }, 400);
    }
  }
  if (path === "/api/v1/federation/manifest" && method === "GET") {
    return json(fed.buildLocalManifest(pubUrl, siteName));
  }
  const peerSyncMatch = path.match(/^\/api\/v1\/federation\/peers\/([^/]+)\/sync$/);
  if (peerSyncMatch && method === "POST") {
    if (auth.role !== "admin") return json({ error: "Admin required" }, 403);
    try {
      return json(await fed.syncPeerManifest(decodeURIComponent(peerSyncMatch[1]), opts?.fetchImpl));
    } catch (err) {
      return json({ error: err instanceof Error ? err.message : String(err) }, 400);
    }
  }
  const peerDelMatch = path.match(/^\/api\/v1\/federation\/peers\/([^/]+)$/);
  if (peerDelMatch && method === "DELETE") {
    if (auth.role !== "admin") return json({ error: "Admin required" }, 403);
    return json({ ok: fed.revokePeer(decodeURIComponent(peerDelMatch[1])) });
  }

  // --- Admin Notifications ---
  if (path === "/api/v1/admin/notifications" && method === "GET") {
    if (auth.role !== "admin") return json({ error: "Admin required" }, 403);
    return json({ notifications: notifier.list(), unreadCount: notifier.countUnread(), tiers: notifier.configuredTiers() });
  }
  if (path === "/api/v1/admin/notifications/test" && method === "POST") {
    if (auth.role !== "admin") return json({ error: "Admin required" }, 403);
    return json(
      await notifier.notify({
        kind: "admin.test",
        title: "MSWiki notification test",
        body: "Zero-DNS admin notification pipeline check succeeded.",
        actionUrl: `${pubUrl}/federation`,
      })
    );
  }
  const notifReadMatch = path.match(/^\/api\/v1\/admin\/notifications\/(\d+)\/read$/);
  if (notifReadMatch && method === "POST") {
    if (auth.role !== "admin") return json({ error: "Admin required" }, 403);
    notifier.markRead(Number(notifReadMatch[1]));
    return json({ ok: true });
  }

  // --- Auth (with in-surface password reset!) ---
  if (path === "/api/v1/auth/me" && method === "GET") {
    const userCount = (db.prepare("SELECT COUNT(*) AS c FROM users").get() as any).c;
    return json({ user: auth.via === "none" ? null : auth, hasUsers: Number(userCount) > 0 });
  }
  if (path === "/api/v1/auth/register" && method === "POST") {
    const body = (await req.json().catch(() => ({}))) as any;
    const username = String(body.username || "").trim();
    const email = String(body.email || "").trim();
    const password = String(body.password || "");
    if (!username || !email || password.length < 8) {
      return json({ error: "Username, email, and password (8+ chars) are required." }, 400);
    }
    const existingCount = (db.prepare("SELECT COUNT(*) AS c FROM users").get() as any).c;
    const role = Number(existingCount) === 0 ? "admin" : "editor";
    try {
      const info = db
        .prepare("INSERT INTO users (username, email, password_hash, role) VALUES (?, ?, ?, ?)")
        .run(username, email, hashPassword(password), role);
      const token = createSession(db, Number(info.lastInsertRowid));
      return json(
        { ok: true, user: { id: Number(info.lastInsertRowid), username, email, role } },
        201,
        { "Set-Cookie": buildSessionCookie(token, isHttps) }
      );
    } catch {
      return json({ error: "Username or email already registered." }, 409);
    }
  }
  if (path === "/api/v1/auth/login" && method === "POST") {
    const body = (await req.json().catch(() => ({}))) as any;
    const identifier = String(body.username || body.identifier || "").trim();
    const password = String(body.password || "");
    const user = db
      .prepare("SELECT id, username, email, password_hash, role FROM users WHERE lower(username) = lower(?) OR lower(email) = lower(?)")
      .get(identifier, identifier) as any;
    if (!user || !verifyPassword(password, user.password_hash)) {
      return json({ error: "Invalid credentials." }, 401);
    }
    const token = createSession(db, Number(user.id));
    return json(
      { ok: true, user: { id: Number(user.id), username: user.username, email: user.email, role: user.role } },
      200,
      { "Set-Cookie": buildSessionCookie(token, isHttps) }
    );
  }
  if (path === "/api/v1/auth/logout" && method === "POST") {
    return json({ ok: true }, 200, { "Set-Cookie": clearSessionCookie(isHttps) });
  }
  if (path === "/api/v1/auth/reset/request" && method === "POST") {
    const body = (await req.json().catch(() => ({}))) as any;
    const { token } = createPasswordResetToken(db, String(body.identifier || ""));
    // Never reveal whether an account exists in production; in local dev mode surface token in notice only if configured or return generic ok.
    const exposeLocal = process.env.NODE_ENV !== "production" && !process.env.MAIL_API_KEY;
    return json({
      ok: true,
      message: "If an account matches that username or email, a single-use reset token has been generated.",
      ...(exposeLocal && token ? { devResetToken: token } : {}),
    });
  }
  if (path === "/api/v1/auth/reset/confirm" && method === "POST") {
    const body = (await req.json().catch(() => ({}))) as any;
    const ok = consumePasswordResetToken(db, String(body.token || ""), String(body.newPassword || ""));
    if (!ok) return json({ error: "Invalid or expired reset token (password must be 8+ chars)." }, 400);
    return json({ ok: true, message: "Password updated and prior sessions revoked." }, 200, {
      "Set-Cookie": clearSessionCookie(isHttps),
    });
  }

  // --- OAuth / OIDC (Atomic Signup: requires local username + password before creating user) ---
  if (path === "/api/v1/auth/oauth/providers" && method === "GET") {
    return json({ providers: getPublicOAuthProviders() });
  }
  const oauthStartMatch = path.match(/^\/api\/v1\/auth\/oauth\/([^/]+)\/start$/);
  if (oauthStartMatch && method === "GET") {
    const provider = findOAuthProvider(decodeURIComponent(oauthStartMatch[1]));
    if (!provider) return json({ error: "OAuth provider is not configured." }, 404);
    const redirectUri = `${pubUrl}/api/v1/auth/oauth/${encodeURIComponent(provider.id)}/callback`;
    try {
      const { authUrl, cookiePayload } = await beginOAuthAuthorization(provider, {
        redirectUri,
        fetchImpl: opts?.fetchImpl,
      });
      const headers = new Headers();
      headers.set("Location", authUrl);
      headers.append("Set-Cookie", buildOAuthStateCookie(cookiePayload, isHttps));
      return new Response(null, { status: 302, headers });
    } catch (err) {
      return json({ error: err instanceof Error ? err.message : "Failed to start OAuth flow." }, 502);
    }
  }
  const oauthCallbackMatch = path.match(/^\/api\/v1\/auth\/oauth\/([^/]+)\/callback$/);
  if (oauthCallbackMatch && method === "GET") {
    const provider = findOAuthProvider(decodeURIComponent(oauthCallbackMatch[1]));
    if (!provider) return json({ error: "OAuth provider is not configured." }, 404);
    const savedState = readOAuthStateCookie(req);
    const stateParam = url.searchParams.get("state") || "";
    const code = url.searchParams.get("code") || "";
    const errParam = url.searchParams.get("error");
    const wantsJson = (req.headers.get("accept") || "").includes("application/json");
    if (errParam) {
      return json({ error: `OAuth provider returned error: ${errParam}` }, 400, {
        "Set-Cookie": clearOAuthStateCookie(isHttps),
      });
    }
    if (!savedState || savedState.provider !== provider.id || !stateParam || savedState.state !== stateParam) {
      return json({ error: "Invalid or expired OAuth state cookie." }, 400, {
        "Set-Cookie": clearOAuthStateCookie(isHttps),
      });
    }
    const redirectUri = `${pubUrl}/api/v1/auth/oauth/${encodeURIComponent(provider.id)}/callback`;
    try {
      const profile = await exchangeOAuthCallback(provider, {
        code,
        codeVerifier: savedState.codeVerifier,
        redirectUri,
        fetchImpl: opts?.fetchImpl,
        devProfile:
          provider.id === "dev"
            ? {
                subject: url.searchParams.get("sub") || undefined,
                email: url.searchParams.get("email") || undefined,
                displayName: url.searchParams.get("name") || undefined,
                suggestedUsername: url.searchParams.get("username") || undefined,
              }
            : undefined,
      });
      const outcome = handleOAuthIdentity(db, profile);
      const headers = new Headers();
      headers.append("Set-Cookie", clearOAuthStateCookie(isHttps));
      if (outcome.status === "logged_in") {
        headers.append("Set-Cookie", buildSessionCookie(outcome.sessionToken, isHttps));
        if (wantsJson) {
          headers.set("Content-Type", "application/json; charset=utf-8");
          return new Response(JSON.stringify({ ok: true, status: "logged_in", user: outcome.user, provider: outcome.provider }), {
            status: 200,
            headers,
          });
        }
        headers.set("Location", "/");
        return new Response(null, { status: 302, headers });
      }
      if (wantsJson) {
        headers.set("Content-Type", "application/json; charset=utf-8");
        return new Response(JSON.stringify({ ok: true, ...outcome }), { status: 202, headers });
      }
      headers.set("Location", `/?oauth_signup=${encodeURIComponent(outcome.pendingToken)}`);
      return new Response(null, { status: 302, headers });
    } catch (err) {
      const status = err instanceof OAuthSignupError ? err.status : 502;
      return json({ error: err instanceof Error ? err.message : "OAuth callback failed." }, status, {
        "Set-Cookie": clearOAuthStateCookie(isHttps),
      });
    }
  }
  if (path === "/api/v1/auth/oauth/pending" && method === "GET") {
    const token = url.searchParams.get("token") || "";
    const pending = getPendingOAuthSignup(db, token);
    if (!pending) return json({ error: "OAuth signup link expired or not found." }, 404);
    return json({ ok: true, pending });
  }
  if (path === "/api/v1/auth/oauth/complete" && method === "POST") {
    const body = (await req.json().catch(() => ({}))) as {
      token?: string;
      username?: string;
      email?: string;
      password?: string;
    };
    try {
      const done = completeOAuthSignup(db, {
        token: String(body.token || ""),
        username: String(body.username || ""),
        email: body.email ? String(body.email) : undefined,
        password: String(body.password || ""),
      });
      return json(
        { ok: true, user: done.user, provider: done.provider },
        201,
        { "Set-Cookie": buildSessionCookie(done.sessionToken, isHttps) }
      );
    } catch (err) {
      const status = err instanceof OAuthSignupError ? err.status : 500;
      return json({ error: err instanceof Error ? err.message : "Failed to complete OAuth signup." }, status);
    }
  }

  return json({ error: `Unknown endpoint: ${method} ${path}` }, 404);
}
