import type { DatabaseSync } from "node:sqlite";
import { randomToken, sha256Hex } from "./auth.ts";
import type { AdminNotifier } from "./notifier.ts";

function normalizeBaseUrl(raw: string): string {
  const u = new URL(raw.trim());
  return u.origin + u.pathname.replace(/\/+$/, "");
}

function slugifyPrefix(raw: string): string {
  const clean = raw.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 24);
  if (!clean) throw new Error("Invalid interwiki prefix");
  return clean;
}

export class FederationService {
  private readonly db: DatabaseSync;
  private readonly notifier?: AdminNotifier;

  constructor(db: DatabaseSync, notifier?: AdminNotifier) {
    this.db = db;
    this.notifier = notifier;
  }

  getWellKnownDescriptor(publicUrl: string, siteName: string) {
    const base = normalizeBaseUrl(publicUrl);
    return {
      protocolVersion: "1.0",
      instanceName: siteName,
      baseUrl: base,
      interwikiPrefix: "mswiki",
      capabilities: ["manifest-v1", "interwiki-links", "graph-nodes", "mutual-handshake"],
      endpoints: {
        handshakeRequest: `${base}/api/v1/federation/handshake/request`,
        handshakeComplete: `${base}/api/v1/federation/handshake/complete`,
        manifest: `${base}/api/v1/federation/manifest`,
      },
    };
  }

  listPeers(includeAll = false) {
    const sql = includeAll
      ? "SELECT id, slug, display_name, base_url, prefix, status, capabilities_json, last_synced_at, page_count FROM federated_peers ORDER BY status ASC, display_name ASC"
      : "SELECT id, slug, display_name, base_url, prefix, status, capabilities_json, last_synced_at, page_count FROM federated_peers WHERE status = 'active' ORDER BY display_name ASC";
    return (this.db.prepare(sql).all() as any[]).map((r) => ({
      id: r.id,
      slug: r.slug,
      display_name: r.display_name,
      base_url: r.base_url,
      prefix: r.prefix,
      status: r.status,
      capabilities: JSON.parse(r.capabilities_json || "[]"),
      last_synced_at: r.last_synced_at,
      page_count: Number(r.page_count),
    }));
  }

  listHandshakes() {
    return this.db.prepare("SELECT * FROM federation_handshakes ORDER BY created_at DESC LIMIT 100").all() as any[];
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
    reviewUrlBase: string;
  }) {
    const peerUrl = normalizeBaseUrl(input.peerUrl);
    const prefix = slugifyPrefix(input.proposedPrefix);
    const id = input.handshakeId?.trim() || `hs_${randomToken(12)}`;
    const nonce = input.challengeNonce?.trim() || randomToken(16);
    const callbackUrl = input.callbackUrl?.trim() || `${peerUrl}/api/v1/federation/handshake/complete`;
    const now = new Date();
    const expires = new Date(now.getTime() + 1000 * 60 * 60 * 24 * 7).toISOString();

    this.db
      .prepare(
        `INSERT INTO federation_handshakes
         (id, direction, peer_url, peer_name, proposed_prefix, callback_url, challenge_nonce, requester_note, status, expires_at, created_at)
         VALUES (?, 'inbound', ?, ?, ?, ?, ?, ?, 'pending', ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           peer_name = excluded.peer_name,
           proposed_prefix = excluded.proposed_prefix,
           callback_url = excluded.callback_url,
           requester_note = excluded.requester_note,
           status = 'pending',
           expires_at = excluded.expires_at`
      )
      .run(id, peerUrl, input.peerName.trim() || peerUrl, prefix, callbackUrl, nonce, (input.requesterNote ?? "").slice(0, 500), expires, now.toISOString());

    const row = this.db.prepare("SELECT * FROM federation_handshakes WHERE id = ?").get(id) as any;
    if (this.notifier) {
      await this.notifier.notify({
        kind: "federation.handshake_requested",
        title: `Federation request from ${row.peer_name}`,
        body: `${row.peer_name} (${row.peer_url}) requested interwiki prefix "${row.proposed_prefix}:".${row.requester_note ? ` Note: ${row.requester_note}` : ""}`,
        actionUrl: `${input.reviewUrlBase}?handshake=${encodeURIComponent(id)}`,
      });
    }
    return row;
  }

  async sendOutbound(input: {
    localPublicUrl: string;
    localSiteName: string;
    targetPeerUrl: string;
    proposedPrefixForTarget?: string;
    note?: string;
    fetchImpl?: typeof fetch;
    skipDiscovery?: boolean;
  }) {
    const fetchFn = input.fetchImpl ?? fetch;
    const localUrl = normalizeBaseUrl(input.localPublicUrl);
    const targetUrl = normalizeBaseUrl(input.targetPeerUrl);
    const id = `hs_${randomToken(12)}`;
    const nonce = randomToken(16);
    const now = new Date();
    const expires = new Date(now.getTime() + 1000 * 60 * 60 * 24 * 7).toISOString();

    let peerName = targetUrl;
    let remotePrefix = slugifyPrefix(input.proposedPrefixForTarget || new URL(targetUrl).hostname.split(".")[0] || "peer");
    let requestEndpoint = `${targetUrl}/api/v1/federation/handshake/request`;

    if (!input.skipDiscovery) {
      const discRes = await fetchFn(`${targetUrl}/.well-known/wiki-federation.json`, {
        headers: { Accept: "application/json" },
      });
      if (!discRes.ok) {
        throw new Error(`Discovery failed at ${targetUrl}/.well-known/wiki-federation.json (HTTP ${discRes.status})`);
      }
      const desc = (await discRes.json()) as any;
      peerName = desc.instanceName || peerName;
      if (!input.proposedPrefixForTarget && desc.interwikiPrefix) {
        remotePrefix = slugifyPrefix(desc.interwikiPrefix);
      }
      if (desc.endpoints?.handshakeRequest) requestEndpoint = desc.endpoints.handshakeRequest;
    }

    this.db
      .prepare(
        `INSERT INTO federation_handshakes
         (id, direction, peer_url, peer_name, proposed_prefix, callback_url, challenge_nonce, requester_note, status, expires_at, created_at)
         VALUES (?, 'outbound', ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`
      )
      .run(id, targetUrl, peerName, remotePrefix, `${localUrl}/api/v1/federation/handshake/complete`, nonce, (input.note ?? "").slice(0, 500), expires, now.toISOString());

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
        requesterNote: input.note ?? "",
      }),
    });
    if (!postRes.ok) {
      throw new Error(`Remote peer returned HTTP ${postRes.status}`);
    }
    return this.db.prepare("SELECT * FROM federation_handshakes WHERE id = ?").get(id) as any;
  }

  async approveHandshake(input: {
    id: string;
    adminUser: string;
    localPublicUrl: string;
    localSiteName: string;
    fetchImpl?: typeof fetch;
    skipCallback?: boolean;
  }) {
    const hs = this.db.prepare("SELECT * FROM federation_handshakes WHERE id = ?").get(input.id) as any;
    if (!hs) throw new Error("Handshake not found");
    if (hs.status !== "pending") throw new Error(`Handshake already ${hs.status}`);

    const rawToken = `wf_${randomToken(24)}`;
    const hash = sha256Hex(rawToken);
    const now = new Date().toISOString();
    const slug = slugifyPrefix(hs.proposed_prefix);

    this.db.exec("BEGIN");
    try {
      this.db
        .prepare("UPDATE federation_handshakes SET status = 'approved', reviewed_by = ?, reviewed_at = ? WHERE id = ?")
        .run(input.adminUser, now, hs.id);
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
      this.db.exec("COMMIT");
    } catch (err) {
      this.db.exec("ROLLBACK");
      throw err;
    }

    let callbackStatus = "skipped";
    if (!input.skipCallback && hs.callback_url) {
      const fetchFn = input.fetchImpl ?? fetch;
      const res = await fetchFn(hs.callback_url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          handshakeId: hs.id,
          challengeNonce: hs.challenge_nonce,
          peerUrl: normalizeBaseUrl(input.localPublicUrl),
          peerName: input.localSiteName,
          peerPrefix: "mswiki",
          token: rawToken,
        }),
      });
      callbackStatus = res.ok ? "delivered" : `failed:${res.status}`;
    }
    return {
      handshake: this.db.prepare("SELECT * FROM federation_handshakes WHERE id = ?").get(hs.id),
      peer: this.db.prepare("SELECT id, slug, display_name, base_url, prefix, status, last_synced_at, page_count FROM federated_peers WHERE base_url = ?").get(hs.peer_url),
      callbackStatus,
    };
  }

  completeOutbound(input: {
    handshakeId: string;
    challengeNonce: string;
    peerUrl: string;
    peerName: string;
    peerPrefix: string;
    token: string;
  }) {
    const hs = this.db
      .prepare("SELECT * FROM federation_handshakes WHERE id = ? AND direction = 'outbound'")
      .get(input.handshakeId) as any;
    if (!hs || hs.status !== "pending") throw new Error("Matching pending outbound handshake not found");
    if (hs.challenge_nonce !== input.challengeNonce) throw new Error("Challenge nonce mismatch");
    const hash = sha256Hex(input.token);
    const now = new Date().toISOString();
    const prefix = slugifyPrefix(hs.proposed_prefix || input.peerPrefix);
    const peerUrl = normalizeBaseUrl(input.peerUrl || hs.peer_url);

    this.db.exec("BEGIN");
    try {
      this.db
        .prepare("UPDATE federation_handshakes SET status = 'approved', reviewed_by = 'remote-admin', reviewed_at = ? WHERE id = ?")
        .run(now, hs.id);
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
      this.db.exec("COMMIT");
    } catch (err) {
      this.db.exec("ROLLBACK");
      throw err;
    }
    return this.db.prepare("SELECT id, slug, display_name, base_url, prefix, status, last_synced_at, page_count FROM federated_peers WHERE base_url = ?").get(peerUrl);
  }

  rejectHandshake(id: string, adminUser: string) {
    this.db
      .prepare("UPDATE federation_handshakes SET status = 'rejected', reviewed_by = ?, reviewed_at = ? WHERE id = ? AND status = 'pending'")
      .run(adminUser, new Date().toISOString(), id);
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
    const pages = this.db.prepare("SELECT slug, full_title FROM pages WHERE is_deleted = 0 AND is_redirect = 0 ORDER BY full_title ASC").all() as any[];
    const nodes = this.db.prepare("SELECT node_key, display_name, entity_kind, entry_point_tier FROM graph_nodes ORDER BY display_name ASC").all() as any[];
    return {
      protocolVersion: "1.0",
      instance: { name: siteName, baseUrl: base },
      generatedAt: new Date().toISOString(),
      slugs: pages.map((p) => ({ slug: p.slug, title: p.full_title, url: `${base}/wiki/${encodeURIComponent(p.slug)}` })),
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
