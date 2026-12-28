#!/usr/bin/env node
/**
 * Deterministic unofficial & official Microsoft reference source catalog + bounded sitemap fetcher.
 *
 * Usage:
 *   node scripts/seed-sources.mjs --dry-run
 *   node scripts/seed-sources.mjs --fetch-sitemaps --limit 50 --out data/seeds/source-sitemap-manifest.json
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

const SOURCES = [
  {
    id: "src:musa-veil",
    name: "MiroKaku/Musa.Veil",
    category: "ntapi-kernel",
    url: "https://github.com/MiroKaku/Musa.Veil",
    ingestion: "github-tree",
    notes: "Undocumented definitions from ntoskrnl.exe, ntdll.dll, and kernelbase.dll.",
  },
  {
    id: "src:vive",
    name: "thebookisclosed/ViVe",
    category: "feature-flags",
    url: "https://github.com/thebookisclosed/ViVe",
    ingestion: "github-tree",
    notes: "De facto registry and CLI tooling for Windows Velocity feature flags.",
  },
  {
    id: "src:win-config",
    name: "nohuto/win-config",
    category: "undocumented-config",
    url: "https://github.com/nohuto/win-config",
    sitemapUrl: "https://noverse.dev/sitemap.xml",
    ingestion: "sitemap-xml",
    notes: "Undocumented Windows configuration paths, registry keys, and policy internals.",
  },
  {
    id: "src:ntinternals",
    name: "NTInternals",
    category: "ntapi-kernel",
    url: "http://undocumented.ntinternals.net/",
    ingestion: "index-crawl",
    notes: "Historic reference for undocumented Native API signatures.",
  },
  {
    id: "src:vergilius",
    name: "Vergilius Project",
    category: "ntapi-kernel",
    url: "https://www.vergiliusproject.com/",
    ingestion: "index-crawl",
    notes: "Build-by-build Windows kernel struct offset diffs derived from public PDBs.",
  },
  {
    id: "src:geoff-chappell",
    name: "Geoff Chappell",
    category: "shell-com-kernel",
    url: "https://www.geoffchappell.com/",
    ingestion: "index-crawl",
    notes: "Deep reverse-engineering documentation for Shell, COM, Explorer, and loader internals.",
  },
  {
    id: "src:uup-dump",
    name: "UUP Dump",
    category: "servicing-stack",
    url: "https://uupdump.net/",
    ingestion: "metadata-reference",
    notes: "Community servicing metadata and differential build lineage.",
  },
  {
    id: "src:windows-dev-docs",
    name: "MicrosoftDocs/windows-dev-docs",
    category: "official-local-repo",
    url: "https://github.com/MicrosoftDocs/windows-dev-docs",
    ingestion: "local-git-markdown",
    notes: "Local Markdown clone for zero-search-fee grounding of official Win32/WinUI concepts.",
  },
  {
    id: "src:stackexchange-dump",
    name: "Stack Exchange Offline Data Dump",
    category: "community-qa-offline",
    url: "https://archive.org/details/stackexchange",
    ingestion: "offline-xml-filter",
    notes: "Filter offline by winapi/registry/powershell/intune tags instead of hitting live API rate limits.",
  },
];

const args = process.argv.slice(2);
const fetchSitemaps = args.includes("--fetch-sitemaps");
const dryRun = args.includes("--dry-run");
const limitIdx = args.indexOf("--limit");
const limit = limitIdx >= 0 ? Number(args[limitIdx + 1]) || 50 : 50;
const outIdx = args.indexOf("--out");
const outPath = outIdx >= 0 ? args[outIdx + 1] : "data/seeds/source-sitemap-manifest.json";

const entries = [];
for (const src of SOURCES) {
  let urls = [];
  if (fetchSitemaps && src.sitemapUrl) {
    try {
      const res = await fetch(src.sitemapUrl, { signal: AbortSignal.timeout(8000) });
      if (res.ok) {
        const xml = await res.text();
        urls = Array.from(xml.matchAll(/<loc>([^<]+)<\/loc>/g))
          .map((m) => m[1])
          .slice(0, limit);
      }
    } catch {
      urls = [];
    }
  }
  entries.push({ ...src, sampledUrlCount: urls.length, sampledUrls: urls });
}

const manifest = {
  schemaVersion: 1,
  kind: "mswiki-source-catalog",
  generatedAt: new Date().toISOString(),
  sourceCount: entries.length,
  sources: entries,
};

if (dryRun) {
  console.log(JSON.stringify(manifest, null, 2));
} else {
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(manifest, null, 2) + "\n", "utf8");
  console.log(`[seed-sources] Wrote ${outPath} (${entries.length} sources)`);
}
