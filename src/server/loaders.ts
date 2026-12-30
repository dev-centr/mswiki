"use server";

import { getArticleOfTheDay } from "@dev-centr/graphwiki/featured-daily";
import { getDb } from "./api.ts";
import { GraphRepository } from "./graph.ts";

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
  };
}
