# MSWiki Design System

- **Complexity tier:** `system` (multi-surface token matrix spanning the SolidJS 2.0 wiki app, federated `antora-wiki` peers, and future desktop/CLI companions)
- **Visual direction:** *Fluent Technical Compendium* — crisp Mica-inspired neutral surfaces, cobalt primary signal, verified provenance teal, and warm amber advisories for undocumented internals. Unofficial community branding; never uses Microsoft's four-pane logo or trademarks as an emblem.
- **Synced artifacts:** `src/styles/design-system.css` · `DESIGN.md` · `public/.well-known/design-system.kdl`

## Color Tokens (Light & Dark)

| Role | CSS Variable | Light | Dark | Allowed Use | Disallowed Use |
| --- | --- | --- | --- | --- | --- |
| Primary canvas | `--surface-primary` | `#f7f9fc` | `#0d1117` | Page background, outer rails | Elevated cards |
| Muted surface | `--surface-muted` | `#eef2f7` | `#151b23` | Code blocks, table headers, tabs track | Primary body text |
| Elevated surface | `--surface-elevated` | `#ffffff` | `#1c2430` | Cards, dialogs, article surface | Nested flat noise |
| Subtle surface | `--surface-subtle` | `#e5ebf3` | `#232d3b` | Hover pills, keycaps, dividers | Large hero canvas |
| Primary ink | `--ink-primary` | `#101828` | `#f0f4f8` | Headings, body copy, values | Decorative borders |
| Secondary ink | `--ink-secondary` | `#475467` | `#b4c0cf` | Summaries, captions, nav links | Error text |
| Muted ink | `--ink-muted` | `#667085` | `#8b98a9` | Timestamps, metadata labels | Critical warnings |
| Primary accent (Cobalt) | `--accent-primary` | `#0067b8` | `#4cc2ff` | Primary CTAs, focus rings, active slice, internal links | Decorative body blocks |
| Provenance accent (Teal) | `--accent-verified` | `#0f766e` | `#2dd4bf` | Verified build claims, MS employee/expert badges, active federation peers, `[[peer:...]]` links | Generic marketing buttons |
| Advisory accent (Amber) | `--accent-advisory` | `#b45309` | `#fbbf24` | Undocumented systems, ViVe flags, pending federation handshakes, redlinks | Primary nav chrome |
| Danger accent (Crimson) | `--accent-danger` | `#b91c1c` | `#f87171` | Destructive actions, revoked peers, disputed claims | Non-error badges |

## Surface & Gradient Budget

- **Hero wash (`--surface-ambient-wash`):** One subtle low-opacity cobalt + teal radial tint permitted strictly on the homepage hero band.
- **No generic purple/pink gradients or glassmorphism cards.** Structural clarity relies on crisp `1px` borders (`--border-subtle`) and subtle tactile bevels from `@hci-nerdz/cult-ui-solid` (`TextureCard`, `ShiftCard`, `HaloSegmented`).

## Typography (Self-Hosted via Fontsource)

- **Display / Headings:** `Plus Jakarta Sans Variable` (`--font-display`), tight `-0.02em` tracking.
- **Body / UI:** `IBM Plex Sans` (`--font-body`), weights `400/500/600`, ArchWiki-level reading density (`0.96rem / 1.68`).
- **Code / Node IDs / Build Keys:** `IBM Plex Mono` (`--font-mono`), weights `400/500`.
- **Zero CDN font calls:** All font files bundle via Vite from `@fontsource*`.

## Radii, Spacing & Dialog Stability

- Panel radius: `--radius-panel: 1.125rem` · Card radius: `--radius-card: 0.875rem` · Control radius: `--radius-control: 0.5rem`.
- **Stable dialog height:** Mutually exclusive option dialogs (Sign In / Register / Reset Password) clamp outer min-height to the tallest tab so controls never jump under the pointer.

## Band Cadence & Anti-Patterns

- Use asymmetric ledger/workbench layouts (3-column article workbench, featured wide deep-dive + stacked provenance feed) rather than uniform 3×3 card grids.
- Never place raw Tailwind palette classes (`bg-slate-800`, `text-blue-500`) or arbitrary hex colors inside component markup; use semantic CSS tokens and HSL bridge variables.
- Always honor `prefers-reduced-motion: reduce`.
