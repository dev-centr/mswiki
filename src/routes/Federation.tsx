import { Meta, Title } from "@solidjs/meta";
import { createMemo, createSignal, For, onSettled, Show } from "solid-js";
import { loadFederationServer } from "~/server/loaders";
import { useAuth } from "~/components/AppShell";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card, Skeleton } from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { GlobeIcon, ShieldCheckIcon } from "~/components/ui/icons";

export default function FederationPage() {
  const { user } = useAuth();
  const ssrFed = createMemo(() => loadFederationServer());
  const [data, setData] = createSignal<any>(null);
  const [resolvePrefix, setResolvePrefix] = createSignal("antora");
  const [resolveTarget, setResolveTarget] = createSignal("Main_Page");
  const [resolveResult, setResolveResult] = createSignal<any>(null);

  const effectiveData = () => data() ?? ssrFed() ?? null;

  const loadDirectory = async () => {
    const res = await fetch("/api/v1/federation/peers");
    if (res.ok) setData(await res.json());
  };

  onSettled(() => {
    if (!effectiveData()) {
      void loadDirectory();
    }
  });

  const runResolve = async (e: Event) => {
    e.preventDefault();
    const res = await fetch(
      `/api/v1/federation/resolve?prefix=${encodeURIComponent(resolvePrefix())}&target=${encodeURIComponent(resolveTarget())}`
    );
    setResolveResult(await res.json());
  };

  const loaded = () => effectiveData() !== null;
  const peers = () => effectiveData()?.peers || [];
  const subscriptions = () => effectiveData()?.subscriptions || [];

  return (
    <div class="mswiki-container py-10 space-y-8">
      <Title>Connected Wikis — MSWiki</Title>
      <Meta
        name="description"
        content="Directory of connected partner and related community wikis linked from MSWiki."
      />

      <div class="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border-subtle)] pb-6">
        <div class="space-y-2 max-w-2xl">
          <div class="eyebrow inline-flex items-center gap-1.5">
            <GlobeIcon class="h-3.5 w-3.5 text-[var(--accent-verified)]" />
            Connected Wikis
          </div>
          <h1 class="text-3xl font-bold tracking-tight">Cross-wiki links &amp; directory</h1>
          <p class="text-sm leading-relaxed text-[var(--ink-secondary)]">
            MSWiki connects to independent partner and community wikis so articles can link directly to related
            reference pages. Links marked with <code>↗</code> stay valid even when articles are renamed on the other
            site.
          </p>
        </div>
        <Show when={user()?.role === "admin"}>
          <a href="/admin?tab=inbox" class="no-underline shrink-0">
            <Button variant="secondary" size="sm">
              Manage federation in Admin Panel →
            </Button>
          </a>
        </Show>
      </div>

      <div class="grid gap-6 lg:grid-cols-2">
        <Card class="p-6 space-y-4">
          <div class="flex items-center justify-between gap-2">
            <h2 class="text-lg font-semibold inline-flex items-center gap-2">
              <ShieldCheckIcon class="h-4 w-4 text-[var(--accent-verified)]" />
              Official Partner Wikis
            </h2>
            <Show when={loaded()} fallback={<Skeleton class="h-[22px] w-7 rounded-full" />}>
              <Badge variant="verified">{peers().length}</Badge>
            </Show>
          </div>
          <Show
            when={loaded()}
            fallback={
              <div class="space-y-2.5">
                <Skeleton class="h-[3.75rem] w-full" />
                <Skeleton class="h-[3.75rem] w-full" />
              </div>
            }
          >
            <Show
              when={peers().length > 0}
              fallback={
                <p class="text-sm text-[var(--ink-muted)]">
                  No official partner wikis are listed yet. Related community links appear alongside this list.
                </p>
              }
            >
              <div class="space-y-2.5">
                <For each={peers()}>
                  {(p: any) => (
                    <a
                      href={p.base_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      class="flex items-center justify-between gap-3 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-muted)]/60 p-3 no-underline hover:border-[var(--accent-primary)] transition-colors"
                    >
                      <div>
                        <div class="text-sm font-medium text-[var(--ink-primary)]">{p.display_name}</div>
                        <div class="text-xs font-mono text-[var(--ink-muted)]">{p.prefix}: · {p.base_url}</div>
                      </div>
                      <Badge variant="verified">Partner ↗</Badge>
                    </a>
                  )}
                </For>
              </div>
            </Show>
          </Show>
        </Card>

        <Card class="p-6 space-y-4">
          <div class="flex items-center justify-between gap-2">
            <h2 class="text-lg font-semibold">Related Community Wikis</h2>
            <Show when={loaded()} fallback={<Skeleton class="h-[22px] w-7 rounded-full" />}>
              <Badge variant="outline">{subscriptions().length}</Badge>
            </Show>
          </div>
          <Show
            when={loaded()}
            fallback={
              <div class="space-y-2.5">
                <Skeleton class="h-[3.75rem] w-full" />
                <Skeleton class="h-[3.75rem] w-full" />
              </div>
            }
          >
            <Show
              when={subscriptions().length > 0}
              fallback={
                <p class="text-sm text-[var(--ink-muted)]">
                  No related community wikis are followed yet. When linked, articles here can reference them with{" "}
                  <code>prefix:Topic_Name</code>.
                </p>
              }
            >
              <div class="space-y-2.5">
                <For each={subscriptions()}>
                  {(s: any) => (
                    <a
                      href={s.base_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      class="flex items-center justify-between gap-3 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-muted)]/60 p-3 no-underline hover:border-[var(--accent-primary)] transition-colors"
                    >
                      <div>
                        <div class="text-sm font-medium text-[var(--ink-primary)]">{s.display_name}</div>
                        <div class="text-xs font-mono text-[var(--ink-muted)]">{s.prefix}: · {s.entry_count} indexed topics</div>
                      </div>
                      <Badge variant="outline">Related ↗</Badge>
                    </a>
                  )}
                </For>
              </div>
            </Show>
          </Show>
        </Card>
      </div>

      <Card class="p-6 space-y-3">
        <div class="space-y-1">
          <h2 class="text-base font-semibold">Cross-Wiki Link Lookup</h2>
          <p class="text-xs text-[var(--ink-secondary)]">
            Check where a cross-wiki link currently points using its wiki prefix and article name or ID.
          </p>
        </div>
        <form onSubmit={runResolve} class="flex flex-col sm:flex-row gap-2">
          <Input
            required
            value={resolvePrefix()}
            onInput={(e) => setResolvePrefix(e.currentTarget.value)}
            placeholder="prefix (e.g. antora)"
            class="sm:w-44 font-mono text-xs"
          />
          <Input
            required
            value={resolveTarget()}
            onInput={(e) => setResolveTarget(e.currentTarget.value)}
            placeholder="Topic name or article ID"
            class="flex-1 font-mono text-xs"
          />
          <Button type="submit" size="sm" variant="secondary">Look up link</Button>
        </form>
        <Show when={resolveResult()}>
          {(r) => (
            <div class="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-muted)] p-3 text-xs">
              <Show
                when={r().found && r().remoteUrl}
                fallback={<span class="text-[var(--ink-muted)]">No matching article found for that prefix and target.</span>}
              >
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span class="font-semibold text-[var(--ink-primary)]">{r().remoteTitle || r().slug}</span>
                    <Show when={r().drifted}>
                      <span class="ml-2 text-[var(--accent-advisory)]">(renamed — redirected cleanly)</span>
                    </Show>
                  </div>
                  <a href={r().remoteUrl} target="_blank" rel="noopener noreferrer" class="text-[var(--accent-primary)] hover:underline">
                    Open article ↗
                  </a>
                </div>
              </Show>
            </div>
          )}
        </Show>
      </Card>
    </div>
  );
}
