/**
 * WebMCP (`document.modelContext`) registration — Web Band A baseline.
 * Feature-detects cleanly so unsupported browsers are safe no-ops.
 */
interface ModelContextTool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  execute: (args: Record<string, unknown>) => Promise<unknown> | unknown;
}

declare global {
  interface Document {
    modelContext?: {
      registerTool?: (tool: ModelContextTool) => void;
    };
  }
}

export function registerMsWikiWebMcp(navigate: (to: string) => void): void {
  if (typeof document === "undefined") return;
  const mc = document.modelContext;
  if (!mc || typeof mc.registerTool !== "function") return;

  const tools: ModelContextTool[] = [
    {
      name: "get_site_entrypoints",
      description: "List canonical routes and navigation entry points on MSWiki.",
      inputSchema: { type: "object", properties: {} },
      execute: () => ({
        site: "MSWiki (Unofficial Microsoft Ecosystem Wiki)",
        routes: [
          { path: "/", label: "Compendium Home" },
          { path: "/about", label: "How MSWiki Works (Architecture & Details)" },
          { path: "/explore", label: "Graph & Slice Explorer" },
          { path: "/federation", label: "Wiki Federation & Admin Inbox" },
          { path: "/pipeline", label: "Deterministic Seeding & Helium Batch Pipeline" },
          { path: "/.well-known/wiki-federation.json", label: "Federation Protocol v1.1 Descriptor" },
          { path: "/api/v1/federation/uuid-map", label: "Public UUID Map (ETag)" },
          { path: "/feeds/uuid-map.atom", label: "UUID Map & Core Model Atom Feed" },
          { path: "/feeds/changes.rss", label: "Recent Changes RSS 2.0 Feed" },
          { path: "/.well-known/design-system.kdl", label: "Design System Spec (KDL)" },
        ],
      }),
    },
    {
      name: "get_uuid_map_feeds",
      description: "Fetch the permissionless UUID map feed links, core model version, and capability matrix.",
      inputSchema: { type: "object", properties: {} },
      execute: async () => {
        const res = await fetch("/.well-known/wiki-federation.json");
        return res.json();
      },
    },
    {
      name: "resolve_interwiki_link",
      description: "Resolve a cross-wiki link target by UUID, slug, or previous slug against subscribed UUID maps or partners.",
      inputSchema: {
        type: "object",
        properties: {
          prefix: { type: "string", description: "Interwiki prefix (e.g., antora)" },
          target: { type: "string", description: "Page UUID or slug" },
        },
        required: ["prefix", "target"],
      },
      execute: async (args) => {
        const prefix = String(args.prefix || "");
        const target = String(args.target || "");
        const res = await fetch(`/api/v1/federation/resolve?prefix=${encodeURIComponent(prefix)}&target=${encodeURIComponent(target)}`);
        return res.json();
      },
    },
    {
      name: "search_mswiki",
      description: "Search MSWiki articles using full-text SQLite FTS5.",
      inputSchema: {
        type: "object",
        properties: { q: { type: "string", description: "Search query" } },
        required: ["q"],
      },
      execute: async (args) => {
        const q = String(args.q || "");
        const res = await fetch(`/api/v1/search?q=${encodeURIComponent(q)}`);
        return res.json();
      },
    },
    {
      name: "get_node_ego_graph",
      description: "Fetch the focus-relative ego-graph centered on a canonical entity node.",
      inputSchema: {
        type: "object",
        properties: { nodeKey: { type: "string", description: "e.g., impl:winsxs" } },
        required: ["nodeKey"],
      },
      execute: async (args) => {
        const key = String(args.nodeKey || "");
        const res = await fetch(`/api/v1/graph/ego/${encodeURIComponent(key)}`);
        return res.json();
      },
    },
    {
      name: "switch_hierarchy_slice",
      description: "Load a projected hierarchy tree slice (abstraction, implementation, cloud_interop, dependency, sources).",
      inputSchema: {
        type: "object",
        properties: { slice: { type: "string" } },
        required: ["slice"],
      },
      execute: async (args) => {
        const slice = String(args.slice || "abstraction");
        const res = await fetch(`/api/v1/graph/slice/${encodeURIComponent(slice)}`);
        return res.json();
      },
    },
    {
      name: "navigate_to_page",
      description: "Navigate the MSWiki UI to a route or wiki article slug.",
      inputSchema: {
        type: "object",
        properties: { path: { type: "string", description: "e.g., /wiki/WinSxS_and_Component_Store" } },
        required: ["path"],
      },
      execute: (args) => {
        const path = String(args.path || "/");
        if (!path.startsWith("/")) return { ok: false, error: "Relative path required" };
        navigate(path);
        return { ok: true, navigatedTo: path };
      },
    },
  ];

  for (const tool of tools) {
    try {
      mc.registerTool(tool);
    } catch {
      // Ignore duplicate registration across HMR
    }
  }
}
