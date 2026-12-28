#!/usr/bin/env node
/**
 * Deterministic Windows system composition harvester (read-only schema/names only).
 * Zero secrets, zero personal files, zero registry values — only structural keys & names.
 *
 * Usage:
 *   node scripts/seed-system.mjs --dry-run
 *   node scripts/seed-system.mjs --out data/seeds/windows-system-manifest.json
 */
import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const outIdx = args.indexOf("--out");
const outPath = outIdx >= 0 ? args[outIdx + 1] : "data/seeds/windows-system-manifest.json";

function runPs(script) {
  if (process.platform !== "win32") return [];
  const res = spawnSync(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-Command", script],
    { encoding: "utf8", windowsHide: true, timeout: 15000 }
  );
  if (res.status !== 0 || !res.stdout) return [];
  return res.stdout
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
}

const admxDir = process.env.SystemRoot ? join(process.env.SystemRoot, "PolicyDefinitions") : "";
const admxFiles =
  admxDir && existsSync(admxDir)
    ? readdirSync(admxDir)
        .filter((f) => f.toLowerCase().endsWith(".admx"))
        .sort()
    : [];

const currentVersionKeys = runPs(
  "Get-ChildItem 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion' -ErrorAction SilentlyContinue | Select-Object -ExpandProperty PSChildName | Sort-Object"
);
const services = runPs(
  "Get-Service -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Name | Sort-Object"
);
const scheduledTaskPaths = runPs(
  "Get-ScheduledTask -ErrorAction SilentlyContinue | Select-Object -ExpandProperty TaskPath -Unique | Sort-Object"
);

const manifest = {
  schemaVersion: 1,
  kind: "windows-system-composition",
  capturedAt: new Date().toISOString(),
  platform: process.platform,
  counts: {
    admxTemplates: admxFiles.length,
    currentVersionSubkeys: currentVersionKeys.length,
    services: services.length,
    scheduledTaskPaths: scheduledTaskPaths.length,
  },
  admxTemplates: admxFiles.slice(0, 500),
  registryCurrentVersionSubkeys: currentVersionKeys.slice(0, 500),
  services: services.slice(0, 500),
  scheduledTaskPaths: scheduledTaskPaths.slice(0, 500),
};

if (dryRun) {
  console.log(JSON.stringify({ dryRun: true, counts: manifest.counts, sampleAdmx: manifest.admxTemplates.slice(0, 5), sampleKeys: manifest.registryCurrentVersionSubkeys.slice(0, 5) }, null, 2));
} else {
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(manifest, null, 2) + "\n", "utf8");
  console.log(`[seed-system] Wrote ${outPath} (${JSON.stringify(manifest.counts)})`);
}
