import type { DatabaseSync } from "node:sqlite";

export type EntityKind =
  | "abstraction"
  | "implementation"
  | "subsystem"
  | "registry_key"
  | "policy_admx"
  | "cloud_service"
  | "interop_app"
  | "source_repo"
  | "concept";

export type EdgeType =
  | "implements"
  | "aliases"
  | "contains"
  | "configured_by"
  | "observed_in"
  | "depends_on"
  | "supersedes"
  | "conflicts_with"
  | "documents"
  | "related_to";

export interface GraphNodeView {
  id: number;
  node_key: string;
  page_id: number | null;
  entity_kind: EntityKind;
  display_name: string;
  summary: string;
  entry_point_tier: number;
  slice_tags: string[];
  metadata: Record<string, unknown>;
  page_slug: string | null;
  page_title: string | null;
}

export interface SliceTreeNode {
  node: GraphNodeView;
  edge_type_from_parent: EdgeType | null;
  edge_label: string;
  children: SliceTreeNode[];
}

export interface EgoEdgeItem {
  edge_id: number;
  edge_type: EdgeType;
  direction: "outbound" | "inbound";
  directionality: "directed" | "bidirectional";
  root_eligible: boolean;
  label: string;
  neighbor: GraphNodeView;
}

function parseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function toNodeView(row: any): GraphNodeView {
  return {
    id: Number(row.id),
    node_key: String(row.node_key),
    page_id: row.page_id != null ? Number(row.page_id) : null,
    entity_kind: row.entity_kind as EntityKind,
    display_name: String(row.display_name),
    summary: String(row.summary || ""),
    entry_point_tier: Number(row.entry_point_tier || 0),
    slice_tags: parseJson<string[]>(row.slice_tags_json, []),
    metadata: parseJson<Record<string, unknown>>(row.metadata_json, {}),
    page_slug: row.page_slug ? String(row.page_slug) : null,
    page_title: row.page_title ? String(row.page_title) : null,
  };
}

export class GraphRepository {
  private readonly db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
  }

  upsertNode(input: {
    nodeKey: string;
    pageId?: number | null;
    entityKind: EntityKind;
    displayName: string;
    summary?: string;
    entryPointTier?: number;
    sliceTags?: string[];
    metadata?: Record<string, unknown>;
  }): GraphNodeView {
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO graph_nodes (node_key, page_id, entity_kind, display_name, summary, entry_point_tier, slice_tags_json, metadata_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(node_key) DO UPDATE SET
           page_id = COALESCE(excluded.page_id, graph_nodes.page_id),
           entity_kind = excluded.entity_kind,
           display_name = excluded.display_name,
           summary = excluded.summary,
           entry_point_tier = excluded.entry_point_tier,
           slice_tags_json = excluded.slice_tags_json,
           metadata_json = excluded.metadata_json,
           updated_at = excluded.updated_at`
      )
      .run(
        input.nodeKey.trim(),
        input.pageId ?? null,
        input.entityKind,
        input.displayName.trim(),
        input.summary ?? "",
        input.entryPointTier ? 1 : 0,
        JSON.stringify(input.sliceTags ?? []),
        JSON.stringify(input.metadata ?? {}),
        now,
        now
      );
    return this.getNodeByKey(input.nodeKey.trim())!;
  }

  getNodeByKey(nodeKey: string): GraphNodeView | null {
    const row = this.db
      .prepare(
        `SELECT gn.*, p.slug AS page_slug, p.full_title AS page_title
         FROM graph_nodes gn LEFT JOIN pages p ON p.id = gn.page_id
         WHERE gn.node_key = ?`
      )
      .get(nodeKey);
    return row ? toNodeView(row) : null;
  }

  getNodeByPageId(pageId: number): GraphNodeView | null {
    const row = this.db
      .prepare(
        `SELECT gn.*, p.slug AS page_slug, p.full_title AS page_title
         FROM graph_nodes gn LEFT JOIN pages p ON p.id = gn.page_id
         WHERE gn.page_id = ? LIMIT 1`
      )
      .get(pageId);
    return row ? toNodeView(row) : null;
  }

  listNodes(opts: { kind?: string; tier?: number; limit?: number } = {}): GraphNodeView[] {
    const conds: string[] = [];
    const params: any[] = [];
    if (opts.kind) {
      conds.push("gn.entity_kind = ?");
      params.push(opts.kind);
    }
    if (opts.tier !== undefined) {
      conds.push("gn.entry_point_tier = ?");
      params.push(opts.tier);
    }
    const where = conds.length ? `WHERE ${conds.join(" AND ")}` : "";
    params.push(Math.min(Math.max(opts.limit ?? 500, 1), 1000));
    const rows = this.db
      .prepare(
        `SELECT gn.*, p.slug AS page_slug, p.full_title AS page_title
         FROM graph_nodes gn LEFT JOIN pages p ON p.id = gn.page_id
         ${where}
         ORDER BY gn.entry_point_tier DESC, gn.display_name ASC LIMIT ?`
      )
      .all(...params);
    return rows.map(toNodeView);
  }

  addEdge(input: {
    fromNodeKey: string;
    toNodeKey: string;
    edgeType: EdgeType;
    rootEligible?: boolean;
    directionality?: "directed" | "bidirectional";
    label?: string;
    weight?: number;
  }) {
    const from = this.getNodeByKey(input.fromNodeKey);
    const to = this.getNodeByKey(input.toNodeKey);
    if (!from || !to) throw new Error(`Edge endpoints must exist (${input.fromNodeKey} -> ${input.toNodeKey})`);
    this.db
      .prepare(
        `INSERT INTO graph_edges (from_node_id, to_node_id, edge_type, root_eligible, directionality, label, weight)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(from_node_id, to_node_id, edge_type) DO UPDATE SET
           root_eligible = excluded.root_eligible,
           directionality = excluded.directionality,
           label = excluded.label,
           weight = excluded.weight`
      )
      .run(
        from.id,
        to.id,
        input.edgeType,
        input.rootEligible === false ? 0 : 1,
        input.directionality === "bidirectional" ? "bidirectional" : "directed",
        input.label ?? "",
        input.weight ?? 0
      );
  }

  listSlices() {
    const rows = this.db.prepare("SELECT * FROM slice_definitions ORDER BY sort_order ASC, name ASC").all() as any[];
    return rows.map((r) => ({
      id: Number(r.id),
      slug: String(r.slug),
      name: String(r.name),
      description: String(r.description),
      edge_types: parseJson<EdgeType[]>(r.edge_types_json, []),
      root_kinds: parseJson<EntityKind[]>(r.root_kinds_json, []),
      include_contextual: Boolean(r.include_contextual),
      sort_order: Number(r.sort_order),
    }));
  }

  getSliceTree(sliceSlug: string) {
    const slices = this.listSlices();
    const slice = slices.find((s) => s.slug === sliceSlug);
    if (!slice) return null;

    const nodes = this.listNodes({ limit: 1000 });
    const nodeById = new Map<number, GraphNodeView>();
    for (const n of nodes) nodeById.set(n.id, n);

    const allEdges = this.db.prepare("SELECT * FROM graph_edges ORDER BY weight DESC, id ASC").all() as any[];
    const allowedTypes = new Set<EdgeType>(slice.edge_types);
    const activeEdges: any[] = [];
    let hiddenContextualEdgeCount = 0;

    for (const e of allEdges) {
      if (!allowedTypes.has(e.edge_type as EdgeType)) {
        if (!e.root_eligible) hiddenContextualEdgeCount++;
        continue;
      }
      if (!slice.include_contextual && !e.root_eligible) {
        hiddenContextualEdgeCount++;
        continue;
      }
      activeEdges.push(e);
    }

    const outgoing = new Map<number, any[]>();
    const hasParent = new Set<number>();
    for (const e of activeEdges) {
      const list = outgoing.get(Number(e.from_node_id)) ?? [];
      list.push(e);
      outgoing.set(Number(e.from_node_id), list);
      hasParent.add(Number(e.to_node_id));
    }

    const rootKinds = new Set<EntityKind>(slice.root_kinds);
    let rootCandidates = nodes.filter((n) => {
      if (n.entry_point_tier !== 1) return false;
      if (rootKinds.size > 0 && !rootKinds.has(n.entity_kind)) return false;
      if (hasParent.has(n.id) && !slice.include_contextual) return false;
      return true;
    });
    if (rootCandidates.length === 0) {
      rootCandidates = nodes.filter((n) => n.entry_point_tier === 1 && (rootKinds.size === 0 || rootKinds.has(n.entity_kind)));
    }

    const seen = new Set<number>();
    const build = (node: GraphNodeView, edgeType: EdgeType | null, edgeLabel: string, ancestors: Set<number>, depth: number): SliceTreeNode => {
      seen.add(node.id);
      const nextAnc = new Set(ancestors);
      nextAnc.add(node.id);
      const children: SliceTreeNode[] = [];
      if (depth < 4) {
        for (const e of outgoing.get(node.id) ?? []) {
          const toId = Number(e.to_node_id);
          if (nextAnc.has(toId)) continue;
          const target = nodeById.get(toId);
          if (!target) continue;
          children.push(build(target, e.edge_type as EdgeType, String(e.label || ""), nextAnc, depth + 1));
        }
      }
      return { node, edge_type_from_parent: edgeType, edge_label: edgeLabel, children };
    };

    const roots = rootCandidates.map((n) => build(n, null, "", new Set(), 0));
    return {
      slice,
      roots,
      hiddenContextualEdgeCount,
      totalNodesInSlice: seen.size,
      totalEdgesInGraph: allEdges.length,
    };
  }

  getEgoGraph(nodeKey: string) {
    const focus = this.getNodeByKey(nodeKey);
    if (!focus) return null;

    const nodes = this.listNodes({ limit: 1000 });
    const nodeById = new Map<number, GraphNodeView>();
    for (const n of nodes) nodeById.set(n.id, n);

    const outRows = this.db
      .prepare("SELECT * FROM graph_edges WHERE from_node_id = ? ORDER BY edge_type ASC, weight DESC, id ASC")
      .all(focus.id) as any[];
    const inRows = this.db
      .prepare("SELECT * FROM graph_edges WHERE to_node_id = ? ORDER BY edge_type ASC, weight DESC, id ASC")
      .all(focus.id) as any[];

    const outbound: EgoEdgeItem[] = [];
    for (const e of outRows) {
      const neighbor = nodeById.get(Number(e.to_node_id));
      if (!neighbor) continue;
      outbound.push({
        edge_id: Number(e.id),
        edge_type: e.edge_type as EdgeType,
        direction: "outbound",
        directionality: e.directionality === "bidirectional" ? "bidirectional" : "directed",
        root_eligible: Boolean(e.root_eligible),
        label: String(e.label || ""),
        neighbor,
      });
    }

    const inbound: EgoEdgeItem[] = [];
    for (const e of inRows) {
      const neighbor = nodeById.get(Number(e.from_node_id));
      if (!neighbor) continue;
      inbound.push({
        edge_id: Number(e.id),
        edge_type: e.edge_type as EdgeType,
        direction: "inbound",
        directionality: e.directionality === "bidirectional" ? "bidirectional" : "directed",
        root_eligible: Boolean(e.root_eligible),
        label: String(e.label || ""),
        neighbor,
      });
    }

    const groupedByType: Record<string, EgoEdgeItem[]> = {};
    for (const item of [...outbound, ...inbound]) {
      groupedByType[item.edge_type] = groupedByType[item.edge_type] ?? [];
      groupedByType[item.edge_type].push(item);
    }

    const claims = this.listClaims({ nodeId: focus.id, pageId: focus.page_id ?? undefined });
    return { focus, outbound, inbound, groupedByType, claims };
  }

  addClaim(input: {
    pageId?: number | null;
    nodeId?: number | null;
    claimSummary: string;
    scopeKey: string;
    scopeLabel?: string;
    verificationStatus?: string;
    reproducibleSnippet?: string;
    sourceUrl?: string;
    authorName?: string;
    authorTier?: string;
    observedAt?: string;
  }) {
    const info = this.db
      .prepare(
        `INSERT INTO claim_provenance
         (page_id, node_id, claim_summary, scope_key, scope_label, verification_status, reproducible_snippet, source_url, author_name, author_tier, observed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        input.pageId ?? null,
        input.nodeId ?? null,
        input.claimSummary.trim(),
        input.scopeKey.trim(),
        input.scopeLabel ?? input.scopeKey.trim(),
        input.verificationStatus ?? "observed",
        input.reproducibleSnippet ?? "",
        input.sourceUrl ?? "",
        input.authorName ?? "Anonymous",
        input.authorTier ?? "community",
        input.observedAt ?? new Date().toISOString().slice(0, 10)
      );
    return this.db.prepare("SELECT * FROM claim_provenance WHERE id = ?").get(Number(info.lastInsertRowid)) as any;
  }

  listClaims(filter: { pageId?: number; nodeId?: number; scopeKey?: string; limit?: number } = {}) {
    const conds: string[] = [];
    const params: any[] = [];
    if (filter.pageId && filter.nodeId) {
      conds.push("(page_id = ? OR node_id = ?)");
      params.push(filter.pageId, filter.nodeId);
    } else if (filter.pageId) {
      conds.push("page_id = ?");
      params.push(filter.pageId);
    } else if (filter.nodeId) {
      conds.push("node_id = ?");
      params.push(filter.nodeId);
    }
    if (filter.scopeKey) {
      conds.push("scope_key = ?");
      params.push(filter.scopeKey);
    }
    const where = conds.length ? `WHERE ${conds.join(" AND ")}` : "";
    params.push(Math.min(Math.max(filter.limit ?? 100, 1), 500));
    return this.db
      .prepare(`SELECT * FROM claim_provenance ${where} ORDER BY observed_at DESC, id DESC LIMIT ?`)
      .all(...params) as any[];
  }

  listBadges() {
    return this.db
      .prepare("SELECT * FROM user_badges ORDER BY reputation_score DESC, author_name ASC")
      .all() as any[];
  }
}
