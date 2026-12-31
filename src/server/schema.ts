import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";

/**
 * Unified SQLite schema compatible with antora-supplemental/antora-wiki
 * migrations 0001, 0002, and 0003 so MSWiki and antora-wiki speak the exact
 * same knowledge-graph, provenance, and federation v1 data model.
 */
export const MSWIKI_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS pages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  namespace INTEGER NOT NULL DEFAULT 0,
  title TEXT NOT NULL,
  full_title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  content_model TEXT NOT NULL DEFAULT 'markdown',
  is_redirect INTEGER NOT NULL DEFAULT 0,
  redirect_target TEXT,
  is_protected INTEGER NOT NULL DEFAULT 0,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  is_disambiguation INTEGER NOT NULL DEFAULT 0,
  latest_rev_id INTEGER,
  rendered_html TEXT NOT NULL DEFAULT '',
  rendered_toc_json TEXT NOT NULL DEFAULT '[]',
  plain_text TEXT NOT NULL DEFAULT '',
  categories_json TEXT NOT NULL DEFAULT '[]',
  summary TEXT NOT NULL DEFAULT '',
  view_count INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_pages_slug ON pages(slug);
CREATE INDEX IF NOT EXISTS idx_pages_updated ON pages(updated_at DESC);

CREATE TABLE IF NOT EXISTS revisions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  page_id INTEGER NOT NULL,
  parent_rev_id INTEGER,
  content_model TEXT NOT NULL DEFAULT 'markdown',
  raw_content TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  author_name TEXT NOT NULL DEFAULT 'Anonymous',
  author_id INTEGER,
  source_kind TEXT NOT NULL DEFAULT 'human',
  size_bytes INTEGER NOT NULL DEFAULT 0,
  size_delta INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_revisions_page ON revisions(page_id, id DESC);

CREATE TABLE IF NOT EXISTS pagelinks (
  from_page_id INTEGER NOT NULL,
  target_slug TEXT NOT NULL,
  PRIMARY KEY (from_page_id, target_slug)
);

CREATE TABLE IF NOT EXISTS categorylinks (
  page_id INTEGER NOT NULL,
  category_name TEXT NOT NULL,
  PRIMARY KEY (page_id, category_name)
);

CREATE VIRTUAL TABLE IF NOT EXISTS pages_fts USING fts5(
  slug UNINDEXED,
  title,
  categories,
  body
);

CREATE TABLE IF NOT EXISTS graph_nodes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  node_key TEXT NOT NULL UNIQUE,
  page_id INTEGER,
  entity_kind TEXT NOT NULL DEFAULT 'concept',
  display_name TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  entry_point_tier INTEGER NOT NULL DEFAULT 0,
  slice_tags_json TEXT NOT NULL DEFAULT '[]',
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_graph_nodes_kind ON graph_nodes(entity_kind);
CREATE INDEX IF NOT EXISTS idx_graph_nodes_tier ON graph_nodes(entry_point_tier DESC);
CREATE INDEX IF NOT EXISTS idx_graph_nodes_page ON graph_nodes(page_id);

CREATE TABLE IF NOT EXISTS graph_edges (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  from_node_id INTEGER NOT NULL,
  to_node_id INTEGER NOT NULL,
  edge_type TEXT NOT NULL,
  root_eligible INTEGER NOT NULL DEFAULT 1,
  directionality TEXT NOT NULL DEFAULT 'directed',
  label TEXT NOT NULL DEFAULT '',
  weight INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE(from_node_id, to_node_id, edge_type)
);
CREATE INDEX IF NOT EXISTS idx_graph_edges_from ON graph_edges(from_node_id, edge_type);
CREATE INDEX IF NOT EXISTS idx_graph_edges_to ON graph_edges(to_node_id, edge_type);

CREATE TABLE IF NOT EXISTS slice_definitions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  edge_types_json TEXT NOT NULL DEFAULT '[]',
  root_kinds_json TEXT NOT NULL DEFAULT '[]',
  include_contextual INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0
);

INSERT OR IGNORE INTO slice_definitions (slug, name, description, edge_types_json, root_kinds_json, include_contextual, sort_order)
VALUES
  ('abstraction', 'Abstraction Slice', 'Core concepts mapped to concrete Microsoft implementation names and aliases.', '["contains","implements","aliases"]', '["abstraction"]', 0, 1),
  ('implementation', 'Implementation Slice', 'Concrete Windows OS, registry, policy, servicing, and shell hierarchies.', '["contains","configured_by","implements"]', '["subsystem"]', 0, 2),
  ('cloud_interop', 'Cloud & Interop', 'Entra ID, Microsoft Graph, M365, Intune, Android Phone Link, WSL 2, and WinGet.', '["contains","configured_by","implements","depends_on"]', '["cloud_service","interop_app"]', 0, 3),
  ('dependency', 'Dependency Lens', 'Explicit global lens surfacing contextual depends_on, conflicts_with, and supersedes edges.', '["depends_on","conflicts_with","supersedes","configured_by"]', '["abstraction","subsystem","cloud_service","interop_app"]', 1, 4),
  ('sources', 'Unofficial Sources', 'Reverse-engineering repositories, specs, and offline data dumps mapped to subsystems.', '["documents","observed_in","aliases"]', '["source_repo"]', 0, 5);

CREATE TABLE IF NOT EXISTS user_badges (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  author_name TEXT NOT NULL,
  badge_kind TEXT NOT NULL DEFAULT 'community',
  badge_label TEXT NOT NULL,
  organization TEXT NOT NULL DEFAULT '',
  reputation_score INTEGER NOT NULL DEFAULT 0,
  verified_by TEXT NOT NULL DEFAULT '',
  verified_at TEXT,
  UNIQUE(author_name, badge_kind)
);

CREATE TABLE IF NOT EXISTS claim_provenance (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  page_id INTEGER,
  node_id INTEGER,
  claim_summary TEXT NOT NULL,
  scope_key TEXT NOT NULL,
  scope_label TEXT NOT NULL DEFAULT '',
  verification_status TEXT NOT NULL DEFAULT 'observed',
  reproducible_snippet TEXT NOT NULL DEFAULT '',
  source_url TEXT NOT NULL DEFAULT '',
  author_name TEXT NOT NULL DEFAULT 'Anonymous',
  author_tier TEXT NOT NULL DEFAULT 'community',
  observed_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_claim_prov_page ON claim_provenance(page_id);
CREATE INDEX IF NOT EXISTS idx_claim_prov_node ON claim_provenance(node_id);

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'editor',
  auth_provider TEXT NOT NULL DEFAULT 'local',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS password_resets (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS oauth_identities (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  provider TEXT NOT NULL,
  subject TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  display_name TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE(provider, subject)
);
CREATE INDEX IF NOT EXISTS idx_oauth_identities_user ON oauth_identities(user_id);

CREATE TABLE IF NOT EXISTS oauth_pending_signups (
  token_hash TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  subject TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  suggested_username TEXT NOT NULL DEFAULT '',
  display_name TEXT NOT NULL DEFAULT '',
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_oauth_pending_expires ON oauth_pending_signups(expires_at);

CREATE TABLE IF NOT EXISTS federated_peers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  base_url TEXT NOT NULL UNIQUE,
  prefix TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending',
  shared_secret_hash TEXT NOT NULL DEFAULT '',
  outbound_token TEXT NOT NULL DEFAULT '',
  capabilities_json TEXT NOT NULL DEFAULT '[]',
  last_synced_at TEXT,
  page_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS federation_handshakes (
  id TEXT PRIMARY KEY,
  direction TEXT NOT NULL,
  peer_url TEXT NOT NULL,
  peer_name TEXT NOT NULL,
  proposed_prefix TEXT NOT NULL,
  callback_url TEXT NOT NULL DEFAULT '',
  challenge_nonce TEXT NOT NULL,
  requester_note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  reviewed_by TEXT,
  reviewed_at TEXT,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS federated_slug_cache (
  peer_id INTEGER NOT NULL,
  remote_slug TEXT NOT NULL,
  remote_title TEXT NOT NULL,
  remote_url TEXT NOT NULL,
  entity_kind TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY(peer_id, remote_slug)
);

CREATE TABLE IF NOT EXISTS admin_notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  action_url TEXT NOT NULL DEFAULT '',
  delivery_channel TEXT NOT NULL DEFAULT 'inbox',
  delivery_status TEXT NOT NULL DEFAULT 'stored',
  read_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS wiki_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  action TEXT NOT NULL,
  target TEXT NOT NULL,
  actor TEXT NOT NULL,
  source_kind TEXT NOT NULL DEFAULT 'human',
  detail TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS page_identities (
  page_id INTEGER PRIMARY KEY,
  page_uuid TEXT NOT NULL UNIQUE,
  previous_slugs_json TEXT NOT NULL DEFAULT '[]',
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_page_identities_uuid ON page_identities(page_uuid);

CREATE TABLE IF NOT EXISTS entity_change_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_uuid TEXT NOT NULL UNIQUE,
  event_type TEXT NOT NULL,
  entity_uuid TEXT NOT NULL DEFAULT '',
  slug TEXT NOT NULL DEFAULT '',
  old_slug TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL DEFAULT '',
  model_version TEXT NOT NULL DEFAULT '1.0.0',
  payload_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_entity_change_events_type ON entity_change_events(event_type, id DESC);
CREATE INDEX IF NOT EXISTS idx_entity_change_events_entity ON entity_change_events(entity_uuid, id DESC);

CREATE TABLE IF NOT EXISTS webhook_subscriptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  callback_url TEXT NOT NULL UNIQUE,
  topics_json TEXT NOT NULL DEFAULT '["uuid-map.changed","page.renamed","page.deleted","core_model.changed"]',
  secret TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending_verify',
  consecutive_failures INTEGER NOT NULL DEFAULT 0,
  last_delivered_cursor INTEGER NOT NULL DEFAULT 0,
  last_delivered_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_webhook_subs_status ON webhook_subscriptions(status);

CREATE TABLE IF NOT EXISTS federation_subscriptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  base_url TEXT NOT NULL UNIQUE,
  prefix TEXT NOT NULL UNIQUE,
  listing_kind TEXT NOT NULL DEFAULT 'related',
  show_in_footer INTEGER NOT NULL DEFAULT 0,
  capabilities_json TEXT NOT NULL DEFAULT '["uuid_map_crosslink","public_feed_watch"]',
  uuid_map_url TEXT NOT NULL DEFAULT '',
  changes_url TEXT NOT NULL DEFAULT '',
  feed_url TEXT NOT NULL DEFAULT '',
  webhook_secret TEXT NOT NULL DEFAULT '',
  webhook_registered INTEGER NOT NULL DEFAULT 0,
  last_cursor INTEGER NOT NULL DEFAULT 0,
  last_etag TEXT NOT NULL DEFAULT '',
  remote_model_version TEXT NOT NULL DEFAULT '',
  entry_count INTEGER NOT NULL DEFAULT 0,
  last_synced_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS subscribed_uuid_cache (
  subscription_id INTEGER NOT NULL,
  remote_uuid TEXT NOT NULL,
  remote_slug TEXT NOT NULL,
  previous_slugs_json TEXT NOT NULL DEFAULT '[]',
  remote_title TEXT NOT NULL,
  remote_url TEXT NOT NULL,
  entity_kind TEXT NOT NULL DEFAULT '',
  is_deleted INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY(subscription_id, remote_uuid)
);
CREATE INDEX IF NOT EXISTS idx_sub_uuid_cache_slug ON subscribed_uuid_cache(subscription_id, remote_slug);

CREATE TABLE IF NOT EXISTS federation_subscribers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  base_url TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  prefix TEXT NOT NULL DEFAULT '',
  descriptor_url TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active',
  first_notified_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  last_notified_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_federation_subscribers_status ON federation_subscribers(status);

CREATE TABLE IF NOT EXISTS handshake_scopes (
  handshake_id TEXT PRIMARY KEY,
  requested_scopes_json TEXT NOT NULL DEFAULT '["official_partner"]',
  granted_scopes_json TEXT NOT NULL DEFAULT '[]'
);

CREATE TABLE IF NOT EXISTS peer_scopes (
  peer_id INTEGER PRIMARY KEY,
  granted_scopes_json TEXT NOT NULL DEFAULT '["official_partner"]'
);

INSERT OR IGNORE INTO wiki_settings (key, value) VALUES ('core_model_version', '1.0.0');

CREATE TABLE IF NOT EXISTS daily_featured_articles (
  featured_date TEXT PRIMARY KEY,
  page_id INTEGER NOT NULL,
  selected_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
`;

export function openMsWikiDb(explicitPath?: string): DatabaseSync {
  const dbPath =
    explicitPath ||
    process.env.MSWIKI_DB_PATH ||
    join(process.env.MSWIKI_DATA_DIR || join(process.cwd(), ".local-data"), "mswiki.sqlite");
  if (dbPath !== ":memory:") {
    mkdirSync(dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  if (dbPath !== ":memory:") {
    db.exec("PRAGMA journal_mode = WAL;");
  }
  db.exec("PRAGMA foreign_keys = OFF;");
  db.exec(MSWIKI_SCHEMA_SQL);
  const pageCols = new Set(
    (db.prepare("PRAGMA table_info(pages)").all() as Array<{ name: string }>).map((c) => c.name)
  );
  if (!pageCols.has("is_disambiguation")) {
    db.exec("ALTER TABLE pages ADD COLUMN is_disambiguation INTEGER NOT NULL DEFAULT 0;");
  }
  return db;
}

export function slugifyTitle(title: string): string {
  return title
    .trim()
    .replace(/[\s/]+/g, "_")
    .replace(/[^A-Za-z0-9_:\-().\\]/g, "")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "");
}
