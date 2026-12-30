"use server";

import { getArticleOfTheDay } from "@dev-centr/graphwiki/featured-daily";
import { getPublicOAuthProviders } from "@dev-centr/graphwiki/oauth";
import { DEFAULT_SITE_CONFIG, mergeSiteConfig, type DocumentFormat } from "@dev-centr/graphwiki/site-config";
import { getDb } from "./api.ts";
import { FederationService } from "./federation.ts";
import { GraphRepository } from "./graph.ts";
import { AdminNotifier } from "./notifier.ts";

export async function loadOverviewServer() {
  const db = getDb();
  const graph = new GraphRepository(db);
  const articleOfTheDay = getArticleOfTheDay(db);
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
    .all() as any[];
  const featured = (
    db
      .prepare("SELECT slug, title, summary, categories_json, updated_at FROM pages WHERE is_deleted = 0 ORDER BY id ASC LIMIT 12")
      .all() as any[]
  ).map((r) => ({ ...r, categories: JSON.parse(r.categories_json || "[]") }));

  return {
    stats: { pages: Number(pageCount), nodes: Number(nodeCount), edges: Number(edgeCount), claims: Number(claimCount), peers: Number(peerCount) },
    articleOfTheDay,
    featured,
    recentClaims,
    initialSlice: graph.getSliceTree("abstraction"),
  };
}

export async function loadArticleServer(slug: string) {
  const db = getDb();
  const graph = new GraphRepository(db);
  const page = db.prepare("SELECT * FROM pages WHERE slug = ? AND is_deleted = 0").get(slug) as any;
  if (!page) return null;
  const rev = page.latest_rev_id
    ? (db.prepare("SELECT id, raw_content, summary, author_name, created_at FROM revisions WHERE id = ?").get(page.latest_rev_id) as any)
    : null;
  const node = graph.getNodeByPageId(Number(page.id));
  const ego = node ? graph.getEgoGraph(node.node_key) : null;
  const claims = graph.listClaims({ pageId: Number(page.id), nodeId: node?.id });
  const revisions = db
    .prepare("SELECT id, summary, author_name, source_kind, size_bytes, size_delta, created_at FROM revisions WHERE page_id = ? ORDER BY id DESC LIMIT 50")
    .all(page.id) as any[];
  return {
    page: {
      id: Number(page.id),
      slug: String(page.slug),
      title: String(page.title),
      summary: String(page.summary || ""),
      content_model: String(page.content_model || "markdown"),
      rendered_html: String(page.rendered_html || ""),
      toc: JSON.parse(page.rendered_toc_json || "[]"),
      categories: JSON.parse(page.categories_json || "[]"),
      raw_content: String(rev?.raw_content ?? ""),
      latest_author: String(rev?.author_name ?? "MSWiki Seed"),
      updated_at: String(page.updated_at || ""),
    },
    ego,
    claims,
    revisions,
    initialSlice: graph.getSliceTree("abstraction"),
  };
}

export async function loadExploreServer(focus?: string) {
  const db = getDb();
  const graph = new GraphRepository(db);
  const sliceTree = graph.getSliceTree("abstraction");
  const nodes = graph.listNodes();
  const defaultFocus =
    nodes.find((n) => n.node_key === "impl:winsxs")?.node_key ||
    nodes.find((n) => n.entry_point_tier === 1)?.node_key ||
    nodes[0]?.node_key ||
    "";
  const focusKey = focus && nodes.some((n) => n.node_key === focus) ? focus : defaultFocus;
  const ego = focusKey ? graph.getEgoGraph(focusKey) : null;

  return {
    sliceSlug: "abstraction",
    sliceTree,
    nodes,
    focusKey,
    ego,
  };
}

export async function loadFederationServer() {
  const db = getDb();
  const notifier = new AdminNotifier(db);
  const fed = new FederationService(db, notifier);
  const buckets = fed.getSubscriptionBuckets();
  return {
    protocolVersion: "1.1",
    coreModelVersion: fed.getCoreModelVersion(),
    peers: fed.listPeers(false),
    subscriptions: fed.listSubscriptions(false),
    friends: buckets.friends,
    subscribedTo: buckets.subscribedTo,
    subscribers: buckets.subscribers,
    webhookCount: fed.listWebhookSubscribers().length,
  };
}

export async function loadShellServer() {
  const db = getDb();
  const notifier = new AdminNotifier(db);
  const fed = new FederationService(db, notifier);
  const row = db
    .prepare("SELECT value FROM wiki_settings WHERE key = 'site_config_overrides'")
    .get() as { value: string } | undefined;
  let storedOverrides: Record<string, unknown> = {};
  if (row?.value) {
    try {
      const parsed = JSON.parse(row.value);
      if (parsed && typeof parsed === "object") storedOverrides = parsed;
    } catch {
      // ignore malformed JSON
    }
  }
  const effectiveCfg = mergeSiteConfig(DEFAULT_SITE_CONFIG, storedOverrides as any);
  const enabledFormats: DocumentFormat[] =
    Array.isArray(effectiveCfg.enabledFormats) && effectiveCfg.enabledFormats.length > 0
      ? effectiveCfg.enabledFormats
      : ["markdown"];

  return {
    relatedWikis: fed.listSubscriptions(true),
    enabledFormats,
    oauthProviders: getPublicOAuthProviders(),
  };
}
