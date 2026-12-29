import { Meta, Title } from "@solidjs/meta";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card } from "~/components/ui/card";
import {
  ArrowRightIcon,
  FocusIcon,
  GlobeIcon,
  LayersIcon,
  ShieldCheckIcon,
  TerminalIcon,
} from "~/components/ui/icons";

export default function AboutPage() {
  return (
    <div class="mswiki-container py-10 sm:py-14 space-y-10">
      <Title>How MSWiki Works — Architecture &amp; Protocol Details</Title>
      <Meta
        name="description"
        content="Deep-dive into MSWiki's multi-slice knowledge graph projections, build-scoped claim provenance, Wiki Federation Protocol v1.1, and deterministic seeding pipeline."
      />

      <div class="max-w-3xl space-y-3 border-b border-[var(--border-subtle)] pb-8">
        <div class="flex flex-wrap items-center gap-2">
          <Badge variant="outline">UNOFFICIAL</Badge>
          <Badge variant="default">Architecture Notes</Badge>
        </div>
        <h1 class="text-3xl font-bold tracking-tight sm:text-4xl text-[var(--ink-primary)]">
          How MSWiki works
        </h1>
        <p class="text-base leading-relaxed text-[var(--ink-secondary)]">
          MSWiki replaces scattered forum threads and opaque KB pages with canonical entities, switchable{" "}
          <strong>Abstraction vs. Implementation</strong> tree views, node-centric ego-graph navigation, and{" "}
          <strong>build-scoped</strong> claim provenance.
        </p>
        <div class="flex flex-wrap gap-2 pt-2 text-xs">
          <a href="#slices" class="rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-1 text-[var(--ink-secondary)] hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] no-underline">
            Graph Slices
          </a>
          <a href="#provenance" class="rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-1 text-[var(--ink-secondary)] hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] no-underline">
            Claim Provenance
          </a>
          <a href="#federation" class="rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-1 text-[var(--ink-secondary)] hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] no-underline">
            Federation v1.1
          </a>
          <a href="#pipeline" class="rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-1 text-[var(--ink-secondary)] hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] no-underline">
            Seeding Pipeline
          </a>
        </div>
      </div>

      <section id="slices" class="scroll-mt-20">
        <Card class="p-6 sm:p-8 space-y-4">
          <div class="eyebrow inline-flex items-center gap-1.5">
            <LayersIcon class="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            Projection Rules &amp; Scope Tiers
          </div>
          <h2 class="text-2xl font-bold tracking-tight text-[var(--ink-primary)]">
            Multi-slice hierarchy projections
          </h2>
          <p class="max-w-3xl text-sm leading-relaxed text-[var(--ink-secondary)]">
            Rather than duplicating articles across rigid folders, MSWiki stores one canonical graph of Windows, cloud,
            policy, and tooling entities and projects it into focused tree views:
          </p>
          <ul class="list-disc pl-5 space-y-2 text-sm text-[var(--ink-secondary)] max-w-3xl">
            <li>
              <strong class="text-[var(--ink-primary)]">Entry-Point Tier 1 anchors:</strong> Only curated top-level
              concepts appear at the root of a slice, keeping trees browsable instead of turning into a flat dump.
            </li>
            <li>
              <strong class="text-[var(--ink-primary)]">Switchable slices:</strong> Switch between{" "}
              <em>Abstraction</em> (conceptual capabilities), <em>Implementation</em> (OS subsystems, files, Registry,
              services), <em>Cloud &amp; Interop</em> (Entra ID, Intune, Phone Link), and <em>Unofficial Sources</em>.
            </li>
            <li>
              <strong class="text-[var(--ink-primary)]">Contextual edges stay quiet:</strong> Relationships like{" "}
              <code>depends_on</code> and <code>conflicts_with</code> remain hidden in global trees so hierarchies stay
              clean, then surface immediately when you focus a node or switch to the Dependency Lens in the ego-graph
              explorer.
            </li>
          </ul>
          <div class="pt-2">
            <a href="/explore" class="no-underline">
              <Button variant="outline" size="sm">
                <FocusIcon class="h-3.5 w-3.5" /> Open Graph Explorer
              </Button>
            </a>
          </div>
        </Card>
      </section>

      <section id="provenance" class="scroll-mt-20">
        <Card class="p-6 sm:p-8 space-y-4">
          <div class="eyebrow inline-flex items-center gap-1.5">
            <ShieldCheckIcon class="h-3.5 w-3.5 text-[var(--accent-verified)]" />
            Verification &amp; Scope
          </div>
          <h2 class="text-2xl font-bold tracking-tight text-[var(--ink-primary)]">
            Build-scoped claim provenance
          </h2>
          <p class="max-w-3xl text-sm leading-relaxed text-[var(--ink-secondary)]">
            Windows behavior shifts between Insider flights, LTSC baselines, and servicing updates. Instead of burying
            caveats in forum replies, MSWiki attaches claims directly to entity pages with explicit metadata:
          </p>
          <ul class="list-disc pl-5 space-y-2 text-sm text-[var(--ink-secondary)] max-w-3xl">
            <li>
              <strong class="text-[var(--ink-primary)]">Build / version scope:</strong> Every claim specifies the exact
              OS build, channel, or cloud service scope where it was observed.
            </li>
            <li>
              <strong class="text-[var(--ink-primary)]">Verification tiers:</strong> Badges distinguish verified claims,
              author tiers, and undocumented behavior (such as ViVe feature IDs) so readers can judge confidence at a
              glance.
            </li>
            <li>
              <strong class="text-[var(--ink-primary)]">Reproducible checks:</strong> Individual article pages attach
              runnable PowerShell or CLI snippets right alongside each claim so you can verify behavior locally.
            </li>
          </ul>
        </Card>
      </section>

      <section id="federation" class="scroll-mt-20">
        <Card class="p-6 sm:p-8 space-y-4">
          <div class="eyebrow inline-flex items-center gap-1.5">
            <GlobeIcon class="h-3.5 w-3.5 text-[var(--accent-verified)]" />
            Wiki Federation Protocol v1.1
          </div>
          <h2 class="text-2xl font-bold tracking-tight text-[var(--ink-primary)]">
            Permissionless UUID maps &amp; mutual-approval partnerships
          </h2>
          <p class="max-w-3xl text-sm leading-relaxed text-[var(--ink-secondary)]">
            Connect MSWiki with <code>antora-supplemental/antora-wiki</code> or any compatible independent wiki.
            Federation separates zero-approval reading/linking from explicit trust partnerships:
          </p>
          <ul class="list-disc pl-5 space-y-2 text-sm text-[var(--ink-secondary)] max-w-3xl">
            <li>
              <strong class="text-[var(--ink-primary)]">Permissionless UUID-map subscriptions:</strong> Any wiki can
              subscribe one-way to another wiki&apos;s public UUID map (with <code>ETag</code> /{" "}
              <code>304 Not Modified</code> caching) and author rename-safe <code>[[peer@uuid]]</code> links without
              requiring upstream approval.
            </li>
            <li>
              <strong class="text-[var(--ink-primary)]">Feeds &amp; WebSub webhooks:</strong> Track page renames and
              core-model version bumps via Atom (<code>/feeds/uuid-map.atom</code>), RSS (
              <code>/feeds/changes.rss</code>), per-page Atom feeds, or HMAC-signed WebSub webhooks.
            </li>
            <li>
              <strong class="text-[var(--ink-primary)]">Scoped partner handshakes:</strong> Official partnerships and
              badge-trust scopes require explicit admin sign-in approval and ship with a Zero-DNS admin notification
              inbox plus optional webhook, relay, or SMTP-587 alerts.
            </li>
          </ul>
          <div class="flex flex-wrap gap-2 pt-2">
            <a href="/federation" class="no-underline">
              <Button variant="verified" size="sm">
                Manage Federation Peers
              </Button>
            </a>
            <a href="/.well-known/wiki-federation.json" target="_blank" class="no-underline">
              <Button variant="outline" size="sm">
                Inspect Descriptor JSON
              </Button>
            </a>
          </div>
        </Card>
      </section>

      <section id="pipeline" class="scroll-mt-20">
        <Card class="p-6 sm:p-8 space-y-4">
          <div class="eyebrow inline-flex items-center gap-1.5">
            <TerminalIcon class="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            Deterministic Tree Seeding
          </div>
          <h2 class="text-2xl font-bold tracking-tight text-[var(--ink-primary)]">
            Sitemaps &amp; local dumps before LLMs
          </h2>
          <p class="max-w-3xl text-sm leading-relaxed text-[var(--ink-secondary)]">
            MSWiki avoids hallucinated taxonomies by building the entity skeleton deterministically first — importing
            ADMX XML policy trees, Registry keys, Windows services, and official documentation sitemaps.
          </p>
          <p class="max-w-3xl text-sm leading-relaxed text-[var(--ink-secondary)]">
            Once the graph structure is grounded, drafts can be generated in bulk through the{" "}
            <strong>Gemini Helium Batch API</strong> at 50% off standard pricing with local source grounding and full
            cost estimation before submitting a job.
          </p>
          <div class="pt-2">
            <a href="/pipeline" class="no-underline">
              <Button variant="secondary" size="sm">
                Open Pipeline &amp; Cost Estimator <ArrowRightIcon class="h-3.5 w-3.5" />
              </Button>
            </a>
          </div>
        </Card>
      </section>
    </div>
  );
}
