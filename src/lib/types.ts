export interface SliceDefinition {
  id: number;
  slug: string;
  name: string;
  description: string;
  edge_types: string[];
  root_kinds: string[];
  include_contextual: boolean;
}

export interface GraphNodeView {
  id: number;
  node_key: string;
  page_id: number | null;
  entity_kind: string;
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
  edge_type_from_parent: string | null;
  edge_label: string;
  children: SliceTreeNode[];
}

export interface SliceTreeResponse {
  slice: SliceDefinition;
  roots: SliceTreeNode[];
  hiddenContextualEdgeCount: number;
  totalNodesInSlice: number;
  totalEdgesInGraph?: number;
}

export interface EgoEdgeItem {
  edge_id: number;
  edge_type: string;
  direction: "outbound" | "inbound";
  directionality: "directed" | "bidirectional";
  root_eligible: boolean;
  label: string;
  neighbor: GraphNodeView;
}

export interface EgoGraphResponse {
  focus: GraphNodeView;
  outbound: EgoEdgeItem[];
  inbound: EgoEdgeItem[];
  groupedByType: Record<string, EgoEdgeItem[]>;
  claims: ClaimRow[];
}

export interface ClaimRow {
  id: number;
  page_id: number | null;
  node_id: number | null;
  claim_summary: string;
  scope_key: string;
  scope_label: string;
  verification_status: string;
  reproducible_snippet: string;
  source_url: string;
  author_name: string;
  author_tier: string;
  observed_at: string;
  page_slug?: string | null;
  page_title?: string | null;
}

export interface AuthUser {
  id: number | null;
  username: string;
  email: string;
  role: "admin" | "editor" | "anonymous";
}

export function badgeVariantForTier(tier: string): "verified" | "expert" | "undocumented" | "outline" | "danger" {
  if (tier === "official_vendor" || tier === "verified") return "verified";
  if (tier === "recognized_expert" || tier === "maintainer") return "expert";
  if (tier === "undocumented" || tier === "observed") return "undocumented";
  if (tier === "disputed" || tier === "deprecated") return "danger";
  return "outline";
}
