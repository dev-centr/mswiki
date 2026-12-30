import { Meta, Title } from "@solidjs/meta";
import { createEffect, createSignal, For, onSettled, Show } from "solid-js";
import { useAuth } from "~/components/AppShell";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card } from "~/components/ui/card";
import { Input, Textarea } from "~/components/ui/input";
import { BellIcon, GlobeIcon, ShieldCheckIcon, TerminalIcon } from "~/components/ui/icons";
import { PipelineWorkbench } from "~/routes/Pipeline";

type AdminTab = "setup" | "digest" | "pipeline" | "inbox";

export default function AdminPage() {
  const { user, hasUsers, openAuthModal } = useAuth();
  const [tab, setTab] = createSignal<AdminTab>("setup");
  const [overview, setOverview] = createSignal<any>(null);
  const [health, setHealth] = createSignal<any>(null);
  const [notifications, setNotifications] = createSignal<any[]>([]);
  const [handshakes, setHandshakes] = createSignal<any[]>([]);
  const [statusMsg, setStatusMsg] = createSignal<{ kind: "ok" | "err"; text: string } | null>(null);
  const [busy, setBusy] = createSignal(false);
  const [exportedDigest, setExportedDigest] = createSignal("");
  const [importDigest, setImportDigest] = createSignal("");
  const [digestAnalysis, setDigestAnalysis] = createSignal<any>(null);

  const isAdmin = () => user()?.role === "admin";

  const loadAdminData = async () => {
    if (!isAdmin()) return;
    const [ovRes, hRes, nRes, hsRes] = await Promise.all([
      fetch("/api/v1/overview"),
      fetch("/healthz"),
      fetch("/api/v1/admin/notifications"),
      fetch("/api/v1/federation/handshakes"),
    ]);
    if (ovRes.ok) setOverview(await ovRes.json());
    if (hRes.ok) setHealth(await hRes.json());
    if (nRes.ok) setNotifications((await nRes.json()).notifications || []);
    if (hsRes.ok) setHandshakes((await hsRes.json()).handshakes || []);
  };

  onSettled(() => {
    if (typeof window !== "undefined") {
      const q = new URLSearchParams(window.location.search).get("tab");
      if (q === "inbox" || q === "pipeline" || q === "setup" || q === "digest") {
        setTab(q);
      }
    }
  });

  createEffect(
    () => user()?.role === "admin",
    (ok) => {
      if (typeof window === "undefined") return;
      if (ok) {
        void loadAdminData();
      } else {
        setNotifications([]);
        setHandshakes([]);
      }
    }
  );

  const sendTestNotification = async () => {
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/v1/admin/notifications/test", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setStatusMsg({ kind: "err", text: data.error || "Failed to send test notification." });
      } else {
        setStatusMsg({ kind: "ok", text: "Test notification delivered to the admin inbox." });
        await loadAdminData();
      }
    } finally {
      setBusy(false);
    }
  };

  const approveHandshake = async (id: string) => {
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await fetch(`/api/v1/federation/handshake/${encodeURIComponent(id)}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusMsg({ kind: "err", text: data.error || "Approval failed." });
      } else {
        setStatusMsg({ kind: "ok", text: `Approved federation handshake ${id}.` });
        await loadAdminData();
      }
    } finally {
      setBusy(false);
    }
  };

  const exportDigest = async () => {
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/v1/config/digest/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusMsg({ kind: "err", text: data.error || "Digest export failed." });
      } else {
        setExportedDigest(JSON.stringify(data.digest, null, 2));
        setStatusMsg({
          kind: "ok",
          text: `Exported signed digest (engine v${data.digest.engineVersion}, schema v${data.digest.schemaVersion}).`,
        });
      }
    } finally {
      setBusy(false);
    }
  };

  const inspectDigest = async () => {
    setBusy(true);
    setStatusMsg(null);
    setDigestAnalysis(null);
    try {
      const res = await fetch("/api/v1/config/digest/inspect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ digest: importDigest() }),
      });
      setDigestAnalysis(await res.json());
    } finally {
      setBusy(false);
    }
  };

  const applyDigest = async () => {
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/v1/config/digest/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ digest: importDigest() }),
      });
      const data = await res.json();
      setDigestAnalysis(data.analysis || null);
      setStatusMsg({
        kind: res.ok ? "ok" : "err",
        text: res.ok
          ? `Applied ${data.analysis?.willImport?.length ?? 0} compatible setting(s).`
          : data.error || "Digest could not be applied.",
      });
    } finally {
      setBusy(false);
    }
  };

  const unreadCount = () => notifications().filter((n) => !n.is_read).length;
  const pendingHandshakes = () => handshakes().filter((h) => h.status === "pending_local");

  const tabs: Array<{ id: AdminTab; label: string }> = [
    { id: "setup", label: "Setup & Discovery" },
    { id: "digest", label: "Config Digest" },
    { id: "pipeline", label: "Seeding Pipeline" },
    { id: "inbox", label: "Federation & Inbox" },
  ];

  return (
    <div class="mswiki-container py-8 sm:py-10 space-y-6">
      <Title>Admin Panel — MSWiki</Title>
      <Meta name="description" content="Site owner setup checklist, seeding pipeline, and federation approval inbox for MSWiki." />

      <Show
        when={isAdmin()}
        fallback={
          <Card class="mx-auto max-w-xl p-6 sm:p-8 space-y-4">
            <div class="eyebrow inline-flex items-center gap-1.5">
              <TerminalIcon class="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              Owner Console
            </div>
            <h1 class="text-2xl font-bold tracking-tight">Admin Panel</h1>
            <p class="text-sm leading-relaxed text-[var(--ink-secondary)]">
              Sign in as an administrator to manage instance setup and discovery, run the deterministic seeding
              pipeline, and review federation handshake approvals or notifications.
            </p>
            <div class="flex flex-wrap gap-2 pt-1">
              <Button size="sm" onClick={() => openAuthModal(hasUsers() ? "login" : "register")}>
                {hasUsers() ? "Sign in" : "Create admin account"}
              </Button>
              <a href="/about" class="no-underline">
                <Button variant="outline" size="sm">
                  How MSWiki works
                </Button>
              </a>
            </div>
          </Card>
        }
      >
        <div class="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
          <div class="space-y-1.5">
            <div class="flex items-center gap-2">
              <span class="eyebrow inline-flex items-center gap-1.5">
                <TerminalIcon class="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                Owner Console
              </span>
              <Badge variant="verified">Admin</Badge>
            </div>
            <h1 class="text-3xl font-bold tracking-tight">Admin Panel</h1>
            <p class="text-sm text-[var(--ink-secondary)]">
              Setup checklist, ingestion tooling, and federation approvals separated from the reader-facing wiki.
            </p>
          </div>
          <div class="flex flex-wrap gap-2">
            <a href="/federation" class="no-underline">
              <Button variant="outline" size="sm">
                <GlobeIcon class="h-3.5 w-3.5" /> Federation Settings
              </Button>
            </a>
            <a href="/.well-known/wiki-federation.json" target="_blank" rel="noopener noreferrer" class="no-underline">
              <Button variant="secondary" size="sm">
                Descriptor JSON ↗
              </Button>
            </a>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-1 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-muted)] p-1 w-fit" role="tablist" aria-label="Admin sections">
          <For each={tabs}>
            {(item) => {
              const active = () => tab() === item.id;
              return (
                <button
                  type="button"
                  role="tab"
                  aria-selected={active() ? "true" : "false"}
                  onClick={() => setTab(item.id)}
                  class={`cursor-pointer rounded-[calc(var(--radius-control)-2px)] px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors ${
                    active()
                      ? "bg-[var(--surface-elevated)] text-[var(--ink-primary)] shadow-soft-sm"
                      : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  {item.label}
                  <Show when={item.id === "inbox" && (unreadCount() + pendingHandshakes().length) > 0}>
                    <span class="ml-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--accent-advisory)] px-1 text-[0.62rem] font-bold text-white">
                      {unreadCount() + pendingHandshakes().length}
                    </span>
                  </Show>
                </button>
              );
            }}
          </For>
        </div>

        <Show when={statusMsg()}>
          {(msg) => (
            <div
              class={`rounded-[var(--radius-control)] border px-3.5 py-2.5 text-xs ${
                msg().kind === "ok"
                  ? "border-[var(--accent-verified)]/35 bg-[var(--accent-verified-soft)] text-[var(--accent-verified)]"
                  : "border-[var(--accent-danger)]/35 bg-[var(--accent-danger-soft)] text-[var(--accent-danger)]"
              }`}
            >
              {msg().text}
            </div>
          )}
        </Show>

        <Show when={tab() === "setup"}>
          <div class="space-y-6">
            <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Card class="p-4">
                <div class="eyebrow">Pages</div>
                <div class="mt-1 text-2xl font-bold text-[var(--ink-primary)]">{health()?.pages ?? overview()?.stats?.pages ?? "—"}</div>
              </Card>
              <Card class="p-4">
                <div class="eyebrow">Graph Nodes</div>
                <div class="mt-1 text-2xl font-bold text-[var(--accent-primary)]">{health()?.nodes ?? overview()?.stats?.nodes ?? "—"}</div>
              </Card>
              <Card class="p-4">
                <div class="eyebrow">Build Claims</div>
                <div class="mt-1 text-2xl font-bold text-[var(--accent-verified)]">{overview()?.stats?.claims ?? "—"}</div>
              </Card>
              <Card class="p-4">
                <div class="eyebrow">Pending Handshakes</div>
                <div class="mt-1 text-2xl font-bold text-[var(--accent-advisory)]">{pendingHandshakes().length}</div>
              </Card>
            </div>

            <Card class="p-6 space-y-4">
              <div class="space-y-1">
                <div class="eyebrow inline-flex items-center gap-1.5">
                  <ShieldCheckIcon class="h-3.5 w-3.5 text-[var(--accent-verified)]" />
                  Instance Readiness
                </div>
                <h2 class="text-lg font-semibold">Site Setup &amp; Discovery Checklist</h2>
              </div>

              <div class="divide-y divide-[var(--border-subtle)] text-sm">
                <div class="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <div class="font-medium text-[var(--ink-primary)]">Administrator account configured</div>
                    <div class="text-xs text-[var(--ink-secondary)]">Signed in as <code>{user()?.username}</code> (admin role).</div>
                  </div>
                  <Badge variant="verified">Ready</Badge>
                </div>

                <div class="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <div class="font-medium text-[var(--ink-primary)]">Starter taxonomy &amp; pages seeded</div>
                    <div class="text-xs text-[var(--ink-secondary)]">Run deterministic harvest &amp; batch drafting when expanding coverage.</div>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => setTab("pipeline")}>
                    Open Seeding Pipeline
                  </Button>
                </div>

                <div class="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <div class="font-medium text-[var(--ink-primary)]">Federation v1.1 descriptor &amp; feeds</div>
                    <div class="text-xs text-[var(--ink-secondary)]">
                      Exposes <code>/.well-known/wiki-federation.json</code>, <code>/feeds/uuid-map.atom</code>, and <code>/feeds/changes.rss</code>.
                    </div>
                  </div>
                  <a href="/federation" class="no-underline">
                    <Button variant="outline" size="sm">
                      Configure Peers
                    </Button>
                  </a>
                </div>

                <div class="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <div class="font-medium text-[var(--ink-primary)]">Admin notification alerts</div>
                    <div class="text-xs text-[var(--ink-secondary)]">Send a test event to verify the Zero-DNS inbox &amp; configured webhook/SMTP channels.</div>
                  </div>
                  <Button variant="secondary" size="sm" disabled={busy()} onClick={() => void sendTestNotification()}>
                    Send test notification
                  </Button>
                </div>
              </div>
            </Card>
          </div>
        </Show>

        <Show when={tab() === "digest"}>
          <div class="grid gap-6 lg:grid-cols-2">
            <Card class="p-6 space-y-4">
              <div class="space-y-1">
                <div class="eyebrow">Powered by @dev-centr/graphwiki</div>
                <h2 class="text-lg font-semibold">Export Signed Config Digest</h2>
                <p class="text-xs text-[var(--ink-secondary)]">
                  Export MSWiki&apos;s version-stamped, SHA-256/HMAC-signed config digest for backup or importing into another GraphWiki instance.
                </p>
              </div>
              <Button size="sm" disabled={busy()} onClick={() => void exportDigest()}>
                Generate Signed Digest
              </Button>
              <Show when={exportedDigest()}>
                <Textarea readonly value={exportedDigest()} class="font-mono text-[0.72rem] min-h-[12rem]" />
              </Show>
            </Card>

            <Card class="p-6 space-y-4">
              <div class="space-y-1">
                <div class="eyebrow">Dry-Run Compatibility Check</div>
                <h2 class="text-lg font-semibold">Import Config Digest</h2>
                <p class="text-xs text-[var(--ink-secondary)]">
                  Paste a signed JSON digest (e.g. exported from the GraphWiki Demo Admin sandbox). Incompatible or unknown fields are flagged before anything changes.
                </p>
              </div>
              <Textarea
                value={importDigest()}
                onInput={(e) => {
                  setImportDigest(e.currentTarget.value);
                  setDigestAnalysis(null);
                }}
                placeholder='{"format":"graphwiki-config-digest", ...}'
                class="font-mono text-[0.72rem] min-h-[9rem]"
              />
              <div class="flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" disabled={busy() || !importDigest().trim()} onClick={() => void inspectDigest()}>
                  Check Compatibility
                </Button>
                <Show when={digestAnalysis()?.canApply}>
                  <Button size="sm" variant="verified" disabled={busy()} onClick={() => void applyDigest()}>
                    Apply Compatible ({digestAnalysis().willImport.length})
                  </Button>
                </Show>
              </div>
              <Show when={digestAnalysis()}>
                {(a) => (
                  <div class="space-y-2 border-t border-[var(--border-subtle)] pt-3 text-xs">
                    <div class="flex flex-wrap gap-2">
                      <Badge variant={a().signatureStatus === "verified_local" || a().signatureStatus === "verified_portable" ? "verified" : "danger"}>
                        {a().signatureStatus}
                      </Badge>
                      <Badge variant={a().versionCompatibility === "exact" ? "default" : a().versionCompatibility === "major_mismatch" ? "danger" : "undocumented"}>
                        {a().versionCompatibility}
                      </Badge>
                    </div>
                    <Show when={(a().willNotImport || []).length > 0}>
                      <div class="rounded border border-[var(--accent-danger)]/35 bg-[var(--accent-danger-soft)] p-2.5 space-y-1">
                        <div class="font-semibold text-[var(--accent-danger)]">Will NOT import ({a().willNotImport.length})</div>
                        <For each={a().willNotImport}>
                          {(item: any) => (
                            <div><code>{item.key}</code>: {item.message}</div>
                          )}
                        </For>
                      </div>
                    </Show>
                    <Show when={(a().willImport || []).length > 0}>
                      <div class="rounded border border-[var(--accent-verified)]/35 bg-[var(--accent-verified-soft)] p-2.5 space-y-1">
                        <div class="font-semibold text-[var(--accent-verified)]">Will import ({a().willImport.length})</div>
                        <For each={a().willImport}>
                          {(item: any) => (
                            <div><code>{item.key}</code>: {String(item.currentValue)} → <strong>{String(item.incomingValue)}</strong></div>
                          )}
                        </For>
                      </div>
                    </Show>
                  </div>
                )}
              </Show>
            </Card>
          </div>
        </Show>

        <Show when={tab() === "pipeline"}>
          <PipelineWorkbench />
        </Show>

        <Show when={tab() === "inbox"}>
          <div class="grid gap-6 lg:grid-cols-12">
            <Card class="lg:col-span-6 p-5 space-y-4">
              <div class="flex items-center justify-between gap-2">
                <h2 class="text-lg font-semibold inline-flex items-center gap-2">
                  <BellIcon class="h-4 w-4 text-[var(--accent-primary)]" />
                  Notifications ({notifications().length})
                </h2>
                <Button variant="outline" size="sm" disabled={busy()} onClick={() => void sendTestNotification()}>
                  Test alert
                </Button>
              </div>
              <Show when={notifications().length > 0} fallback={<p class="text-xs text-[var(--ink-muted)]">No notifications yet.</p>}>
                <div class="space-y-2.5 max-h-96 overflow-y-auto mswiki-scroll-clean">
                  <For each={notifications()}>
                    {(n) => (
                      <div class="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-muted)]/60 p-3 space-y-1">
                        <div class="flex items-center justify-between gap-2">
                          <span class="text-xs font-semibold text-[var(--ink-primary)]">{n.title}</span>
                          <Badge variant={n.is_read ? "outline" : "undocumented"}>{n.is_read ? "Read" : "Unread"}</Badge>
                        </div>
                        <p class="text-xs text-[var(--ink-secondary)]">{n.body}</p>
                        <div class="font-mono text-[0.68rem] text-[var(--ink-muted)]">{n.created_at}</div>
                      </div>
                    )}
                  </For>
                </div>
              </Show>
            </Card>

            <Card class="lg:col-span-6 p-5 space-y-4">
              <div class="flex items-center justify-between gap-2">
                <h2 class="text-lg font-semibold inline-flex items-center gap-2">
                  <GlobeIcon class="h-4 w-4 text-[var(--accent-verified)]" />
                  Federation Handshakes ({handshakes().length})
                </h2>
                <a href="/federation" class="no-underline">
                  <Button variant="outline" size="sm">
                    Full manager
                  </Button>
                </a>
              </div>
              <Show when={handshakes().length > 0} fallback={<p class="text-xs text-[var(--ink-muted)]">No federation handshake requests yet.</p>}>
                <div class="space-y-2.5">
                  <For each={handshakes()}>
                    {(hs) => (
                      <div class="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-muted)]/60 p-3 space-y-2">
                        <div class="flex items-center justify-between gap-2">
                          <span class="text-sm font-medium text-[var(--ink-primary)]">{hs.peer_name || hs.peer_url}</span>
                          <Badge variant={hs.status === "approved" ? "verified" : hs.status === "pending_local" ? "undocumented" : "outline"}>
                            {hs.status}
                          </Badge>
                        </div>
                        <div class="font-mono text-[0.7rem] text-[var(--ink-muted)]">{hs.peer_url}</div>
                        <Show when={hs.status === "pending_local"}>
                          <Button variant="verified" size="sm" disabled={busy()} onClick={() => void approveHandshake(hs.handshake_id)}>
                            Approve handshake
                          </Button>
                        </Show>
                      </div>
                    )}
                  </For>
                </div>
              </Show>
            </Card>
          </div>
        </Show>
      </Show>
    </div>
  );
}
