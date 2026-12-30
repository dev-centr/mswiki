import { Meta, Title } from "@solidjs/meta";
import { createMemo, createSignal, For, onSettled, Show } from "solid-js";
import { loadFederationServer } from "~/server/loaders";
import { useAuth } from "~/components/AppShell";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card, Skeleton } from "~/components/ui/card";
import {
  GlobeIcon,
  ShieldCheckIcon,
  SubInboundArrowBlock,
  SubMutualArrowBlock,
  SubOutboundArrowBlock,
} from "~/components/ui/icons";

export default function FederationPage() {
  const { user } = useAuth();
  const ssrFed = createMemo(() => loadFederationServer());
  const [data, setData] = createSignal<any>(null);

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

  const loaded = () => effectiveData() !== null;
  const peers = () => effectiveData()?.peers || [];
  const friends = () => effectiveData()?.friends || [];
  const subscribedTo = () => effectiveData()?.subscribedTo || [];
  const subscribers = () => effectiveData()?.subscribers || [];

  return (
    <div class="mswiki-container py-10 space-y-8">
      <Title>Connected Wikis — MSWiki</Title>
      <Meta
        name="description"
        content="Directory of official partner wikis, mutual friend wikis, outbound subscriptions, and inbound subscribers connected to MSWiki."
      />

      <div class="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border-subtle)] pb-6">
        <div class="space-y-2 max-w-2xl">
          <div class="eyebrow inline-flex items-center gap-1.5">
            <GlobeIcon class="h-3.5 w-3.5 text-[var(--accent-verified)]" />
            Connected Wikis
          </div>
          <h1 class="text-3xl font-bold tracking-tight">Cross-wiki links &amp; directory</h1>
          <p class="text-sm leading-relaxed text-[var(--ink-secondary)]">
            MSWiki connects to independent wikis in two directions. When we subscribe to another wiki, we notify it so
            we appear under its <strong>Subscribers</strong>. When two wikis subscribe to each other, they become mutual{" "}
            <strong>Friend Wikis</strong>—distinct from formally verified <strong>Official Partner Wikis</strong>.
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

      <Card class="px-4 py-3 flex flex-wrap items-center gap-x-6 gap-y-2.5 text-xs bg-[var(--surface-muted)]/60">
        <span class="font-semibold text-[var(--ink-muted)] uppercase tracking-wider text-[11px]">
          Direction key
        </span>
        <span class="inline-flex items-center gap-2 text-[var(--ink-secondary)]">
          <SubOutboundArrowBlock class="h-3.5 w-7 shrink-0 text-[#0078D4] dark:text-[#4CC2FF]" />
          <span><strong class="text-[var(--ink-primary)]">Subscribed To</strong> — wikis we follow &amp; link to</span>
        </span>
        <span class="inline-flex items-center gap-2 text-[var(--ink-secondary)]">
          <SubInboundArrowBlock class="h-3.5 w-7 shrink-0 text-[#107C10] dark:text-[#54B054]" />
          <span><strong class="text-[var(--ink-primary)]">Subscribers</strong> — wikis that follow us</span>
        </span>
        <span class="inline-flex items-center gap-2 text-[var(--ink-secondary)]">
          <SubMutualArrowBlock class="h-3.5 w-7 shrink-0" />
          <span><strong class="text-[var(--ink-primary)]">Friend Wikis</strong> — mutual both ways</span>
        </span>
        <span class="inline-flex items-center gap-2 text-[var(--ink-secondary)]">
          <ShieldCheckIcon class="h-4 w-4 text-[var(--accent-verified)] shrink-0" />
          <span><strong class="text-[var(--ink-primary)]">Official Partners</strong> — formally verified</span>
        </span>
      </Card>

      <div class="grid gap-6 lg:grid-cols-2">
        <Card class="p-6 space-y-4">
          <div class="flex items-center justify-between gap-2">
            <div class="space-y-1">
              <h2 class="text-lg font-semibold inline-flex items-center gap-2">
                <ShieldCheckIcon class="h-4 w-4 text-[var(--accent-verified)]" />
                Official Partner Wikis
              </h2>
              <p class="text-xs text-[var(--ink-muted)]">
                Approval-gated partnerships with mutual co-branding and trust scopes.
              </p>
            </div>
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
                  No official partner wikis are listed yet.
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
                      <div class="flex items-center gap-3 min-w-0">
                        <ShieldCheckIcon class="h-4 w-4 text-[var(--accent-verified)] shrink-0" />
                        <div class="min-w-0">
                          <div class="text-sm font-medium text-[var(--ink-primary)] truncate">{p.display_name}</div>
                          <div class="text-xs font-mono text-[var(--ink-muted)] truncate">{p.prefix}: · {p.base_url}</div>
                        </div>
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
            <div class="space-y-1">
              <h2 class="text-lg font-semibold inline-flex items-center gap-2.5">
                <SubMutualArrowBlock class="h-4 w-8 shrink-0" />
                Friend Wikis
              </h2>
              <p class="text-xs text-[var(--ink-muted)]">
                Wikis that subscribe to us and that we subscribe to in return — mutual community friends, distinct from Official Partners.
              </p>
            </div>
            <Show when={loaded()} fallback={<Skeleton class="h-[22px] w-7 rounded-full" />}>
              <Badge variant="outline">{friends().length}</Badge>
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
              when={friends().length > 0}
              fallback={
                <p class="text-sm text-[var(--ink-muted)]">
                  No mutual friend wikis yet. When a wiki we follow subscribes back to us, it moves here automatically.
                </p>
              }
            >
              <div class="space-y-2.5">
                <For each={friends()}>
                  {(f: any) => (
                    <a
                      href={f.base_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      class="flex items-center justify-between gap-3 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-muted)]/60 p-3 no-underline hover:border-[var(--accent-primary)] transition-colors"
                    >
                      <div class="flex items-center gap-3 min-w-0">
                        <SubMutualArrowBlock class="h-4 w-8 shrink-0" />
                        <div class="min-w-0">
                          <div class="text-sm font-medium text-[var(--ink-primary)] truncate">{f.display_name}</div>
                          <div class="text-xs font-mono text-[var(--ink-muted)] truncate">
                            {f.prefix}: · {f.entry_count} indexed topics
                          </div>
                        </div>
                      </div>
                      <Badge variant="outline">Friend ↗</Badge>
                    </a>
                  )}
                </For>
              </div>
            </Show>
          </Show>
        </Card>

        <Card class="p-6 space-y-4">
          <div class="flex items-center justify-between gap-2">
            <div class="space-y-1">
              <h2 class="text-lg font-semibold inline-flex items-center gap-2.5">
                <SubOutboundArrowBlock class="h-4 w-8 shrink-0 text-[#0078D4] dark:text-[#4CC2FF]" />
                Subscribed To
              </h2>
              <p class="text-xs text-[var(--ink-muted)]">
                Wikis we follow one-way so articles here can link to them with <code>prefix:Topic_Name</code>.
              </p>
            </div>
            <Show when={loaded()} fallback={<Skeleton class="h-[22px] w-7 rounded-full" />}>
              <Badge variant="outline">{subscribedTo().length}</Badge>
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
              when={subscribedTo().length > 0}
              fallback={
                <p class="text-sm text-[var(--ink-muted)]">
                  We aren&apos;t following any one-way wikis right now.
                </p>
              }
            >
              <div class="space-y-2.5">
                <For each={subscribedTo()}>
                  {(s: any) => (
                    <a
                      href={s.base_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      class="flex items-center justify-between gap-3 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-muted)]/60 p-3 no-underline hover:border-[#0078D4] transition-colors"
                    >
                      <div class="flex items-center gap-3 min-w-0">
                        <SubOutboundArrowBlock class="h-4 w-8 shrink-0 text-[#0078D4] dark:text-[#4CC2FF]" />
                        <div class="min-w-0">
                          <div class="text-sm font-medium text-[var(--ink-primary)] truncate">{s.display_name}</div>
                          <div class="text-xs font-mono text-[var(--ink-muted)] truncate">
                            {s.prefix}: · {s.entry_count} indexed topics
                          </div>
                        </div>
                      </div>
                      <Badge variant="outline">Subscribed ↗</Badge>
                    </a>
                  )}
                </For>
              </div>
            </Show>
          </Show>
        </Card>

        <Card class="p-6 space-y-4">
          <div class="flex items-center justify-between gap-2">
            <div class="space-y-1">
              <h2 class="text-lg font-semibold inline-flex items-center gap-2.5">
                <SubInboundArrowBlock class="h-4 w-8 shrink-0 text-[#107C10] dark:text-[#54B054]" />
                Subscribers
              </h2>
              <p class="text-xs text-[var(--ink-muted)]">
                Independent wikis that notified us they follow our articles and updates.
              </p>
            </div>
            <Show when={loaded()} fallback={<Skeleton class="h-[22px] w-7 rounded-full" />}>
              <Badge variant="outline">{subscribers().length}</Badge>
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
              when={subscribers().length > 0}
              fallback={
                <p class="text-sm text-[var(--ink-muted)]">
                  No wikis have notified us that they subscribe to MSWiki yet.
                </p>
              }
            >
              <div class="space-y-2.5">
                <For each={subscribers()}>
                  {(sub: any) => (
                    <a
                      href={sub.base_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      class="flex items-center justify-between gap-3 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-muted)]/60 p-3 no-underline hover:border-[#107C10] transition-colors"
                    >
                      <div class="flex items-center gap-3 min-w-0">
                        <SubInboundArrowBlock class="h-4 w-8 shrink-0 text-[#107C10] dark:text-[#54B054]" />
                        <div class="min-w-0">
                          <div class="text-sm font-medium text-[var(--ink-primary)] truncate">{sub.display_name}</div>
                          <div class="text-xs font-mono text-[var(--ink-muted)] truncate">
                            {sub.prefix ? `${sub.prefix}: · ` : ""}{sub.base_url}
                          </div>
                        </div>
                      </div>
                      <Badge variant="outline">Subscriber ↗</Badge>
                    </a>
                  )}
                </For>
              </div>
            </Show>
          </Show>
        </Card>
      </div>
    </div>
  );
}
