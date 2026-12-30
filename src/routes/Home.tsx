import { Meta, Script, Title } from "@solidjs/meta";
import { useNavigate } from "@solidjs/router";
import { createMemo, createSignal, For, Show } from "solid-js";
import { loadOverviewServer } from "~/server/loaders";
import {
  NeumorphEyebrow,
  RollingNumber,
  TextureCard,
  TextureCardContent,
  TextureCardHeader,
  TextureCardTitle,
} from "@hci-nerdz/cult-ui-solid";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card, QuadBeamCard, Skeleton } from "~/components/ui/card";
import { ArrowRightIcon, FocusIcon, GlobeIcon, SearchIcon } from "~/components/ui/icons";

export default function Home() {
  const navigate = useNavigate();
  const ssrOverview = createMemo(() => loadOverviewServer());
  const [query, setQuery] = createSignal("");

  const effectiveOverview = () => ssrOverview();
  const featuredList = () => (effectiveOverview()?.featured ?? []) as any[];
  const leadEntry = () => featuredList()[0] ?? null;
  const otherEntries = () => featuredList().slice(1, 5);
  const topicChips = () => featuredList().slice(0, 4);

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

  return (
    <div>
      <Title>MSWiki — Unofficial Microsoft Ecosystem Knowledge Graph</Title>
      <Meta
        name="description"
        content="An unofficial, graph-backed wiki covering Windows OS internals, Registry schemas, ADMX, ViVe flags, Entra ID, Intune, Phone Link, and reverse-engineering sources."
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
      <section class="mswiki-hero-wash border-b border-[var(--border-subtle)] py-12 sm:py-16">
        <div class="mswiki-container">
          <div class="grid gap-10 lg:grid-cols-12 lg:items-end">
            <div class="lg:col-span-8 space-y-5">
              <div class="flex flex-wrap items-center gap-2.5">
                <NeumorphEyebrow intent="secondary">UNOFFICIAL</NeumorphEyebrow>
              </div>
              <h1 class="text-3xl font-bold tracking-tight sm:text-5xl text-[var(--ink-primary)] leading-[1.08]">
                The Microsoft ecosystem, mapped.
              </h1>
              <p class="max-w-xl text-base leading-relaxed text-[var(--ink-secondary)] sm:text-lg">
                Windows subsystems, cloud policies, and undocumented internals — an unofficial, graph-powered wiki.
              </p>

              <div class="space-y-2.5">
                <form
                  onSubmit={handleSearch}
                  class="flex max-w-xl items-stretch overflow-hidden rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--surface-elevated)] shadow-soft-sm transition-shadow focus-within:border-[var(--accent-primary)] focus-within:ring-2 focus-within:ring-[var(--accent-primary)]/25"
                  {...({ toolname: "search_mswiki_home", tooldescription: "Search MSWiki articles by Windows subsystem, registry key, policy, or cloud service" } as Record<string, string>)}
                >
                  <div class="relative flex flex-1 items-center min-w-0">
                    <SearchIcon class="pointer-events-none absolute left-3 h-4 w-4 text-[var(--ink-muted)]" />
                    <input
                      type="search"
                      value={query()}
                      onInput={(e) => setQuery(e.currentTarget.value)}
                      placeholder="Try WinSxS, ViVe, Entra ID, ADMX, Phone Link…"
                      class="h-11 w-full bg-transparent pl-9 pr-3 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none focus-visible:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    class="mswiki-hero-search-btn inline-flex h-11 shrink-0 cursor-pointer items-center justify-center border-l border-white/15 px-5 text-sm font-medium focus-visible:outline-none"
                  >
                    <span class="relative z-10 inline-flex items-center gap-1.5">
                      Search <ArrowRightIcon class="h-4 w-4" />
                    </span>
                  </button>
                </form>

                <a
                  href="/about"
                  class="inline-flex items-center gap-1 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--accent-primary)] no-underline hover:underline"
                >
                  How MSWiki works <ArrowRightIcon class="h-3 w-3" />
                </a>
              </div>
            </div>

            <div class="lg:col-span-4">
              <div class="grid grid-cols-2 gap-3">
                <Card class="p-4">
                  <div class="eyebrow">Topics</div>
                  <div class="mt-1 text-2xl font-bold text-[var(--ink-primary)]">
                    <RollingNumber value={effectiveOverview()?.stats?.nodes ?? 28} />
                  </div>
                </Card>
                <Card class="p-4">
                  <div class="eyebrow">Connections</div>
                  <div class="mt-1 text-2xl font-bold text-[var(--accent-primary)]">
                    <RollingNumber value={effectiveOverview()?.stats?.edges ?? 39} />
                  </div>
                </Card>
                <Card class="p-4">
                  <div class="eyebrow">Build Notes</div>
                  <div class="mt-1 text-2xl font-bold text-[var(--accent-verified)]">
                    <RollingNumber value={effectiveOverview()?.stats?.claims ?? 4} />
                  </div>
                </Card>
                <Card class="p-4">
                  <div class="eyebrow">Connected Wikis</div>
                  <div class="mt-1 text-2xl font-bold text-[var(--accent-advisory)]">
                    <RollingNumber value={effectiveOverview()?.stats?.peers ?? 0} />
                  </div>
                </Card>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Single Featured Entry (2-card width, 1:2.73 ratio) + Oversimplified Topic Map */}
      <section class="mswiki-container py-10 space-y-8">
        <div class="grid grid-cols-1 gap-6 lg:grid-cols-4 items-stretch">
          <div class="lg:col-span-2 flex flex-col gap-3">
            <div class="eyebrow">Featured Entry</div>
            <Show
              when={leadEntry()}
              fallback={<Skeleton class="min-h-[13.5rem] lg:aspect-[2.73/1] w-full" />}
            >
              {(item) => (
                <a
                  href={`/wiki/${encodeURIComponent(item().slug)}`}
                  class="no-underline block group flex-1"
                >
                  <Card class="h-full min-h-[13.5rem] lg:aspect-[2.73/1] flex flex-col justify-between p-6 transition-all duration-150 group-hover:-translate-y-0.5 group-hover:border-[var(--accent-primary)]/50">
                    <div class="space-y-2.5">
                      <Show when={(item().categories || [])[0]}>
                        {(cat) => <Badge variant="default">{cat()}</Badge>}
                      </Show>
                      <h2 class="text-xl sm:text-2xl font-bold tracking-tight text-[var(--ink-primary)] group-hover:text-[var(--accent-primary)] transition-colors">
                        {item().title}
                      </h2>
                      <p class="line-clamp-3 text-sm leading-relaxed text-[var(--ink-secondary)]">
                        {item().summary}
                      </p>
                    </div>
                    <div class="pt-4 inline-flex items-center gap-1.5 text-sm font-medium text-[var(--accent-primary)]">
                      Read entry <ArrowRightIcon class="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                    </div>
                  </Card>
                </a>
              )}
            </Show>
          </div>

          <div class="lg:col-span-2 flex flex-col gap-3">
            <div class="eyebrow">Topic Map</div>
            <Card class="flex-1 min-h-[13.5rem] lg:aspect-[2.73/1] flex flex-col justify-between p-6">
              <div class="space-y-2.5">
                <h2 class="text-xl font-bold tracking-tight text-[var(--ink-primary)]">
                  See how topics connect
                </h2>
                <p class="text-sm leading-relaxed text-[var(--ink-secondary)]">
                  Every article links directly to related Windows subsystems, policies, and cloud services. Open the
                  visual map to explore connections instead of digging through folders.
                </p>
                <Show when={topicChips().length > 0}>
                  <div class="flex flex-wrap gap-1.5 pt-1">
                    <For each={topicChips()}>
                      {(item: any) => (
                        <a
                          href={`/wiki/${encodeURIComponent(item.slug)}`}
                          class="rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-2.5 py-0.5 text-xs font-medium text-[var(--ink-secondary)] no-underline hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] transition-colors"
                        >
                          {item.title}
                        </a>
                      )}
                    </For>
                  </div>
                </Show>
              </div>
              <div class="pt-4">
                <a href="/explore" class="no-underline">
                  <Button variant="outline" size="sm">
                    <FocusIcon class="h-3.5 w-3.5" /> Open Topic Map
                  </Button>
                </a>
              </div>
            </Card>
          </div>
        </div>

        {/* Other Entries underneath */}
        <Show when={otherEntries().length > 0}>
          <div class="space-y-3">
            <div class="eyebrow">Other Entries</div>
            <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <For each={otherEntries()}>
                {(item: any) => (
                  <a href={`/wiki/${encodeURIComponent(item.slug)}`} class="no-underline block group">
                    <TextureCard class="h-full transition-transform duration-150 group-hover:-translate-y-0.5">
                      <TextureCardHeader>
                        <Show when={(item.categories || [])[0]}>
                          {(cat) => (
                            <div class="mb-1.5">
                              <Badge variant="outline">{cat()}</Badge>
                            </div>
                          )}
                        </Show>
                        <TextureCardTitle class="group-hover:text-[var(--accent-primary)] transition-colors">
                          {item.title}
                        </TextureCardTitle>
                      </TextureCardHeader>
                      <TextureCardContent class="pt-0">
                        <p class="line-clamp-2 text-xs leading-relaxed text-[var(--ink-secondary)]">{item.summary}</p>
                      </TextureCardContent>
                    </TextureCard>
                  </a>
                )}
              </For>
            </div>
          </div>
        </Show>
      </section>

      {/* Wiki Federation Discovery Banner */}
      <section class="mswiki-container py-6">
        <QuadBeamCard innerClass="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div class="space-y-1.5 max-w-2xl">
            <div class="eyebrow inline-flex items-center gap-1.5">
              <GlobeIcon class="h-3.5 w-3.5 text-[var(--accent-verified)]" />
              Wiki Federation Protocol
            </div>
            <h2 class="text-xl font-bold tracking-tight">Cross-link across independent wikis</h2>
            <p class="text-sm leading-relaxed text-[var(--ink-secondary)]">
              Follow related community wikis with rename-safe links that stay intact even when articles move.
            </p>
          </div>
          <div class="flex flex-wrap gap-2 shrink-0">
            <a href="/about#federation" class="no-underline">
              <Button variant="verified" size="sm">
                What is Federation?
              </Button>
            </a>
            <a href="/federation" class="no-underline">
              <Button variant="outline" size="sm">
                View Connections
              </Button>
            </a>
          </div>
        </QuadBeamCard>
      </section>
    </div>
  );
}
