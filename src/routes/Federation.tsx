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
  const [data, setData] = createSignal<any>(null);
  const [handshakes, setHandshakes] = createSignal<any[]>([]);
  const [notifications, setNotifications] = createSignal<any[]>([]);
  const [peerUrl, setPeerUrl] = createSignal("https://wiki.antora-supplemental.org");
  const [peerPrefix, setPeerPrefix] = createSignal("antora");
  const [note, setNote] = createSignal("Cross-linking Windows & Antora ecosystem reference pages.");
  const [statusMsg, setStatusMsg] = createSignal<string | null>(null);

  const loadAll = async () => {
    const res = await fetch("/api/v1/federation/peers");
    if (res.ok) setData(await res.json());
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

  const sendHandshake = async (e: Event) => {
    e.preventDefault();
    if (!user() || user()?.role !== "admin") {
      openAuthModal("login");
      return;
    }
    setStatusMsg(null);
    const res = await fetch("/api/v1/federation/handshake/outbound", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        targetPeerUrl: peerUrl(),
        proposedPrefixForTarget: peerPrefix(),
        note: note(),
      }),
    });
    const out = await res.json();
    setStatusMsg(res.ok ? `Handshake request sent to ${peerUrl()} (pending remote admin approval).` : out.error || "Request failed.");
    await loadAll();
  };

  const reviewHandshake = async (id: string, action: "approve" | "reject") => {
    const res = await fetch(`/api/v1/federation/handshake/${encodeURIComponent(id)}/${action}`, { method: "POST" });
    const out = await res.json();
    setStatusMsg(res.ok ? `Handshake ${action}d.` : out.error || "Action failed.");
    await loadAll();
  };

  const syncPeer = async (slug: string) => {
    const res = await fetch(`/api/v1/federation/peers/${encodeURIComponent(slug)}/sync`, { method: "POST" });
    const out = await res.json();
    setStatusMsg(res.ok ? `Synced ${out.syncedCount} slugs from ${slug}.` : out.error || "Sync failed.");
    await loadAll();
  };

  const sendTestNotification = async () => {
    const res = await fetch("/api/v1/admin/notifications/test", { method: "POST" });
    const out = await res.json();
    setStatusMsg(res.ok ? `Test notification stored via channel "${out.channel}" (${out.status}).` : out.error || "Failed.");
    await loadAll();
  };

  return (
    <div class="mswiki-container py-8 space-y-8">
      <Title>Wiki Federation Protocol v1 — MSWiki</Title>
      <Meta
        name="description"
        content="Connect independent MSWiki and antora-wiki instances with mutual-approval handshakes and zero-DNS admin notification tiers."
      />

      <div class="space-y-2 border-b border-[var(--border-subtle)] pb-5">
        <div class="eyebrow inline-flex items-center gap-1.5">
          <GlobeIcon class="h-3.5 w-3.5 text-[var(--accent-verified)]" />
          Interwiki Protocol v1
        </div>
        <h1 class="text-3xl font-bold tracking-tight">Wiki Federation &amp; Zero-DNS Admin Inbox</h1>
        <p class="max-w-3xl text-sm text-[var(--ink-secondary)]">
          Independent wikis can request a mutual handshake to share page slug manifests and keep{" "}
          <code>[[peer:Page_Title]]</code> cross-links synchronized. Every link request requires{" "}
          <strong>admin sign-in approval</strong> — notifications never contain 1-click unauthenticated approve tokens.
        </p>
      </div>

      <Show when={statusMsg()}>
        <div class="rounded-[var(--radius-control)] border border-[var(--accent-verified)]/35 bg-[var(--accent-verified-soft)] px-4 py-2.5 text-sm text-[var(--accent-verified)]">
          {statusMsg()}
        </div>
      </Show>

      <div class="grid gap-6 lg:grid-cols-12">
        {/* Send Request + Descriptor */}
        <Card class="lg:col-span-6 p-5 space-y-4">
          <div class="flex items-center justify-between gap-2">
            <h2 class="text-lg font-semibold">Request Peer Connection</h2>
            <HaloBadge>Mutual Handshake</HaloBadge>
          </div>
          <div class="flex items-center justify-between gap-2 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 py-2 text-xs">
            <code class="truncate">{data()?.descriptorUrl || "/.well-known/wiki-federation.json"}</code>
            <CopyButton value={data()?.descriptorUrl || "/.well-known/wiki-federation.json"} />
          </div>

          <form onSubmit={sendHandshake} class="space-y-3" {...({ toolname: "request_wiki_federation", tooldescription: "Request a mutual-approval federation handshake with another wiki instance" } as Record<string, string>)}>
            <label class="block space-y-1">
              <span class="text-xs font-medium text-[var(--ink-secondary)]">Target Wiki Base URL</span>
              <Input required type="url" value={peerUrl()} onInput={(e) => setPeerUrl(e.currentTarget.value)} />
            </label>
            <label class="block space-y-1">
              <span class="text-xs font-medium text-[var(--ink-secondary)]">Interwiki Prefix</span>
              <Input required value={peerPrefix()} onInput={(e) => setPeerPrefix(e.currentTarget.value)} placeholder="antora" />
            </label>
            <label class="block space-y-1">
              <span class="text-xs font-medium text-[var(--ink-secondary)]">Note for Remote Admin</span>
              <Textarea class="min-h-[4.5rem]" value={note()} onInput={(e) => setNote(e.currentTarget.value)} />
            </label>
            <Button type="submit" variant="verified">
              Send Handshake Request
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
            No DNS records required to notify admins about incoming peer requests. Upgrade tiers only when you want
            official domain-branded mail sent to general users.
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

      {/* Connected Peers */}
      <Card class="p-5 space-y-4">
        <div class="flex items-center justify-between gap-2">
          <h2 class="text-lg font-semibold inline-flex items-center gap-2">
            <ShieldCheckIcon class="h-4 w-4 text-[var(--accent-verified)]" />
            Connected Peers ({(data()?.peers || []).length})
          </h2>
        </div>
        <Show
          when={(data()?.peers || []).length > 0}
          fallback={<p class="text-sm text-[var(--ink-muted)]">No federated peers connected yet. Pair with <code>https://wiki.antora-supplemental.org</code> or another local instance above.</p>}
        >
          <div class="overflow-x-auto rounded-[var(--radius-control)] border border-[var(--border-subtle)]">
            <table class="w-full text-sm border-collapse">
              <thead>
                <tr class="bg-[var(--surface-muted)] text-left text-xs">
                  <th class="p-3">Prefix</th>
                  <th class="p-3">Instance</th>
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
              Sign in as an administrator to review pending federation handshakes and read the notification inbox.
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
                  <Show when={h.direction === "inbound" && h.status === "pending"}>
                    <div class="flex gap-2 pt-1">
                      <Button size="sm" variant="verified" onClick={() => void reviewHandshake(h.id, "approve")}>
                        Approve &amp; Link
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

      <Card class="p-5 space-y-3">
        <div class="eyebrow">Syntax Example</div>
        <CodeBlock
          code={[
            {
              label: "Interwiki Link",
              language: "markdown",
              code: `See [[antora:Main_Page|Antora Supplemental Wiki]] for the partner documentation hub.\nOr [[mswiki:WinSxS_and_Component_Store|WinSxS & Component Store]] from any peer instance.`,
            },
          ]}
        />
      </Card>
    </div>
  );
}
