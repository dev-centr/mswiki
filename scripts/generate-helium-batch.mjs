#!/usr/bin/env node
/**
 * Gemini Helium (`gemini-helium`) Batch API JSONL generator & cost estimator.
 * Uses local grounding first (zero Search API fees) and explicit thinkingLevel control:
 *   - classify mode -> thinkingLevel: "low" (emits { canonical_id, abstraction_tags[], impl_alias_of, parent_candidates[] })
 *   - draft mode    -> thinkingLevel: "medium" (drafts grounded MSWiki Markdown articles)
 *
 * Pricing baseline (late Dec 2026):
 *   Standard: $1.50 / 1M input, $7.50 / 1M output
 *   Batch:    $0.75 / 1M input, $3.75 / 1M output (50% off + free cache writes)
 *
 * Usage:
 *   node scripts/generate-helium-batch.mjs --mode classify --dry-run
 *   node scripts/generate-helium-batch.mjs --mode draft --out data/seeds/helium-batch.jsonl
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const modeIdx = args.indexOf("--mode");
const mode = modeIdx >= 0 ? args[modeIdx + 1] : "classify";
const outIdx = args.indexOf("--out");
const outPath = outIdx >= 0 ? args[outIdx + 1] : `data/seeds/helium-${mode}-batch.jsonl`;
const manifestIdx = args.indexOf("--manifest");
const manifestPath = manifestIdx >= 0 ? args[manifestIdx + 1] : "data/seeds/windows-system-manifest.json";

const MODEL = "gemini-helium";
const thinkingLevel = mode === "draft" ? "medium" : "low";
const BATCH_IN_PER_1M = 0.75;
const BATCH_OUT_PER_1M = 3.75;
const STD_IN_PER_1M = 1.5;
const STD_OUT_PER_1M = 7.5;

let items = [
  { key: "reg:CurrentVersion\\Run", kind: "registry_key", excerpt: "HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run" },
  { key: "svc:TrustedInstaller", kind: "implementation", excerpt: "Windows Modules Installer servicing worker" },
  { key: "admx:ControlPanel.admx", kind: "policy_admx", excerpt: "Administrative template category Control Panel" },
  { key: "cloud:EntraID-WAM", kind: "cloud_service", excerpt: "Web Account Manager broker for Entra ID vs MSA tokens" },
];

if (existsSync(manifestPath)) {
  const m = JSON.parse(readFileSync(manifestPath, "utf8"));
  items = [
    ...(m.admxTemplates || []).slice(0, 20).map((f) => ({ key: `admx:${f}`, kind: "policy_admx", excerpt: f })),
    ...(m.registryCurrentVersionSubkeys || []).slice(0, 20).map((k) => ({ key: `reg:HKLM\\CurrentVersion\\${k}`, kind: "registry_key", excerpt: k })),
  ];
}

const lines = items.map((item, idx) => {
  const prompt =
    mode === "draft"
      ? `Draft a concise, factual MSWiki Markdown article for entity "${item.key}" (${item.kind}). Ground strictly in this local artifact: ${item.excerpt}. Include Overview, Abstraction mapping, Reproducible inspection command, and mark unverified claims explicitly.`
      : `Classify this real Windows/Microsoft entity into JSON ONLY with keys { canonical_id, abstraction_tags[], impl_alias_of, parent_candidates[], root_eligible }.\nEntity: ${item.key}\nKind: ${item.kind}\nExcerpt: ${item.excerpt}`;

  return JSON.stringify({
    key: `${mode}-${idx + 1}-${item.key.replace(/[^a-zA-Z0-9_-]/g, "_")}`,
    request: {
      model: MODEL,
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: {
        thinkingConfig: { thinkingLevel },
        responseMimeType: mode === "draft" ? "text/plain" : "application/json",
      },
    },
  });
});

const avgInTokens = mode === "draft" ? 2800 : 850;
const avgOutTokens = mode === "draft" ? 1600 : 350;
const totalIn = items.length * avgInTokens;
const totalOut = items.length * avgOutTokens;
const stdCost = (totalIn / 1e6) * STD_IN_PER_1M + (totalOut / 1e6) * STD_OUT_PER_1M;
const batchCost = (totalIn / 1e6) * BATCH_IN_PER_1M + (totalOut / 1e6) * BATCH_OUT_PER_1M;

const summary = {
  model: MODEL,
  mode,
  thinkingLevel,
  itemCount: items.length,
  estimatedInputTokens: totalIn,
  estimatedOutputTokens: totalOut,
  estimatedStandardUsd: Number(stdCost.toFixed(4)),
  estimatedBatchUsd: Number(batchCost.toFixed(4)),
  batchCacheWriteFee: 0,
  sampleKey: JSON.parse(lines[0]).key,
};

if (dryRun) {
  console.log(JSON.stringify({ dryRun: true, ...summary }, null, 2));
} else {
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, lines.join("\n") + "\n", "utf8");
  console.log(`[generate-helium-batch] Wrote ${outPath}`);
  console.log(JSON.stringify(summary, null, 2));
}
