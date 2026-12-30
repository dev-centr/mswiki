import { createSignal, For, onSettled, Show } from "solid-js";
import { CodeBlock, CopyButton, HaloBadge } from "@hci-nerdz/cult-ui-solid";
import { useAuth } from "~/components/AppShell";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card } from "~/components/ui/card";
import { Input, Textarea } from "~/components/ui/input";
import { BellIcon, GlobeIcon, ShieldCheckIcon, SubInboundArrowBlock, SubMutualArrowBlock, SubOutboundArrowBlock } from "~/components/ui/icons";

export function FederationAdminWorkbench() {
  const { user, openAuthModal } = useAuth();
  const [activeTab, setActiveTab] = createSignal<"subscriptions" | "partnerships">("subscriptions");
  const [data, setData] = createSignal<any>(null);
  const [handshakes, setHandshakes] = createSignal<any[]>([]);
  const [notifications, setNotifications] = createSignal<any[]>([]);
  const [statusMsg, setStatusMsg] = createSignal<{ kind: "ok" | "err"; text: string } | null>(null);

  const [subUrl, setSubUrl] = createSignal("https://wiki.antora-supplemental.org");
  const [subPrefix, setSubPrefix] = createSignal("antora");
  const [subDisplayName, setSubDisplayName] = createSignal("");
  const [subShowFooter, setSubShowFooter] = createSignal(true);
  const [subRegisterWebhook, setSubRegisterWebhook] = createSignal(true);

  const [bumpVersion, setBumpVersion] = createSignal("");
  const [bumpSummary, setBumpSummary] = createSignal("");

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
  const friends = () => data()?.friends || [];
  const subscribedTo = () => data()?.subscribedTo || [];
  const subscribers = () => data()?.subscribers || [];
  const friendUrlSet = () => new Set(friends().map((f: any) => String(f.base_url || "").replace(/\/+$/, "").toLowerCase()));
  const origin = () => (typeof window !== "undefined" ? window.location.origin : "");

  return (
    <div class="space-y-6">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-2">
          <span class="eyebrow inline-flex items-center gap-1.5">
            <GlobeIcon class="h-3.5 w-3.5 text-[var(--accent-verified)]" />
            Federation Protocol v{data()?.protocolVersion || "1.1"}
          </span>
          <Badge variant="outline">Core Model v{data()?.coreModelVersion || "1.0.0"}</Badge>
          <Badge variant="verified">{data()?.webhookCount ?? 0} Active Webhook Subscriber(s)</Badge>
        </div>
        <a href="/federation" class="text-xs font-medium text-[var(--accent-primary)] hover:underline no-underline">
          View public Connected Wikis page →
        </a>
      </div>

      <Show when={statusMsg()}>
        {(msg) => (
          <div
            class={`rounded-[var(--radius-control)] border px-4 py-2.5 text-xs ${
              msg().kind === "ok"
                ? "border-[var(--accent-verified)]/35 bg-[var(--accent-verified-soft)] text-[var(--accent-verified)]"
                : "border-[var(--accent-danger)]/35 bg-[var(--accent-danger-soft)] text-[var(--accent-danger)]"
            }`}
          >
            {msg().text}
          </div>
        )}
      </Show>

      <div class="inline-flex rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--surface-muted)] p-1 gap-1" role="tablist">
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
          Subscriptions &amp; Feeds ({subscriptions().length})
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
          Partnerships &amp; Inbox ({(data()?.peers || []).length})
        </button>
      </div>

      <Show when={activeTab() === "subscriptions"}>
        <div class="space-y-6">
          <div class="grid gap-6 lg:grid-cols-12">
            <Card class="lg:col-span-6 p-5 space-y-4">
              <div class="flex items-center justify-between gap-2">
                <h3 class="text-base font-semibold">Subscribe One-Way to a Wiki</h3>
                <Badge variant="verified">Zero Approval</Badge>
              </div>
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
                    List under footer Related Wikis
                  </label>
                  <label class="inline-flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={subRegisterWebhook()} onChange={(e) => setSubRegisterWebhook(e.currentTarget.checked)} />
                    Register WebSub webhook
                  </label>
                </div>
                <Button type="submit" variant="verified" size="sm">Subscribe &amp; Sync UUID Map</Button>
              </form>
            </Card>

            <Card class="lg:col-span-6 p-5 space-y-4">
              <div class="flex items-center justify-between gap-2">
                <h3 class="text-base font-semibold">Public Feeds &amp; Endpoints</h3>
                <Badge variant="outline">ETag + 304</Badge>
              </div>
              <div class="space-y-2 text-xs">
                <For
                  each={[
                    { label: "UUID Map JSON", href: "/api/v1/federation/uuid-map", copy: `${origin()}/api/v1/federation/uuid-map` },
                    { label: "Delta Cursor API", href: "/api/v1/federation/uuid-map/changes?since=0", copy: `${origin()}/api/v1/federation/uuid-map/changes?since=0` },
                    { label: "Atom 1.0 Feed", href: "/feeds/uuid-map.atom", copy: `${origin()}/feeds/uuid-map.atom` },
                    { label: "RSS 2.0 Feed", href: "/feeds/changes.rss", copy: `${origin()}/feeds/changes.rss` },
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
              <form onSubmit={submitBumpModel} class="space-y-2 border-t border-[var(--border-subtle)] pt-3">
                <div class="text-xs font-semibold">Broadcast Core Model Version Change</div>
                <div class="grid grid-cols-3 gap-2">
                  <Input required value={bumpVersion()} onInput={(e) => setBumpVersion(e.currentTarget.value)} placeholder="1.1.0" class="col-span-1 font-mono text-xs" />
                  <Input value={bumpSummary()} onInput={(e) => setBumpSummary(e.currentTarget.value)} placeholder="Summary of model update" class="col-span-2 text-xs" />
                </div>
                <Button type="submit" size="sm" variant="secondary">Bump &amp; Notify Subscribers</Button>
              </form>
            </Card>
          </div>

          <Card class="p-5 space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h3 class="text-base font-semibold">Outbound Subscriptions ({subscriptions().length})</h3>
              <div class="flex flex-wrap items-center gap-3 text-xs text-[var(--ink-muted)]">
                <span class="inline-flex items-center gap-1.5">
                  <SubMutualArrowBlock class="h-3.5 w-7" />
                  Friend Wikis: <strong class="text-[var(--ink-primary)]">{friends().length}</strong>
                </span>
                <span class="inline-flex items-center gap-1.5">
                  <SubOutboundArrowBlock class="h-3.5 w-7 text-[#0078D4] dark:text-[#4CC2FF]" />
                  Subscribed To: <strong class="text-[var(--ink-primary)]">{subscribedTo().length}</strong>
                </span>
              </div>
            </div>
            <Show when={subscriptions().length > 0} fallback={<p class="text-xs text-[var(--ink-muted)]">No outbound subscriptions yet.</p>}>
              <div class="overflow-x-auto rounded-[var(--radius-control)] border border-[var(--border-subtle)]">
                <table class="w-full text-xs border-collapse">
                  <thead>
                    <tr class="bg-[var(--surface-muted)] text-left">
                      <th class="p-2.5">Type</th>
                      <th class="p-2.5">Prefix</th>
                      <th class="p-2.5">Wiki</th>
                      <th class="p-2.5">Entries</th>
                      <th class="p-2.5">Delivery</th>
                      <th class="p-2.5">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    <For each={subscriptions()}>
                      {(s: any) => {
                        const isFriend = () => friendUrlSet().has(String(s.base_url || "").replace(/\/+$/, "").toLowerCase());
                        return (
                          <tr class="border-t border-[var(--border-subtle)]">
                            <td class="p-2.5">
                              <Show
                                when={isFriend()}
                                fallback={
                                  <span class="inline-flex items-center gap-1.5 whitespace-nowrap">
                                    <SubOutboundArrowBlock class="h-3.5 w-7 text-[#0078D4] dark:text-[#4CC2FF]" />
                                    Subscribed To
                                  </span>
                                }
                              >
                                <span class="inline-flex items-center gap-1.5 whitespace-nowrap">
                                  <SubMutualArrowBlock class="h-3.5 w-7" />
                                  Friend Wiki
                                </span>
                              </Show>
                            </td>
                            <td class="p-2.5 font-mono">{s.prefix}:</td>
                            <td class="p-2.5"><div class="font-medium">{s.display_name}</div><div class="text-[var(--ink-muted)]">{s.base_url}</div></td>
                            <td class="p-2.5 font-mono">{s.entry_count}</td>
                            <td class="p-2.5"><Badge variant={s.webhook_registered ? "verified" : "outline"}>{s.webhook_registered ? "Webhook + Poll" : "Poll / Feed"}</Badge></td>
                            <td class="p-2.5">
                              <div class="flex gap-1.5">
                                <Button size="sm" variant="outline" onClick={() => void syncSubscription(s.slug)}>Sync Delta</Button>
                                <Button size="sm" variant="destructive" onClick={() => void removeSubscription(s.slug)}>Remove</Button>
                              </div>
                            </td>
                          </tr>
                        );
                      }}
                    </For>
                  </tbody>
                </table>
              </div>
            </Show>
          </Card>

          <Card class="p-5 space-y-3">
            <div class="flex items-center gap-2.5">
              <SubInboundArrowBlock class="h-4 w-8 text-[#107C10] dark:text-[#54B054]" />
              <h3 class="text-base font-semibold">Incoming Subscribers ({subscribers().length})</h3>
            </div>
            <Show when={subscribers().length > 0} fallback={<p class="text-xs text-[var(--ink-muted)]">No one-way inbound subscribers yet. Mutual subscribers appear as Friend Wikis above.</p>}>
              <div class="overflow-x-auto rounded-[var(--radius-control)] border border-[var(--border-subtle)]">
                <table class="w-full text-xs border-collapse">
                  <thead>
                    <tr class="bg-[var(--surface-muted)] text-left">
                      <th class="p-2.5">Prefix</th>
                      <th class="p-2.5">Wiki</th>
                      <th class="p-2.5">Last Notified</th>
                    </tr>
                  </thead>
                  <tbody>
                    <For each={subscribers()}>
                      {(sub: any) => (
                        <tr class="border-t border-[var(--border-subtle)]">
                          <td class="p-2.5 font-mono">{sub.prefix ? `${sub.prefix}:` : "—"}</td>
                          <td class="p-2.5"><div class="font-medium">{sub.display_name}</div><div class="text-[var(--ink-muted)]">{sub.base_url}</div></td>
                          <td class="p-2.5 font-mono text-[var(--ink-muted)]">{sub.last_notified_at ? String(sub.last_notified_at).slice(0, 10) : "—"}</td>
                        </tr>
                      )}
                    </For>
                  </tbody>
                </table>
              </div>
            </Show>
          </Card>

          <Card class="p-5 space-y-2">
            <div class="eyebrow">Interwiki Link Syntax</div>
            <CodeBlock code={[{ label: "Interwiki Link", language: "markdown", code: `Rename-safe UUID link: [[antora@550e8400-e29b-41d4-a716-446655440000|Antora Main Page]]\nClassic slug link:     [[antora:Main_Page|Antora Supplemental Wiki]]` }]} />
          </Card>
        </div>
      </Show>

      <Show when={activeTab() === "partnerships"}>
        <div class="space-y-6">
          <div class="grid gap-6 lg:grid-cols-12">
            <Card class="lg:col-span-6 p-5 space-y-4">
              <div class="flex items-center justify-between gap-2">
                <h3 class="text-base font-semibold">Request Mutual Partnership</h3>
                <HaloBadge>Admin Approval</HaloBadge>
              </div>
              <form onSubmit={sendHandshake} class="space-y-3">
                <label class="block space-y-1">
                  <span class="text-xs font-medium text-[var(--ink-secondary)]">Target Wiki Base URL</span>
                  <Input required type="url" value={peerUrl()} onInput={(e) => setPeerUrl(e.currentTarget.value)} />
                </label>
                <label class="block space-y-1">
                  <span class="text-xs font-medium text-[var(--ink-secondary)]">Interwiki Prefix</span>
                  <Input required value={peerPrefix()} onInput={(e) => setPeerPrefix(e.currentTarget.value)} />
                </label>
                <div class="space-y-1.5">
                  <span class="text-xs font-medium text-[var(--ink-secondary)]">Requested Trust Scopes</span>
                  <div class="grid sm:grid-cols-2 gap-1.5 text-xs">
                    <For each={approvalCaps()}>
                      {(cap: any) => (
                        <label class="flex items-center gap-2 rounded-[var(--radius-control)] border border-[var(--border-subtle)] px-2.5 py-1.5 cursor-pointer hover:bg-[var(--surface-muted)]">
                          <input type="checkbox" checked={selectedScopes().includes(cap.id)} onChange={() => toggleScope(cap.id)} />
                          <span class="truncate">{cap.label}</span>
                        </label>
                      )}
                    </For>
                  </div>
                </div>
                <label class="block space-y-1">
                  <span class="text-xs font-medium text-[var(--ink-secondary)]">Note for Remote Admin</span>
                  <Textarea class="min-h-[4rem]" value={note()} onInput={(e) => setNote(e.currentTarget.value)} />
                </label>
                <Button type="submit" variant="verified" size="sm">Send Partnership Handshake</Button>
              </form>
            </Card>

            <Card class="lg:col-span-6 p-5 space-y-4">
              <div class="flex items-center justify-between gap-2">
                <h3 class="text-base font-semibold inline-flex items-center gap-2">
                  <BellIcon class="h-4 w-4 text-[var(--accent-primary)]" />
                  Zero-DNS Admin Notification Tiers
                </h3>
                <Button size="sm" variant="secondary" onClick={() => void sendTestNotification()}>Send Test Alert</Button>
              </div>
              <div class="space-y-2 text-xs">
                <div class="flex items-center justify-between rounded-[var(--radius-control)] border border-[var(--border-subtle)] p-2.5">
                  <div><div class="font-semibold">Tier 0 — In-App Inbox</div><div class="text-[var(--ink-muted)]">Always active, stored in SQLite/D1.</div></div>
                  <Badge variant="verified">Active</Badge>
                </div>
                <div class="flex items-center justify-between rounded-[var(--radius-control)] border border-[var(--border-subtle)] p-2.5">
                  <div><div class="font-semibold">Tier 0 — Outbound Webhook</div><div class="text-[var(--ink-muted)]"><code>ADMIN_WEBHOOK_URL</code></div></div>
                  <Badge variant={data()?.tiers?.tier0Webhook ? "verified" : "outline"}>{data()?.tiers?.tier0Webhook ? "Configured" : "Optional"}</Badge>
                </div>
                <div class="flex items-center justify-between rounded-[var(--radius-control)] border border-[var(--border-subtle)] p-2.5">
                  <div><div class="font-semibold">Tier 1 — Relay / SMTP-587</div><div class="text-[var(--ink-muted)]"><code>FEDERATION_NOTIFY_RELAY_URL</code> / <code>SMTP_URL</code></div></div>
                  <Badge variant={data()?.tiers?.tier1Relay || data()?.tiers?.tier1Smtp ? "verified" : "outline"}>{data()?.tiers?.tier1Relay || data()?.tiers?.tier1Smtp ? "Configured" : "Optional"}</Badge>
                </div>
              </div>
              <Show when={permissionlessCaps().length > 0}>
                <div class="border-t border-[var(--border-subtle)] pt-3 text-xs text-[var(--ink-muted)]">
                  Permissionless capabilities active: {permissionlessCaps().map((c: any) => c.label).join(" · ")}.
                </div>
              </Show>
            </Card>
          </div>

          <div class="grid gap-6 lg:grid-cols-2">
            <Card class="p-5 space-y-3">
              <h3 class="text-base font-semibold inline-flex items-center gap-2">
                <ShieldCheckIcon class="h-4 w-4 text-[var(--accent-verified)]" />
                Handshake Queue ({handshakes().length})
              </h3>
              <For each={handshakes()} fallback={<p class="text-xs text-[var(--ink-muted)]">No handshakes recorded yet.</p>}>
                {(h: any) => (
                  <div class="rounded-[var(--radius-control)] border border-[var(--border-subtle)] p-3 space-y-2">
                    <div class="flex items-center justify-between gap-2">
                      <span class="text-sm font-medium">{h.peer_name}</span>
                      <Badge variant={h.status === "approved" ? "verified" : h.status === "pending" ? "undocumented" : "danger"}>{h.status}</Badge>
                    </div>
                    <div class="text-xs text-[var(--ink-muted)] font-mono">{h.direction} · {h.proposed_prefix}: · {h.peer_url}</div>
                    <Show when={h.direction === "inbound" && h.status === "pending"}>
                      <div class="flex gap-2">
                        <Button size="sm" variant="verified" onClick={() => void reviewHandshake(h.id, "approve", h.requested_scopes)}>Approve</Button>
                        <Button size="sm" variant="destructive" onClick={() => void reviewHandshake(h.id, "reject")}>Reject</Button>
                      </div>
                    </Show>
                  </div>
                )}
              </For>
            </Card>

            <Card class="p-5 space-y-3">
              <h3 class="text-base font-semibold">Admin Inbox ({notifications().length})</h3>
              <For each={notifications()} fallback={<p class="text-xs text-[var(--ink-muted)]">No admin notifications yet.</p>}>
                {(n: any) => (
                  <div class="rounded-[var(--radius-control)] border border-[var(--border-subtle)] p-3 space-y-1">
                    <div class="flex items-center justify-between gap-2">
                      <span class="text-xs font-semibold">{n.title}</span>
                      <Badge variant="outline">{n.delivery_channel} ({n.delivery_status})</Badge>
                    </div>
                    <p class="text-xs text-[var(--ink-secondary)]">{n.body}</p>
                  </div>
                )}
              </For>
            </Card>
          </div>

          <Card class="p-5 space-y-3">
            <h3 class="text-base font-semibold">Official Partners ({(data()?.peers || []).length})</h3>
            <Show when={(data()?.peers || []).length > 0} fallback={<p class="text-xs text-[var(--ink-muted)]">No mutual partnership grants active yet.</p>}>
              <div class="overflow-x-auto rounded-[var(--radius-control)] border border-[var(--border-subtle)]">
                <table class="w-full text-xs border-collapse">
                  <thead>
                    <tr class="bg-[var(--surface-muted)] text-left">
                      <th class="p-2.5">Prefix</th>
                      <th class="p-2.5">Instance</th>
                      <th class="p-2.5">Status</th>
                      <th class="p-2.5">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    <For each={data()?.peers || []}>
                      {(p: any) => (
                        <tr class="border-t border-[var(--border-subtle)]">
                          <td class="p-2.5 font-mono">{p.prefix}:</td>
                          <td class="p-2.5"><div class="font-medium">{p.display_name}</div><div class="text-[var(--ink-muted)]">{p.base_url}</div></td>
                          <td class="p-2.5"><Badge variant={p.status === "active" ? "verified" : "undocumented"}>{p.status}</Badge></td>
                          <td class="p-2.5"><Button size="sm" variant="outline" onClick={() => void syncPeer(p.slug)}>Sync</Button></td>
                        </tr>
                      )}
                    </For>
                  </tbody>
                </table>
              </div>
            </Show>
          </Card>
        </div>
      </Show>
    </div>
  );
}
