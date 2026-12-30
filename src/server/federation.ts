import type { DatabaseSync } from "node:sqlite";
import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { randomToken, sha256Hex } from "./auth.ts";
import type { AdminNotifier } from "./notifier.ts";

export type PermissionlessCapability =
  | "uuid_map_crosslink"
  | "related_footer"
  | "public_feed_watch"
  | "public_search_cite"
  | "public_graph_ref";

export type ApprovalCapability =
  | "official_partner"
  | "private_manifest"
  | "trusted_transclusion"
  | "badge_trust"
  | "write_relay"
  | "priority_push";

export const PERMISSIONLESS_CAPABILITIES: Array<{ id: PermissionlessCapability; label: string; description: string }> = [
  { id: "uuid_map_crosslink", label: "UUID-map cross-linking", description: "Rename-safe [[prefix@uuid]] and [[prefix:Slug]] links with automatic drift tracking." },
  { id: "related_footer", label: "Related wiki footer listing", description: "Informal footer/directory listing with zero endorsement claim." },
  { id: "public_feed_watch", label: "Atom/RSS & public webhooks", description: "Subscribe to UUID-map, rename, deletion, and core-model change notifications." },
  { id: "public_search_cite", label: "Public citation & search index", description: "Read-only citation links and federated public search snippets." },
  { id: "public_graph_ref", label: "Public graph references", description: "Outbound read-only graph edges (documents, related_to, aliases)." },
];

export const APPROVAL_CAPABILITIES: Array<{ id: ApprovalCapability; label: string; description: string }> = [
  { id: "official_partner", label: "Official Partner badge", description: "Co-branded endorsement badge and reciprocal header/app-switcher slot." },
  { id: "private_manifest", label: "Private/team feed access", description: "Pairwise bearer token access to private/OIDC-gated UUID maps and feeds." },
  { id: "trusted_transclusion", label: "Trusted HTML transclusion", description: "Embed live remote HTML fragments inside local articles." },
  { id: "badge_trust", label: "Cross-wiki badge trust", description: "Honor remote contributor verification tiers (e.g., Official MS Employee)." },
  { id: "write_relay", label: "Write / PR relay", description: "Submit cross-wiki drafts, edits, or pull-request handoffs." },
  { id: "priority_push", label: "Priority push invalidation", description: "Guaranteed high-frequency cache invalidation pushes." },
];

const DEFAULT_WEBHOOK_TOPICS = ["uuid-map.changed", "page.renamed", "page.deleted", "page.created", "page.updated", "core_model.changed"];
const VALID_APPROVAL_SCOPES = new Set<string>(APPROVAL_CAPABILITIES.map((c) => c.id));

function normalizeBaseUrl(raw: string): string {
  const u = new URL(raw.trim());
  return u.origin + u.pathname.replace(/\/+$/, "");
}

function safeNormalizeUrl(raw: string): string {
  try {
    return normalizeBaseUrl(raw).toLowerCase();
  } catch {
    return raw.trim().replace(/\/+$/, "").toLowerCase();
  }
}

function slugifyPrefix(raw: string): string {
  const clean = raw.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 24);
  if (!clean) throw new Error("Invalid interwiki prefix");
  return clean;
}

function slugifyPrefixSafe(raw: string): string {
  return raw.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 24);
}

function safeJsonArray(raw: string | null | undefined, fallback: string[] = []): string[] {
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : fallback;
  } catch {
    return fallback;
  }
}

function normalizeScopes(raw: unknown): string[] {
  if (!Array.isArray(raw)) return ["official_partner"];
  const filtered = raw.map(String).filter((s) => VALID_APPROVAL_SCOPES.has(s));
  return filtered.length ? Array.from(new Set(filtered)) : ["official_partner"];
}

export function deterministicUuid(seed: string): string {
  const h = createHash("sha256").update(seed).digest("hex");
  const variant = ((parseInt(h.slice(16, 18), 16) & 0x3f) | 0x80).toString(16).padStart(2, "0");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${variant}${h.slice(18, 20)}-${h.slice(20, 32)}`;
}

export function hmacSha256Hex(secret: string, body: string): string {
  return createHmac("sha256", secret).update(body).digest("hex");
}

export function verifyHmacSignature(secret: string, body: string, signatureHeader: string | null): boolean {
  if (!secret || !signatureHeader) return false;
  const provided = Buffer.from(signatureHeader.trim().replace(/^sha256=/i, ""), "utf8");
  const expected = Buffer.from(hmacSha256Hex(secret, body), "utf8");
  if (provided.length !== expected.length) return false;
  return timingSafeEqual(provided, expected);
}

function toPublicSubscription(r: any) {
  return {
    id: Number(r.id),
    slug: String(r.slug),
    display_name: String(r.display_name),
    base_url: String(r.base_url),
    prefix: String(r.prefix),
    listing_kind: String(r.listing_kind || "related"),
    show_in_footer: Boolean(r.show_in_footer),
    capabilities: safeJsonArray(r.capabilities_json, ["uuid_map_crosslink", "public_feed_watch"]),
    webhook_registered: Boolean(r.webhook_registered),
    last_cursor: Number(r.last_cursor || 0),
    remote_model_version: String(r.remote_model_version || ""),
    entry_count: Number(r.entry_count || 0),
    last_synced_at: r.last_synced_at || null,
  };
}

function toPublicSubscriber(r: any) {
  return {
    id: Number(r.id),
    base_url: String(r.base_url),
    display_name: String(r.display_name),
    prefix: String(r.prefix || ""),
    descriptor_url: String(r.descriptor_url || ""),
    status: String(r.status || "active"),
    first_notified_at: String(r.first_notified_at || ""),
    last_notified_at: String(r.last_notified_at || ""),
  };
}

export class FederationService {
  private readonly db: DatabaseSync;
  private readonly notifier?: AdminNotifier;

  constructor(db: DatabaseSync, notifier?: AdminNotifier) {
    this.db = db;
    this.notifier = notifier;
  }

  getCoreModelVersion(): string {
    const row = this.db.prepare("SELECT value FROM wiki_settings WHERE key = 'core_model_version'").get() as { value: string } | undefined;
    return row?.value || "1.0.0";
  }

  ensurePageIdentity(pageId: number, slugForDeterministicUuid?: string): { pageUuid: string; previousSlugs: string[] } {
    const existing = this.db
      .prepare("SELECT page_uuid, previous_slugs_json FROM page_identities WHERE page_id = ?")
      .get(pageId) as { page_uuid: string; previous_slugs_json: string } | undefined;
    if (existing) {
      return { pageUuid: existing.page_uuid, previousSlugs: safeJsonArray(existing.previous_slugs_json, []) };
    }
    const pageUuid = slugForDeterministicUuid ? deterministicUuid(`mswiki:${slugForDeterministicUuid}`) : randomUUID();
    this.db
      .prepare("INSERT OR IGNORE INTO page_identities (page_id, page_uuid, previous_slugs_json, updated_at) VALUES (?, ?, '[]', ?)")
      .run(pageId, pageUuid, new Date().toISOString());
    const reread = this.db
      .prepare("SELECT page_uuid, previous_slugs_json FROM page_identities WHERE page_id = ?")
      .get(pageId) as { page_uuid: string; previous_slugs_json: string };
    return { pageUuid: reread.page_uuid, previousSlugs: safeJsonArray(reread.previous_slugs_json, []) };
  }

  recordPreviousSlug(pageId: number, oldSlug: string): { pageUuid: string; previousSlugs: string[] } {
    const ident = this.ensurePageIdentity(pageId, oldSlug);
    const next = Array.from(new Set([...ident.previousSlugs, oldSlug]));
    this.db
      .prepare("UPDATE page_identities SET previous_slugs_json = ?, updated_at = ? WHERE page_id = ?")
      .run(JSON.stringify(next), new Date().toISOString(), pageId);
    return { pageUuid: ident.pageUuid, previousSlugs: next };
  }

  recordChangeEvent(input: {
    eventType: string;
    entityUuid?: string;
    slug?: string;
    oldSlug?: string;
    title?: string;
    summary?: string;
    modelVersion?: string;
    payload?: Record<string, unknown>;
  }) {
    const eventUuid = randomUUID();
    const modelVersion = input.modelVersion ?? this.getCoreModelVersion();
    const now = new Date().toISOString();
    const info = this.db
      .prepare(
        `INSERT INTO entity_change_events
         (event_uuid, event_type, entity_uuid, slug, old_slug, title, summary, model_version, payload_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        eventUuid,
        input.eventType,
        input.entityUuid ?? "",
        input.slug ?? "",
        input.oldSlug ?? "",
        input.title ?? "",
        input.summary ?? "",
        modelVersion,
        JSON.stringify(input.payload ?? {}),
        now
      );
    return this.db.prepare("SELECT * FROM entity_change_events WHERE id = ?").get(Number(info.lastInsertRowid)) as any;
  }

  listChangeEvents(opts: { since?: number; types?: string[]; entityUuid?: string; limit?: number } = {}) {
    const conds: string[] = [];
    const params: any[] = [];
    if (opts.since !== undefined && Number.isFinite(opts.since) && opts.since > 0) {
      conds.push("id > ?");
      params.push(Math.floor(opts.since));
    }
    if (opts.entityUuid) {
      conds.push("entity_uuid = ?");
      params.push(opts.entityUuid);
    }
    if (opts.types && opts.types.length > 0) {
      conds.push(`event_type IN (${opts.types.map(() => "?").join(",")})`);
      params.push(...opts.types);
    }
    const where = conds.length ? `WHERE ${conds.join(" AND ")}` : "";
    const order = opts.since !== undefined ? "ASC" : "DESC";
    params.push(Math.min(Math.max(opts.limit ?? 100, 1), 500));
    return this.db.prepare(`SELECT * FROM entity_change_events ${where} ORDER BY id ${order} LIMIT ?`).all(...params) as any[];
  }

  getLatestCursor(): number {
    const row = this.db.prepare("SELECT MAX(id) AS m FROM entity_change_events").get() as { m: number | null };
    return Number(row?.m ?? 0);
  }

  async bumpCoreModelVersion(input: { version: string; summary: string; fetchImpl?: typeof fetch }) {
    const cleanVer = input.version.trim();
    if (!cleanVer) throw new Error("version is required");
    const now = new Date().toISOString();
    this.db
      .prepare(
        "INSERT INTO wiki_settings (key, value, updated_at) VALUES ('core_model_version', ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at"
      )
      .run(cleanVer, now);
    const event = this.recordChangeEvent({
      eventType: "core_model.changed",
      title: `Core model updated to ${cleanVer}`,
      summary: input.summary || `Schema/core model version bumped to ${cleanVer}`,
      modelVersion: cleanVer,
      payload: { version: cleanVer },
    });
    await this.dispatchWebhooksForEvent(event, input.fetchImpl ?? fetch).catch(() => {});
    return { modelVersion: cleanVer, event };
  }

  getWellKnownDescriptor(publicUrl: string, siteName: string) {
    const base = normalizeBaseUrl(publicUrl);
    const coreModelVersion = this.getCoreModelVersion();
    return {
      protocolVersion: "1.1",
      coreModelVersion,
      instanceName: siteName,
      baseUrl: base,
      interwikiPrefix: "mswiki",
      capabilities: ["uuid-map-v1", "delta-cursor", "atom-rss-feeds", "websub-webhooks", "one-way-subscriptions", "subscriber-notify", "scoped-partnerships"],
      capabilityMatrix: {
        permissionless: PERMISSIONLESS_CAPABILITIES,
        approvalRequired: APPROVAL_CAPABILITIES,
      },
      publicEndpoints: {
        uuidMap: `${base}/api/v1/federation/uuid-map`,
        uuidMapChanges: `${base}/api/v1/federation/uuid-map/changes`,
        atomFeed: `${base}/feeds/uuid-map.atom`,
        rssFeed: `${base}/feeds/changes.rss`,
        pageAtomTemplate: `${base}/feeds/page/{uuid}.atom`,
        webhookSubscribe: `${base}/api/v1/federation/webhooks/subscribe`,
        webhookUnsubscribe: `${base}/api/v1/federation/webhooks/unsubscribe`,
        subscriberNotify: `${base}/api/v1/federation/subscribers/notify`,
      },
      approvalEndpoints: {
        handshakeRequest: `${base}/api/v1/federation/handshake/request`,
        handshakeComplete: `${base}/api/v1/federation/handshake/complete`,
        manifest: `${base}/api/v1/federation/manifest`,
      },
      endpoints: {
        handshakeRequest: `${base}/api/v1/federation/handshake/request`,
        handshakeComplete: `${base}/api/v1/federation/handshake/complete`,
        manifest: `${base}/api/v1/federation/manifest`,
      },
    };
  }

  buildUuidMap(publicUrl: string, siteName: string) {
    const base = normalizeBaseUrl(publicUrl);
    const coreModelVersion = this.getCoreModelVersion();
    const latestCursor = this.getLatestCursor();
    const pages = this.db
      .prepare(
        `SELECT p.id, p.slug, p.full_title, p.is_deleted, p.is_redirect, p.updated_at, gn.node_key, gn.entity_kind
         FROM pages p LEFT JOIN graph_nodes gn ON gn.page_id = p.id
         ORDER BY p.id ASC`
      )
      .all() as any[];

    const entries = [];
    for (const p of pages) {
      if (p.is_redirect) continue;
      const ident = this.ensurePageIdentity(Number(p.id), String(p.slug));
      entries.push({
        uuid: ident.pageUuid,
        slug: String(p.slug),
        previousSlugs: ident.previousSlugs,
        title: String(p.full_title),
        url: `${base}/wiki/${encodeURIComponent(p.slug)}`,
        entityKind: String(p.entity_kind || "page"),
        nodeKey: String(p.node_key || ""),
        isDeleted: Boolean(p.is_deleted),
        updatedAt: String(p.updated_at),
      });
    }

    const etag = `"${sha256Hex(
      JSON.stringify({ coreModelVersion, latestCursor, entries: entries.map((e) => [e.uuid, e.slug, e.previousSlugs, e.isDeleted, e.updatedAt]) })
    ).slice(0, 24)}"`;

    return {
      map: {
        protocolVersion: "1.1",
        coreModelVersion,
        latestCursor,
        instance: { name: siteName, baseUrl: base },
        generatedAt: new Date().toISOString(),
        entries,
      },
      etag,
    };
  }

  // --- Permissionless Public Webhooks ---
  async subscribeWebhook(input: {
    callbackUrl: string;
    topics?: string[];
    secret?: string;
    fetchImpl?: typeof fetch;
    skipVerify?: boolean;
  }) {
    const cbUrl = new URL(input.callbackUrl.trim()).toString();
    const topics = Array.isArray(input.topics) && input.topics.length ? Array.from(new Set(input.topics.map(String))) : DEFAULT_WEBHOOK_TOPICS;
    const secret = input.secret?.trim() || `wh_${randomToken(18)}`;

    if (!input.skipVerify) {
      const challenge = randomToken(16);
      const verifyUrl = new URL(cbUrl);
      verifyUrl.searchParams.set("hub.mode", "subscribe");
      verifyUrl.searchParams.set("hub.challenge", challenge);
      verifyUrl.searchParams.set("hub.topic", topics.join(","));
      const res = await (input.fetchImpl ?? fetch)(verifyUrl.toString(), { method: "GET", signal: AbortSignal.timeout(5000) });
      const echoed = (await res.text()).trim();
      if (!res.ok || echoed !== challenge) {
        throw new Error(`Webhook challenge verification failed (HTTP ${res.status})`);
      }
    }

    this.db
      .prepare(
        `INSERT INTO webhook_subscriptions (callback_url, topics_json, secret, status, consecutive_failures)
         VALUES (?, ?, ?, 'active', 0)
         ON CONFLICT(callback_url) DO UPDATE SET
           topics_json = excluded.topics_json, secret = excluded.secret, status = 'active', consecutive_failures = 0`
      )
      .run(cbUrl, JSON.stringify(topics), secret);
    const row = this.db.prepare("SELECT id FROM webhook_subscriptions WHERE callback_url = ?").get(cbUrl) as { id: number };
    return { id: Number(row.id), callbackUrl: cbUrl, topics, status: "active", secret };
  }

  unsubscribeWebhook(callbackUrl: string): boolean {
    return Number(this.db.prepare("DELETE FROM webhook_subscriptions WHERE callback_url = ?").run(callbackUrl.trim()).changes) > 0;
  }

  listWebhookSubscribers() {
    return (this.db.prepare("SELECT id, callback_url, topics_json, status, consecutive_failures, last_delivered_at FROM webhook_subscriptions ORDER BY id DESC").all() as any[]).map(
      (r) => ({
        id: Number(r.id),
        callback_url: String(r.callback_url),
        topics: safeJsonArray(r.topics_json, []),
        status: String(r.status),
        consecutive_failures: Number(r.consecutive_failures || 0),
        last_delivered_at: r.last_delivered_at || null,
      })
    );
  }

  async dispatchWebhooksForEvent(event: any, fetchImpl: typeof fetch = fetch) {
    const subs = this.db
      .prepare("SELECT id, callback_url, topics_json, secret, consecutive_failures FROM webhook_subscriptions WHERE status = 'active'")
      .all() as any[];
    if (!subs.length) return { delivered: 0, failed: 0 };

    const body = JSON.stringify({
      protocolVersion: "1.1",
      cursor: event.id,
      eventUuid: event.event_uuid,
      eventType: event.event_type,
      entityUuid: event.entity_uuid,
      slug: event.slug,
      oldSlug: event.old_slug,
      title: event.title,
      summary: event.summary,
      modelVersion: event.model_version,
      occurredAt: event.created_at,
    });

    let delivered = 0;
    let failed = 0;
    for (const sub of subs) {
      const topics = safeJsonArray(sub.topics_json, DEFAULT_WEBHOOK_TOPICS);
      const matches = topics.includes("*") || topics.includes(event.event_type) || (String(event.event_type).startsWith("page.") && topics.includes("uuid-map.changed"));
      if (!matches) continue;
      try {
        const sig = hmacSha256Hex(sub.secret, body);
        const res = await fetchImpl(sub.callback_url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Wiki-Signature-256": `sha256=${sig}`,
            "X-Wiki-Event": String(event.event_type),
            "X-Wiki-Cursor": String(event.id),
          },
          body,
          signal: AbortSignal.timeout(5000),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        delivered++;
        this.db
          .prepare("UPDATE webhook_subscriptions SET consecutive_failures = 0, last_delivered_cursor = ?, last_delivered_at = ? WHERE id = ?")
          .run(event.id, new Date().toISOString(), sub.id);
      } catch {
        failed++;
        const nextFails = Number(sub.consecutive_failures || 0) + 1;
        this.db
          .prepare("UPDATE webhook_subscriptions SET consecutive_failures = ?, status = ? WHERE id = ?")
          .run(nextFails, nextFails >= 5 ? "paused" : "active", sub.id);
      }
    }
    return { delivered, failed };
  }

  // --- Layer 1: One-Way Subscriptions (Subscriber & Inbound Publisher Side) ---
  listSubscriptions(footerOnly = false) {
    const sql = footerOnly
      ? "SELECT * FROM federation_subscriptions WHERE show_in_footer = 1 ORDER BY display_name ASC"
      : "SELECT * FROM federation_subscriptions ORDER BY display_name ASC";
    return (this.db.prepare(sql).all() as any[]).map(toPublicSubscription);
  }

  listSubscribers() {
    return (
      this.db
        .prepare("SELECT * FROM federation_subscribers WHERE status = 'active' ORDER BY display_name ASC")
        .all() as any[]
    ).map(toPublicSubscriber);
  }

  async receiveSubscriberNotification(input: {
    baseUrl: string;
    displayName?: string;
    prefix?: string;
    descriptorUrl?: string;
    action?: "subscribe" | "unsubscribe";
    reviewUrlBase?: string;
  }) {
    const base = normalizeBaseUrl(input.baseUrl);
    const normKey = safeNormalizeUrl(base);

    if (input.action === "unsubscribe") {
      const info = this.db.prepare("DELETE FROM federation_subscribers WHERE lower(rtrim(base_url, '/')) = ?").run(normKey);
      return { action: "unsubscribed" as const, baseUrl: base, removed: Number(info.changes || 0) > 0 };
    }

    const now = new Date().toISOString();
    const existing = this.db
      .prepare("SELECT * FROM federation_subscribers WHERE lower(rtrim(base_url, '/')) = ?")
      .get(normKey) as any;
    const displayName = input.displayName?.trim() || existing?.display_name || base;
    const prefix = input.prefix !== undefined ? slugifyPrefixSafe(input.prefix) : String(existing?.prefix || "");
    const descriptorUrl = input.descriptorUrl?.trim() || existing?.descriptor_url || `${base}/.well-known/wiki-federation.json`;

    this.db
      .prepare(
        `INSERT INTO federation_subscribers
         (base_url, display_name, prefix, descriptor_url, status, first_notified_at, last_notified_at)
         VALUES (?, ?, ?, ?, 'active', ?, ?)
         ON CONFLICT(base_url) DO UPDATE SET
           display_name = excluded.display_name,
           prefix = CASE WHEN excluded.prefix <> '' THEN excluded.prefix ELSE federation_subscribers.prefix END,
           descriptor_url = excluded.descriptor_url,
           status = 'active',
           last_notified_at = excluded.last_notified_at`
      )
      .run(base, displayName, prefix, descriptorUrl, now, now);

    const savedRow = this.db
      .prepare("SELECT * FROM federation_subscribers WHERE lower(rtrim(base_url, '/')) = ?")
      .get(normKey) as any;
    const mutual = this.listSubscriptions(false).some((s) => safeNormalizeUrl(s.base_url) === normKey);

    if (!existing && this.notifier) {
      await this.notifier
        .notify({
          kind: mutual ? "federation.friend_wiki" : "federation.subscriber_added",
          title: mutual ? `Mutual Friend Wiki: ${displayName}` : `New wiki subscriber: ${displayName}`,
          body: mutual
            ? `${displayName} (${base}) subscribed back to this wiki. You are now mutual Friend Wikis.`
            : `${displayName} (${base}) notified this wiki that it subscribes to public updates.`,
          actionUrl: input.reviewUrlBase || "",
        })
        .catch(() => {});
    }

    return { action: "subscribed" as const, subscriber: toPublicSubscriber(savedRow), mutual };
  }

  getSubscriptionBuckets() {
    const peers = this.listPeers(false);
    const allSubs = this.listSubscriptions(false);
    const allSubscribers = this.listSubscribers();

    const partnerUrlSet = new Set(peers.map((p: any) => safeNormalizeUrl(String(p.base_url || ""))));
    const subByUrl = new Map(allSubs.map((s) => [safeNormalizeUrl(s.base_url), s]));
    const inboundByUrl = new Map(allSubscribers.map((s) => [safeNormalizeUrl(s.base_url), s]));

    const friends: Array<ReturnType<typeof toPublicSubscription> & { relationship: "friend"; subscriber_notified_at: string; subscriber_prefix: string }> = [];
    for (const [url, sub] of subByUrl.entries()) {
      const inbound = inboundByUrl.get(url);
      if (inbound && !partnerUrlSet.has(url)) {
        friends.push({
          ...sub,
          relationship: "friend",
          subscriber_notified_at: inbound.last_notified_at,
          subscriber_prefix: inbound.prefix,
        });
      }
    }

    const subscribedTo = allSubs.filter((s) => {
      const u = safeNormalizeUrl(s.base_url);
      return !inboundByUrl.has(u) && !partnerUrlSet.has(u);
    });

    const subscribers = allSubscribers.filter((s) => {
      const u = safeNormalizeUrl(s.base_url);
      return !subByUrl.has(u) && !partnerUrlSet.has(u);
    });

    return { friends, subscribedTo, subscribers };
  }

  async createOneWaySubscription(input: {
    baseUrl: string;
    prefix: string;
    displayName?: string;
    listingKind?: string;
    showInFooter?: boolean;
    registerWebhook?: boolean;
    localPublicUrl?: string;
    localSiteName?: string;
    localPrefix?: string;
    skipSubscriberNotify?: boolean;
    fetchImpl?: typeof fetch;
    skipWebhookVerify?: boolean;
  }) {
    const fetchFn = input.fetchImpl ?? fetch;
    const base = normalizeBaseUrl(input.baseUrl);
    const prefix = slugifyPrefix(input.prefix);
    const now = new Date().toISOString();

    let displayName = input.displayName?.trim() || base;
    let uuidMapUrl = `${base}/api/v1/federation/uuid-map`;
    let changesUrl = `${base}/api/v1/federation/uuid-map/changes`;
    let feedUrl = `${base}/feeds/uuid-map.atom`;
    let webhookSubscribeUrl = `${base}/api/v1/federation/webhooks/subscribe`;
    let subscriberNotifyUrl = `${base}/api/v1/federation/subscribers/notify`;
    let remoteModelVersion = "";

    const discRes = await fetchFn(`${base}/.well-known/wiki-federation.json`, { headers: { Accept: "application/json" } }).catch(() => null);
    if (discRes && discRes.ok) {
      const desc = (await discRes.json()) as any;
      displayName = input.displayName?.trim() || desc.instanceName || displayName;
      remoteModelVersion = desc.coreModelVersion || "";
      uuidMapUrl = desc.publicEndpoints?.uuidMap || uuidMapUrl;
      changesUrl = desc.publicEndpoints?.uuidMapChanges || changesUrl;
      feedUrl = desc.publicEndpoints?.atomFeed || feedUrl;
      webhookSubscribeUrl = desc.publicEndpoints?.webhookSubscribe || webhookSubscribeUrl;
      subscriberNotifyUrl = desc.publicEndpoints?.subscriberNotify || subscriberNotifyUrl;
    }

    const webhookSecret = `whsub_${randomToken(18)}`;
    this.db
      .prepare(
        `INSERT INTO federation_subscriptions
         (slug, display_name, base_url, prefix, listing_kind, show_in_footer, capabilities_json, uuid_map_url, changes_url, feed_url, webhook_secret, remote_model_version, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(base_url) DO UPDATE SET
           slug = excluded.slug, display_name = excluded.display_name, prefix = excluded.prefix,
           listing_kind = excluded.listing_kind, show_in_footer = excluded.show_in_footer,
           uuid_map_url = excluded.uuid_map_url, changes_url = excluded.changes_url, feed_url = excluded.feed_url,
           updated_at = excluded.updated_at`
      )
      .run(
        prefix,
        displayName,
        base,
        prefix,
        input.listingKind === "directory" ? "directory" : "related",
        input.showInFooter ? 1 : 0,
        JSON.stringify(["uuid_map_crosslink", "public_feed_watch", ...(input.showInFooter ? ["related_footer"] : [])]),
        uuidMapUrl,
        changesUrl,
        feedUrl,
        webhookSecret,
        remoteModelVersion,
        now,
        now
      );

    const syncRes = await this.syncSubscription(prefix, fetchFn);
    let webhookRegistered = false;
    if (input.registerWebhook && input.localPublicUrl) {
      const subRow = this.db.prepare("SELECT * FROM federation_subscriptions WHERE slug = ?").get(prefix) as any;
      if (subRow) {
        const callbackUrl = `${normalizeBaseUrl(input.localPublicUrl)}/api/v1/federation/webhooks/receive/${encodeURIComponent(prefix)}`;
        const whRes = await fetchFn(webhookSubscribeUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            callbackUrl,
            topics: DEFAULT_WEBHOOK_TOPICS,
            secret: subRow.webhook_secret,
            skipVerify: Boolean(input.skipWebhookVerify),
          }),
        }).catch(() => null);
        if (whRes && whRes.ok) {
          webhookRegistered = true;
          this.db
            .prepare("UPDATE federation_subscriptions SET webhook_registered = 1, updated_at = ? WHERE id = ?")
            .run(new Date().toISOString(), subRow.id);
        }
      }
    }

    let subscriberNotified = false;
    let isFriendWiki = false;
    if (input.localPublicUrl && !input.skipSubscriberNotify) {
      const localBase = normalizeBaseUrl(input.localPublicUrl);
      const notifyRes = await fetchFn(subscriberNotifyUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          baseUrl: localBase,
          displayName: input.localSiteName?.trim() || localBase,
          prefix: input.localPrefix ? slugifyPrefixSafe(input.localPrefix) : "",
          descriptorUrl: `${localBase}/.well-known/wiki-federation.json`,
          action: "subscribe",
        }),
      }).catch(() => null);
      if (notifyRes && notifyRes.ok) {
        subscriberNotified = true;
        const notifyJson = (await notifyRes.json().catch(() => null)) as any;
        isFriendWiki = Boolean(notifyJson?.mutual);
      }
    }

    const finalRow = this.db.prepare("SELECT * FROM federation_subscriptions WHERE slug = ?").get(prefix);
    return {
      subscription: toPublicSubscription(finalRow),
      syncedCount: syncRes.syncedCount,
      webhookRegistered,
      subscriberNotified,
      isFriendWiki,
    };
  }

  async syncSubscription(slug: string, fetchImpl: typeof fetch = fetch) {
    const sub = this.db.prepare("SELECT * FROM federation_subscriptions WHERE slug = ?").get(slug) as any;
    if (!sub) throw new Error(`Subscription "${slug}" not found`);

    if (Number(sub.last_cursor) > 0 && sub.changes_url) {
      const deltaRes = await fetchImpl(`${sub.changes_url}?since=${sub.last_cursor}`, { headers: { Accept: "application/json" } }).catch(() => null);
      if (deltaRes && deltaRes.ok) {
        const delta = (await deltaRes.json()) as any;
        const now = new Date().toISOString();
        for (const ev of delta.events || []) this.applyIncomingEvent(sub, ev, now);
        const countRow = this.db
          .prepare("SELECT COUNT(*) AS c FROM subscribed_uuid_cache WHERE subscription_id = ? AND is_deleted = 0")
          .get(sub.id) as { c: number };
        this.db
          .prepare(
            `UPDATE federation_subscriptions SET last_cursor = ?, remote_model_version = COALESCE(NULLIF(?, ''), remote_model_version),
             entry_count = ?, last_synced_at = ?, updated_at = ? WHERE id = ?`
          )
          .run(Number(delta.latestCursor || sub.last_cursor), String(delta.coreModelVersion || ""), Number(countRow.c), now, now, sub.id);
        return {
          subscription: toPublicSubscription(this.db.prepare("SELECT * FROM federation_subscriptions WHERE id = ?").get(sub.id)),
          syncedCount: (delta.events || []).length,
          notModified: false,
        };
      }
    }

    const headers: Record<string, string> = { Accept: "application/json" };
    if (sub.last_etag) headers["If-None-Match"] = sub.last_etag;
    const mapRes = await fetchImpl(sub.uuid_map_url || `${sub.base_url}/api/v1/federation/uuid-map`, { headers });
    if (mapRes.status === 304) {
      return { subscription: toPublicSubscription(sub), syncedCount: 0, notModified: true };
    }
    if (!mapRes.ok) {
      throw new Error(`UUID map fetch failed (HTTP ${mapRes.status})`);
    }
    const data = (await mapRes.json()) as any;
    const etag = mapRes.headers.get("etag") || "";
    const now = new Date().toISOString();

    this.db.exec("BEGIN");
    try {
      this.db.prepare("DELETE FROM subscribed_uuid_cache WHERE subscription_id = ?").run(sub.id);
      const ins = this.db.prepare(
        `INSERT INTO subscribed_uuid_cache
         (subscription_id, remote_uuid, remote_slug, previous_slugs_json, remote_title, remote_url, entity_kind, is_deleted, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const e of data.entries || []) {
        ins.run(sub.id, e.uuid, e.slug, JSON.stringify(e.previousSlugs || []), e.title, e.url, e.entityKind || "", e.isDeleted ? 1 : 0, e.updatedAt || now);
      }
      this.db
        .prepare(
          `UPDATE federation_subscriptions SET last_cursor = ?, last_etag = ?, remote_model_version = ?, entry_count = ?, last_synced_at = ?, updated_at = ? WHERE id = ?`
        )
        .run(
          Number(data.latestCursor || 0),
          etag,
          String(data.coreModelVersion || ""),
          (data.entries || []).filter((e: any) => !e.isDeleted).length,
          now,
          now,
          sub.id
        );
      this.db.exec("COMMIT");
    } catch (err) {
      this.db.exec("ROLLBACK");
      throw err;
    }

    return {
      subscription: toPublicSubscription(this.db.prepare("SELECT * FROM federation_subscriptions WHERE id = ?").get(sub.id)),
      syncedCount: (data.entries || []).length,
      notModified: false,
    };
  }

  private applyIncomingEvent(sub: any, ev: any, now: string) {
    const eventType = String(ev.event_type || ev.eventType || "");
    const entityUuid = String(ev.entity_uuid || ev.entityUuid || "");
    const slug = String(ev.slug || "");
    const oldSlug = String(ev.old_slug || ev.oldSlug || "");
    const title = String(ev.title || slug.replace(/_/g, " "));
    const modelVersion = String(ev.model_version || ev.modelVersion || "");

    if (eventType === "core_model.changed" && modelVersion) {
      this.db.prepare("UPDATE federation_subscriptions SET remote_model_version = ?, updated_at = ? WHERE id = ?").run(modelVersion, now, sub.id);
      return;
    }
    if (!entityUuid) return;
    if (eventType === "page.deleted") {
      this.db.prepare("UPDATE subscribed_uuid_cache SET is_deleted = 1, updated_at = ? WHERE subscription_id = ? AND remote_uuid = ?").run(now, sub.id, entityUuid);
      return;
    }
    const existing = this.db
      .prepare("SELECT previous_slugs_json FROM subscribed_uuid_cache WHERE subscription_id = ? AND remote_uuid = ?")
      .get(sub.id, entityUuid) as { previous_slugs_json: string } | undefined;
    const prevSlugs = safeJsonArray(existing?.previous_slugs_json, []);
    if (oldSlug && !prevSlugs.includes(oldSlug)) prevSlugs.push(oldSlug);
    const remoteUrl = slug ? `${sub.base_url}/wiki/${encodeURIComponent(slug)}` : "";
    this.db
      .prepare(
        `INSERT INTO subscribed_uuid_cache
         (subscription_id, remote_uuid, remote_slug, previous_slugs_json, remote_title, remote_url, is_deleted, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 0, ?)
         ON CONFLICT(subscription_id, remote_uuid) DO UPDATE SET
           remote_slug = excluded.remote_slug, previous_slugs_json = excluded.previous_slugs_json,
           remote_title = excluded.remote_title, remote_url = excluded.remote_url,
           is_deleted = 0, updated_at = excluded.updated_at`
      )
      .run(sub.id, entityUuid, slug, JSON.stringify(prevSlugs), title, remoteUrl, ev.created_at || ev.occurredAt || now);
  }

  receiveSubscriptionWebhook(slug: string, rawBody: string, signatureHeader: string | null) {
    const sub = this.db.prepare("SELECT * FROM federation_subscriptions WHERE slug = ?").get(slug) as any;
    if (!sub) throw new Error("Subscription not found");
    if (!verifyHmacSignature(sub.webhook_secret, rawBody, signatureHeader)) {
      throw new Error("Invalid webhook HMAC signature");
    }
    const payload = JSON.parse(rawBody);
    const now = new Date().toISOString();
    this.applyIncomingEvent(sub, payload, now);
    const cursor = Number(payload.cursor || 0);
    if (cursor > Number(sub.last_cursor)) {
      this.db
        .prepare("UPDATE federation_subscriptions SET last_cursor = ?, last_synced_at = ?, updated_at = ? WHERE id = ?")
        .run(cursor, now, now, sub.id);
    }
    return { ok: true, eventType: String(payload.eventType || "") };
  }

  deleteSubscription(slug: string): boolean {
    const sub = this.db.prepare("SELECT id FROM federation_subscriptions WHERE slug = ?").get(slug) as { id: number } | undefined;
    if (!sub) return false;
    this.db.prepare("DELETE FROM subscribed_uuid_cache WHERE subscription_id = ?").run(sub.id);
    this.db.prepare("DELETE FROM federation_subscriptions WHERE id = ?").run(sub.id);
    return true;
  }

  async deleteSubscriptionAndNotify(
    slug: string,
    opts?: { localPublicUrl?: string; fetchImpl?: typeof fetch }
  ): Promise<boolean> {
    const sub = this.db.prepare("SELECT id, base_url FROM federation_subscriptions WHERE slug = ?").get(slug) as
      | { id: number; base_url: string }
      | undefined;
    if (!sub) return false;
    const deleted = this.deleteSubscription(slug);
    if (deleted && opts?.localPublicUrl) {
      const fetchFn = opts.fetchImpl ?? fetch;
      const localBase = normalizeBaseUrl(opts.localPublicUrl);
      await fetchFn(`${normalizeBaseUrl(sub.base_url)}/api/v1/federation/subscribers/notify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ baseUrl: localBase, action: "unsubscribe" }),
      }).catch(() => null);
    }
    return deleted;
  }

  resolveRemoteTarget(prefix: string, target: string) {
    const normTarget = target.trim();
    const sub = this.db.prepare("SELECT * FROM federation_subscriptions WHERE lower(prefix) = lower(?)").get(prefix) as any;
    if (sub) {
      const rows = this.db.prepare("SELECT * FROM subscribed_uuid_cache WHERE subscription_id = ?").all(sub.id) as any[];
      const byUuid = rows.find((r) => String(r.remote_uuid).toLowerCase() === normTarget.toLowerCase());
      if (byUuid) {
        return {
          found: !byUuid.is_deleted,
          source: "subscription",
          resolvedBy: "uuid",
          uuid: byUuid.remote_uuid,
          slug: byUuid.remote_slug,
          remoteUrl: byUuid.remote_url,
          remoteTitle: byUuid.remote_title,
          isDeleted: Boolean(byUuid.is_deleted),
          drifted: Boolean(byUuid.is_deleted),
        };
      }
      const normSlug = normTarget.replace(/ /g, "_");
      const bySlug = rows.find((r) => r.remote_slug === normSlug || String(r.remote_title).toLowerCase() === normTarget.replace(/_/g, " ").toLowerCase());
      if (bySlug) {
        return {
          found: !bySlug.is_deleted,
          source: "subscription",
          resolvedBy: "slug",
          uuid: bySlug.remote_uuid,
          slug: bySlug.remote_slug,
          remoteUrl: bySlug.remote_url,
          remoteTitle: bySlug.remote_title,
          isDeleted: Boolean(bySlug.is_deleted),
          drifted: Boolean(bySlug.is_deleted),
        };
      }
      const byPrev = rows.find((r) => safeJsonArray(r.previous_slugs_json, []).includes(normSlug));
      if (byPrev) {
        return {
          found: !byPrev.is_deleted,
          source: "subscription",
          resolvedBy: "previous_slug",
          uuid: byPrev.remote_uuid,
          slug: byPrev.remote_slug,
          remoteUrl: byPrev.remote_url,
          remoteTitle: byPrev.remote_title,
          isDeleted: Boolean(byPrev.is_deleted),
          drifted: true,
        };
      }
      return { found: false, source: "subscription", resolvedBy: "none", remoteUrl: `${sub.base_url}/wiki/${encodeURIComponent(normSlug)}`, drifted: true };
    }

    const peer = this.db.prepare("SELECT * FROM federated_peers WHERE lower(prefix) = lower(?) AND status = 'active'").get(prefix) as any;
    if (peer) {
      const normSlug = normTarget.replace(/ /g, "_");
      const cached = this.db
        .prepare("SELECT * FROM federated_slug_cache WHERE peer_id = ? AND (remote_slug = ? OR lower(remote_title) = lower(?))")
        .get(peer.id, normSlug, normTarget.replace(/_/g, " ")) as any;
      if (cached) {
        return { found: true, source: "partner", resolvedBy: "slug", slug: cached.remote_slug, remoteUrl: cached.remote_url, remoteTitle: cached.remote_title, drifted: false };
      }
      return { found: false, source: "partner", resolvedBy: "none", remoteUrl: `${peer.base_url}/wiki/${encodeURIComponent(normSlug)}`, drifted: true };
    }

    return { found: false, source: "none", resolvedBy: "none", remoteUrl: "", drifted: true };
  }

  getPrefixBaseMap(): Map<string, string> {
    const out = new Map<string, string>();
    for (const p of this.listPeers(false)) out.set(p.prefix.toLowerCase(), p.base_url);
    for (const s of this.listSubscriptions(false)) out.set(s.prefix.toLowerCase(), s.base_url);
    return out;
  }

  // --- Layer 2: Approval-Gated Mutual Partnerships ---
  listPeers(includeAll = false) {
    const sql = includeAll
      ? "SELECT id, slug, display_name, base_url, prefix, status, capabilities_json, last_synced_at, page_count FROM federated_peers ORDER BY status ASC, display_name ASC"
      : "SELECT id, slug, display_name, base_url, prefix, status, capabilities_json, last_synced_at, page_count FROM federated_peers WHERE status = 'active' ORDER BY display_name ASC";
    const scopeMap = new Map(
      (this.db.prepare("SELECT peer_id, granted_scopes_json FROM peer_scopes").all() as any[]).map((s) => [
        Number(s.peer_id),
        safeJsonArray(s.granted_scopes_json, ["official_partner"]),
      ])
    );
    return (this.db.prepare(sql).all() as any[]).map((r) => ({
      id: r.id,
      slug: r.slug,
      display_name: r.display_name,
      base_url: r.base_url,
      prefix: r.prefix,
      status: r.status,
      capabilities: safeJsonArray(r.capabilities_json, []),
      granted_scopes: scopeMap.get(Number(r.id)) ?? ["official_partner"],
      last_synced_at: r.last_synced_at,
      page_count: Number(r.page_count),
    }));
  }

  listHandshakes() {
    const scopeMap = new Map(
      (this.db.prepare("SELECT handshake_id, requested_scopes_json, granted_scopes_json FROM handshake_scopes").all() as any[]).map((s) => [
        String(s.handshake_id),
        s,
      ])
    );
    return (this.db.prepare("SELECT * FROM federation_handshakes ORDER BY created_at DESC LIMIT 100").all() as any[]).map((r) => {
      const s = scopeMap.get(String(r.id));
      return {
        ...r,
        requested_scopes: s ? safeJsonArray(s.requested_scopes_json, ["official_partner"]) : ["official_partner"],
        granted_scopes: s ? safeJsonArray(s.granted_scopes_json, []) : [],
      };
    });
  }

  listCachedSlugs(limit = 100) {
    return this.db
      .prepare(
        `SELECT p.prefix, c.remote_slug, c.remote_title, c.remote_url, c.updated_at
         FROM federated_slug_cache c JOIN federated_peers p ON p.id = c.peer_id
         WHERE p.status = 'active' ORDER BY p.prefix ASC, c.remote_title ASC LIMIT ?`
      )
      .all(Math.min(limit, 500)) as any[];
  }

  async receiveInbound(input: {
    handshakeId?: string;
    peerUrl: string;
    peerName: string;
    proposedPrefix: string;
    callbackUrl?: string;
    challengeNonce?: string;
    requesterNote?: string;
    requestedScopes?: string[];
    reviewUrlBase: string;
  }) {
    const peerUrl = normalizeBaseUrl(input.peerUrl);
    const prefix = slugifyPrefix(input.proposedPrefix);
    const id = input.handshakeId?.trim() || `hs_${randomToken(12)}`;
    const nonce = input.challengeNonce?.trim() || randomToken(16);
    const callbackUrl = input.callbackUrl?.trim() || `${peerUrl}/api/v1/federation/handshake/complete`;
    const scopes = normalizeScopes(input.requestedScopes);
    const now = new Date();
    const expires = new Date(now.getTime() + 1000 * 60 * 60 * 24 * 7).toISOString();

    this.db
      .prepare(
        `INSERT INTO federation_handshakes
         (id, direction, peer_url, peer_name, proposed_prefix, callback_url, challenge_nonce, requester_note, status, expires_at, created_at)
         VALUES (?, 'inbound', ?, ?, ?, ?, ?, ?, 'pending', ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           peer_name = excluded.peer_name, proposed_prefix = excluded.proposed_prefix,
           callback_url = excluded.callback_url, requester_note = excluded.requester_note,
           status = 'pending', expires_at = excluded.expires_at`
      )
      .run(id, peerUrl, input.peerName.trim() || peerUrl, prefix, callbackUrl, nonce, (input.requesterNote ?? "").slice(0, 500), expires, now.toISOString());

    this.db
      .prepare(
        `INSERT INTO handshake_scopes (handshake_id, requested_scopes_json, granted_scopes_json)
         VALUES (?, ?, '[]')
         ON CONFLICT(handshake_id) DO UPDATE SET requested_scopes_json = excluded.requested_scopes_json`
      )
      .run(id, JSON.stringify(scopes));

    const row = this.db.prepare("SELECT * FROM federation_handshakes WHERE id = ?").get(id) as any;
    if (this.notifier) {
      await this.notifier.notify({
        kind: "federation.handshake_requested",
        title: `Partnership request from ${row.peer_name}`,
        body: `${row.peer_name} (${row.peer_url}) requested trust scopes [${scopes.join(", ")}] under prefix "${row.proposed_prefix}:".${row.requester_note ? ` Note: ${row.requester_note}` : ""}`,
        actionUrl: `${input.reviewUrlBase}?handshake=${encodeURIComponent(id)}`,
      });
    }
    return { ...row, requested_scopes: scopes, granted_scopes: [] };
  }

  async sendOutbound(input: {
    localPublicUrl: string;
    localSiteName: string;
    targetPeerUrl: string;
    proposedPrefixForTarget?: string;
    requestedScopes?: string[];
    note?: string;
    fetchImpl?: typeof fetch;
    skipDiscovery?: boolean;
  }) {
    const fetchFn = input.fetchImpl ?? fetch;
    const localUrl = normalizeBaseUrl(input.localPublicUrl);
    const targetUrl = normalizeBaseUrl(input.targetPeerUrl);
    const id = `hs_${randomToken(12)}`;
    const nonce = randomToken(16);
    const scopes = normalizeScopes(input.requestedScopes);
    const now = new Date();
    const expires = new Date(now.getTime() + 1000 * 60 * 60 * 24 * 7).toISOString();

    let peerName = targetUrl;
    let remotePrefix = slugifyPrefix(input.proposedPrefixForTarget || new URL(targetUrl).hostname.split(".")[0] || "peer");
    let requestEndpoint = `${targetUrl}/api/v1/federation/handshake/request`;

    if (!input.skipDiscovery) {
      const discRes = await fetchFn(`${targetUrl}/.well-known/wiki-federation.json`, { headers: { Accept: "application/json" } });
      if (!discRes.ok) throw new Error(`Discovery failed at ${targetUrl}/.well-known/wiki-federation.json (HTTP ${discRes.status})`);
      const desc = (await discRes.json()) as any;
      peerName = desc.instanceName || peerName;
      if (!input.proposedPrefixForTarget && desc.interwikiPrefix) remotePrefix = slugifyPrefix(desc.interwikiPrefix);
      if (desc.approvalEndpoints?.handshakeRequest || desc.endpoints?.handshakeRequest) {
        requestEndpoint = desc.approvalEndpoints?.handshakeRequest || desc.endpoints.handshakeRequest;
      }
    }

    this.db
      .prepare(
        `INSERT INTO federation_handshakes
         (id, direction, peer_url, peer_name, proposed_prefix, callback_url, challenge_nonce, requester_note, status, expires_at, created_at)
         VALUES (?, 'outbound', ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`
      )
      .run(id, targetUrl, peerName, remotePrefix, `${localUrl}/api/v1/federation/handshake/complete`, nonce, (input.note ?? "").slice(0, 500), expires, now.toISOString());
    this.db
      .prepare("INSERT INTO handshake_scopes (handshake_id, requested_scopes_json, granted_scopes_json) VALUES (?, ?, '[]')")
      .run(id, JSON.stringify(scopes));

    const postRes = await fetchFn(requestEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        handshakeId: id,
        peerUrl: localUrl,
        peerName: input.localSiteName,
        proposedPrefix: "mswiki",
        callbackUrl: `${localUrl}/api/v1/federation/handshake/complete`,
        challengeNonce: nonce,
        requestedScopes: scopes,
        requesterNote: input.note ?? "",
      }),
    });
    if (!postRes.ok) throw new Error(`Remote peer returned HTTP ${postRes.status}`);
    const row = this.db.prepare("SELECT * FROM federation_handshakes WHERE id = ?").get(id) as any;
    return { ...row, requested_scopes: scopes, granted_scopes: [] };
  }

  async approveHandshake(input: {
    id: string;
    adminUser: string;
    localPublicUrl: string;
    localSiteName: string;
    grantedScopes?: string[];
    fetchImpl?: typeof fetch;
    skipCallback?: boolean;
  }) {
    const hs = this.db.prepare("SELECT * FROM federation_handshakes WHERE id = ?").get(input.id) as any;
    if (!hs) throw new Error("Handshake not found");
    if (hs.status !== "pending") throw new Error(`Handshake already ${hs.status}`);

    const reqRow = this.db.prepare("SELECT requested_scopes_json FROM handshake_scopes WHERE handshake_id = ?").get(hs.id) as { requested_scopes_json: string } | undefined;
    const requestedScopes = safeJsonArray(reqRow?.requested_scopes_json, ["official_partner"]);
    const grantedScopes = input.grantedScopes?.length ? normalizeScopes(input.grantedScopes) : requestedScopes;

    const rawToken = `wf_${randomToken(24)}`;
    const hash = sha256Hex(rawToken);
    const now = new Date().toISOString();
    const slug = slugifyPrefix(hs.proposed_prefix);

    this.db.exec("BEGIN");
    try {
      this.db.prepare("UPDATE federation_handshakes SET status = 'approved', reviewed_by = ?, reviewed_at = ? WHERE id = ?").run(input.adminUser, now, hs.id);
      this.db
        .prepare(
          `INSERT INTO handshake_scopes (handshake_id, requested_scopes_json, granted_scopes_json) VALUES (?, ?, ?)
           ON CONFLICT(handshake_id) DO UPDATE SET granted_scopes_json = excluded.granted_scopes_json`
        )
        .run(hs.id, JSON.stringify(requestedScopes), JSON.stringify(grantedScopes));
      this.db
        .prepare(
          `INSERT INTO federated_peers
           (slug, display_name, base_url, prefix, status, shared_secret_hash, outbound_token, capabilities_json, updated_at)
           VALUES (?, ?, ?, ?, 'active', ?, ?, ?, ?)
           ON CONFLICT(base_url) DO UPDATE SET
             slug = excluded.slug, display_name = excluded.display_name, prefix = excluded.prefix,
             status = 'active', shared_secret_hash = excluded.shared_secret_hash, outbound_token = excluded.outbound_token,
             updated_at = excluded.updated_at`
        )
        .run(slug, hs.peer_name, hs.peer_url, slug, hash, rawToken, JSON.stringify(["manifest-v1", "interwiki-links"]), now);
      const peerRow = this.db.prepare("SELECT id FROM federated_peers WHERE base_url = ?").get(hs.peer_url) as { id: number };
      this.db
        .prepare(
          `INSERT INTO peer_scopes (peer_id, granted_scopes_json) VALUES (?, ?)
           ON CONFLICT(peer_id) DO UPDATE SET granted_scopes_json = excluded.granted_scopes_json`
        )
        .run(peerRow.id, JSON.stringify(grantedScopes));
      this.db.exec("COMMIT");
    } catch (err) {
      this.db.exec("ROLLBACK");
      throw err;
    }

    let callbackStatus = "skipped";
    if (!input.skipCallback && hs.callback_url) {
      const res = await (input.fetchImpl ?? fetch)(hs.callback_url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          handshakeId: hs.id,
          challengeNonce: hs.challenge_nonce,
          peerUrl: normalizeBaseUrl(input.localPublicUrl),
          peerName: input.localSiteName,
          peerPrefix: "mswiki",
          grantedScopes,
          token: rawToken,
        }),
      });
      callbackStatus = res.ok ? "delivered" : `failed:${res.status}`;
    }
    const peer = this.db.prepare("SELECT id, slug, display_name, base_url, prefix, status, last_synced_at, page_count FROM federated_peers WHERE base_url = ?").get(hs.peer_url) as any;
    return {
      handshake: { ...(this.db.prepare("SELECT * FROM federation_handshakes WHERE id = ?").get(hs.id) as any), requested_scopes: requestedScopes, granted_scopes: grantedScopes },
      peer: { ...peer, granted_scopes: grantedScopes },
      callbackStatus,
    };
  }

  completeOutbound(input: {
    handshakeId: string;
    challengeNonce: string;
    peerUrl: string;
    peerName: string;
    peerPrefix: string;
    grantedScopes?: string[];
    token: string;
  }) {
    const hs = this.db.prepare("SELECT * FROM federation_handshakes WHERE id = ? AND direction = 'outbound'").get(input.handshakeId) as any;
    if (!hs || hs.status !== "pending") throw new Error("Matching pending outbound handshake not found");
    if (hs.challenge_nonce !== input.challengeNonce) throw new Error("Challenge nonce mismatch");

    const reqRow = this.db.prepare("SELECT requested_scopes_json FROM handshake_scopes WHERE handshake_id = ?").get(hs.id) as { requested_scopes_json: string } | undefined;
    const grantedScopes = input.grantedScopes?.length
      ? normalizeScopes(input.grantedScopes)
      : safeJsonArray(reqRow?.requested_scopes_json, ["official_partner"]);

    const hash = sha256Hex(input.token);
    const now = new Date().toISOString();
    const prefix = slugifyPrefix(hs.proposed_prefix || input.peerPrefix);
    const peerUrl = normalizeBaseUrl(input.peerUrl || hs.peer_url);

    this.db.exec("BEGIN");
    try {
      this.db.prepare("UPDATE federation_handshakes SET status = 'approved', reviewed_by = 'remote-admin', reviewed_at = ? WHERE id = ?").run(now, hs.id);
      this.db
        .prepare(
          `INSERT INTO handshake_scopes (handshake_id, requested_scopes_json, granted_scopes_json) VALUES (?, ?, ?)
           ON CONFLICT(handshake_id) DO UPDATE SET granted_scopes_json = excluded.granted_scopes_json`
        )
        .run(hs.id, JSON.stringify(grantedScopes), JSON.stringify(grantedScopes));
      this.db
        .prepare(
          `INSERT INTO federated_peers
           (slug, display_name, base_url, prefix, status, shared_secret_hash, outbound_token, capabilities_json, updated_at)
           VALUES (?, ?, ?, ?, 'active', ?, ?, ?, ?)
           ON CONFLICT(base_url) DO UPDATE SET
             display_name = excluded.display_name, prefix = excluded.prefix, status = 'active',
             shared_secret_hash = excluded.shared_secret_hash, outbound_token = excluded.outbound_token,
             updated_at = excluded.updated_at`
        )
        .run(prefix, input.peerName || hs.peer_name, peerUrl, prefix, hash, input.token, JSON.stringify(["manifest-v1", "interwiki-links"]), now);
      const peerRow = this.db.prepare("SELECT id FROM federated_peers WHERE base_url = ?").get(peerUrl) as { id: number };
      this.db
        .prepare(
          `INSERT INTO peer_scopes (peer_id, granted_scopes_json) VALUES (?, ?)
           ON CONFLICT(peer_id) DO UPDATE SET granted_scopes_json = excluded.granted_scopes_json`
        )
        .run(peerRow.id, JSON.stringify(grantedScopes));
      this.db.exec("COMMIT");
    } catch (err) {
      this.db.exec("ROLLBACK");
      throw err;
    }
    const peer = this.db.prepare("SELECT id, slug, display_name, base_url, prefix, status, last_synced_at, page_count FROM federated_peers WHERE base_url = ?").get(peerUrl) as any;
    return { ...peer, granted_scopes: grantedScopes };
  }

  rejectHandshake(id: string, adminUser: string) {
    this.db.prepare("UPDATE federation_handshakes SET status = 'rejected', reviewed_by = ?, reviewed_at = ? WHERE id = ? AND status = 'pending'").run(adminUser, new Date().toISOString(), id);
    return this.db.prepare("SELECT * FROM federation_handshakes WHERE id = ?").get(id);
  }

  revokePeer(slug: string): boolean {
    const info = this.db
      .prepare("UPDATE federated_peers SET status = 'revoked', shared_secret_hash = '', outbound_token = '', updated_at = ? WHERE slug = ?")
      .run(new Date().toISOString(), slug);
    return Number(info.changes) > 0;
  }

  buildLocalManifest(publicUrl: string, siteName: string) {
    const base = normalizeBaseUrl(publicUrl);
    const coreModelVersion = this.getCoreModelVersion();
    const pages = this.db.prepare("SELECT id, slug, full_title FROM pages WHERE is_deleted = 0 AND is_redirect = 0 ORDER BY full_title ASC").all() as any[];
    const nodes = this.db.prepare("SELECT node_key, display_name, entity_kind, entry_point_tier FROM graph_nodes ORDER BY display_name ASC").all() as any[];
    return {
      protocolVersion: "1.1",
      coreModelVersion,
      instance: { name: siteName, baseUrl: base },
      generatedAt: new Date().toISOString(),
      slugs: pages.map((p) => {
        const ident = this.ensurePageIdentity(Number(p.id), String(p.slug));
        return { uuid: ident.pageUuid, slug: p.slug, previousSlugs: ident.previousSlugs, title: p.full_title, url: `${base}/wiki/${encodeURIComponent(p.slug)}` };
      }),
      nodes: nodes.map((n) => ({
        nodeKey: n.node_key,
        displayName: n.display_name,
        entityKind: n.entity_kind,
        entryPointTier: Number(n.entry_point_tier),
      })),
    };
  }

  async syncPeerManifest(peerSlug: string, fetchImpl: typeof fetch = fetch) {
    const peer = this.db.prepare("SELECT * FROM federated_peers WHERE slug = ? AND status = 'active'").get(peerSlug) as any;
    if (!peer) throw new Error(`Active peer "${peerSlug}" not found`);
    const headers: Record<string, string> = { Accept: "application/json" };
    if (peer.outbound_token) headers.Authorization = `Bearer ${peer.outbound_token}`;
    const res = await fetchImpl(`${peer.base_url}/api/v1/federation/manifest`, { headers });
    if (!res.ok) throw new Error(`Manifest fetch failed (HTTP ${res.status})`);
    const manifest = (await res.json()) as any;
    const now = new Date().toISOString();

    this.db.exec("BEGIN");
    try {
      this.db.prepare("DELETE FROM federated_slug_cache WHERE peer_id = ?").run(peer.id);
      const ins = this.db.prepare(
        "INSERT INTO federated_slug_cache (peer_id, remote_slug, remote_title, remote_url, entity_kind, updated_at) VALUES (?, ?, ?, ?, ?, ?)"
      );
      for (const s of manifest.slugs || []) {
        ins.run(peer.id, s.slug, s.title, s.url, s.entityKind ?? "", now);
      }
      this.db
        .prepare("UPDATE federated_peers SET last_synced_at = ?, page_count = ?, updated_at = ? WHERE id = ?")
        .run(now, (manifest.slugs || []).length, now, peer.id);
      this.db.exec("COMMIT");
    } catch (err) {
      this.db.exec("ROLLBACK");
      throw err;
    }
    return {
      peer: this.db.prepare("SELECT id, slug, display_name, base_url, prefix, status, last_synced_at, page_count FROM federated_peers WHERE id = ?").get(peer.id),
      syncedCount: (manifest.slugs || []).length,
    };
  }
}
