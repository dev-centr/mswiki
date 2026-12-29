# MSWiki Design System

- **Complexity tier:** `system` (multi-surface token matrix spanning the SolidJS 2.0 wiki app, federated `antora-wiki` peers, and future desktop/CLI companions)
- **Visual direction:** *Fluent Technical Compendium* — Microsoft web-services neutral grays for canvases, chrome, and borders, paired with a darker Windows-esque blue accent, green verification badges, and warm amber advisories for undocumented internals. Unofficial community branding; uses a connected 4-node knowledge-graph mark (never Microsoft's 4-pane window logo).
- **Synced artifacts:** `src/styles/design-system.css` · `DESIGN.md` · `public/.well-known/design-system.kdl`

## Color Tokens (Light & Dark)

| Role | CSS Variable | Light | Dark | Allowed Use | Disallowed Use |
| --- | --- | --- | --- | --- | --- |
| Primary canvas | `--surface-primary` | `#f5f5f5` | `#141414` | Page background, outer rails | Elevated cards |
| Muted surface | `--surface-muted` | `#ebebeb` | `#1f1f1f` | Code blocks, table headers, tabs track | Primary body text |
| Elevated surface | `--surface-elevated` | `#ffffff` | `#242424` | Cards, dialogs, article surface | Nested flat noise |
| Subtle surface | `--surface-subtle` | `#e0e0e0` | `#333333` | Hover pills, keycaps, dividers | Large hero canvas |
| Primary ink | `--ink-primary` | `#242424` | `#f5f5f5` | Headings, body copy, values | Decorative borders |
| Secondary ink | `--ink-secondary` | `#4d4d4d` | `#c7c7c7` | Summaries, captions, nav links | Error text |
| Muted ink | `--ink-muted` | `#6b6b6b` | `#999999` | Timestamps, metadata labels | Critical warnings |
| Primary accent (Windows Blue) | `--accent-primary` | `#005a9e` | `#479ef5` | Focus rings, active slice, internal links | Decorative body blocks |
| Primary fill | `--accent-primary-fill` | `#005a9e` | `#005a9e` | Primary CTA buttons | Body text |
| Provenance accent (Green) | `--accent-verified` | `#0e700e` | `#54b054` | Verified build claims, MS employee/expert badges, active federation peers, `[[peer:...]]` links | Generic marketing buttons |
| Advisory accent (Amber) | `--accent-advisory` | `#b45309` | `#fbbf24` | Undocumented systems, ViVe flags, pending federation handshakes, redlinks | Primary nav chrome |
| Danger accent (Crimson) | `--accent-danger` | `#c42b1c` | `#f87171` | Destructive actions, revoked peers, disputed claims | Non-error badges |
| Hero search button base | `--hero-search-base` | `#004b87` | `#004578` | Conjoined hero search button with dual transparent gradients | Unrelated chrome |
| 4-color ecosystem spectrum | `--ms-red`, `--ms-green`, `--ms-blue`, `--ms-yellow` | `#f25022`, `#7fba00`, `#00a4ef`, `#ffb900` | `#f25022`, `#7fba00`, `#00a4ef`, `#ffb900` | Thin `QuadBeamCard` border highlight & brand graph mark | Large surface fills |

## Surface & Gradient Budget

- **Hero wash (`--surface-ambient-wash`):** One subtle low-opacity Windows-blue + neutral gray radial tint permitted strictly on the homepage hero band.
- **Hero search button:** Conjoined darker Windows-blue button layering a left arc-length (`conic-gradient`) glow and a right center-out (`radial-gradient`) glow with transparent backdrops.
- **Federation border beam (`QuadBeamCard`):** Strictly `1.5px` outer edge rotating the 4-color spectrum; never override outer padding.

## Typography (Self-Hosted via Fontsource)

- **Display / Headings:** `Plus Jakarta Sans Variable` (`--font-display`), tight `-0.02em` tracking.
- **Body / UI:** `IBM Plex Sans` (`--font-body`), weights `400/500/600`, ArchWiki-level reading density (`0.96rem / 1.68`).
- **Code / Node IDs / Build Keys:** `IBM Plex Mono` (`--font-mono`), weights `400/500`.
- **Zero CDN font calls:** All font files bundle via Vite from `@fontsource*`.

## Radii, Spacing & Dialog Stability

- Panel radius: `--radius-panel: 1.125rem` · Card radius: `--radius-card: 0.875rem` · Control radius: `--radius-control: 0.5rem`.
- **Stable dialog height:** Mutually exclusive option dialogs (Sign In / Register / Reset Password) clamp outer min-height to the tallest tab so controls never jump under the pointer.

## Band Cadence & Anti-Patterns

- Keep the homepage gisty and scannable; house deeper architecture explanations on `/about`.
- Never place raw Tailwind palette classes (`bg-slate-800`, `text-blue-500`) or arbitrary hex colors inside component markup; use semantic CSS tokens and HSL bridge variables.
- Always honor `prefers-reduced-motion: reduce`.
