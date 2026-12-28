import { Meta, Script, Title } from "@solidjs/meta";
import { useNavigate } from "@solidjs/router";
import { createMemo, createSignal, For, onSettled, Show } from "solid-js";
import { loadOverviewServer } from "~/server/loaders";
import {
  BorderBeamCard,
  CodeBlock,
  DirectionAwareTabs,
  HaloBadge,
  NeumorphEyebrow,
  RollingNumber,
  TextureCard,
  TextureCardContent,
  TextureCardHeader,
  TextureCardTitle,
} from "@hci-nerdz/cult-ui-solid";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card, Skeleton } from "~/components/ui/card";
import {
  ArrowRightIcon,
  FocusIcon,
  GlobeIcon,
  LayersIcon,
  SearchIcon,
  ShieldCheckIcon,
} from "~/components/ui/icons";
import { badgeVariantForTier, type SliceTreeNode, type SliceTreeResponse } from "~/lib/types";

function TreeList(props: { nodes: SliceTreeNode[]; depth?: number }) {
  const depth = () => props.depth ?? 0;
  return (
    <ul class={depth() === 0 ? "space-y-2" : "mt-1.5 ml-4 border-l border-[var(--border-subtle)] pl-3 space-y-1.5"}>
      <For each={props.nodes}>
        {(item) => (
          <li>
            <div class="flex flex-wrap items-center gap-2">
              <a
                href={item.node.page_slug ? `/wiki/${encodeURIComponent(item.node.page_slug)}` : `/explore?focus=${encodeURIComponent(item.node.node_key)}`}
                class="text-sm font-medium text-[var(--ink-primary)] hover:text-[var(--accent-primary)] no-underline hover:underline"
              >
                {item.node.display_name}
              </a>
              <Show when={item.node.entry_point_tier === 1}>
                <Badge variant="default">Tier 1</Badge>
              </Show>
              <Show when={item.edge_type_from_parent}>
                <span class="font-mono text-[0.68rem] text-[var(--ink-muted)]">{item.edge_type_from_parent}</span>
              </Show>
              <span class="font-mono text-[0.66rem] text-[var(--ink-muted)]">{item.node.entity_kind}</span>
            </div>
            <Show when={item.children.length > 0}>
              <TreeList nodes={item.children} depth={depth() + 1} />
            </Show>
          </li>
        )}
      </For>
    </ul>
  );
}

export default function Home() {
  const navigate = useNavigate();
  const ssrOverview = createMemo(() => loadOverviewServer());
  const [query, setQuery] = createSignal("");
  const [overview, setOverview] = createSignal<any>(null);
  const [sliceData, setSliceData] = createSignal<Record<string, SliceTreeResponse>>({});
  const [activeSliceIdx, setActiveSliceIdx] = createSignal(0);

  const effectiveOverview = () => overview() ?? ssrOverview();
  const effectiveSlice = (slug: string): SliceTreeResponse | undefined => {
    const local = sliceData()[slug];
    if (local) return local;
    if (slug === "abstraction") return ssrOverview()?.initialSlice ?? undefined;
    return undefined;
  };

  const sliceSlugs = ["abstraction", "implementation", "cloud_interop", "sources"];

  const loadSlice = async (slug: string) => {
    if (sliceData()[slug]) return;
    const res = await fetch(`/api/v1/graph/slice/${encodeURIComponent(slug)}`);
    if (res.ok) {
      const data = await res.json();
      setSliceData((prev) => ({ ...prev, [slug]: data }));
    }
  };

  onSettled(() => {
    void Promise.all(sliceSlugs.map(loadSlice));
  });

  const handleSearch = async (e: Event) => {
    e.preventDefault();
    const q = query().trim();
    if (!q) return;
    const res = await fetch(`/api/v1/search?q=${encodeURIComponent(q)}`);
    if (res.ok) {
      const data = await res.json();
      if (data.results?.length > 0) {
        navigate(`/wiki/${encodeURIComponent(data.results[0].slug)}`);
        return;
      }
    }
    navigate(`/explore`);
  };

  const renderSlicePane = (slug: string) => {
    const data = () => effectiveSlice(slug);
    return (
      <Show
        when={data()}
        fallback={
          <div class="space-y-3 py-4">
            <Skeleton class="h-5 w-60" />
            <Skeleton class="h-4 w-full max-w-md" />
            <Skeleton class="h-4 w-full max-w-sm" />
          </div>
        }
      >
        {(d) => (
          <div class="space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
              <p class="text-sm text-[var(--ink-secondary)]">{d().slice.description}</p>
              <div class="flex items-center gap-2 text-xs font-mono text-[var(--ink-muted)]">
                <span>{d().totalNodesInSlice} visible</span>
                <span>&middot;</span>
                <span>{d().hiddenContextualEdgeCount} contextual edges hidden</span>
              </div>
            </div>
            <TreeList nodes={d().roots} />
          </div>
        )}
      </Show>
    );
  };

  return (
    <div>
      <Title>MSWiki — Unofficial Microsoft Ecosystem Knowledge Graph</Title>
      <Meta
        name="description"
        content="An ArchWiki-rigor, graph-backed unofficial wiki covering Windows OS internals, Registry schemas, ADMX, ViVe flags, Entra ID, Intune, Android Phone Link, and reverse-engineering sources."
      />
      <Script type="application/ld+json">
        {JSON.stringify({
          "@context": "https://schema.org",
          "@type": "WebSite",
          name: "MSWiki",
          description: "Unofficial Microsoft ecosystem knowledge graph wiki.",
        })}
      </Script>

      {/* Hero Band */}
      <section class="mswiki-hero-wash border-b border-[var(--border-subtle)] py-14 sm:py-20">
        <div class="mswiki-container">
          <div class="grid gap-10 lg:grid-cols-12 lg:items-end">
            <div class="lg:col-span-8 space-y-5">
              <div class="flex flex-wrap items-center gap-2.5">
                <NeumorphEyebrow intent="secondary">UNOFFICIAL MICROSOFT ECOSYSTEM COMPENDIUM</NeumorphEyebrow>
                <HaloBadge>SolidJS 2.0 Graph Wiki</HaloBadge>
              </div>
              <h1 class="text-3xl font-bold tracking-tight sm:text-5xl text-[var(--ink-primary)] leading-[1.08]">
                Every Windows subsystem, cloud policy, and undocumented hook — one graph, many slices.
              </h1>
              <p class="max-w-2xl text-base leading-relaxed text-[var(--ink-secondary)] sm:text-lg">
                MSWiki replaces scattered forum threads and opaque KB pages with canonical entities, switchable{" "}
                <strong>Abstraction vs. Implementation</strong> tree views, node-centric ego-graph navigation, and{" "}
                <strong>build-scoped</strong> claim provenance.
              </p>

              <form
                onSubmit={handleSearch}
                class="flex flex-col gap-2.5 sm:flex-row sm:max-w-xl"
                {...({ toolname: "search_mswiki_home", tooldescription: "Search MSWiki articles by Windows subsystem, registry key, policy, or cloud service" } as Record<string, string>)}
              >
                <div class="relative flex-1">
                  <SearchIcon class="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]" />
                  <input
                    type="search"
                    value={query()}
                    onInput={(e) => setQuery(e.currentTarget.value)}
                    placeholder="Try WinSxS, ViVe, Entra ID, ADMX, Phone Link…"
                    class="h-11 w-full rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--surface-elevated)] pl-9 pr-3 text-sm text-[var(--ink-primary)] shadow-soft-sm placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/25"
                  />
                </div>
                <Button type="submit" size="lg">
                  Search <ArrowRightIcon class="h-4 w-4" />
                </Button>
              </form>
            </div>

            <div class="lg:col-span-4">
              <div class="grid grid-cols-2 gap-3">
                <Card class="p-4">
                  <div class="eyebrow">Entities</div>
                  <div class="mt-1 text-2xl font-bold text-[var(--ink-primary)]">
                    <RollingNumber value={effectiveOverview()?.stats?.nodes ?? 28} />
                  </div>
                </Card>
                <Card class="p-4">
                  <div class="eyebrow">Typed Edges</div>
                  <div class="mt-1 text-2xl font-bold text-[var(--accent-primary)]">
                    <RollingNumber value={effectiveOverview()?.stats?.edges ?? 39} />
                  </div>
                </Card>
                <Card class="p-4">
                  <div class="eyebrow">Build Claims</div>
                  <div class="mt-1 text-2xl font-bold text-[var(--accent-verified)]">
                    <RollingNumber value={effectiveOverview()?.stats?.claims ?? 4} />
                  </div>
                </Card>
                <Card class="p-4">
                  <div class="eyebrow">Federated Peers</div>
                  <div class="mt-1 text-2xl font-bold text-[var(--accent-advisory)]">
                    <RollingNumber value={effectiveOverview()?.stats?.peers ?? 0} />
                  </div>
                </Card>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Multi-Slice Tree Preview */}
      <section class="mswiki-container py-14">
        <div class="flex flex-wrap items-end justify-between gap-4 mb-6">
          <div class="space-y-1.5">
            <div class="eyebrow inline-flex items-center gap-1.5">
              <LayersIcon class="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              Projection Rules &amp; Scope Tiers
            </div>
            <h2 class="text-2xl font-bold tracking-tight">Same dataset, different tree slices</h2>
            <p class="max-w-2xl text-sm text-[var(--ink-secondary)]">
              Only Entry-Point <strong>Tier 1</strong> anchors appear at the root. Contextual edges like{" "}
              <code>depends_on</code> and <code>conflicts_with</code> stay out of global trees until you focus a node or
              switch to the Dependency Lens.
            </p>
          </div>
          <a href="/explore" class="no-underline">
            <Button variant="outline" size="sm">
              <FocusIcon class="h-3.5 w-3.5" /> Open Graph Explorer
            </Button>
          </a>
        </div>

        <Card class="p-5 sm:p-6">
          <DirectionAwareTabs
            value={activeSliceIdx()}
            onChange={(id) => {
              setActiveSliceIdx(id);
              void loadSlice(sliceSlugs[id]);
            }}
            tabs={[
              { id: 0, label: "Abstraction Slice", content: renderSlicePane("abstraction") },
              { id: 1, label: "Implementation Slice", content: renderSlicePane("implementation") },
              { id: 2, label: "Cloud & Interop", content: renderSlicePane("cloud_interop") },
              { id: 3, label: "Unofficial Sources", content: renderSlicePane("sources") },
            ]}
          />
        </Card>
      </section>

      {/* Asymmetric Ledger: Featured Articles + Build-Scoped Provenance */}
      <section class="mswiki-container py-6">
        <div class="grid gap-8 lg:grid-cols-12">
          <div class="lg:col-span-7 space-y-4">
            <div class="eyebrow">Featured Compendium Entries</div>
            <div class="grid gap-4 sm:grid-cols-2">
              <For each={effectiveOverview()?.featured ?? []}>
                {(item: any) => (
                  <a href={`/wiki/${encodeURIComponent(item.slug)}`} class="no-underline block group">
                    <TextureCard class="h-full transition-transform duration-150 group-hover:-translate-y-0.5">
                      <TextureCardHeader>
                        <div class="flex flex-wrap gap-1 mb-1.5">
                          <For each={(item.categories || []).slice(0, 2)}>
                            {(cat: string) => <Badge variant="outline">{cat}</Badge>}
                          </For>
                        </div>
                        <TextureCardTitle class="group-hover:text-[var(--accent-primary)] transition-colors">
                          {item.title}
                        </TextureCardTitle>
                      </TextureCardHeader>
                      <TextureCardContent class="pt-0">
                        <p class="text-xs leading-relaxed text-[var(--ink-secondary)]">{item.summary}</p>
                      </TextureCardContent>
                    </TextureCard>
                  </a>
                )}
              </For>
            </div>
          </div>

          <div class="lg:col-span-5 space-y-4">
            <div class="eyebrow inline-flex items-center gap-1.5">
              <ShieldCheckIcon class="h-3.5 w-3.5 text-[var(--accent-verified)]" />
              Build-Scoped Provenance Feed
            </div>
            <div class="space-y-3">
              <For each={effectiveOverview()?.recentClaims ?? []}>
                {(claim: any) => (
                  <Card class="p-4 space-y-2.5">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <Badge variant={badgeVariantForTier(claim.verification_status)}>
                        {claim.verification_status}
                      </Badge>
                      <span class="font-mono text-[0.7rem] text-[var(--ink-muted)]">{claim.scope_label || claim.scope_key}</span>
                    </div>
                    <p class="text-xs leading-relaxed text-[var(--ink-primary)]">{claim.claim_summary}</p>
                    <Show when={claim.reproducible_snippet}>
                      <CodeBlock
                        code={[{ label: "Check", code: claim.reproducible_snippet, language: "powershell" }]}
                      />
                    </Show>
                    <div class="flex items-center justify-between text-[0.72rem] text-[var(--ink-muted)]">
                      <span>
                        by <strong class="text-[var(--ink-secondary)]">{claim.author_name}</strong> ({claim.author_tier})
                      </span>
                      <Show when={claim.page_slug}>
                        <a href={`/wiki/${encodeURIComponent(claim.page_slug)}`} class="text-[var(--accent-primary)] hover:underline">
                          View entry
                        </a>
                      </Show>
                    </div>
                  </Card>
                )}
              </For>
            </div>
          </div>
        </div>
      </section>

      {/* Federation + Helium Batch Highlight */}
      <section class="mswiki-container py-12">
        <div class="grid gap-6 lg:grid-cols-12">
          <div class="lg:col-span-7">
            <BorderBeamCard class="p-6 h-full bg-[var(--surface-elevated)] border border-[var(--border-subtle)] rounded-[var(--radius-panel)]">
              <div class="space-y-3">
                <div class="eyebrow inline-flex items-center gap-1.5">
                  <GlobeIcon class="h-3.5 w-3.5 text-[var(--accent-verified)]" />
                  Wiki Federation Protocol v1
                </div>
                <h2 class="text-xl font-bold tracking-tight">Mutual-approval cross-linking across independent wikis</h2>
                <p class="text-sm leading-relaxed text-[var(--ink-secondary)]">
                  Connect MSWiki with <code>antora-supplemental/antora-wiki</code> or any compatible peer. Handshakes
                  require admin sign-in approval and ship with a <strong>Zero-DNS admin notification inbox</strong> plus
                  optional webhook, relay, or SMTP-587 alerts.
                </p>
                <div class="flex flex-wrap gap-2 pt-1">
                  <a href="/federation" class="no-underline">
                    <Button variant="verified" size="sm">
                      Manage Federation Peers
                    </Button>
                  </a>
                  <a href="/.well-known/wiki-federation.json" target="_blank" class="no-underline">
                    <Button variant="outline" size="sm">
                      Inspect Descriptor JSON
                    </Button>
                  </a>
                </div>
              </div>
            </BorderBeamCard>
          </div>
          <div class="lg:col-span-5">
            <Card class="p-6 h-full flex flex-col justify-between gap-4">
              <div class="space-y-2">
                <div class="eyebrow">Deterministic Tree Seeding</div>
                <h2 class="text-xl font-bold tracking-tight">Sitemaps &amp; local dumps before LLMs</h2>
                <p class="text-sm text-[var(--ink-secondary)]">
                  Seed the taxonomy deterministically from ADMX XMLs, Registry keys, services, and sitemaps — then run
                  <strong> Gemini Helium Batch API</strong> at 50% off with local grounding.
                </p>
              </div>
              <a href="/pipeline" class="no-underline">
                <Button variant="secondary" size="sm">
                  Open Pipeline &amp; Cost Estimator <ArrowRightIcon class="h-3.5 w-3.5" />
                </Button>
              </a>
            </Card>
          </div>
        </div>
      </section>
    </div>
  );
}
