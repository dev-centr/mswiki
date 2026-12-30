import { Meta, Title } from "@solidjs/meta";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card } from "~/components/ui/card";
import { EditIcon, FocusIcon, GlobeIcon, LayersIcon, SearchIcon, ShieldCheckIcon } from "~/components/ui/icons";

export default function AboutPage() {
  return (
    <div class="mswiki-container py-10 sm:py-14 space-y-10">
      <Title>How to use MSWiki</Title>
      <Meta
        name="description"
        content="A quick reader and contributor guide to searching Windows and Microsoft ecosystem topics, switching views, reading build notes, and following cross-wiki links."
      />

      <div class="max-w-3xl space-y-3 border-b border-[var(--border-subtle)] pb-8">
        <div class="flex flex-wrap items-center gap-2">
          <Badge variant="outline">UNOFFICIAL</Badge>
          <Badge variant="default">Reader Guide</Badge>
        </div>
        <h1 class="text-3xl font-bold tracking-tight sm:text-4xl text-[var(--ink-primary)]">
          How to use MSWiki
        </h1>
        <p class="text-base leading-relaxed text-[var(--ink-secondary)]">
          MSWiki organizes Windows subsystems, cloud policies, and ecosystem internals as connected topics instead of
          scattered forum threads. Search for what you need, switch views to see how parts relate, check OS build notes,
          and follow links across related wikis.
        </p>
        <div class="flex flex-wrap gap-2 pt-2 text-xs">
          <a href="#search" class="rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-1 text-[var(--ink-secondary)] hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] no-underline">
            Searching
          </a>
          <a href="#slices" class="rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-1 text-[var(--ink-secondary)] hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] no-underline">
            Switching Views
          </a>
          <a href="#provenance" class="rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-1 text-[var(--ink-secondary)] hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] no-underline">
            Build Notes
          </a>
          <a href="#federation" class="rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-1 text-[var(--ink-secondary)] hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] no-underline">
            Cross-Wiki Links
          </a>
          <a href="#editing" class="rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-1 text-[var(--ink-secondary)] hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] no-underline">
            Editing
          </a>
        </div>
      </div>

      <section id="search" class="scroll-mt-20">
        <Card class="p-6 sm:p-8 space-y-3">
          <div class="eyebrow inline-flex items-center gap-1.5">
            <SearchIcon class="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            Find Anything Fast
          </div>
          <h2 class="text-2xl font-bold tracking-tight text-[var(--ink-primary)]">Search &amp; jump straight in</h2>
          <p class="max-w-3xl text-sm leading-relaxed text-[var(--ink-secondary)]">
            Use the homepage search bar or press{" "}
            <kbd class="rounded border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-1.5 py-0.5 text-xs">Ctrl K</kbd>{" "}
            from any page to open quick search. Try searching by subsystem, policy, Registry path, or tool name such as{" "}
            <code>WinSxS</code>, <code>ViVe</code>, <code>ADMX</code>, <code>Entra</code>, or <code>Phone Link</code>.
          </p>
        </Card>
      </section>

      <section id="slices" class="scroll-mt-20">
        <Card class="p-6 sm:p-8 space-y-4">
          <div class="eyebrow inline-flex items-center gap-1.5">
            <LayersIcon class="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            Views &amp; Connections
          </div>
          <h2 class="text-2xl font-bold tracking-tight text-[var(--ink-primary)]">
            Switch views without duplicating pages
          </h2>
          <p class="max-w-3xl text-sm leading-relaxed text-[var(--ink-secondary)]">
            Every Microsoft concept or component has one canonical article, but you can browse the wiki from four
            different angles:
          </p>
          <ul class="list-disc pl-5 space-y-2 text-sm text-[var(--ink-secondary)] max-w-3xl">
            <li>
              <strong class="text-[var(--ink-primary)]">Abstraction Slice:</strong> Start from high-level capabilities
              and see which concrete Windows or cloud features implement them.
            </li>
            <li>
              <strong class="text-[var(--ink-primary)]">Implementation Slice:</strong> Browse directly by OS subsystems,
              services, Registry keys, and policy trees.
            </li>
            <li>
              <strong class="text-[var(--ink-primary)]">Cloud &amp; Interop:</strong> Explore Entra ID, Intune,
              Microsoft 365, WSL 2, Phone Link, and cross-platform tooling.
            </li>
            <li>
              <strong class="text-[var(--ink-primary)]">Unofficial Sources:</strong> Jump straight to reverse-engineering
              references, specs, and community repositories.
            </li>
          </ul>
          <p class="max-w-3xl text-sm leading-relaxed text-[var(--ink-secondary)]">
            Inside any article, the <strong>Ego-Graph Vantage</strong> panel on the right centers the map on that topic
            so you can jump to related, dependent, or conflicting entries in one click.
          </p>
          <div class="pt-1">
            <a href="/explore" class="no-underline">
              <Button variant="outline" size="sm">
                <FocusIcon class="h-3.5 w-3.5" /> Open Graph Explorer
              </Button>
            </a>
          </div>
        </Card>
      </section>

      <section id="provenance" class="scroll-mt-20">
        <Card class="p-6 sm:p-8 space-y-3">
          <div class="eyebrow inline-flex items-center gap-1.5">
            <ShieldCheckIcon class="h-3.5 w-3.5 text-[var(--accent-verified)]" />
            Trust &amp; Applicability
          </div>
          <h2 class="text-2xl font-bold tracking-tight text-[var(--ink-primary)]">
            Read build-scoped notes &amp; verification badges
          </h2>
          <p class="max-w-3xl text-sm leading-relaxed text-[var(--ink-secondary)]">
            Windows behavior changes across Insider flights, servicing updates, and LTSC releases. Articles list short
            build-scoped notes tagged with the exact OS build or service version plus badges showing whether a detail is{" "}
            <Badge variant="verified">verified</Badge>, <Badge variant="outline">observed</Badge>, or{" "}
            <Badge variant="undocumented">undocumented</Badge> — often with a PowerShell command you can run to verify
            it yourself.
          </p>
        </Card>
      </section>

      <section id="federation" class="scroll-mt-20">
        <Card class="p-6 sm:p-8 space-y-4">
          <div class="eyebrow inline-flex items-center gap-1.5">
            <GlobeIcon class="h-3.5 w-3.5 text-[var(--accent-verified)]" />
            Connected Wikis
          </div>
          <h2 class="text-2xl font-bold tracking-tight text-[var(--ink-primary)]">Follow cross-wiki links</h2>
          <p class="max-w-3xl text-sm leading-relaxed text-[var(--ink-secondary)]">
            Links marked with <code>↗</code> jump directly to matching articles on connected partner or community wikis.
            Even if a page gets renamed on the other site, cross-wiki links stay pointed at the right destination.
          </p>
          <div class="pt-1">
            <a href="/federation" class="no-underline">
              <Button variant="verified" size="sm">Browse Connected Wikis</Button>
            </a>
          </div>
        </Card>
      </section>

      <section id="editing" class="scroll-mt-20">
        <Card class="p-6 sm:p-8 space-y-3">
          <div class="eyebrow inline-flex items-center gap-1.5">
            <EditIcon class="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            Contribute
          </div>
          <h2 class="text-2xl font-bold tracking-tight text-[var(--ink-primary)]">Edit articles &amp; track history</h2>
          <p class="max-w-3xl text-sm leading-relaxed text-[var(--ink-secondary)]">
            Sign in with an account to edit articles using clean Markdown, add a short summary of your change, or log a
            new build-scoped observation. Every revision is kept in the article&apos;s <strong>History</strong> tab so
            anyone can review what changed and when.
          </p>
        </Card>
      </section>
    </div>
  );
}
