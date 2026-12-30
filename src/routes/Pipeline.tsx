import { Meta, Title } from "@solidjs/meta";
import { createMemo, createSignal, For, Show } from "solid-js";
import { CodeBlock, HaloBadge } from "@hci-nerdz/cult-ui-solid";
import { useAuth } from "~/components/AppShell";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card } from "~/components/ui/card";
import { Input, Select } from "~/components/ui/input";
import { TerminalIcon } from "~/components/ui/icons";

const SOURCES = [
  { name: "MiroKaku/Musa.Veil", kind: "NTAPI Headers", method: "GitHub tree seed", url: "https://github.com/MiroKaku/Musa.Veil" },
  { name: "thebookisclosed/ViVe", kind: "Feature Flags", method: "GitHub dictionary seed", url: "https://github.com/thebookisclosed/ViVe" },
  { name: "nohuto/win-config", kind: "Undocumented Configs", method: "sitemap.xml seed", url: "https://github.com/nohuto/win-config" },
  { name: "NTInternals", kind: "NTAPI Reference", method: "Index crawl seed", url: "http://undocumented.ntinternals.net/" },
  { name: "Vergilius Project", kind: "Kernel Struct Diffs", method: "PDB diff index", url: "https://www.vergiliusproject.com/" },
  { name: "Geoff Chappell", kind: "Shell / COM Internals", method: "Citation index", url: "https://www.geoffchappell.com/" },
  { name: "UUP Dump", kind: "Servicing Metadata", method: "Build manifest feed", url: "https://uupdump.net/" },
  { name: "MicrosoftDocs/windows-dev-docs", kind: "Official Grounding", method: "Local Git Markdown", url: "https://github.com/MicrosoftDocs/windows-dev-docs" },
  { name: "Stack Exchange Offline Dump", kind: "Buried Edge-Case Q&A", method: "Offline XML tag filter", url: "https://archive.org/details/stackexchange" },
];

export function PipelineWorkbench() {
  const [pageCount, setPageCount] = createSignal(250);
  const [mode, setMode] = createSignal<"classify" | "draft">("draft");
  const [avgInputTokens, setAvgInputTokens] = createSignal(2800);
  const [avgOutputTokens, setAvgOutputTokens] = createSignal(1600);

  const costs = createMemo(() => {
    const n = Math.max(1, Number(pageCount()) || 1);
    const inTok = n * (Number(avgInputTokens()) || 0);
    const outTok = n * (Number(avgOutputTokens()) || 0);
    const standard = (inTok / 1e6) * 1.5 + (outTok / 1e6) * 7.5;
    const batch = (inTok / 1e6) * 0.75 + (outTok / 1e6) * 3.75;
    return { inTok, outTok, standard, batch, savings: standard - batch };
  });

  return (
    <div class="space-y-8">
      <div class="space-y-2 border-b border-[var(--border-subtle)] pb-5">
        <div class="eyebrow inline-flex items-center gap-1.5">
          <TerminalIcon class="h-3.5 w-3.5 text-[var(--accent-primary)]" />
          Cost-Controlled Ingestion
        </div>
        <h2 class="text-2xl font-bold tracking-tight">Deterministic Seeding &amp; Helium Batch Pipeline</h2>
        <p class="max-w-3xl text-sm text-[var(--ink-secondary)]">
          Instead of recursively probing an LLM connectome (which spirals out of control with no stopping boundary),
          MSWiki seeds the tree deterministically from real OS artifacts and sitemaps first — then uses{" "}
          <strong>Gemini Helium Batch API</strong> (50% off, free cache writes, local grounding) strictly to classify
          and draft prose.
        </p>
      </div>

      <div class="grid gap-6 lg:grid-cols-12">
        {/* CLI Commands */}
        <Card class="lg:col-span-7 p-5 space-y-4">
          <h2 class="text-lg font-semibold">Run the Local Pipeline Scripts</h2>
          <CodeBlock
            code={[
              {
                label: "1. Windows Seed",
                language: "bash",
                code: `# Read-only harvest of ADMX names, Registry CurrentVersion keys, Services & Task paths\nnode scripts/seed-system.mjs --out data/seeds/windows-system-manifest.json`,
              },
              {
                label: "2. Sitemaps",
                language: "bash",
                code: `# Catalog unofficial + official repos and optionally sample sitemap.xml entries\nnode scripts/seed-sources.mjs --fetch-sitemaps --limit 50`,
              },
              {
                label: "3. Helium Batch JSONL",
                language: "bash",
                code: `# Low-thinking classification pass (canonical_id, abstraction_tags, parent_candidates)\nnode scripts/generate-helium-batch.mjs --mode classify\n\n# Medium-thinking prose drafting pass (local grounding, 50% Batch discount)\nnode scripts/generate-helium-batch.mjs --mode draft`,
              },
            ]}
          />
          <p class="text-xs text-[var(--ink-muted)]">
            No consumer web-UI automation: scripts emit standard Gemini Developer API Batch JSONL files. Deep Research
            stays human-in-the-loop for the gnarliest undocumented subsystems.
          </p>
        </Card>

        {/* Interactive Cost Estimator */}
        <Card class="lg:col-span-5 p-5 space-y-4">
          <div class="flex items-center justify-between gap-2">
            <h2 class="text-lg font-semibold">Helium Batch Cost Estimator</h2>
            <HaloBadge>50% Off Batch</HaloBadge>
          </div>
          <div class="grid gap-3 sm:grid-cols-2">
            <label class="space-y-1">
              <span class="text-xs font-medium text-[var(--ink-secondary)]">Pages</span>
              <Input type="number" min="1" value={pageCount()} onInput={(e) => setPageCount(Number(e.currentTarget.value))} />
            </label>
            <label class="space-y-1">
              <span class="text-xs font-medium text-[var(--ink-secondary)]">Mode / Thinking</span>
              <Select
                value={mode()}
                onChange={(e) => {
                  const m = e.currentTarget.value as "classify" | "draft";
                  setMode(m);
                  if (m === "classify") {
                    setAvgInputTokens(850);
                    setAvgOutputTokens(350);
                  } else {
                    setAvgInputTokens(2800);
                    setAvgOutputTokens(1600);
                  }
                }}
              >
                <option value="classify">classify (thinking: low)</option>
                <option value="draft">draft (thinking: medium)</option>
              </Select>
            </label>
            <label class="space-y-1">
              <span class="text-xs font-medium text-[var(--ink-secondary)]">Avg Input Tokens</span>
              <Input type="number" min="100" value={avgInputTokens()} onInput={(e) => setAvgInputTokens(Number(e.currentTarget.value))} />
            </label>
            <label class="space-y-1">
              <span class="text-xs font-medium text-[var(--ink-secondary)]">Avg Output Tokens</span>
              <Input type="number" min="50" value={avgOutputTokens()} onInput={(e) => setAvgOutputTokens(Number(e.currentTarget.value))} />
            </label>
          </div>

          <div class="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-muted)] p-4 space-y-2 text-sm">
            <div class="flex justify-between">
              <span class="text-[var(--ink-secondary)]">Standard ($1.50 / $7.50 per 1M)</span>
              <span class="font-mono">${costs().standard.toFixed(2)}</span>
            </div>
            <div class="flex justify-between font-semibold text-[var(--accent-verified)]">
              <span>Batch API ($0.75 / $3.75 per 1M)</span>
              <span class="font-mono">${costs().batch.toFixed(2)}</span>
            </div>
            <div class="flex justify-between text-xs text-[var(--ink-muted)] border-t border-[var(--border-subtle)] pt-2">
              <span>Batch cache write fee</span>
              <span class="font-mono">$0.00 (free in Batch)</span>
            </div>
          </div>
        </Card>
      </div>

      {/* Primary Unofficial & Official Source Catalog */}
      <Card class="p-5 space-y-4">
        <h2 class="text-lg font-semibold">Seeded Source Catalog ({SOURCES.length})</h2>
        <div class="overflow-x-auto rounded-[var(--radius-control)] border border-[var(--border-subtle)]">
          <table class="w-full text-sm border-collapse">
            <thead>
              <tr class="bg-[var(--surface-muted)] text-left text-xs">
                <th class="p-3">Source</th>
                <th class="p-3">Domain</th>
                <th class="p-3">Ingestion Strategy</th>
                <th class="p-3">Link</th>
              </tr>
            </thead>
            <tbody>
              <For each={SOURCES}>
                {(s) => (
                  <tr class="border-t border-[var(--border-subtle)]">
                    <td class="p-3 font-medium">{s.name}</td>
                    <td class="p-3">
                      <Badge variant="outline">{s.kind}</Badge>
                    </td>
                    <td class="p-3 text-xs font-mono text-[var(--ink-secondary)]">{s.method}</td>
                    <td class="p-3 text-xs">
                      <a href={s.url} target="_blank" rel="noopener noreferrer" class="text-[var(--accent-primary)] hover:underline">
                        Open ↗
                      </a>
                    </td>
                  </tr>
                )}
              </For>
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

export default function PipelinePage() {
  const { user, hasUsers, openAuthModal } = useAuth();
  const isAdmin = () => user()?.role === "admin";

  return (
    <div class="mswiki-container py-8 space-y-6">
      <Title>Seeding &amp; Gemini Helium Batch Pipeline — MSWiki</Title>
      <Meta
        name="description"
        content="Owner-only deterministic article tree seeding and Gemini Helium Batch API ingestion workbench."
      />

      <Show
        when={isAdmin()}
        fallback={
          <Card class="mx-auto max-w-xl p-6 sm:p-8 space-y-4">
            <div class="eyebrow inline-flex items-center gap-1.5">
              <TerminalIcon class="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              Owner Tool
            </div>
            <h1 class="text-2xl font-bold tracking-tight">Administrator sign-in required</h1>
            <p class="text-sm leading-relaxed text-[var(--ink-secondary)]">
              The seeding pipeline and Gemini Helium Batch cost estimator are site-owner operations housed inside the
              Admin Panel. Readers can browse how seeding works on the overview page.
            </p>
            <div class="flex flex-wrap gap-2 pt-1">
              <Button size="sm" onClick={() => openAuthModal(hasUsers() ? "login" : "register")}>
                {hasUsers() ? "Sign in" : "Create admin account"}
              </Button>
              <a href="/about#pipeline" class="no-underline">
                <Button variant="outline" size="sm">
                  How seeding works
                </Button>
              </a>
            </div>
          </Card>
        }
      >
        <div class="flex items-center justify-between gap-3">
          <a href="/admin" class="text-xs font-medium text-[var(--accent-primary)] hover:underline no-underline">
            ← Back to Admin Panel
          </a>
          <Badge variant="verified">Admin</Badge>
        </div>
        <PipelineWorkbench />
      </Show>
    </div>
  );
}
