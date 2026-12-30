import { Meta, Title } from "@solidjs/meta";
import { useSearchParams } from "@solidjs/router";
import { createSignal, For, onSettled, Show } from "solid-js";
import { HaloBadge, HaloSegmented } from "@hci-nerdz/cult-ui-solid";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card, Skeleton } from "~/components/ui/card";
import { FocusIcon, GraphIcon, LayersIcon } from "~/components/ui/icons";
import type { EgoEdgeItem, EgoGraphResponse, GraphNodeView, SliceTreeNode, SliceTreeResponse } from "~/lib/types";

export default function ExplorePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [sliceSlug, setSliceSlug] = createSignal("abstraction");
  const [sliceTree, setSliceTree] = createSignal<SliceTreeResponse | null>(null);
  const [allNodes, setAllNodes] = createSignal<GraphNodeView[]>([]);
  const [ego, setEgo] = createSignal<EgoGraphResponse | null>(null);
  const [loadingEgo, setLoadingEgo] = createSignal(false);

  const loadSlice = async (slug: string) => {
    setSliceSlug(slug);
    const res = await fetch(`/api/v1/graph/slice/${encodeURIComponent(slug)}`);
    if (res.ok) setSliceTree(await res.json());
  };

  const focusNode = async (nodeKey: string) => {
    setLoadingEgo(true);
    setSearchParams({ focus: nodeKey });
    try {
      const res = await fetch(`/api/v1/graph/ego/${encodeURIComponent(nodeKey)}`);
      if (res.ok) setEgo(await res.json());
    } finally {
      setLoadingEgo(false);
    }
  };

  onSettled(() => {
    void (async () => {
      await loadSlice("abstraction");
      const nr = await fetch("/api/v1/graph/nodes");
      if (nr.ok) {
        const nd = await nr.json();
        setAllNodes(nd.nodes || []);
      }
      const initialFocus = typeof searchParams.focus === "string" ? searchParams.focus : "impl:winsxs";
      await focusNode(initialFocus);
    })();
  });

  const renderTree = (nodes: SliceTreeNode[], depth = 0) => (
    <ul class={depth === 0 ? "space-y-2" : "mt-1.5 ml-4 border-l border-[var(--border-subtle)] pl-3 space-y-1.5"}>
      <For each={nodes}>
        {(item) => {
          const isFocused = () => ego()?.focus?.node_key === item.node.node_key;
          return (
            <li>
              <button
                type="button"
                onClick={() => void focusNode(item.node.node_key)}
                class={`flex w-full min-w-0 items-center justify-between gap-2 rounded-[var(--radius-control)] px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer ${
                  isFocused()
                    ? "bg-[var(--accent-primary-soft)] text-[var(--accent-primary)] font-semibold"
                    : "hover:bg-[var(--surface-muted)] text-[var(--ink-primary)]"
                }`}
              >
                <span class="truncate min-w-0 flex-1">{item.node.display_name}</span>
                <span class="flex items-center gap-1 shrink-0">
                  <Show when={item.node.entry_point_tier === 1}>
                    <Badge variant="default" class="px-1.5 py-0 text-[0.62rem]">
                      Tier 1
                    </Badge>
                  </Show>
                  <Show when={item.edge_type_from_parent}>
                    <span class="font-mono text-[0.62rem] text-[var(--ink-muted)]">{item.edge_type_from_parent}</span>
                  </Show>
                </span>
              </button>
              <Show when={item.children.length > 0}>{renderTree(item.children, depth + 1)}</Show>
            </li>
          );
        }}
      </For>
    </ul>
  );

  return (
    <div class="mswiki-container py-8 space-y-6">
      <Title>Graph &amp; Slice Explorer — MSWiki</Title>
      <Meta
        name="description"
        content="Explore MSWiki's Connectome-style entity graph through Abstraction, Implementation, Cloud & Interop, Dependency Lens, and Unofficial Source slices."
      />

      <div class="space-y-2 border-b border-[var(--border-subtle)] pb-5">
        <div class="eyebrow inline-flex items-center gap-1.5">
          <GraphIcon class="h-3.5 w-3.5 text-[var(--accent-primary)]" />
          Connectome-Style Knowledge Graph
        </div>
        <h1 class="text-3xl font-bold tracking-tight">Hierarchy Slices &amp; Ego-Graph Vantage</h1>
        <p class="max-w-3xl text-sm text-[var(--ink-secondary)]">
          Click any entity in the active tree slice to make it the <strong>center of the universe</strong>. On the right,
          every typed edge — including non-root contextual edges — radiates outward from your chosen focus node.
        </p>
        <div class="pt-2 w-full overflow-x-auto">
          <HaloSegmented
            class="w-full min-w-[34rem]"
            ariaLabel="Graph slice projection"
            value={sliceSlug()}
            onValueChange={(v) => void loadSlice(v)}
            items={[
              { value: "abstraction", label: "Abstraction" },
              { value: "implementation", label: "Implementation" },
              { value: "cloud_interop", label: "Cloud & Interop" },
              { value: "dependency", label: "Dependency Lens" },
              { value: "sources", label: "Sources" },
            ]}
          />
        </div>
      </div>

      <div class="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start w-full">
        {/* Slice Tree */}
        <Card class="min-w-0 w-full overflow-hidden lg:col-span-5 p-5 space-y-4">
          <div class="flex items-center justify-between gap-2">
            <div class="eyebrow inline-flex items-center gap-1.5">
              <LayersIcon class="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              {sliceTree()?.slice.name || "Loading slice…"}
            </div>
            <Show when={sliceTree()}>
              {(s) => (
                <Badge variant="outline">
                  {s().hiddenContextualEdgeCount} contextual hidden
                </Badge>
              )}
            </Show>
          </div>
          <Show when={sliceTree()} fallback={<Skeleton class="h-64 w-full" />}>
            {(s) => (
              <div class="space-y-3">
                <p class="text-xs text-[var(--ink-secondary)]">{s().slice.description}</p>
                {renderTree(s().roots)}
              </div>
            )}
          </Show>
        </Card>

        {/* Focused Ego-Graph */}
        <Card class="min-w-0 w-full overflow-hidden lg:col-span-7 p-5 space-y-5">
          <Show when={loadingEgo() && !ego()}>
            <Skeleton class="h-64 w-full" />
          </Show>
          <Show when={ego()}>
            {(e) => (
              <>
                <div class="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
                  <div class="space-y-1.5">
                    <div class="flex flex-wrap items-center gap-2">
                      <HaloBadge>
                        <FocusIcon class="h-3 w-3 mr-1" /> Focused Node
                      </HaloBadge>
                      <Badge variant="default">{e().focus.entity_kind}</Badge>
                      <code class="text-xs text-[var(--ink-muted)]">{e().focus.node_key}</code>
                    </div>
                    <h2 class="text-2xl font-bold tracking-tight">{e().focus.display_name}</h2>
                    <p class="text-sm text-[var(--ink-secondary)]">{e().focus.summary}</p>
                  </div>
                  <Show when={e().focus.page_slug}>
                    <a href={`/wiki/${encodeURIComponent(e().focus.page_slug!)}`} class="no-underline">
                      <Button size="sm">Open Article</Button>
                    </a>
                  </Show>
                </div>

                <div class="grid gap-4 sm:grid-cols-2">
                  <div class="space-y-2.5">
                    <div class="eyebrow">Outbound Edges ({e().outbound.length})</div>
                    <For
                      each={e().outbound}
                      fallback={<p class="text-xs text-[var(--ink-muted)]">No outbound edges from this node.</p>}
                    >
                      {(edge: EgoEdgeItem) => (
                        <button
                          type="button"
                          onClick={() => void focusNode(edge.neighbor.node_key)}
                          class="w-full text-left rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-muted)]/50 p-3 hover:border-[var(--accent-primary)] transition-colors cursor-pointer"
                        >
                          <div class="flex items-center justify-between gap-2">
                            <span class="font-mono text-[0.7rem] text-[var(--accent-primary)]">→ {edge.edge_type}</span>
                            <Show when={!edge.root_eligible}>
                              <Badge variant="undocumented" class="px-1.5 py-0 text-[0.62rem]">
                                contextual
                              </Badge>
                            </Show>
                          </div>
                          <div class="mt-1 text-sm font-medium text-[var(--ink-primary)]">{edge.neighbor.display_name}</div>
                          <Show when={edge.label}>
                            <div class="text-[0.72rem] text-[var(--ink-muted)]">{edge.label}</div>
                          </Show>
                        </button>
                      )}
                    </For>
                  </div>

                  <div class="space-y-2.5">
                    <div class="eyebrow">Inbound Edges ({e().inbound.length})</div>
                    <For
                      each={e().inbound}
                      fallback={<p class="text-xs text-[var(--ink-muted)]">No inbound edges pointing to this node.</p>}
                    >
                      {(edge: EgoEdgeItem) => (
                        <button
                          type="button"
                          onClick={() => void focusNode(edge.neighbor.node_key)}
                          class="w-full text-left rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-muted)]/50 p-3 hover:border-[var(--accent-verified)] transition-colors cursor-pointer"
                        >
                          <div class="flex items-center justify-between gap-2">
                            <span class="font-mono text-[0.7rem] text-[var(--accent-verified)]">← {edge.edge_type}</span>
                            <Show when={!edge.root_eligible}>
                              <Badge variant="undocumented" class="px-1.5 py-0 text-[0.62rem]">
                                contextual
                              </Badge>
                            </Show>
                          </div>
                          <div class="mt-1 text-sm font-medium text-[var(--ink-primary)]">{edge.neighbor.display_name}</div>
                          <Show when={edge.label}>
                            <div class="text-[0.72rem] text-[var(--ink-muted)]">{edge.label}</div>
                          </Show>
                        </button>
                      )}
                    </For>
                  </div>
                </div>
              </>
            )}
          </Show>
        </Card>
      </div>

      {/* Entry-Point Tier Reference Strip */}
      <Card class="p-5 space-y-3">
        <div class="eyebrow">All Entry-Point Tier-1 Anchors vs Non-Root Entities ({allNodes().length})</div>
        <div class="flex flex-wrap gap-2">
          <For each={allNodes().filter((n) => n.entry_point_tier === 1)}>
            {(n) => (
              <button
                type="button"
                onClick={() => void focusNode(n.node_key)}
                class="rounded-[var(--radius-pill)] border border-[var(--accent-primary)]/40 bg-[var(--accent-primary-soft)] px-3 py-1 text-xs font-medium text-[var(--accent-primary)] cursor-pointer hover:opacity-85"
              >
                {n.display_name} ({n.entity_kind})
              </button>
            )}
          </For>
        </div>
      </Card>
    </div>
  );
}
