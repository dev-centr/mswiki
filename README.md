# MSWiki

Live site: [https://mswiki.link](https://mswiki.link)

An **unofficial**, community-maintained Microsoft ecosystem knowledge graph wiki built on **[`@dev-centr/graphwiki`](https://github.com/dev-centr/graphwiki)** with **SolidJS 2.0 Start** (`@solidjs/vite-plugin`), **`solid-ui` / Kobalte 2.1**, **Tailwind CSS v4**, and **`@hci-nerdz/cult-ui-solid`**.

> **Disclaimer:** MSWiki is not affiliated with, sponsored by, or endorsed by Microsoft Corporation.

## Key Capabilities

- **Graph-backed, multi-slice views:** Browse the exact same canonical entities through **Abstraction**, **Implementation**, **Cloud & Interop**, **Dependency Lens**, and **Unofficial Sources** projections without duplicating pages.
- **Root Eligibility tiers & Focus-Relative Ego-Graph:** Only Entry-Point Tier-1 anchors appear at the root of default trees. Selecting any article pivots the right-hand Ego-Graph rail so that node becomes the center of the universe across *all* typed edges (including contextual `depends_on` and `conflicts_with`).
- **Build-scoped claim provenance & badges:** Every technical claim anchors to an OS/service build scope (`win11-26100.2894`, `m365-2026-12`, `android-ltw-1.2611`) with reproducible commands and verified author tiers.
- **Wiki Federation Protocol v1:** Mutual-approval peer handshakes (`/.well-known/wiki-federation.json`) compatible with `antora-supplemental/antora-wiki` plus **Zero-DNS admin notifications** (Tier 0 In-App Inbox & Webhook, Tier 1 Relay / SMTP-587, Tier 2 Official Domain Mail).
- **Deterministic seeding + Gemini Helium Batch pipeline:** Read-only Windows composition harvester (`scripts/seed-system.mjs`), unofficial source catalog & sitemap fetcher (`scripts/seed-sources.mjs`), and Batch API JSONL generator (`scripts/generate-helium-batch.mjs`).

## Development

```bash
pnpm install
pnpm typecheck
pnpm test
pnpm build
pnpm dev
pnpm deploy
```

Environment names: [`docs/ENV-VARIABLES.md`](docs/ENV-VARIABLES.md). Changelog: [`CHANGELOG.adoc`](CHANGELOG.adoc).

## License

Code is licensed under MIT (`LICENSE`). Community wiki prose is intended for CC-BY-SA-4.0.
