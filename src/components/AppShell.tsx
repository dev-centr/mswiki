import * as Dialog from "@kobalte/core/dialog";
import { useLocation, useNavigate } from "@solidjs/router";
import type { JSX } from "@solidjs/web";
import { createContext, createEffect, createMemo, createSignal, For, Loading, onSettled, Show, useContext } from "solid-js";
import { loadShellServer } from "~/server/loaders";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import {
  BellIcon,
  CloseIcon,
  GlobeIcon,
  GraphIcon,
  MenuIcon,
  MoonIcon,
  MsWikiMark,
  SearchIcon,
  SunIcon,
  TerminalIcon,
} from "~/components/ui/icons";
import type { DocumentFormat } from "@dev-centr/graphwiki/site-config";
import type { AuthUser } from "~/lib/types";
import { registerMsWikiWebMcp } from "~/lib/webmcp";

interface AuthContextValue {
  user: () => AuthUser | null;
  hasUsers: () => boolean;
  enabledFormats: () => DocumentFormat[];
  refreshSiteConfig: () => Promise<void>;
  refreshAuth: () => Promise<void>;
  openAuthModal: (tab?: "login" | "register" | "reset") => void;
}

const AuthContext = createContext<AuthContextValue>();

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AppShell");
  return ctx;
}

export function AppShell(props: { children?: JSX.Element }) {
  const navigate = useNavigate();
  const location = useLocation();

  const ssrShell = createMemo(() => loadShellServer());
  const [dark, setDark] = createSignal(false);
  const [user, setUser] = createSignal<AuthUser | null>(null);
  const [hasUsers, setHasUsers] = createSignal(false);
  const [enabledFormats, setEnabledFormats] = createSignal<DocumentFormat[] | null>(null);
  const [unreadCount, setUnreadCount] = createSignal(0);
  const [relatedWikis, setRelatedWikis] = createSignal<Array<{ slug: string; display_name: string; base_url: string; prefix: string }> | null>(null);

  const [searchOpen, setSearchOpen] = createSignal(false);
  const [searchQuery, setSearchQuery] = createSignal("");
  const [searchResults, setSearchResults] = createSignal<any[]>([]);
  const [searching, setSearching] = createSignal(false);

  const [authOpen, setAuthOpen] = createSignal(false);
  const [authTab, setAuthTab] = createSignal<"login" | "register" | "reset" | "oauth_complete">("login");
  const [username, setUsername] = createSignal("");
  const [email, setEmail] = createSignal("");
  const [password, setPassword] = createSignal("");
  const [resetIdentifier, setResetIdentifier] = createSignal("");
  const [resetToken, setResetToken] = createSignal("");
  const [resetNewPass, setResetNewPass] = createSignal("");
  const [oauthProviders, setOauthProviders] = createSignal<Array<{ id: string; name: string }> | null>(null);

  const effectiveEnabledFormats = (): DocumentFormat[] =>
    enabledFormats() ?? ssrShell()?.enabledFormats ?? (["markdown"] as DocumentFormat[]);
  const effectiveRelatedWikis = () => relatedWikis() ?? ssrShell()?.relatedWikis ?? [];
  const effectiveOauthProviders = () => oauthProviders() ?? ssrShell()?.oauthProviders ?? [];
  const [oauthPendingToken, setOauthPendingToken] = createSignal("");
  const [oauthPendingInfo, setOauthPendingInfo] = createSignal<{ provider: string; email: string; displayName: string; suggestedUsername: string } | null>(null);
  const [authMessage, setAuthMessage] = createSignal<{ kind: "ok" | "err"; text: string } | null>(null);

  const navLinks = [
    { href: "/", label: "Compendium", match: (p: string) => p === "/" || p.startsWith("/wiki/") },
    { href: "/explore", label: "Article Explorer", icon: GraphIcon, match: (p: string) => p.startsWith("/explore") },
    { href: "/federation", label: "Federation", icon: GlobeIcon, match: (p: string) => p.startsWith("/federation") },
    { href: "/about", label: "How it works", match: (p: string) => p.startsWith("/about") },
  ];

  const [visibleCount, setVisibleCount] = createSignal(navLinks.length);
  const [searchMode, setSearchMode] = createSignal<"full" | "compact" | "icon">("full");
  const [menuOpen, setMenuOpen] = createSignal(false);

  let headerRowRef: HTMLDivElement | undefined;
  let brandRef: HTMLAnchorElement | undefined;
  let rightOtherRef: HTMLDivElement | undefined;
  let measureRef: HTMLDivElement | undefined;

  const recomputeNav = () => {
    if (typeof window === "undefined") return;
    if (!headerRowRef || !brandRef || !rightOtherRef || !measureRef) return;
    const kids = Array.from(measureRef.children) as HTMLElement[];
    if (kids.length === 0) return;
    const widths = kids.map((el) => el.offsetWidth);
    const gap = 4; // gap-1
    const totalAll = widths.reduce((sum, w, idx) => sum + w + (idx > 0 ? gap : 0), 0);
    const rowStyle = window.getComputedStyle(headerRowRef);
    const padX = (parseFloat(rowStyle.paddingLeft) || 0) + (parseFloat(rowStyle.paddingRight) || 0);
    const innerWidth = headerRowRef.clientWidth - padX;

    // Monotonic ladder: compact search (full -> compact -> icon) BEFORE truncating any nav link.
    // rightOtherRef excludes both search and hamburger so ResizeObserver never oscillates.
    const SEARCH_FULL_W = 208; // w-52
    const SEARCH_COMPACT_W = 144; // w-36
    const SEARCH_ICON_W = 36; // h-9 w-9
    const SEARCH_GAP = 8; // gap-2
    const HAMBURGER_W = 44; // 36px button + 8px gap
    const baseFree = innerWidth - brandRef.offsetWidth - rightOtherRef.offsetWidth - 44;
    const avail = (searchW: number, hasMenu: boolean) =>
      baseFree - (searchW + SEARCH_GAP) - (hasMenu ? HAMBURGER_W : 0);

    if (totalAll <= avail(SEARCH_FULL_W, false)) {
      setSearchMode("full");
      setVisibleCount(widths.length);
      setMenuOpen(false);
      return;
    }
    if (totalAll <= avail(SEARCH_COMPACT_W, false)) {
      setSearchMode("compact");
      setVisibleCount(widths.length);
      setMenuOpen(false);
      return;
    }
    if (totalAll <= avail(SEARCH_ICON_W, false)) {
      setSearchMode("icon");
      setVisibleCount(widths.length);
      setMenuOpen(false);
      return;
    }

    setSearchMode("icon");
    const budget = avail(SEARCH_ICON_W, true);
    let used = 0;
    let fit = 0;
    for (let i = 0; i < widths.length; i++) {
      const add = widths[i] + (i > 0 ? gap : 0);
      if (used + add <= budget) {
        used += add;
        fit = i + 1;
      } else {
        break;
      }
    }
    setVisibleCount(fit);
  };

  createEffect(
    () => location.pathname,
    () => {
      setMenuOpen(false);
    }
  );

  const refreshAuth = async () => {
    try {
      const res = await fetch("/api/v1/auth/me");
      if (!res.ok) return;
      const data = await res.json();
      setUser(data.user ?? null);
      setHasUsers(Boolean(data.hasUsers));
      if (data.user?.role === "admin") {
        const nr = await fetch("/api/v1/admin/notifications");
        if (nr.ok) {
          const nd = await nr.json();
          setUnreadCount(Number(nd.unreadCount || 0));
        }
      } else {
        setUnreadCount(0);
      }
    } catch {
      // Ignore network errors during SSR/boot
    }
  };

  const refreshSiteConfig = async () => {
    try {
      const res = await fetch("/api/v1/site/config");
      if (!res.ok) return;
      const data = await res.json();
      const fmts = data?.config?.enabledFormats;
      if (Array.isArray(fmts) && fmts.length > 0) {
        setEnabledFormats(fmts as DocumentFormat[]);
      }
    } catch {
      // ignore during SSR
    }
  };

  const loadOAuthProviders = async () => {
    try {
      const res = await fetch("/api/v1/auth/oauth/providers");
      if (res.ok) {
        const data = await res.json();
        setOauthProviders(Array.isArray(data.providers) ? data.providers : []);
      }
    } catch {
      // ignore
    }
  };

  const checkPendingOAuthSignup = async () => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const token = params.get("oauth_signup");
    if (!token) return;
    params.delete("oauth_signup");
    const nextUrl = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ""}${window.location.hash}`;
    window.history.replaceState({}, "", nextUrl);
    try {
      const res = await fetch(`/api/v1/auth/oauth/pending?token=${encodeURIComponent(token)}`);
      if (!res.ok) {
        setAuthMessage({ kind: "err", text: "OAuth signup link expired or was already used. Please try again." });
        setAuthTab("login");
        setAuthOpen(true);
        return;
      }
      const data = await res.json();
      setOauthPendingToken(token);
      setOauthPendingInfo(data.pending);
      setUsername(data.pending.suggestedUsername || "");
      setEmail(data.pending.email || "");
      setPassword("");
      setAuthMessage(null);
      setAuthTab("oauth_complete");
      setAuthOpen(true);
    } catch {
      // ignore
    }
  };

  const loadRelatedWikis = async () => {
    try {
      const res = await fetch("/api/v1/federation/subscriptions?footer=1");
      if (!res.ok) return;
      const data = await res.json();
      setRelatedWikis(Array.isArray(data.subscriptions) ? data.subscriptions : []);
    } catch {
      // Ignore network errors during SSR/boot
    }
  };

  onSettled(() => {
    if (typeof document !== "undefined") {
      setDark(document.documentElement.classList.contains("dark"));
      registerMsWikiWebMcp((to) => navigate(to));
      const onKey = (e: KeyboardEvent) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
          e.preventDefault();
          setSearchOpen(true);
        } else if (e.key === "Escape") {
          setMenuOpen(false);
        }
      };
      window.addEventListener("keydown", onKey);
      let disposed = false;
      recomputeNav();
      const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => recomputeNav()) : null;
      if (ro) {
        if (headerRowRef) ro.observe(headerRowRef);
        if (rightOtherRef) ro.observe(rightOtherRef);
      }
      if (document.fonts && typeof document.fonts.ready?.then === "function") {
        void document.fonts.ready.then(() => {
          if (!disposed) recomputeNav();
        });
      }
      void refreshAuth();
      const shellData = ssrShell();
      if (!shellData?.enabledFormats) void refreshSiteConfig();
      if (!shellData?.relatedWikis) void loadRelatedWikis();
      if (!shellData?.oauthProviders) void loadOAuthProviders();
      void checkPendingOAuthSignup();
      return () => {
        disposed = true;
        window.removeEventListener("keydown", onKey);
        ro?.disconnect();
      };
    }
  });

  const toggleTheme = () => {
    const next = !dark();
    setDark(next);
    if (typeof document !== "undefined") {
      document.documentElement.classList.toggle("dark", next);
      try {
        localStorage.setItem("mswiki-theme", next ? "dark" : "light");
      } catch {
        // Ignore storage restrictions
      }
    }
  };

  const runSearch = async (q: string) => {
    setSearchQuery(q);
    if (!q.trim()) {
      setSearchResults([]);
      return;
    }
    setSearching(true);
    try {
      const res = await fetch(`/api/v1/search?q=${encodeURIComponent(q.trim())}`);
      if (res.ok) {
        const data = await res.json();
        setSearchResults(data.results || []);
      }
    } finally {
      setSearching(false);
    }
  };

  const openAuthModal = (tab: "login" | "register" | "reset" = "login") => {
    setAuthMessage(null);
    setAuthTab(tab);
    setAuthOpen(true);
  };

  const submitLogin = async (e: Event) => {
    e.preventDefault();
    setAuthMessage(null);
    const res = await fetch("/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: username(), password: password() }),
    });
    const data = await res.json();
    if (!res.ok) {
      setAuthMessage({ kind: "err", text: data.error || "Sign in failed." });
      return;
    }
    await refreshAuth();
    setAuthOpen(false);
    setPassword("");
  };

  const submitRegister = async (e: Event) => {
    e.preventDefault();
    setAuthMessage(null);
    const res = await fetch("/api/v1/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: username(), email: email(), password: password() }),
    });
    const data = await res.json();
    if (!res.ok) {
      setAuthMessage({ kind: "err", text: data.error || "Registration failed." });
      return;
    }
    await refreshAuth();
    setAuthOpen(false);
    setPassword("");
  };

  const submitResetRequest = async (e: Event) => {
    e.preventDefault();
    setAuthMessage(null);
    const res = await fetch("/api/v1/auth/reset/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier: resetIdentifier() }),
    });
    const data = await res.json();
    if (data.devResetToken) {
      setResetToken(data.devResetToken);
      setAuthMessage({ kind: "ok", text: "Local dev reset token populated below (single-use)." });
    } else {
      setAuthMessage({ kind: res.ok ? "ok" : "err", text: data.message || data.error });
    }
  };

  const submitResetConfirm = async (e: Event) => {
    e.preventDefault();
    setAuthMessage(null);
    const res = await fetch("/api/v1/auth/reset/confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: resetToken(), newPassword: resetNewPass() }),
    });
    const data = await res.json();
    if (!res.ok) {
      setAuthMessage({ kind: "err", text: data.error || "Reset failed." });
      return;
    }
    setAuthMessage({ kind: "ok", text: "Password updated! Sign in with your new password." });
    setAuthTab("login");
    setResetNewPass("");
    setResetToken("");
  };

  const submitOAuthComplete = async (e: Event) => {
    e.preventDefault();
    setAuthMessage(null);
    const res = await fetch("/api/v1/auth/oauth/complete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token: oauthPendingToken(),
        username: username(),
        email: email(),
        password: password(),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setAuthMessage({ kind: "err", text: data.error || "Could not finish account setup." });
      return;
    }
    setOauthPendingToken("");
    setOauthPendingInfo(null);
    setPassword("");
    await refreshAuth();
    setAuthOpen(false);
  };

  const logout = async () => {
    await fetch("/api/v1/auth/logout", { method: "POST" });
    await refreshAuth();
  };

  const hiddenLinks = () => navLinks.slice(visibleCount());
  const hasActiveHidden = () => hiddenLinks().some((item) => item.match(location.pathname));

  return (
    <AuthContext value={{ user, hasUsers, enabledFormats: effectiveEnabledFormats, refreshSiteConfig, refreshAuth, openAuthModal }}>
      <div class="flex min-h-screen flex-col bg-[var(--surface-primary)] text-[var(--ink-primary)]">
        <header class="sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-[var(--surface-elevated)]/92 backdrop-blur-md">
          <div ref={headerRowRef} class="mswiki-container relative flex h-14 items-center justify-between gap-3">
            <div class="flex min-w-0 flex-1 items-center gap-4">
              <a ref={brandRef} href="/" class="flex items-center gap-2.5 shrink-0 no-underline text-[var(--ink-primary)]">
                <MsWikiMark class="h-7 w-7" gradId="mswiki-hdr-bg" />
                <div class="flex flex-col leading-none">
                  <span class="font-semibold tracking-tight text-sm" style={{ "font-family": "var(--font-display)" }}>
                    MSWiki
                  </span>
                  <span class="text-[0.65rem] text-[var(--ink-muted)] font-mono">UNOFFICIAL</span>
                </div>
              </a>

              <nav class="flex min-w-0 flex-1 items-center gap-1 overflow-hidden" aria-label="Primary navigation">
                <For each={navLinks.slice(0, visibleCount())}>
                  {(item) => {
                    const active = () => item.match(location.pathname);
                    return (
                      <a
                        href={item.href}
                        class={`inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-[var(--radius-control)] px-2.5 py-1.5 text-sm font-medium no-underline transition-colors ${
                          active()
                            ? "bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]"
                            : "text-[var(--ink-secondary)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink-primary)]"
                        }`}
                      >
                        <Show when={item.icon}>{(Icon) => { const C = Icon(); return <C class="h-3.5 w-3.5 shrink-0" />; }}</Show>
                        {item.label}
                      </a>
                    );
                  }}
                </For>
              </nav>
            </div>

            {/* Off-flow width measurement mirror so every nav item stays measurable when truncated */}
            <div
              ref={measureRef}
              aria-hidden="true"
              class="pointer-events-none invisible absolute top-0 left-0 -z-10 flex h-0 items-center gap-1 overflow-hidden whitespace-nowrap"
            >
              <For each={navLinks}>
                {(item) => (
                  <span class="inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-[var(--radius-control)] px-2.5 py-1.5 text-sm font-medium">
                    <Show when={item.icon}>{(Icon) => { const C = Icon(); return <C class="h-3.5 w-3.5 shrink-0" />; }}</Show>
                    {item.label}
                  </span>
                )}
              </For>
            </div>

            <div class="flex shrink-0 items-center gap-2">
              <Show when={searchMode() === "full"}>
                <button
                  type="button"
                  onClick={() => setSearchOpen(true)}
                  class="inline-flex h-8 w-52 items-center justify-between rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-2.5 text-xs text-[var(--ink-muted)] hover:border-[var(--border-strong)] cursor-pointer transition-colors"
                  aria-label="Open quick search"
                >
                  <span class="inline-flex items-center gap-1.5 whitespace-nowrap">
                    <SearchIcon class="h-3.5 w-3.5" />
                    Search ecosystem…
                  </span>
                  <kbd class="rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-1 py-0.5 text-[0.65rem]">
                    Ctrl K
                  </kbd>
                </button>
              </Show>

              <Show when={searchMode() === "compact"}>
                <button
                  type="button"
                  onClick={() => setSearchOpen(true)}
                  class="inline-flex h-8 w-36 items-center justify-between rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-2.5 text-xs text-[var(--ink-muted)] hover:border-[var(--border-strong)] cursor-pointer transition-colors"
                  aria-label="Open quick search"
                >
                  <span class="inline-flex items-center gap-1.5 whitespace-nowrap">
                    <SearchIcon class="h-3.5 w-3.5" />
                    Search…
                  </span>
                  <kbd class="rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-1 py-0.5 text-[0.65rem]">
                    Ctrl K
                  </kbd>
                </button>
              </Show>

              <Show when={searchMode() === "icon"}>
                <Button variant="ghost" size="icon" onClick={() => setSearchOpen(true)} aria-label="Search">
                  <SearchIcon />
                </Button>
              </Show>

              <div ref={rightOtherRef} class="flex shrink-0 items-center gap-2">
                <Show when={user()?.role === "admin"}>
                  <a
                    href="/admin"
                    class={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[var(--radius-control)] px-2.5 text-xs font-medium no-underline transition-colors ${
                      location.pathname.startsWith("/admin") || location.pathname.startsWith("/pipeline")
                        ? "bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]"
                        : "text-[var(--ink-secondary)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink-primary)]"
                    }`}
                    title="Open owner & admin console"
                  >
                    <TerminalIcon class="h-3.5 w-3.5 shrink-0" />
                    <span class="hidden sm:inline">Admin</span>
                  </a>
                  <a
                    href="/admin?tab=inbox"
                    class="relative inline-flex h-9 w-9 items-center justify-center rounded-[var(--radius-control)] text-[var(--ink-secondary)] hover:bg-[var(--surface-muted)]"
                    title="Admin notification inbox"
                  >
                    <BellIcon />
                    <Show when={unreadCount() > 0}>
                      <span class="absolute top-1.5 right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--accent-advisory)] px-1 text-[0.62rem] font-bold text-white">
                        {unreadCount()}
                      </span>
                    </Show>
                  </a>
                </Show>

                <Button variant="ghost" size="icon" onClick={toggleTheme} aria-label="Toggle color theme" title="Toggle light/dark mode">
                  <Show when={dark()} fallback={<MoonIcon />}>
                    <SunIcon />
                  </Show>
                </Button>

                <Show
                  when={user()}
                  fallback={
                    <Button variant="secondary" size="sm" onClick={() => openAuthModal(hasUsers() ? "login" : "register")}>
                      Sign in
                    </Button>
                  }
                >
                  {(u) => (
                    <div class="flex items-center gap-1.5">
                      <Badge variant={u().role === "admin" ? "verified" : "outline"} class="hidden sm:inline-flex">
                        {u().username}
                      </Badge>
                      <Button variant="ghost" size="sm" onClick={logout}>
                        Sign out
                      </Button>
                    </div>
                  )}
                </Show>
              </div>

              <Show when={hiddenLinks().length > 0}>
                <Button
                  variant="ghost"
                  size="icon"
                  class="relative"
                  onClick={() => setMenuOpen((o) => !o)}
                  aria-label={menuOpen() ? "Close navigation menu" : "Open navigation menu"}
                  aria-expanded={menuOpen() ? "true" : "false"}
                  aria-controls="mswiki-overflow-nav"
                >
                  <Show when={menuOpen()} fallback={<MenuIcon />}>
                    <CloseIcon />
                  </Show>
                  <Show when={hasActiveHidden() && !menuOpen()}>
                    <span
                      aria-hidden="true"
                      class="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-[var(--accent-primary)]"
                    />
                  </Show>
                </Button>
              </Show>
            </div>

            <Show when={menuOpen() && hiddenLinks().length > 0}>
              <div class="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} aria-hidden="true" />
              <div
                id="mswiki-overflow-nav"
                role="menu"
                aria-label="More navigation links"
                class="absolute right-4 sm:right-6 top-[3.75rem] z-50 w-60 rounded-[var(--radius-card)] border border-[var(--border-strong)] bg-[var(--surface-elevated)] p-2 shadow-[var(--shadow-dialog)]"
              >
                <div class="eyebrow px-3 py-1.5">{visibleCount() > 0 ? "More" : "Navigation"}</div>
                <div class="flex flex-col gap-0.5">
                  <For each={hiddenLinks()}>
                    {(item) => {
                      const active = () => item.match(location.pathname);
                      return (
                        <a
                          href={item.href}
                          role="menuitem"
                          onClick={() => setMenuOpen(false)}
                          class={`flex items-center gap-2.5 rounded-[var(--radius-control)] px-3 py-2 text-sm font-medium no-underline transition-colors ${
                            active()
                              ? "bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]"
                              : "text-[var(--ink-secondary)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink-primary)]"
                          }`}
                        >
                          <Show when={item.icon}>{(Icon) => { const C = Icon(); return <C class="h-4 w-4 shrink-0" />; }}</Show>
                          {item.label}
                        </a>
                      );
                    }}
                  </For>
                </div>
              </div>
            </Show>
          </div>
        </header>

        <main class="flex-1">{props.children}</main>

        <footer class="mt-16 border-t border-[var(--border-subtle)] bg-[var(--surface-muted)]/60 py-10">
          <div class="mswiki-container flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
            <div class="max-w-lg space-y-2">
              <div class="flex items-center gap-2">
                <MsWikiMark class="h-5 w-5" gradId="mswiki-ftr-bg" />
                <span class="text-sm font-semibold">MSWiki</span>
                <Badge variant="outline">Unofficial</Badge>
              </div>
              <p class="text-xs leading-relaxed text-[var(--ink-secondary)]">
                Community-maintained Microsoft ecosystem compendium. Not affiliated with, sponsored by, or endorsed by
                Microsoft Corporation. Microsoft, Windows, Entra, Intune, and Microsoft 365 are trademarks of their
                respective owner.
              </p>
              <div class="flex flex-wrap gap-x-4 gap-y-1 text-xs">
                <a href="/about" class="text-[var(--ink-muted)] hover:text-[var(--accent-primary)]">
                  How it works
                </a>
                <a href="/.well-known/wiki-federation.json" class="text-[var(--ink-muted)] hover:text-[var(--accent-primary)]">
                  Federation v1.1 JSON
                </a>
                <a href="/feeds/uuid-map.atom" class="text-[var(--ink-muted)] hover:text-[var(--accent-primary)]">
                  UUID Map Atom
                </a>
                <a href="/feeds/changes.rss" class="text-[var(--ink-muted)] hover:text-[var(--accent-primary)]">
                  Changes RSS
                </a>
                <a href="/.well-known/design-system.kdl" class="text-[var(--ink-muted)] hover:text-[var(--accent-primary)]">
                  design-system.kdl
                </a>
                <a href="/sitemap.xml" class="text-[var(--ink-muted)] hover:text-[var(--accent-primary)]">
                  sitemap.xml
                </a>
              </div>
            </div>

            <div class="space-y-2">
              <div class="eyebrow">Related Ecosystem</div>
              <div class="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-[var(--ink-secondary)]">
                <a href="https://antora-supplemental.org" target="_blank" rel="noopener noreferrer" class="hover:text-[var(--accent-primary)]">
                  Antora Supplemental
                </a>
                <a href="https://connectome-fs.github.io" target="_blank" rel="noopener noreferrer" class="hover:text-[var(--accent-primary)]">
                  ConnectomeFS
                </a>
                <a href="https://desktop-tooling.github.io" target="_blank" rel="noopener noreferrer" class="hover:text-[var(--accent-primary)]">
                  Desktop Tooling
                </a>
                <a href="https://hci-nerdz.github.io" target="_blank" rel="noopener noreferrer" class="hover:text-[var(--accent-primary)]">
                  HCI Nerdz
                </a>
              </div>
              <Loading fallback={null}>
                <Show when={effectiveRelatedWikis().length > 0}>
                  <div class="pt-2 space-y-1">
                    <div class="eyebrow">Related Wikis (Unofficial Links)</div>
                    <div class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--ink-secondary)]">
                      <For each={effectiveRelatedWikis()}>
                        {(w) => (
                          <a href={w.base_url} target="_blank" rel="noopener noreferrer" class="hover:text-[var(--accent-primary)]" title={`One-way subscription (${w.prefix}:) — no mutual endorsement`}>
                            {w.display_name}
                          </a>
                        )}
                      </For>
                    </div>
                  </div>
                </Show>
              </Loading>
            </div>
          </div>
        </footer>

        {/* Quick Search Modal */}
        <Dialog.Root open={searchOpen()} onOpenChange={setSearchOpen}>
          <Dialog.Portal>
            <Dialog.Overlay class="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs" />
            <div class="fixed inset-0 z-50 flex items-start justify-center p-4 pt-[12vh]">
              <Dialog.Content class="w-full max-w-xl rounded-[var(--radius-panel)] border border-[var(--border-strong)] bg-[var(--surface-elevated)] p-4 shadow-[var(--shadow-dialog)] focus:outline-none focus-visible:outline-none">
                <div class="flex items-center gap-2 border-b border-[var(--border-subtle)] pb-3">
                  <SearchIcon class="h-4 w-4 text-[var(--ink-muted)]" />
                  <input
                    type="search"
                    value={searchQuery()}
                    onInput={(e) => void runSearch(e.currentTarget.value)}
                    placeholder="Search Windows subsystems, Registry, ViVe, Entra ID, sources…"
                    class="w-full bg-transparent text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none focus-visible:outline-none"
                    autofocus
                  />
                  <Dialog.CloseButton class="rounded p-1 text-[var(--ink-muted)] hover:bg-[var(--surface-muted)] cursor-pointer" aria-label="Close search">
                    <CloseIcon />
                  </Dialog.CloseButton>
                </div>
                <div class="mt-3 max-h-80 overflow-y-auto space-y-1.5 mswiki-scroll-clean">
                  <Show when={searching()}>
                    <p class="p-2 text-xs text-[var(--ink-muted)]">Searching FTS5 index…</p>
                  </Show>
                  <Show when={!searching() && searchQuery() && searchResults().length === 0}>
                    <p class="p-2 text-xs text-[var(--ink-muted)]">No matching articles found.</p>
                  </Show>
                  <For each={searchResults()}>
                    {(item) => (
                      <a
                        href={`/wiki/${encodeURIComponent(item.slug)}`}
                        onClick={() => setSearchOpen(false)}
                        class="block rounded-[var(--radius-control)] border border-transparent p-2.5 no-underline hover:border-[var(--border-subtle)] hover:bg-[var(--surface-muted)]"
                      >
                        <div class="flex items-center justify-between gap-2">
                          <span class="text-sm font-medium text-[var(--ink-primary)]">{item.title}</span>
                          <Show when={item.entity_kind}>
                            <Badge variant="outline">{item.entity_kind}</Badge>
                          </Show>
                        </div>
                        <p class="mt-0.5 line-clamp-2 text-xs text-[var(--ink-secondary)]">{item.summary}</p>
                      </a>
                    )}
                  </For>
                  <Show when={!searchQuery()}>
                    <p class="p-2 text-xs text-[var(--ink-muted)]">
                      Tip: Try <code>WinSxS</code>, <code>ViVe</code>, <code>ADMX</code>, <code>Entra</code>, or <code>Phone Link</code>.
                    </p>
                  </Show>
                </div>
              </Dialog.Content>
            </div>
          </Dialog.Portal>
        </Dialog.Root>

        {/* Auth Dialog with STABLE OUTER HEIGHT across tabs (ux-defaults + login-reset) */}
        <Dialog.Root open={authOpen()} onOpenChange={setAuthOpen}>
          <Dialog.Portal>
            <Dialog.Overlay class="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs" />
            <div class="fixed inset-0 z-50 flex items-center justify-center p-4">
              <Dialog.Content class="w-full max-w-md rounded-[var(--radius-panel)] border border-[var(--border-strong)] bg-[var(--surface-elevated)] p-6 shadow-[var(--shadow-dialog)]">
                <div class="flex items-start justify-between gap-2">
                  <div>
                    <Dialog.Title class="text-lg font-semibold text-[var(--ink-primary)]">MSWiki Account</Dialog.Title>
                    <Dialog.Description class="mt-0.5 text-xs text-[var(--ink-secondary)]">
                      {hasUsers()
                        ? "Sign in to edit pages, submit build-scoped claims, or approve federation peers."
                        : "First registered account becomes the wiki administrator."}
                    </Dialog.Description>
                  </div>
                  <Dialog.CloseButton class="rounded p-1 text-[var(--ink-muted)] hover:bg-[var(--surface-muted)] cursor-pointer" aria-label="Close account dialog">
                    <CloseIcon />
                  </Dialog.CloseButton>
                </div>

                <div class="mt-4 grid grid-cols-3 gap-1 rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--surface-muted)] p-1" role="tablist" aria-label="Account mode">
                  <For
                    each={[
                      { value: "login" as const, label: "Sign in" },
                      { value: "register" as const, label: hasUsers() ? "Register" : "Create Admin" },
                      { value: "reset" as const, label: "Reset password" },
                    ]}
                  >
                    {(tab) => {
                      const active = () => authTab() === tab.value;
                      return (
                        <button
                          type="button"
                          role="tab"
                          aria-selected={active() ? "true" : "false"}
                          onClick={() => {
                            setAuthMessage(null);
                            setAuthTab(tab.value);
                          }}
                          class={`cursor-pointer rounded-[var(--radius-pill)] px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                            active()
                              ? "bg-[var(--surface-elevated)] text-[var(--ink-primary)] shadow-soft-sm"
                              : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                          }`}
                        >
                          {tab.label}
                        </button>
                      );
                    }}
                  </For>
                </div>

                {/* Fixed min-height holds outer dialog frame steady across tab switches */}
                <div class="mt-4 min-h-[21rem]">
                  <Show when={authMessage()}>
                    {(msg) => (
                      <div
                        class={`mb-3 rounded-[var(--radius-control)] border px-3 py-2 text-xs ${
                          msg().kind === "ok"
                            ? "border-[var(--accent-verified)]/35 bg-[var(--accent-verified-soft)] text-[var(--accent-verified)]"
                            : "border-[var(--accent-danger)]/35 bg-[var(--accent-danger-soft)] text-[var(--accent-danger)]"
                        }`}
                      >
                        {msg().text}
                      </div>
                    )}
                  </Show>

                  <Show when={authTab() === "oauth_complete"}>
                    <form onSubmit={submitOAuthComplete} class="space-y-3">
                      <div class="rounded-[var(--radius-control)] border border-[var(--accent-primary)]/30 bg-[var(--accent-primary-soft)] p-3 text-xs text-[var(--ink-secondary)]">
                        <div class="font-semibold text-[var(--ink-primary)]">Finish setting up your account</div>
                        <p class="mt-0.5">
                          Verified via <strong>{oauthPendingInfo()?.provider || "OAuth"}</strong>. Your account is not
                          created until you pick a username and local password below.
                        </p>
                      </div>
                      <label class="block space-y-1">
                        <span class="text-xs font-medium text-[var(--ink-secondary)]">Username</span>
                        <Input required value={username()} onInput={(e) => setUsername(e.currentTarget.value)} autocomplete="username" />
                      </label>
                      <label class="block space-y-1">
                        <span class="text-xs font-medium text-[var(--ink-secondary)]">Email</span>
                        <Input type="email" required value={email()} onInput={(e) => setEmail(e.currentTarget.value)} autocomplete="email" />
                      </label>
                      <label class="block space-y-1">
                        <span class="text-xs font-medium text-[var(--ink-secondary)]">Local Password (8+ characters)</span>
                        <Input
                          type="password"
                          required
                          minlength={8}
                          value={password()}
                          onInput={(e) => setPassword(e.currentTarget.value)}
                          autocomplete="new-password"
                        />
                      </label>
                      <div class="flex gap-2">
                        <Button type="submit" class="flex-1">Create Account</Button>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => {
                            setOauthPendingToken("");
                            setOauthPendingInfo(null);
                            setAuthTab("login");
                          }}
                        >
                          Cancel
                        </Button>
                      </div>
                    </form>
                  </Show>

                  <Show when={authTab() === "login"}>
                    <form onSubmit={submitLogin} class="space-y-3" {...({ toolname: "mswiki_login", tooldescription: "Sign in to MSWiki" } as Record<string, string>)}>
                      <label class="block space-y-1">
                        <span class="text-xs font-medium text-[var(--ink-secondary)]">Username or email</span>
                        <Input required value={username()} onInput={(e) => setUsername(e.currentTarget.value)} autocomplete="username" />
                      </label>
                      <label class="block space-y-1">
                        <span class="text-xs font-medium text-[var(--ink-secondary)]">Password</span>
                        <Input
                          type="password"
                          required
                          minlength={8}
                          value={password()}
                          onInput={(e) => setPassword(e.currentTarget.value)}
                          autocomplete="current-password"
                        />
                      </label>
                      <Button type="submit" class="w-full">
                        Sign in
                      </Button>
                      <button
                        type="button"
                        onClick={() => setAuthTab("reset")}
                        class="block w-full text-center text-xs text-[var(--accent-primary)] hover:underline cursor-pointer pt-1"
                      >
                        Forgot password? Reset it right here
                      </button>
                    </form>
                    <Loading fallback={null}>
                      <Show when={effectiveOauthProviders().length > 0}>
                        <div class="mt-4 space-y-2 border-t border-[var(--border-subtle)] pt-3">
                          <div class="text-[0.68rem] text-center text-[var(--ink-muted)]">Or continue with an identity provider</div>
                          <div class="flex flex-col gap-1.5">
                            <For each={effectiveOauthProviders()}>
                              {(p) => (
                                <a href={`/api/v1/auth/oauth/${encodeURIComponent(p.id)}/start`} class="no-underline">
                                  <Button type="button" variant="outline" size="sm" class="w-full">Continue with {p.name}</Button>
                                </a>
                              )}
                            </For>
                          </div>
                        </div>
                      </Show>
                    </Loading>
                  </Show>

                  <Show when={authTab() === "register"}>
                    <form onSubmit={submitRegister} class="space-y-3">
                      <label class="block space-y-1">
                        <span class="text-xs font-medium text-[var(--ink-secondary)]">Username</span>
                        <Input required value={username()} onInput={(e) => setUsername(e.currentTarget.value)} autocomplete="username" />
                      </label>
                      <label class="block space-y-1">
                        <span class="text-xs font-medium text-[var(--ink-secondary)]">Email</span>
                        <Input type="email" required value={email()} onInput={(e) => setEmail(e.currentTarget.value)} autocomplete="email" />
                      </label>
                      <label class="block space-y-1">
                        <span class="text-xs font-medium text-[var(--ink-secondary)]">Password (8+ characters)</span>
                        <Input
                          type="password"
                          required
                          minlength={8}
                          value={password()}
                          onInput={(e) => setPassword(e.currentTarget.value)}
                          autocomplete="new-password"
                        />
                      </label>
                      <Button type="submit" class="w-full">
                        {hasUsers() ? "Create editor account" : "Create admin account"}
                      </Button>
                    </form>
                    <Loading fallback={null}>
                      <Show when={effectiveOauthProviders().length > 0}>
                        <div class="mt-4 space-y-2 border-t border-[var(--border-subtle)] pt-3">
                          <div class="text-[0.68rem] text-center text-[var(--ink-muted)]">New OAuth signups set a username &amp; local password atomically</div>
                          <div class="flex flex-col gap-1.5">
                            <For each={effectiveOauthProviders()}>
                              {(p) => (
                                <a href={`/api/v1/auth/oauth/${encodeURIComponent(p.id)}/start`} class="no-underline">
                                  <Button type="button" variant="outline" size="sm" class="w-full">Sign up with {p.name}</Button>
                                </a>
                              )}
                            </For>
                          </div>
                        </div>
                      </Show>
                    </Loading>
                  </Show>

                  <Show when={authTab() === "reset"}>
                    <div class="space-y-3">
                      <form onSubmit={submitResetRequest} class="space-y-2">
                        <label class="block space-y-1">
                          <span class="text-xs font-medium text-[var(--ink-secondary)]">Username or email</span>
                          <Input required value={resetIdentifier()} onInput={(e) => setResetIdentifier(e.currentTarget.value)} />
                        </label>
                        <Button type="submit" variant="secondary" size="sm" class="w-full">
                          Request single-use reset token
                        </Button>
                      </form>
                      <form onSubmit={submitResetConfirm} class="space-y-2 border-t border-[var(--border-subtle)] pt-3">
                        <label class="block space-y-1">
                          <span class="text-xs font-medium text-[var(--ink-secondary)]">Reset token</span>
                          <Input required value={resetToken()} onInput={(e) => setResetToken(e.currentTarget.value)} placeholder="Paste token" />
                        </label>
                        <label class="block space-y-1">
                          <span class="text-xs font-medium text-[var(--ink-secondary)]">New password</span>
                          <Input type="password" required minlength={8} value={resetNewPass()} onInput={(e) => setResetNewPass(e.currentTarget.value)} />
                        </label>
                        <Button type="submit" size="sm" class="w-full">
                          Confirm password reset
                        </Button>
                      </form>
                    </div>
                  </Show>
                </div>
              </Dialog.Content>
            </div>
          </Dialog.Portal>
        </Dialog.Root>
      </div>
    </AuthContext>
  );
}
