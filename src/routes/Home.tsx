import { Meta, Script, Title } from "@solidjs/meta";
import { useNavigate } from "@solidjs/router";
import { createMemo, createSignal, For, onSettled, Show } from "solid-js";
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
import { ArrowRightIcon, FeaturedStarIcon, FocusIcon, GlobeIcon, SearchIcon } from "~/components/ui/icons";

function TopicMapBackdrop() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 960 280"
      preserveAspectRatio="xMidYMid slice"
      class="mswiki-topic-map-bg pointer-events-none absolute inset-0 h-full w-full"
    >
      <g stroke="var(--accent-primary)" stroke-width="1.5" fill="none" stroke-linecap="round">
        <path d="M90 64 Q 210 18, 320 76 T 560 66 T 820 90" />
        <path d="M160 154 Q 280 96, 410 142 T 680 128 T 890 164" />
        <path d="M90 64 L 160 154 L 250 220" />
        <path d="M320 76 L 410 142 L 500 228" />
        <path d="M560 66 L 680 128 L 760 212" />
        <path d="M320 76 L 470 36 L 560 66" />
        <path d="M680 128 L 820 90" />
      </g>
      <g fill="var(--accent-primary)">
        <circle cx="90" cy="64" r="6" />
        <circle cx="320" cy="76" r="8" />
        <circle cx="470" cy="36" r="5" />
        <circle cx="560" cy="66" r="7" />
        <circle cx="820" cy="90" r="6" />
        <circle cx="160" cy="154" r="5.5" />
        <circle cx="410" cy="142" r="9" />
        <circle cx="680" cy="128" r="6.5" />
        <circle cx="890" cy="164" r="5" />
        <circle cx="250" cy="220" r="4.5" />
        <circle cx="500" cy="228" r="5" />
        <circle cx="760" cy="212" r="4.5" />
      </g>
    </svg>
  );
}

const UTC_MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function formatFeaturedDate(isoDate?: string | null): string {
  if (!isoDate) return "";
  const m = String(isoDate).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) {
    const month = Number(m[2]) - 1;
    const day = Number(m[3]);
    if (month >= 0 && month < 12 && day >= 1 && day <= 31) {
      return `${UTC_MONTHS[month]} ${day}, ${m[1]}`;
    }
  }
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return "";
  return `${UTC_MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

export default function Home() {
  const navigate = useNavigate();
  const ssrOverview = createMemo(() => loadOverviewServer());
  const [query, setQuery] = createSignal("");
  const [overview, setOverview] = createSignal<any>(null);
  const [aotdWiped, setAotdWiped] = createSignal(false);

  const effectiveOverview = () => overview() ?? ssrOverview();
  const featuredList = () => (effectiveOverview()?.featured ?? []) as any[];
  const articleOfTheDay = () => effectiveOverview()?.articleOfTheDay ?? featuredList()[0] ?? null;
  const otherEntries = () => {
    const aotdSlug = articleOfTheDay()?.slug;
    return featuredList()
      .filter((item) => item.slug !== aotdSlug)
      .slice(0, 4);
  };
  const topicChips = () => featuredList().slice(0, 5);
  const loaded = () => Boolean(effectiveOverview());

  const scheduleReveal = () => {
    if (typeof window === "undefined") {
      setAotdWiped(true);
      return;
    }
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    if (reduced) {
      setAotdWiped(true);
      return;
    }
    window.setTimeout(() => setAotdWiped(true), 650);
  };

  onSettled(() => {
    if (effectiveOverview()?.articleOfTheDay) {
      scheduleReveal();
      return;
    }
    void (async () => {
      try {
        const res = await fetch("/api/v1/overview");
        if (res.ok) setOverview(await res.json());
      } finally {
        scheduleReveal();
      }
    })();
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
              <p class="max-w-2xl text-base leading-relaxed text-[var(--ink-secondary)] sm:text-lg">
                Deep technical notes on Windows OS internals, WinSxS servicing, Registry schemas, Group Policy ADMX templates, ViVe feature flags, Entra ID, Intune, Phone Link, and community reverse-engineering — an unofficial, graph-powered wiki.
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
                  How it works <ArrowRightIcon class="h-3 w-3" />
                </a>
              </div>
            </div>

            <div class="lg:col-span-4">
              <div class="grid grid-cols-2 gap-3">
                <Card class="p-4">
                  <div class="eyebrow">Topics</div>
                  <div class="mt-1 flex h-8 items-center text-2xl font-bold leading-none text-[var(--ink-primary)]">
                    <Show when={loaded()} fallback={<Skeleton class="h-7 w-12" />}>
                      <RollingNumber value={effectiveOverview()?.stats?.nodes ?? 0} />
                    </Show>
                  </div>
                </Card>
                <Card class="p-4">
                  <div class="eyebrow">Connections</div>
                  <div class="mt-1 flex h-8 items-center text-2xl font-bold leading-none text-[var(--accent-primary)]">
                    <Show when={loaded()} fallback={<Skeleton class="h-7 w-12" />}>
                      <RollingNumber value={effectiveOverview()?.stats?.edges ?? 0} />
                    </Show>
                  </div>
                </Card>
                <Card class="p-4">
                  <div class="eyebrow">Build Notes</div>
                  <div class="mt-1 flex h-8 items-center text-2xl font-bold leading-none text-[var(--accent-verified)]">
                    <Show when={loaded()} fallback={<Skeleton class="h-7 w-10" />}>
                      <RollingNumber value={effectiveOverview()?.stats?.claims ?? 0} />
                    </Show>
                  </div>
                </Card>
                <Card class="p-4">
                  <div class="eyebrow">Connected Wikis</div>
                  <div class="mt-1 flex h-8 items-center text-2xl font-bold leading-none text-[var(--accent-advisory)]">
                    <Show when={loaded()} fallback={<Skeleton class="h-7 w-10" />}>
                      <RollingNumber value={effectiveOverview()?.stats?.peers ?? 0} />
                    </Show>
                  </div>
                </Card>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section class="mswiki-container py-10 space-y-10">
        {/* Article of the Day — centered, distinct 3-zone card with sharp real-article preview */}
        <div class="mx-auto w-full max-w-3xl">
          <Card class="overflow-hidden border-[var(--border-strong)] shadow-[var(--shadow-card)]">
            {/* Top card chrome bar: eyebrow + icon (date lives in bottom-left footer; category tag lives inside article area) */}
            <div class="flex min-h-[46px] flex-wrap items-center gap-2 border-b border-[var(--border-subtle)] bg-[var(--surface-muted)]/65 px-5 py-2.5">
              <div class="eyebrow inline-flex items-center gap-1.5">
                <FeaturedStarIcon class="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                Article of the Day
              </div>
            </div>

            {/* Sharp-edged rectangular article preview borrowing exact real article styling + top-to-bottom fade */}
            <div class="relative h-[17.5rem] sm:h-[19rem] rounded-none overflow-hidden bg-[var(--surface-primary)]">
              <Show when={articleOfTheDay()}>
                {(item) => (
                  <div class="mswiki-aotd-snippet-fade pointer-events-none select-none h-full px-6 py-5 sm:px-8 sm:py-6">
                    <div class="space-y-2.5 border-b border-[var(--border-subtle)] pb-4">
                      <Show when={item().entity_kind || (item().categories || [])[0]}>
                        {(label) => <Badge variant="default">{label().replace(/_/g, " ")}</Badge>}
                      </Show>
                      <h2 class="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--ink-primary)]">
                        {item().title}
                      </h2>
                      <Show when={item().summary}>
                        <p class="text-sm leading-relaxed text-[var(--ink-secondary)]">
                          {item().summary}
                        </p>
                      </Show>
                    </div>
                    <div class="wiki-prose mt-4" innerHTML={item().rendered_html || ""} />
                  </div>
                )}
              </Show>

              {/* Delayed wipe-away reveal curtain with cutesy teaser inside sharp preview rect */}
              <div
                aria-hidden={aotdWiped() ? "true" : "false"}
                class={`mswiki-aotd-curtain rounded-none absolute inset-0 z-10 flex flex-col justify-center gap-3 bg-[var(--surface-primary)] px-6 py-5 sm:px-8 ${
                  aotdWiped() ? "mswiki-aotd-curtain-wiped" : ""
                }`}
              >
                <p
                  class="text-xl sm:text-2xl font-semibold tracking-tight text-[var(--ink-secondary)]"
                  style={{ "font-family": "var(--font-display)" }}
                >
                  Oh, what will it be today?
                </p>
                <div class="space-y-2.5 max-w-xl">
                  <Skeleton class="h-3.5 w-11/12" />
                  <Skeleton class="h-3.5 w-4/5" />
                  <Skeleton class="h-3.5 w-3/4" />
                </div>
              </div>
            </div>

            {/* Bottom card footer bar: Featured date + Read article button */}
            <div class="flex min-h-[58px] flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] bg-[var(--surface-muted)]/55 px-5 py-3">
              <Show
                when={formatFeaturedDate(articleOfTheDay()?.featured_date)}
                fallback={<Skeleton class="h-4 w-32" />}
              >
                {(label) => <span class="text-xs text-[var(--ink-muted)]">{label()}</span>}
              </Show>
              <Show
                when={articleOfTheDay()}
                fallback={<Skeleton class="h-8 w-[124px]" />}
              >
                {(item) => (
                  <a href={`/wiki/${encodeURIComponent(item().slug)}`} class="no-underline">
                    <Button size="sm">
                      Read article <ArrowRightIcon class="h-4 w-4" />
                    </Button>
                  </a>
                )}
              </Show>
            </div>
          </Card>
        </div>

        {/* Other Entries */}
        <div class="space-y-3">
          <div class="eyebrow">Other Entries</div>
          <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Show
              when={loaded()}
              fallback={
                <For each={[0, 1, 2, 3]}>
                  {() => (
                    <TextureCard class="h-full min-h-[9.75rem]">
                      <TextureCardHeader>
                        <Skeleton class="h-[22px] w-24 mb-1.5 rounded-full" />
                        <div class="min-h-[1.5rem] flex items-center">
                          <Skeleton class="h-5 w-4/5" />
                        </div>
                      </TextureCardHeader>
                      <TextureCardContent class="pt-0">
                        <div class="min-h-[2.45rem] space-y-1.5">
                          <Skeleton class="h-3.5 w-full" />
                          <Skeleton class="h-3.5 w-5/6" />
                        </div>
                      </TextureCardContent>
                    </TextureCard>
                  )}
                </For>
              }
            >
              <For each={otherEntries()}>
                {(item: any) => (
                  <a href={`/wiki/${encodeURIComponent(item.slug)}`} class="no-underline block group">
                    <TextureCard class="h-full min-h-[9.75rem] transition-transform duration-150 group-hover:-translate-y-0.5">
                      <TextureCardHeader>
                        <Show when={(item.categories || [])[0]}>
                          {(cat) => (
                            <div class="mb-1.5 h-[22px] flex items-center">
                              <Badge variant="outline">{cat()}</Badge>
                            </div>
                          )}
                        </Show>
                        <TextureCardTitle class="min-h-[1.5rem] group-hover:text-[var(--accent-primary)] transition-colors">
                          {item.title}
                        </TextureCardTitle>
                      </TextureCardHeader>
                      <TextureCardContent class="pt-0">
                        <p class="min-h-[2.45rem] line-clamp-2 text-xs leading-relaxed text-[var(--ink-secondary)]">{item.summary}</p>
                      </TextureCardContent>
                    </TextureCard>
                  </a>
                )}
              </For>
            </Show>
          </div>
        </div>

        {/* Topic Map — AFTER Other Entries, with 20% -> 0% bottom-faded connection backdrop */}
        <div class="space-y-3">
          <div class="eyebrow">Topic Map</div>
          <Card class="relative overflow-hidden p-6 sm:p-8">
            <TopicMapBackdrop />
            <div class="relative z-10 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
              <div class="space-y-3 max-w-2xl">
                <h2 class="text-xl sm:text-2xl font-bold tracking-tight text-[var(--ink-primary)]">
                  See how topics connect
                </h2>
                <p class="text-sm leading-relaxed text-[var(--ink-secondary)]">
                  Every article links directly to related Windows subsystems, policies, and cloud services. Jump around
                  visually instead of digging through nested folders.
                </p>
                <div class="flex min-h-[26px] flex-wrap gap-1.5 pt-0.5">
                  <Show
                    when={loaded()}
                    fallback={
                      <For each={[0, 1, 2, 3, 4]}>
                        {() => <Skeleton class="h-[26px] w-28 rounded-full" />}
                      </For>
                    }
                  >
                    <For each={topicChips()}>
                      {(item: any) => (
                        <a
                          href={`/wiki/${encodeURIComponent(item.slug)}`}
                          class="rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/90 px-2.5 py-0.5 text-xs font-medium text-[var(--ink-secondary)] no-underline hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] transition-colors"
                        >
                          {item.title}
                        </a>
                      )}
                    </For>
                  </Show>
                </div>
              </div>
              <div class="shrink-0">
                <a href="/explore" class="no-underline">
                  <Button variant="outline" size="sm">
                    <FocusIcon class="h-3.5 w-3.5" /> Open Article Explorer
                  </Button>
                </a>
              </div>
            </div>
          </Card>
        </div>
      </section>

      {/* Connected Wikis Discovery Banner */}
      <section class="mswiki-container pb-10">
        <QuadBeamCard innerClass="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div class="space-y-1.5 max-w-2xl">
            <div class="eyebrow inline-flex items-center gap-1.5">
              <GlobeIcon class="h-3.5 w-3.5 text-[var(--accent-verified)]" />
              Connected Wikis
            </div>
            <h2 class="text-xl font-bold tracking-tight">Explore related community wikis</h2>
            <p class="text-sm leading-relaxed text-[var(--ink-secondary)]">
              Follow links out to trusted sister wikis and technical guides without leaving the trail. Even if a page
              moves on another site, its link here keeps working.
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
