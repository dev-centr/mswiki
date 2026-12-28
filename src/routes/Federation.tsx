import { Meta, Title } from "@solidjs/meta";
import { createSignal, For, onSettled, Show } from "solid-js";
import { CodeBlock, CopyButton, HaloBadge } from "@hci-nerdz/cult-ui-solid";
import { useAuth } from "~/components/AppShell";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card } from "~/components/ui/card";
import { Input, Textarea } from "~/components/ui/input";
import { BellIcon, GlobeIcon, ShieldCheckIcon } from "~/components/ui/icons";

export default function FederationPage() {
  const { user, openAuthModal } = useAuth();
  const [activeTab, setActiveTab] = createSignal<"subscriptions" | "partnerships">("subscriptions");
  const [data, setData] = createSignal<any>(null);
  const [handshakes, setHandshakes] = createSignal<any[]>([]);
  const [notifications, setNotifications] = createSignal<any[]>([]);
  const [statusMsg, setStatusMsg] = createSignal<{ kind: "ok" | "err"; text: string } | null>(null);

  // Layer 1: One-way subscription form
  const [subUrl, setSubUrl] = createSignal("https://wiki.antora-supplemental.org");
  const [subPrefix, setSubPrefix] = createSignal("antora");
  const [subDisplayName, setSubDisplayName] = createSignal("");
  const [subShowFooter, setSubShowFooter] = createSignal(true);
  const [subRegisterWebhook, setSubRegisterWebhook] = createSignal(true);

  // Live UUID/slug resolver tester
  const [resolvePrefix, setResolvePrefix] = createSignal("antora");
  const [resolveTarget, setResolveTarget] = createSignal("Main_Page");
  const [resolveResult, setResolveResult] = createSignal<any>(null);

  // Core model bump form (admin)
  const [bumpVersion, setBumpVersion] = createSignal("");
  const [bumpSummary, setBumpSummary] = createSignal("");

  // Layer 2: Mutual partnership handshake form
  const [peerUrl, setPeerUrl] = createSignal("https://wiki.antora-supplemental.org");
  const [peerPrefix, setPeerPrefix] = createSignal("antora");
  const [selectedScopes, setSelectedScopes] = createSignal<string[]>(["official_partner"]);
  const [note, setNote] = createSignal("Requesting mutual partnership and co-branded link trust.");

  const loadAll = async () => {
    const res = await fetch("/api/v1/federation/peers");
    if (res.ok) {
      const json = await res.json();
      setData(json);
      if (!bumpVersion() && json.coreModelVersion) {
        const parts = String(json.coreModelVersion).split(".").map(Number);
        if (parts.length === 3 && parts.every(Number.isFinite)) {
          setBumpVersion(`${parts[0]}.${parts[1] + 1}.0`);
        }
      }
    }
    if (user()?.role === "admin") {
      const [hsRes, nRes] = await Promise.all([
        fetch("/api/v1/federation/handshakes"),
        fetch("/api/v1/admin/notifications"),
      ]);
      if (hsRes.ok) setHandshakes((await hsRes.json()).handshakes || []);
      if (nRes.ok) setNotifications((await nRes.json()).notifications || []);
    } else {
      setHandshakes([]);
      setNotifications([]);
    }
  };

  onSettled(() => {
    void loadAll();
  });

  const requireAdmin = () => {
    if (!user() || user()?.role !== "admin") {
      openAuthModal("login");
      return false;
    }
    return true;
  };

  const toggleScope = (scopeId: string) => {
    const cur = selectedScopes();
    if (cur.includes(scopeId)) {
      const next = cur.filter((s) => s !== scopeId);
      setSelectedScopes(next.length ? next : ["official_partner"]);
    } else {
      setSelectedScopes([...cur, scopeId]);
    }
  };

  // Layer 1 actions
  const submitSubscription = async (e: Event) => {
    e.preventDefault();
    if (!requireAdmin()) return;
    setStatusMsg(null);
    const res = await fetch("/api/v1/federation/subscriptions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        baseUrl: subUrl(),
        prefix: subPrefix(),
        displayName: subDisplayName() || undefined,
        showInFooter: subShowFooter(),
        registerWebhook: subRegisterWebhook(),
      }),
    });
    const out = await res.json();
    setStatusMsg(
      res.ok
        ? {
            kind: "ok",
            text: `Subscribed one-way to ${out.subscription.display_name} (${out.syncedCount} entries cached, webhook: ${out.webhookRegistered ? "verified" : "pull/feed mode"}).`,
          }
        : { kind: "err", text: out.error || "Subscription failed." }
    );
    await loadAll();
  };

  const syncSubscription = async (slug: string) => {
    setStatusMsg(null);
    const res = await fetch(`/api/v1/federation/subscriptions/${encodeURIComponent(slug)}/sync`, { method: "POST" });
    const out = await res.json();
    setStatusMsg(
      res.ok
        ? {
            kind: "ok",
            text: out.notModified ? `${slug} UUID map unchanged (HTTP 304 Not Modified).` : `Synced ${out.syncedCount} update(s) from ${slug}.`,
          }
        : { kind: "err", text: out.error || "Sync failed." }
    );
    await loadAll();
  };

  const removeSubscription = async (slug: string) => {
    setStatusMsg(null);
    const res = await fetch(`/api/v1/federation/subscriptions/${encodeURIComponent(slug)}`, { method: "DELETE" });
    const out = await res.json();
    setStatusMsg(res.ok ? { kind: "ok", text: `Removed subscription "${slug}".` } : { kind: "err", text: out.error || "Remove failed." });
    await loadAll();
  };

  const runResolve = async (e: Event) => {
    e.preventDefault();
    const res = await fetch(
      `/api/v1/federation/resolve?prefix=${encodeURIComponent(resolvePrefix())}&target=${encodeURIComponent(resolveTarget())}`
    );
    setResolveResult(await res.json());
  };

  const submitBumpModel = async (e: Event) => {
    e.preventDefault();
    if (!requireAdmin()) return;
    setStatusMsg(null);
    const res = await fetch("/api/v1/federation/core-model/bump", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ version: bumpVersion(), summary: bumpSummary() }),
    });
    const out = await res.json();
    setStatusMsg(
      res.ok
        ? { kind: "ok", text: `Core model bumped to ${out.modelVersion}. Published to Atom, RSS, and active webhooks.` }
        : { kind: "err", text: out.error || "Core model bump failed." }
    );
    if (res.ok) setBumpSummary("");
    await loadAll();
  };

  // Layer 2 actions
  const sendHandshake = async (e: Event) => {
    e.preventDefault();
    if (!requireAdmin()) return;
    setStatusMsg(null);
    const res = await fetch("/api/v1/federation/handshake/outbound", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        targetPeerUrl: peerUrl(),
        proposedPrefixForTarget: peerPrefix(),
        requestedScopes: selectedScopes(),
        note: note(),
      }),
    });
    const out = await res.json();
    setStatusMsg(
      res.ok
        ? { kind: "ok", text: `Partnership request sent to ${peerUrl()} (scopes: ${selectedScopes().join(", ")}).` }
        : { kind: "err", text: out.error || "Request failed." }
    );
    await loadAll();
  };

  const reviewHandshake = async (id: string, action: "approve" | "reject", grantedScopes?: string[]) => {
    const res = await fetch(`/api/v1/federation/handshake/${encodeURIComponent(id)}/${action}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(grantedScopes ? { grantedScopes } : {}),
    });
    const out = await res.json();
    setStatusMsg(res.ok ? { kind: "ok", text: `Handshake ${action}d.` } : { kind: "err", text: out.error || "Action failed." });
    await loadAll();
  };

  const syncPeer = async (slug: string) => {
    const res = await fetch(`/api/v1/federation/peers/${encodeURIComponent(slug)}/sync`, { method: "POST" });
    const out = await res.json();
    setStatusMsg(res.ok ? { kind: "ok", text: `Synced ${out.syncedCount} slugs from ${slug}.` } : { kind: "err", text: out.error || "Sync failed." });
    await loadAll();
  };

  const sendTestNotification = async () => {
    const res = await fetch("/api/v1/admin/notifications/test", { method: "POST" });
    const out = await res.json();
    setStatusMsg(res.ok ? { kind: "ok", text: `Test notification stored via channel "${out.channel}" (${out.status}).` } : { kind: "err", text: out.error || "Failed." });
    await loadAll();
  };

  const permissionlessCaps = () => data()?.capabilityMatrix?.permissionless || [];
  const approvalCaps = () => data()?.capabilityMatrix?.approvalRequired || [];
  const subscriptions = () => data()?.subscriptions || [];

  const origin = () => (typeof window !== "undefined" ? window.location.origin : "");
  const uuidMapUrl = () => `${origin()}/api/v1/federation/uuid-map`;
  const atomUrl = () => `${origin()}/feeds/uuid-map.atom`;
  const rssUrl = () => `${origin()}/feeds/changes.rss`;
  const deltaUrl = () => `${origin()}/api/v1/federation/uuid-map/changes?since=0`;

  return (
    <div class="mswiki-container py-8 space-y-8">
      <Title>Wiki Federation Protocol v1.1 — MSWiki</Title>
      <Meta
        name="description"
        content="Two-layer wiki federation: permissionless one-way UUID-map subscriptions with Atom/RSS/WebSub feeds, plus approval-gated mutual partnerships."
      />

      {/* Header */}
      <div class="space-y-2 border-b border-[var(--border-subtle)] pb-5">
        <div class="flex flex-wrap items-center gap-2">
          <span class="eyebrow inline-flex items-center gap-1.5">
            <GlobeIcon class="h-3.5 w-3.5 text-[var(--accent-verified)]" />
            Interwiki Protocol v{data()?.protocolVersion || "1.1"}
          </span>
          <Badge variant="outline">Core Model v{data()?.coreModelVersion || "1.0.0"}</Badge>
          <Badge variant="verified">{data()?.webhookCount ?? 0} Active Webhook Subscriber(s)</Badge>
        </div>
        <h1 class="text-3xl font-bold tracking-tight">Wiki Federation, UUID Maps &amp; Change Feeds</h1>
        <p class="max-w-3xl text-sm text-[var(--ink-secondary)]">
          <strong>Cross-linking and footer listings do not require remote approval.</strong> Subscribe one-way to any
          wiki&apos;s public UUID map, delta cursor, Atom/RSS feeds, or HMAC-signed WebSub webhooks. Reserve mutual
          admin approval for endorsements, private manifests, transclusions, badge trust, and write relays.
        </p>
      </div>

      <Show when={statusMsg()}>
        {(msg) => (
          <div
            class={`rounded-[var(--radius-control)] border px-4 py-2.5 text-sm ${
              msg().kind === "ok"
                ? "border-[var(--accent-verified)]/35 bg-[var(--accent-verified-soft)] text-[var(--accent-verified)]"
                : "border-[var(--accent-danger)]/35 bg-[var(--accent-danger-soft)] text-[var(--accent-danger)]"
            }`}
          >
            {msg().text}
          </div>
        )}
      </Show>

      {/* Two-Layer Capability Matrix */}
      <div class="grid gap-4 lg:grid-cols-2">
        <Card class="p-5 space-y-3 border-[var(--accent-verified)]/30">
          <div class="flex items-center justify-between gap-2">
            <h2 class="text-base font-semibold">Layer 1 — Permissionless (No Approval)</h2>
            <Badge variant="verified">One-Way</Badge>
          </div>
          <ul class="space-y-2 text-xs text-[var(--ink-secondary)]">
            <For each={permissionlessCaps()}>
              {(c: any) => (
                <li class="flex items-start gap-2">
                  <span class="mt-0.5 h-2 w-2 shrink-0 rounded-full bg-[var(--accent-verified)]" />
                  <div>
                    <span class="font-semibold text-[var(--ink-primary)]">{c.label}</span> — {c.description}
                  </div>
                </li>
              )}
            </For>
          </ul>
        </Card>

        <Card class="p-5 space-y-3">
          <div class="flex items-center justify-between gap-2">
            <h2 class="text-base font-semibold">Layer 2 — Mutual Approval Required</h2>
            <HaloBadge>Scoped Trust</HaloBadge>
          </div>
          <ul class="space-y-2 text-xs text-[var(--ink-secondary)]">
            <For each={approvalCaps()}>
              {(c: any) => (
                <li class="flex items-start gap-2">
                  <span class="mt-0.5 h-2 w-2 shrink-0 rounded-full bg-[var(--accent-primary)]" />
                  <div>
                    <span class="font-semibold text-[var(--ink-primary)]">{c.label}</span> — {c.description}
                  </div>
                </li>
              )}
            </For>
          </ul>
        </Card>
      </div>

      {/* Layer Switcher Tabs */}
      <div
        class="inline-flex rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--surface-muted)] p-1 gap-1"
        role="tablist"
        aria-label="Federation protocol layer"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab() === "subscriptions" ? "true" : "false"}
          onClick={() => setActiveTab("subscriptions")}
          class={`cursor-pointer rounded-[var(--radius-pill)] px-4 py-1.5 text-xs font-semibold transition-colors ${
            activeTab() === "subscriptions"
              ? "bg-[var(--surface-elevated)] text-[var(--ink-primary)] shadow-soft-sm"
              : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
          }`}
        >
          One-Way Subscriptions &amp; Feeds ({subscriptions().length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab() === "partnerships" ? "true" : "false"}
          onClick={() => setActiveTab("partnerships")}
          class={`cursor-pointer rounded-[var(--radius-pill)] px-4 py-1.5 text-xs font-semibold transition-colors ${
            activeTab() === "partnerships"
              ? "bg-[var(--surface-elevated)] text-[var(--ink-primary)] shadow-soft-sm"
              : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
          }`}
        >
          Official Partnerships &amp; Trust Grants ({(data()?.peers || []).length})
        </button>
      </div>

      {/* TAB 1: Permissionless One-Way Subscriptions & Feeds */}
      <Show when={activeTab() === "subscriptions"}>
        <div class="space-y-6">
          <div class="grid gap-6 lg:grid-cols-12">
            {/* Subscribe Form */}
            <Card class="lg:col-span-6 p-5 space-y-4">
              <div class="flex items-center justify-between gap-2">
                <h2 class="text-lg font-semibold">Subscribe One-Way to a Wiki</h2>
                <Badge variant="verified">Zero Approval</Badge>
              </div>
              <p class="text-xs text-[var(--ink-secondary)]">
                Discovers <code>/.well-known/wiki-federation.json</code>, caches the remote UUID map locally, and
                optionally registers a challenge-verified HMAC-SHA256 webhook for rename/deletion/core-model pushes.
              </p>

              <form onSubmit={submitSubscription} class="space-y-3">
                <label class="block space-y-1">
                  <span class="text-xs font-medium text-[var(--ink-secondary)]">Remote Wiki Base URL</span>
                  <Input required type="url" value={subUrl()} onInput={(e) => setSubUrl(e.currentTarget.value)} />
                </label>
                <div class="grid grid-cols-2 gap-3">
                  <label class="block space-y-1">
                    <span class="text-xs font-medium text-[var(--ink-secondary)]">Interwiki Prefix</span>
                    <Input required value={subPrefix()} onInput={(e) => setSubPrefix(e.currentTarget.value)} placeholder="antora" />
                  </label>
                  <label class="block space-y-1">
                    <span class="text-xs font-medium text-[var(--ink-secondary)]">Display Name (optional)</span>
                    <Input value={subDisplayName()} onInput={(e) => setSubDisplayName(e.currentTarget.value)} placeholder="Auto-discovered" />
                  </label>
                </div>
                <div class="flex flex-wrap gap-4 pt-1 text-xs text-[var(--ink-secondary)]">
                  <label class="inline-flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={subShowFooter()} onChange={(e) => setSubShowFooter(e.currentTarget.checked)} />
                    List under informal &ldquo;Related Wikis&rdquo; footer
                  </label>
                  <label class="inline-flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={subRegisterWebhook()} onChange={(e) => setSubRegisterWebhook(e.currentTarget.checked)} />
                    Register WebSub webhook for pushes
                  </label>
                </div>
                <Button type="submit" variant="verified">
                  Subscribe &amp; Sync UUID Map
                </Button>
              </form>
            </Card>

            {/* Public Feeds & Discovery */}
            <Card class="lg:col-span-6 p-5 space-y-4">
              <div class="flex items-center justify-between gap-2">
                <h2 class="text-lg font-semibold">Public Feeds &amp; UUID Map Endpoints</h2>
                <Badge variant="outline">ETag + 304</Badge>
              </div>
              <p class="text-xs text-[var(--ink-secondary)]">
                Other wikis, aggregators, and feed readers can poll or subscribe to these unauthenticated endpoints
                without contacting an administrator.
              </p>
              <div class="space-y-2 text-xs">
                <For
                  each={[
                    { label: "UUID Map JSON", href: "/api/v1/federation/uuid-map", copy: uuidMapUrl() },
                    { label: "Delta Cursor API", href: "/api/v1/federation/uuid-map/changes?since=0", copy: deltaUrl() },
                    { label: "Atom 1.0 Feed (UUID Map & Core Model)", href: "/feeds/uuid-map.atom", copy: atomUrl() },
                    { label: "RSS 2.0 Feed (Recent Changes)", href: "/feeds/changes.rss", copy: rssUrl() },
                    { label: "Well-Known Descriptor v1.1", href: "/.well-known/wiki-federation.json", copy: `${origin()}/.well-known/wiki-federation.json` },
                  ]}
                >
                  {(item) => (
                    <div class="flex items-center justify-between gap-2 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 py-2">
                      <a href={item.href} target="_blank" rel="noopener noreferrer" class="font-medium text-[var(--accent-primary)] hover:underline truncate">
                        {item.label}
                      </a>
                      <CopyButton value={item.copy} />
                    </div>
                  )}
                </For>
              </div>

              <Show when={user()?.role === "admin"}>
                <form onSubmit={submitBumpModel} class="space-y-2 border-t border-[var(--border-subtle)] pt-3">
                  <div class="text-xs font-semibold">Broadcast Core Model Version Change</div>
                  <div class="grid grid-cols-3 gap-2">
                    <Input required value={bumpVersion()} onInput={(e) => setBumpVersion(e.currentTarget.value)} placeholder="1.1.0" class="col-span-1 font-mono text-xs" />
                    <Input value={bumpSummary()} onInput={(e) => setBumpSummary(e.currentTarget.value)} placeholder="What changed in the schema/model?" class="col-span-2 text-xs" />
                  </div>
                  <Button type="submit" size="sm" variant="secondary">
                    Bump &amp; Notify Subscribers
                  </Button>
                </form>
              </Show>
            </Card>
          </div>

          {/* Active One-Way Subscriptions */}
          <Card class="p-5 space-y-4">
            <h2 class="text-lg font-semibold">Active One-Way Subscriptions ({subscriptions().length})</h2>
            <Show
              when={subscriptions().length > 0}
              fallback={<p class="text-sm text-[var(--ink-muted)]">No one-way subscriptions yet. Add any wiki URL above — no remote admin approval needed.</p>}
            >
              <div class="overflow-x-auto rounded-[var(--radius-control)] border border-[var(--border-subtle)]">
                <table class="w-full text-sm border-collapse">
                  <thead>
                    <tr class="bg-[var(--surface-muted)] text-left text-xs">
                      <th class="p-3">Prefix</th>
                      <th class="p-3">Wiki</th>
                      <th class="p-3">Entries</th>
                      <th class="p-3">Model / Cursor</th>
                      <th class="p-3">Delivery</th>
                      <th class="p-3">Footer</th>
                      <th class="p-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    <For each={subscriptions()}>
                      {(s: any) => (
                        <tr class="border-t border-[var(--border-subtle)]">
                          <td class="p-3 font-mono text-xs">{s.prefix}:</td>
                          <td class="p-3">
                            <div class="font-medium">{s.display_name}</div>
                            <div class="text-xs text-[var(--ink-muted)]">{s.base_url}</div>
                          </td>
                          <td class="p-3 font-mono text-xs">{s.entry_count}</td>
                          <td class="p-3 font-mono text-xs">
                            v{s.remote_model_version || "?"} &middot; #{s.last_cursor}
                          </td>
                          <td class="p-3">
                            <Badge variant={s.webhook_registered ? "verified" : "outline"}>
                              {s.webhook_registered ? "Webhook + Poll" : "Poll / Feed"}
                            </Badge>
                          </td>
                          <td class="p-3 text-xs">{s.show_in_footer ? "Listed" : "Hidden"}</td>
                          <td class="p-3">
                            <Show when={user()?.role === "admin"}>
                              <div class="flex gap-1.5">
                                <Button size="sm" variant="outline" onClick={() => void syncSubscription(s.slug)}>
                                  Sync Delta
                                </Button>
                                <Button size="sm" variant="destructive" onClick={() => void removeSubscription(s.slug)}>
                                  Remove
                                </Button>
                              </div>
                            </Show>
                          </td>
                        </tr>
                      )}
                    </For>
                  </tbody>
                </table>
              </div>
            </Show>
          </Card>

          {/* Live Link Resolver Tester */}
          <Card class="p-5 space-y-3">
            <h2 class="text-base font-semibold">Live UUID &amp; Slug Link Resolver</h2>
            <form onSubmit={runResolve} class="flex flex-col sm:flex-row gap-2">
              <Input required value={resolvePrefix()} onInput={(e) => setResolvePrefix(e.currentTarget.value)} placeholder="prefix (e.g. antora)" class="sm:w-44 font-mono text-xs" />
              <Input required value={resolveTarget()} onInput={(e) => setResolveTarget(e.currentTarget.value)} placeholder="UUID, current slug, or old slug" class="flex-1 font-mono text-xs" />
              <Button type="submit" size="sm" variant="secondary">
                Resolve Target
              </Button>
            </form>
            <Show when={resolveResult()}>
              {(r) => (
                <pre class="overflow-x-auto rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-muted)] p-3 text-xs font-mono">
                  {JSON.stringify(r(), null, 2)}
                </pre>
              )}
            </Show>
          </Card>
        </div>
      </Show>

      {/* TAB 2: Approval-Gated Mutual Partnerships & Trust Grants */}
      <Show when={activeTab() === "partnerships"}>
        <div class="space-y-6">
          <div class="grid gap-6 lg:grid-cols-12">
            {/* Scoped Handshake Request */}
            <Card class="lg:col-span-6 p-5 space-y-4">
              <div class="flex items-center justify-between gap-2">
                <h2 class="text-lg font-semibold">Request Mutual Partnership</h2>
                <HaloBadge>Admin Approval</HaloBadge>
              </div>
              <form onSubmit={sendHandshake} class="space-y-3" {...({ toolname: "request_wiki_federation", tooldescription: "Request a mutual-approval scoped partnership handshake with another wiki instance" } as Record<string, string>)}>
                <label class="block space-y-1">
                  <span class="text-xs font-medium text-[var(--ink-secondary)]">Target Wiki Base URL</span>
                  <Input required type="url" value={peerUrl()} onInput={(e) => setPeerUrl(e.currentTarget.value)} />
                </label>
                <label class="block space-y-1">
                  <span class="text-xs font-medium text-[var(--ink-secondary)]">Interwiki Prefix</span>
                  <Input required value={peerPrefix()} onInput={(e) => setPeerPrefix(e.currentTarget.value)} placeholder="antora" />
                </label>
                <div class="space-y-1.5">
                  <span class="text-xs font-medium text-[var(--ink-secondary)]">Requested Trust Scopes</span>
                  <div class="grid sm:grid-cols-2 gap-1.5 text-xs">
                    <For each={approvalCaps()}>
                      {(cap: any) => (
                        <label class="flex items-center gap-2 rounded-[var(--radius-control)] border border-[var(--border-subtle)] px-2.5 py-1.5 cursor-pointer hover:bg-[var(--surface-muted)]">
                          <input
                            type="checkbox"
                            checked={selectedScopes().includes(cap.id)}
                            onChange={() => toggleScope(cap.id)}
                          />
                          <span class="truncate">{cap.label}</span>
                        </label>
                      )}
                    </For>
                  </div>
                </div>
                <label class="block space-y-1">
                  <span class="text-xs font-medium text-[var(--ink-secondary)]">Note for Remote Admin</span>
                  <Textarea class="min-h-[4.5rem]" value={note()} onInput={(e) => setNote(e.currentTarget.value)} />
                </label>
                <Button type="submit" variant="verified">
                  Send Partnership Handshake
                </Button>
              </form>
            </Card>

            {/* Zero-DNS Admin Notification Tiers */}
            <Card class="lg:col-span-6 p-5 space-y-4">
              <div class="flex items-center justify-between gap-2">
                <h2 class="text-lg font-semibold inline-flex items-center gap-2">
                  <BellIcon class="h-4 w-4 text-[var(--accent-primary)]" />
                  Zero-DNS Admin Notification Tiers
                </h2>
                <Show when={user()?.role === "admin"}>
                  <Button size="sm" variant="secondary" onClick={() => void sendTestNotification()}>
                    Send Test Alert
                  </Button>
                </Show>
              </div>
              <p class="text-xs text-[var(--ink-secondary)]">
                Notifications never include 1-click unauthenticated approve tokens — admins always review and approve
                trust grants inside this signed-in console.
              </p>
              <div class="space-y-2.5 text-xs">
                <div class="flex items-center justify-between rounded-[var(--radius-control)] border border-[var(--border-subtle)] p-3">
                  <div>
                    <div class="font-semibold">Tier 0 — In-App Admin Inbox</div>
                    <div class="text-[var(--ink-muted)]">Always active, stored in SQLite/D1, zero setup.</div>
                  </div>
                  <Badge variant="verified">Active</Badge>
                </div>
                <div class="flex items-center justify-between rounded-[var(--radius-control)] border border-[var(--border-subtle)] p-3">
                  <div>
                    <div class="font-semibold">Tier 0 — Outbound Webhook</div>
                    <div class="text-[var(--ink-muted)]"><code>ADMIN_WEBHOOK_URL</code> (ntfy.sh, Discord, Slack, Gent-Mail)</div>
                  </div>
                  <Badge variant={data()?.tiers?.tier0Webhook ? "verified" : "outline"}>
                    {data()?.tiers?.tier0Webhook ? "Configured" : "Optional"}
                  </Badge>
                </div>
                <div class="flex items-center justify-between rounded-[var(--radius-control)] border border-[var(--border-subtle)] p-3">
                  <div>
                    <div class="font-semibold">Tier 1 — Zero-DNS Email Relay / SMTP-587</div>
                    <div class="text-[var(--ink-muted)]"><code>FEDERATION_NOTIFY_RELAY_URL</code> or <code>SMTP_URL</code></div>
                  </div>
                  <Badge variant={data()?.tiers?.tier1Relay || data()?.tiers?.tier1Smtp ? "verified" : "outline"}>
                    {data()?.tiers?.tier1Relay || data()?.tiers?.tier1Smtp ? "Configured" : "Optional"}
                  </Badge>
                </div>
                <div class="flex items-center justify-between rounded-[var(--radius-control)] border border-[var(--border-subtle)] p-3">
                  <div>
                    <div class="font-semibold">Tier 2 — Official Domain Mail (SPF/DKIM/DMARC)</div>
                    <div class="text-[var(--ink-muted)]"><code>MAIL_API_KEY</code> + <code>MAIL_FROM</code> (for public user emails later)</div>
                  </div>
                  <Badge variant={data()?.tiers?.tier2DomainMail ? "verified" : "outline"}>
                    {data()?.tiers?.tier2DomainMail ? "Configured" : "Later"}
                  </Badge>
                </div>
              </div>
            </Card>
          </div>

          {/* Connected Official Partners */}
          <Card class="p-5 space-y-4">
            <h2 class="text-lg font-semibold inline-flex items-center gap-2">
              <ShieldCheckIcon class="h-4 w-4 text-[var(--accent-verified)]" />
              Official Partners &amp; Granted Scopes ({(data()?.peers || []).length})
            </h2>
            <Show
              when={(data()?.peers || []).length > 0}
              fallback={<p class="text-sm text-[var(--ink-muted)]">No mutual partnership grants active yet.</p>}
            >
              <div class="overflow-x-auto rounded-[var(--radius-control)] border border-[var(--border-subtle)]">
                <table class="w-full text-sm border-collapse">
                  <thead>
                    <tr class="bg-[var(--surface-muted)] text-left text-xs">
                      <th class="p-3">Prefix</th>
                      <th class="p-3">Instance</th>
                      <th class="p-3">Granted Scopes</th>
                      <th class="p-3">Status</th>
                      <th class="p-3">Cached Slugs</th>
                      <th class="p-3">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    <For each={data()?.peers || []}>
                      {(p: any) => (
                        <tr class="border-t border-[var(--border-subtle)]">
                          <td class="p-3 font-mono text-xs">{p.prefix}:</td>
                          <td class="p-3">
                            <div class="font-medium">{p.display_name}</div>
                            <div class="text-xs text-[var(--ink-muted)]">{p.base_url}</div>
                          </td>
                          <td class="p-3">
                            <div class="flex flex-wrap gap-1">
                              <For each={p.granted_scopes || ["official_partner"]}>
                                {(s: string) => <Badge variant="outline">{s}</Badge>}
                              </For>
                            </div>
                          </td>
                          <td class="p-3">
                            <Badge variant={p.status === "active" ? "verified" : "undocumented"}>{p.status}</Badge>
                          </td>
                          <td class="p-3 font-mono text-xs">{p.page_count}</td>
                          <td class="p-3">
                            <Show when={user()?.role === "admin" && p.status === "active"}>
                              <Button size="sm" variant="outline" onClick={() => void syncPeer(p.slug)}>
                                Sync
                              </Button>
                            </Show>
                          </td>
                        </tr>
                      )}
                    </For>
                  </tbody>
                </table>
              </div>
            </Show>
          </Card>

          {/* Admin-gated Approval Queue & Inbox */}
          <Show
            when={user()?.role === "admin"}
            fallback={
              <Card class="p-6 text-center space-y-3">
                <p class="text-sm text-[var(--ink-secondary)]">
                  Sign in as an administrator to review pending partnership handshakes and read the notification inbox.
                </p>
                <Button onClick={() => openAuthModal("login")}>Admin Sign In</Button>
              </Card>
            }
          >
            <div class="grid gap-6 lg:grid-cols-2">
              <Card class="p-5 space-y-3">
                <h2 class="text-lg font-semibold">Handshake Queue ({handshakes().length})</h2>
                <For each={handshakes()} fallback={<p class="text-xs text-[var(--ink-muted)]">No handshakes recorded yet.</p>}>
                  {(h: any) => (
                    <div class="rounded-[var(--radius-control)] border border-[var(--border-subtle)] p-3 space-y-2">
                      <div class="flex items-center justify-between gap-2">
                        <span class="text-sm font-medium">{h.peer_name}</span>
                        <Badge variant={h.status === "approved" ? "verified" : h.status === "pending" ? "undocumented" : "danger"}>
                          {h.status}
                        </Badge>
                      </div>
                      <div class="text-xs text-[var(--ink-muted)] font-mono">
                        {h.direction} &middot; {h.proposed_prefix}: &middot; {h.peer_url}
                      </div>
                      <div class="flex flex-wrap gap-1">
                        <For each={h.requested_scopes || ["official_partner"]}>
                          {(s: string) => <Badge variant="outline">req: {s}</Badge>}
                        </For>
                        <For each={h.granted_scopes || []}>
                          {(s: string) => <Badge variant="verified">granted: {s}</Badge>}
                        </For>
                      </div>
                      <Show when={h.direction === "inbound" && h.status === "pending"}>
                        <div class="flex gap-2 pt-1">
                          <Button size="sm" variant="verified" onClick={() => void reviewHandshake(h.id, "approve", h.requested_scopes)}>
                            Approve Requested Scopes
                          </Button>
                          <Button size="sm" variant="destructive" onClick={() => void reviewHandshake(h.id, "reject")}>
                            Reject
                          </Button>
                        </div>
                      </Show>
                    </div>
                  )}
                </For>
              </Card>

              <Card class="p-5 space-y-3">
                <h2 class="text-lg font-semibold">Admin Inbox ({notifications().length})</h2>
                <For each={notifications()} fallback={<p class="text-xs text-[var(--ink-muted)]">No admin notifications yet.</p>}>
                  {(n: any) => (
                    <div class="rounded-[var(--radius-control)] border border-[var(--border-subtle)] p-3 space-y-1">
                      <div class="flex items-center justify-between gap-2">
                        <span class="text-sm font-medium">{n.title}</span>
                        <Badge variant="outline">
                          {n.delivery_channel} ({n.delivery_status})
                        </Badge>
                      </div>
                      <p class="text-xs text-[var(--ink-secondary)]">{n.body}</p>
                    </div>
                  )}
                </For>
              </Card>
            </div>
          </Show>
        </div>
      </Show>

      <Card class="p-5 space-y-3">
        <div class="eyebrow">Interwiki Link Syntax (Rename-Safe UUID + Classic Slug)</div>
        <CodeBlock
          code={[
            {
              label: "Interwiki Link",
              language: "markdown",
              code: `Rename-safe UUID link: [[antora@550e8400-e29b-41d4-a716-446655440000|Antora Main Page]]\nClassic slug link:     [[antora:Main_Page|Antora Supplemental Wiki]]`,
            },
          ]}
        />
      </Card>
    </div>
  );
}
