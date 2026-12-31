import { Meta, Script, Title } from "@solidjs/meta";
import { useParams } from "@solidjs/router";
import { createEffect, createMemo, createSignal, For, Show } from "solid-js";
import { loadArticleServer } from "~/server/loaders";
import { CodeBlock, DirectionAwareTabs, HaloBadge } from "@hci-nerdz/cult-ui-solid";
import { useAuth } from "~/components/AppShell";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card, Skeleton } from "~/components/ui/card";
import { Input, Select, Textarea } from "~/components/ui/input";
import { EditIcon, FocusIcon, LayersIcon, ShieldCheckIcon } from "~/components/ui/icons";
import type { DocumentFormat } from "@dev-centr/graphwiki/site-config";
import { badgeVariantForTier, type EgoEdgeItem, type EgoGraphResponse, type SliceTreeResponse } from "~/lib/types";

const FORMAT_LABELS: Record<DocumentFormat, string> = {
  markdown: "Markdown",
  centrmark: "CentrMark",
  wikitext: "Wikitext",
  asciidoc: "AsciiDoc",
  plaintext: "Plain Text",
};

const RELATION_LABELS: Record<string, string> = {
  implements: "Implements",
  contains: "Includes",
  configured_by: "Configured by",
  depends_on: "Depends on",
  conflicts_with: "Conflicts with",
  supersedes: "Replaces",
  documents: "Documented in",
  observed_in: "Observed in",
  aliases: "Also known as",
};

const friendlyRelation = (raw: string) => RELATION_LABELS[raw] || raw.replace(/_/g, " ");

export default function ArticlePage() {
  const params = useParams();
  const { user, enabledFormats, openAuthModal } = useAuth();

  const currentSlug = () => params.slug || "WinSxS_and_Component_Store";
  const ssrArticle = createMemo(() => loadArticleServer(currentSlug()));
  const [loading, setLoading] = createSignal(false);
  const [data, setData] = createSignal<any>(null);
  const [error, setError] = createSignal<string | null>(null);
  const [activeSlice, setActiveSlice] = createSignal("abstraction");
  const [sliceTree, setSliceTree] = createSignal<SliceTreeResponse | null>(null);
  const [history, setHistory] = createSignal<any[]>([]);
  const [historySlug, setHistorySlug] = createSignal<string | null>(null);
  const [activeTab, setActiveTab] = createSignal(0);

  const effectiveData = () =>
    (data()?.page?.slug === currentSlug() ? data() : null) ??
    (ssrArticle()?.page?.slug === currentSlug() ? ssrArticle() : null);
  const effectiveHistory = () =>
    historySlug() === currentSlug() && history().length > 0 ? history() : (effectiveData()?.revisions ?? []);
  const effectiveSliceTree = () =>
    sliceTree() ?? (activeSlice() === "abstraction" ? (effectiveData()?.initialSlice ?? null) : null);

  // Edit form
  const [editBody, setEditBody] = createSignal("");
  const [editFormat, setEditFormat] = createSignal<DocumentFormat>("markdown");
  const [editSummary, setEditSummary] = createSignal("");
  const [saveMsg, setSaveMsg] = createSignal<string | null>(null);

  // Add claim form
  const [claimText, setClaimText] = createSignal("");
  const [claimScope, setClaimScope] = createSignal("win11-26100.2894");
  const [claimStatus, setClaimStatus] = createSignal("observed");
  const [claimSnippet, setClaimSnippet] = createSignal("");
  const [claimMsg, setClaimMsg] = createSignal<string | null>(null);

  const syncFormFromData = (d: any) => {
    setEditBody(d.page.raw_content || "");
    const fmts = enabledFormats();
    const pageFmt = (d.page.content_model || fmts[0] || "markdown") as DocumentFormat;
    setEditFormat(fmts.includes(pageFmt) ? pageFmt : (fmts[0] || "markdown"));
  };

  const loadArticle = async (slug: string) => {
    const needsSkeleton = effectiveData()?.page?.slug !== slug;
    if (needsSkeleton) setLoading(true);
    setError(null);
    setActiveTab(0);
    setSaveMsg(null);
    try {
      const res = await fetch(`/api/v1/pages/${encodeURIComponent(slug)}`);
      if (!res.ok) {
        setError(res.status === 404 ? `Article "${slug}" does not exist yet.` : "Failed to load article.");
        setData(null);
      } else {
        const d = await res.json();
        setData(d);
        syncFormFromData(d);
      }
      const hRes = await fetch(`/api/v1/pages/${encodeURIComponent(slug)}/history`);
      if (hRes.ok) {
        const hd = await hRes.json();
        setHistory(hd.revisions || []);
        setHistorySlug(slug);
      }
    } finally {
      setLoading(false);
    }
  };

  const loadSlice = async (slug: string) => {
    setActiveSlice(slug);
    const res = await fetch(`/api/v1/graph/slice/${encodeURIComponent(slug)}`);
    if (res.ok) setSliceTree(await res.json());
  };

  createEffect(
    () => params.slug || "WinSxS_and_Component_Store",
    (slug) => {
      if (typeof window === "undefined") return;
      const existing = effectiveData();
      if (existing?.page?.slug === slug) {
        setError(null);
        setActiveTab(0);
        setSaveMsg(null);
        syncFormFromData(existing);
        return;
      }
      void loadArticle(slug);
    }
  );

  createEffect(
    () => activeSlice(),
    (slug) => {
      if (typeof window === "undefined") return;
      if (slug === "abstraction" && effectiveSliceTree()) return;
      void loadSlice(slug);
    }
  );

  const saveEdit = async (e: Event) => {
    e.preventDefault();
    if (!user()) {
      openAuthModal("login");
      return;
    }
    const slug = params.slug || "WinSxS_and_Component_Store";
    const fmts = enabledFormats();
    const chosenFormat = fmts.length > 1 && fmts.includes(editFormat()) ? editFormat() : (fmts[0] || "markdown");
    const res = await fetch(`/api/v1/pages/${encodeURIComponent(slug)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: effectiveData()?.page?.title || slug.replace(/_/g, " "),
        content: editBody(),
        contentModel: chosenFormat,
        summary: editSummary() || "Web edit",
      }),
    });
    const out = await res.json();
    if (!res.ok) {
      setSaveMsg(out.error || "Failed to save.");
      return;
    }
    setSaveMsg("Saved revision!");
    setEditSummary("");
    await loadArticle(slug);
  };

  const submitClaim = async (e: Event) => {
    e.preventDefault();
    if (!user()) {
      openAuthModal("login");
      return;
    }
    const d = effectiveData();
    const res = await fetch("/api/v1/provenance/claims", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pageId: d?.page?.id,
        nodeId: d?.ego?.focus?.id,
        claimSummary: claimText(),
        scopeKey: claimScope(),
        scopeLabel: claimScope(),
        verificationStatus: claimStatus(),
        reproducibleSnippet: claimSnippet(),
      }),
    });
    if (res.ok) {
      setClaimText("");
      setClaimSnippet("");
      setClaimMsg("Claim recorded with build scope.");
      await loadArticle(params.slug || "WinSxS_and_Component_Store");
    } else {
      const err = await res.json();
      setClaimMsg(err.error || "Failed to record claim.");
    }
  };

  const ego = (): EgoGraphResponse | null => effectiveData()?.ego ?? null;
  const aliases = (): string[] => (ego()?.focus?.metadata?.aliases as string[]) ?? [];

  return (
    <div class="mswiki-container py-8">
      <Show when={effectiveData()?.page}>
        {(p) => (
          <>
            <Title>{p().title} — MSWiki</Title>
            <Meta name="description" content={p().summary || `${p().title} on MSWiki`} />
            <Script type="application/ld+json">
              {JSON.stringify({
                "@context": "https://schema.org",
                "@graph": [
                  {
                    "@type": "TechArticle",
                    headline: p().title,
                    description: p().summary || `${p().title} on MSWiki`,
                    dateModified: p().updated_at || undefined,
                  },
                  {
                    "@type": "BreadcrumbList",
                    itemListElement: [
                      { "@type": "ListItem", position: 1, name: "MSWiki", item: "/" },
                      { "@type": "ListItem", position: 2, name: p().title, item: `/wiki/${encodeURIComponent(p().slug)}` },
                    ],
                  },
                ],
              })}
            </Script>
          </>
        )}
      </Show>

      <Show when={!loading() && error()}>
        <Card class="p-8 text-center space-y-4">
          <h1 class="text-2xl font-bold">{error()}</h1>
          <p class="text-sm text-[var(--ink-secondary)]">Want to author this entry?</p>
          <Show when={user()} fallback={<Button onClick={() => openAuthModal("login")}>Sign in to create</Button>}>
            <Button
              onClick={() => {
                setData({
                  page: { title: (params.slug || "New_Page").replace(/_/g, " "), raw_content: `## Overview\n\n`, rendered_html: "", categories: [], toc: [] },
                  ego: null,
                  claims: [],
                });
                setEditBody("## Overview\n\n");
                setError(null);
                setActiveTab(1);
              }}
            >
              <EditIcon /> Create page
            </Button>
          </Show>
        </Card>
      </Show>

      <Show when={!error()}>
        {(() => {
          const p = () => effectiveData()?.page;
          const isReady = () => Boolean(p()) && !loading();
          return (
          <div class="grid gap-7 lg:grid-cols-12 items-start">
            {/* LEFT RAIL: View Switcher + Tree + TOC (always mounted) */}
            <aside class="lg:col-span-3 space-y-5 lg:sticky lg:top-20">
              <Card class="p-4 space-y-3">
                <div class="eyebrow inline-flex items-center gap-1.5">
                  <LayersIcon class="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                  Browse by View
                </div>
                <Select value={activeSlice()} onChange={(e) => void loadSlice(e.currentTarget.value)} aria-label="Select browsing view">
                  <option value="abstraction">Big Picture</option>
                  <option value="implementation">Under the Hood</option>
                  <option value="cloud_interop">Cloud &amp; Integrations</option>
                  <option value="dependency">Dependencies</option>
                  <option value="sources">Unofficial Sources</option>
                </Select>
                <div class="min-h-[14rem] max-h-64 overflow-y-auto pr-1 text-xs space-y-1.5 mswiki-scroll-clean">
                  <Show
                    when={effectiveSliceTree()}
                    fallback={
                      <div class="space-y-2 py-1">
                        <Skeleton class="h-4 w-4/5" />
                        <Skeleton class="h-3.5 w-3/4 ml-3" />
                        <Skeleton class="h-3.5 w-2/3 ml-3" />
                        <Skeleton class="h-4 w-3/5 mt-2" />
                        <Skeleton class="h-3.5 w-3/4 ml-3" />
                      </div>
                    }
                  >
                    <For each={effectiveSliceTree()?.roots ?? []}>
                    {(root) => (
                      <div class="space-y-1">
                        <a
                          href={root.node.page_slug ? `/wiki/${encodeURIComponent(root.node.page_slug)}` : "#"}
                          class={`block rounded px-2 py-1 font-semibold no-underline ${
                            root.node.page_slug === p()?.slug
                              ? "bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]"
                              : "text-[var(--ink-primary)] hover:bg-[var(--surface-muted)]"
                          }`}
                        >
                          {root.node.display_name}
                        </a>
                        <div class="ml-3 border-l border-[var(--border-subtle)] pl-2 space-y-0.5">
                          <For each={root.children}>
                            {(child) => (
                              <a
                                href={child.node.page_slug ? `/wiki/${encodeURIComponent(child.node.page_slug)}` : "#"}
                                class={`block rounded px-2 py-0.5 no-underline ${
                                  child.node.page_slug === p()?.slug
                                    ? "bg-[var(--accent-primary-soft)] text-[var(--accent-primary)] font-medium"
                                    : "text-[var(--ink-secondary)] hover:bg-[var(--surface-muted)]"
                                }`}
                              >
                                {child.node.display_name}
                              </a>
                            )}
                          </For>
                        </div>
                      </div>
                    )}
                  </For>
                  </Show>
                </div>
              </Card>

              <Show when={(p()?.toc || []).length > 0}>
                <Card class="p-4 space-y-2">
                  <div class="eyebrow">On This Page</div>
                  <ul class="space-y-1 text-xs">
                    <For each={p()?.toc}>
                      {(h: any) => (
                        <li class={h.level > 2 ? "pl-3" : ""}>
                          <a href={`#${h.id}`} class="text-[var(--ink-secondary)] hover:text-[var(--accent-primary)] no-underline">
                            {h.text}
                          </a>
                        </li>
                      )}
                    </For>
                  </ul>
                </Card>
              </Show>
            </aside>

            {/* CENTER: Article, Edit, History & Build-Scoped Provenance */}
            <article class="lg:col-span-6 space-y-6 min-w-0">
              <div class="space-y-2.5 border-b border-[var(--border-subtle)] pb-5">
                <div class="flex min-h-[22px] flex-wrap items-center gap-2">
                  <Show when={isReady()} fallback={<Skeleton class="h-[22px] w-24 rounded-full" />}>
                    <Show when={ego()?.focus}>
                      {(f) => <Badge variant="default">{f().entity_kind.replace(/_/g, " ")}</Badge>}
                    </Show>
                  </Show>
                </div>
                <Show
                  when={isReady()}
                  fallback={
                    <>
                      <Skeleton class="h-9 w-3/4" />
                      <Skeleton class="h-5 w-full" />
                    </>
                  }
                >
                  <h1 class="text-3xl font-bold tracking-tight text-[var(--ink-primary)]">{p()!.title}</h1>
                  <Show when={p()!.summary}>
                    <p class="text-sm text-[var(--ink-secondary)] leading-relaxed">{p()!.summary}</p>
                  </Show>
                </Show>
                <Show when={isReady() && aliases().length > 0}>
                  <div class="flex flex-wrap items-center gap-1.5 pt-1">
                    <span class="text-[0.72rem] text-[var(--ink-muted)]">Aliases:</span>
                    <For each={aliases()}>{(a) => <Badge variant="outline">{a}</Badge>}</For>
                  </div>
                </Show>
              </div>

              <DirectionAwareTabs
                value={activeTab()}
                onChange={setActiveTab}
                tabs={[
                  {
                    id: 0,
                    label: "Article",
                    content: (
                      <div class="space-y-8">
                        <Show
                          when={isReady()}
                          fallback={
                            <div class="space-y-3 min-h-[14rem] py-1">
                              <Skeleton class="h-6 w-40" />
                              <Skeleton class="h-4 w-full" />
                              <Skeleton class="h-4 w-11/12" />
                              <Skeleton class="h-4 w-4/5" />
                              <Skeleton class="h-24 w-full mt-2" />
                            </div>
                          }
                        >
                          <div class="wiki-prose" innerHTML={p()!.rendered_html || ""} />
                        </Show>

                        {/* Build-Scoped Claim Provenance */}
                        <section class="border-t border-[var(--border-subtle)] pt-6 space-y-4">
                          <div class="flex items-center justify-between gap-2">
                            <h2 class="text-lg font-semibold inline-flex items-center gap-2">
                              <ShieldCheckIcon class="h-4 w-4 text-[var(--accent-verified)]" />
                              Build-Scoped Claim Provenance
                            </h2>
                            <Badge variant="outline">{(effectiveData()?.claims || []).length} claims</Badge>
                          </div>

                          <div class="space-y-3">
                            <For
                              each={effectiveData()?.claims || []}
                              fallback={<p class="text-xs text-[var(--ink-muted)]">No build-scoped claims recorded for this entity yet.</p>}
                            >
                              {(c: any) => (
                                <Card class="p-4 space-y-2">
                                  <div class="flex flex-wrap items-center justify-between gap-2">
                                    <Badge variant={badgeVariantForTier(c.verification_status)}>{c.verification_status}</Badge>
                                    <span class="font-mono text-[0.72rem] text-[var(--ink-muted)]">
                                      {c.scope_label || c.scope_key} &middot; {c.observed_at}
                                    </span>
                                  </div>
                                  <p class="text-sm text-[var(--ink-primary)]">{c.claim_summary}</p>
                                  <Show when={c.reproducible_snippet}>
                                    <CodeBlock
                                      code={[{ label: "Verify", code: c.reproducible_snippet, language: "powershell" }]}
                                    />
                                  </Show>
                                  <p class="text-[0.72rem] text-[var(--ink-muted)]">
                                    Observed by <strong>{c.author_name}</strong> ({c.author_tier})
                                  </p>
                                </Card>
                              )}
                            </For>
                          </div>

                          <Card class="p-4 space-y-3 bg-[var(--surface-muted)]/50">
                            <div class="eyebrow">Log a new build-scoped claim</div>
                            <form onSubmit={submitClaim} class="space-y-2.5">
                              <Input
                                required
                                placeholder="Concise technical observation..."
                                value={claimText()}
                                onInput={(e) => setClaimText(e.currentTarget.value)}
                              />
                              <div class="grid gap-2 sm:grid-cols-2">
                                <Input
                                  required
                                  placeholder="Scope (e.g., win11-26100.2894)"
                                  value={claimScope()}
                                  onInput={(e) => setClaimScope(e.currentTarget.value)}
                                />
                                <Select value={claimStatus()} onChange={(e) => setClaimStatus(e.currentTarget.value)}>
                                  <option value="observed">observed</option>
                                  <option value="verified">verified</option>
                                  <option value="undocumented">undocumented</option>
                                  <option value="deprecated">deprecated</option>
                                  <option value="disputed">disputed</option>
                                </Select>
                              </div>
                              <Input
                                placeholder="Optional reproducible PowerShell / CLI snippet"
                                value={claimSnippet()}
                                onInput={(e) => setClaimSnippet(e.currentTarget.value)}
                              />
                              <div class="flex items-center justify-between gap-2">
                                <Button type="submit" size="sm" variant="verified">
                                  Record claim
                                </Button>
                                <Show when={claimMsg()}>
                                  <span class="text-xs text-[var(--ink-secondary)]">{claimMsg()}</span>
                                </Show>
                              </div>
                            </form>
                          </Card>
                        </section>
                      </div>
                    ),
                  },
                  {
                    id: 1,
                    label: "Edit",
                    content: (
                      <form onSubmit={saveEdit} class="space-y-3">
                        <Show when={!user()}>
                          <p class="rounded-[var(--radius-control)] border border-[var(--accent-advisory)]/35 bg-[var(--accent-advisory-soft)] px-3 py-2 text-xs text-[var(--accent-advisory)]">
                            Sign in to save edits. Markup supports Markdown headings, pipe tables, fenced code,{" "}
                            <code>[[Internal_Slug]]</code>, and federated <code>[[peer:Remote_Slug]]</code> links.
                          </p>
                        </Show>
                        <Show when={enabledFormats().length > 1}>
                          <label class="flex items-center gap-2 text-xs text-[var(--ink-secondary)]">
                            <span class="font-medium shrink-0">Document Format</span>
                            <Select
                              value={editFormat()}
                              onChange={(e) => setEditFormat(e.currentTarget.value as DocumentFormat)}
                              class="w-44 h-8 text-xs"
                              aria-label="Document format"
                            >
                              <For each={enabledFormats()}>
                                {(fmt) => <option value={fmt}>{FORMAT_LABELS[fmt]}</option>}
                              </For>
                            </Select>
                          </label>
                        </Show>
                        <Textarea
                          class="font-mono text-xs min-h-[22rem]"
                          value={editBody()}
                          onInput={(e) => setEditBody(e.currentTarget.value)}
                        />
                        <div class="flex flex-col sm:flex-row gap-2">
                          <Input
                            placeholder="Edit summary (e.g., Add 24H2 servicing note)"
                            value={editSummary()}
                            onInput={(e) => setEditSummary(e.currentTarget.value)}
                            class="flex-1"
                          />
                          <Button type="submit">Save revision</Button>
                        </div>
                        <Show when={saveMsg()}>
                          <p class="text-xs text-[var(--accent-verified)]">{saveMsg()}</p>
                        </Show>
                      </form>
                    ),
                  },
                  {
                    id: 2,
                    label: `History (${effectiveHistory().length})`,
                    content: (
                      <div class="overflow-x-auto rounded-[var(--radius-control)] border border-[var(--border-subtle)]">
                        <table class="w-full text-xs border-collapse">
                          <thead>
                            <tr class="bg-[var(--surface-muted)] text-left">
                              <th class="p-2.5">Rev</th>
                              <th class="p-2.5">Author</th>
                              <th class="p-2.5">Summary</th>
                              <th class="p-2.5">Delta</th>
                              <th class="p-2.5">When</th>
                            </tr>
                          </thead>
                          <tbody>
                            <For each={effectiveHistory()}>
                              {(r: any) => (
                                <tr class="border-t border-[var(--border-subtle)]">
                                  <td class="p-2.5 font-mono">#{r.id}</td>
                                  <td class="p-2.5">{r.author_name}</td>
                                  <td class="p-2.5">{r.summary}</td>
                                  <td class="p-2.5 font-mono">{r.size_delta >= 0 ? `+${r.size_delta}` : r.size_delta}</td>
                                  <td class="p-2.5 text-[var(--ink-muted)]">{String(r.created_at).slice(0, 16).replace("T", " ")}</td>
                                </tr>
                              )}
                            </For>
                          </tbody>
                        </table>
                      </div>
                    ),
                  },
                ]}
              />
            </article>

            {/* RIGHT RAIL: Connected Articles */}
            <aside class="lg:col-span-3 space-y-4 lg:sticky lg:top-20">
              <Card class="p-4 space-y-3">
                <div class="flex items-center justify-between gap-2">
                  <div class="eyebrow inline-flex items-center gap-1.5">
                    <FocusIcon class="h-3.5 w-3.5 text-[var(--accent-verified)]" />
                    Connected Articles
                  </div>
                  <Show when={ego()?.focus}>
                    {(f) => (
                      <a href={`/explore?focus=${encodeURIComponent(f().node_key)}`} class="text-[0.7rem] text-[var(--accent-primary)] hover:underline">
                        Explore all
                      </a>
                    )}
                  </Show>
                </div>
                <p class="text-xs text-[var(--ink-secondary)]">
                  Related articles and links connected directly to{" "}
                  <strong>{p()?.title || (params.slug || "this topic").replace(/_/g, " ")}</strong>.
                </p>

                <Show
                  when={ego()}
                  fallback={
                    <div class="space-y-2.5 min-h-[14rem] border-t border-[var(--border-subtle)] pt-2.5">
                      <Skeleton class="h-3.5 w-24" />
                      <Skeleton class="h-12 w-full" />
                      <Skeleton class="h-12 w-full" />
                      <Skeleton class="h-12 w-full" />
                    </div>
                  }
                >
                  {(e) => (
                    <div class="space-y-3 max-h-[28rem] overflow-y-auto pr-1 mswiki-scroll-clean">
                      <For each={Object.entries(e().groupedByType)}>
                        {([edgeType, items]) => (
                          <div class="space-y-1.5 border-t border-[var(--border-subtle)] pt-2.5">
                            <div class="flex items-center justify-between">
                              <span class="text-[0.72rem] font-semibold text-[var(--accent-primary)]">{friendlyRelation(edgeType)}</span>
                              <span class="text-[0.65rem] text-[var(--ink-muted)]">{items.length}</span>
                            </div>
                            <ul class="space-y-1.5">
                              <For each={items as EgoEdgeItem[]}>
                                {(edge) => (
                                  <li class="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-muted)]/60 p-2">
                                    <a
                                      href={
                                        edge.neighbor.page_slug
                                          ? `/wiki/${encodeURIComponent(edge.neighbor.page_slug)}`
                                          : `/explore?focus=${encodeURIComponent(edge.neighbor.node_key)}`
                                      }
                                      class="text-xs font-medium text-[var(--ink-primary)] hover:text-[var(--accent-primary)] no-underline hover:underline"
                                    >
                                      {edge.direction === "inbound" ? "← " : "→ "}
                                      {edge.neighbor.display_name}
                                    </a>
                                    <div class="mt-0.5 flex flex-wrap items-center gap-1.5 text-[0.65rem] text-[var(--ink-muted)]">
                                      <span>{edge.direction === "inbound" ? "Links here" : "Links to"}</span>
                                      <Show when={edge.label}>
                                        <span>&middot; {edge.label}</span>
                                      </Show>
                                    </div>
                                  </li>
                                )}
                              </For>
                            </ul>
                          </div>
                        )}
                      </For>
                    </div>
                  )}
                </Show>
              </Card>
            </aside>
          </div>
          );
        })()}
      </Show>
    </div>
  );
}
