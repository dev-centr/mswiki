import type { DatabaseSync } from "node:sqlite";
import { deterministicUuid } from "./federation.ts";
import { GraphRepository, type EdgeType, type EntityKind } from "./graph.ts";
import { renderWikiMarkup } from "./render.ts";

interface SeedPage {
  slug: string;
  title: string;
  summary: string;
  categories: string[];
  body: string;
  nodeKey: string;
  entityKind: EntityKind;
  entryPointTier?: number;
  sliceTags?: string[];
  aliases?: string[];
}

const SEED_PAGES: SeedPage[] = [
  // --- Entry-Point Tier 1: Core Abstractions ---
  {
    slug: "Atomic_OS_Servicing",
    title: "Atomic OS Servicing",
    summary: "Vendor-neutral abstraction for transactional OS component staging, side-by-side versioning, rollback, and delta patching.",
    categories: ["Abstractions", "Windows OS"],
    nodeKey: "abs:atomic-os-servicing",
    entityKind: "abstraction",
    entryPointTier: 1,
    sliceTags: ["abstraction"],
    aliases: ["Component Servicing", "OS Update Transaction"],
    body: `## Overview
In Microsoft's documentation, **atomic OS servicing** is split across concrete implementation names — [[WinSxS_and_Component_Store|WinSxS]], [[CBS_and_TiWorker|CBS / TiWorker]], DISM, and LCU packages. Treating the concept separately from its current implementation lets readers track behavior across Windows 10, Windows 11, and future servicing stacks.

## Concrete Implementations
- [[WinSxS_and_Component_Store|WinSxS & Component Store]] — hard-link-deduplicated payload store backing side-by-side binaries.
- [[CBS_and_TiWorker|CBS & TiWorker]] — Component-Based Servicing orchestrator and TrustedInstaller worker process.
- [[UUP_Dump_and_Servicing_Metadata|UUP Dump & Servicing Metadata]] — community visibility into differential servicing manifests.

## Why Separate Abstraction vs. Implementation?
Microsoft regularly rebrands or wraps the same underlying primitive. By indexing **Atomic OS Servicing** as an Entry-Point Tier-1 abstraction, concrete names attach via typed \`implements\` and \`aliases\` edges rather than burying conceptual knowledge inside one product manual.`,
  },
  {
    slug: "Feature_Flag_Management",
    title: "Feature Flag Management",
    summary: "Server-side and local staging gates controlling Windows shell and kernel behavior independently of OS build numbers.",
    categories: ["Abstractions", "Feature Flags"],
    nodeKey: "abs:feature-flag-management",
    entityKind: "abstraction",
    entryPointTier: 1,
    sliceTags: ["abstraction"],
    aliases: ["Velocity", "Controlled Feature Rollout"],
    body: `## Overview
Modern Windows OS builds ship dormant code paths controlled by integer **Feature IDs**. Two machines on identical build numbers can render different Explorer UI, context menus, or scheduler policies depending on Velocity/FeatureManagement state.

## Key Implementations & Sources
- [[ViVe_and_Feature_Management|ViVe & Feature Management]] — registry/API surface behind Velocity feature flags.
- [[thebookisclosed_ViVe|thebookisclosed/ViVe]] — de facto open-source community tooling and feature dictionaries.

> [!WARNING]
> Always record the exact OS build number (e.g., \`win11-26100.2894\`) alongside any flag observation. Server-side CFR rollouts silently flip defaults without changing marketing version strings.`,
  },
  {
    slug: "Identity_and_Auth_Federation",
    title: "Identity and Auth Federation",
    summary: "Abstraction unifying enterprise OAuth/OIDC/SAML tenants, personal consumer accounts, device tokens, and OS pass-through SSO.",
    categories: ["Abstractions", "Cloud & Identity"],
    nodeKey: "abs:identity-federation",
    entityKind: "abstraction",
    entryPointTier: 1,
    sliceTags: ["abstraction", "cloud_interop"],
    aliases: ["SSO", "Microsoft Identity Platform"],
    body: `## Overview
Microsoft spans two historically incompatible identity graphs: **consumer Microsoft Accounts (MSA)** and **work/school Entra ID (formerly Azure AD)** tenants. Many sign-in loops and desktop app conflicts stem from ambiguous token routing between them.

## Mapped Implementations
- [[Entra_ID_vs_Personal_MSA|Entra ID vs Personal MSA]]
- [[Microsoft_Graph_API|Microsoft Graph API]]
- [[Intune_MDM_and_Policy_CSPs|Intune MDM & Policy CSPs]]`,
  },
  {
    slug: "Cross_Device_Continuity",
    title: "Cross-Device Continuity",
    summary: "Abstract layer for clipboard sync, notification mirroring, camera/file bridging, and calls between Windows and Android.",
    categories: ["Abstractions", "Interop"],
    nodeKey: "abs:cross-device-continuity",
    entityKind: "abstraction",
    entryPointTier: 1,
    sliceTags: ["abstraction", "cloud_interop"],
    body: `## Overview
Microsoft's Windows-to-Android continuity spans multiple loosely coupled components: the **Phone Link** desktop client, **Link to Windows** on Android, **Cross Device Experience Host** (a separate Windows Store package), and cloud relay channels.

- [[Phone_Link_and_Android_Interop|Phone Link & Link to Windows (Android)]]`,
  },

  // --- Entry-Point Tier 1: Windows OS & Kernel ---
  {
    slug: "Windows_OS_and_Kernel",
    title: "Windows OS and Kernel",
    summary: "Root implementation anchor for NT kernel internals, servicing, registry schemas, policies, ETW, and shell activation.",
    categories: ["Windows OS"],
    nodeKey: "sub:windows-os",
    entityKind: "subsystem",
    entryPointTier: 1,
    sliceTags: ["implementation"],
    body: `## Overview
This Tier-1 anchor collects concrete Windows OS subsystems. Use the **Abstraction Slice** to browse by conceptual purpose instead, or click any neighbor in the **Ego-Graph** rail to pivot your vantage point.

## Core Subsystems
- [[WinSxS_and_Component_Store|WinSxS & Component Store]]
- [[CBS_and_TiWorker|CBS & TiWorker]]
- [[NTAPI_and_Undocumented_Kernel|NTAPI & Undocumented Kernel]]
- [[Registry_Schema_CurrentVersion|Registry Schema: HKLM\\...\\CurrentVersion]]
- [[ViVe_and_Feature_Management|ViVe & Feature Management]]
- [[Group_Policy_and_ADMX_Templates|Group Policy & ADMX Templates]]
- [[Explorer_Shell_and_COM_Hooks|Explorer Shell & COM Hooks]]
- [[ETW_and_Event_Providers|ETW & Event Providers]]`,
  },
  {
    slug: "WinSxS_and_Component_Store",
    title: "WinSxS and Component Store",
    summary: "Side-by-side assembly and OS component store using NTFS hard links to stage updates and preserve rollback states.",
    categories: ["Windows OS", "Servicing"],
    nodeKey: "impl:winsxs",
    entityKind: "implementation",
    sliceTags: ["implementation", "abstraction"],
    aliases: ["Windows Side-by-Side", "%SystemRoot%\\WinSxS"],
    body: `## Overview
\`%SystemRoot%\\WinSxS\` stores versioned component manifests, system binaries, and differential update payloads. File Explorer frequently **over-reports** its disk footprint because NTFS hard links point \`System32\` entries to the same physical clusters inside \`WinSxS\`.

> [!WARNING]
> Never manually delete folders under \`WinSxS\`. Use \`DISM /AnalyzeComponentStore\` and \`/StartComponentCleanup\` to inspect and reclaim superseded payloads safely.

## Reproducible Inspection
\`\`\`powershell
# Accurate breakdown of WinSxS size vs. shared hard-link projections
dism /Online /Cleanup-Image /AnalyzeComponentStore
\`\`\`

## Relationship Comparison
| View Slice | Parent Anchor | Relationship |
| --- | --- | --- |
| Abstraction Slice | [[Atomic_OS_Servicing]] | \`implements\` |
| Implementation Slice | [[Windows_OS_and_Kernel]] | \`contains\` |
| Dependency Lens | [[CBS_and_TiWorker]] | \`depends_on\` (contextual) |

## Cross-Wiki Note
For documentation hubs built alongside live wikis, see [[antora:Main_Page|Antora Supplemental Wiki]] once federated via \`/federation\`.`,
  },
  {
    slug: "CBS_and_TiWorker",
    title: "CBS and TiWorker",
    summary: "Component-Based Servicing engine and Windows Modules Installer worker responsible for staging and committing LCUs.",
    categories: ["Windows OS", "Servicing"],
    nodeKey: "impl:cbs-tiworker",
    entityKind: "implementation",
    sliceTags: ["implementation"],
    aliases: ["TrustedInstaller", "TiWorker.exe", "CbsCore.dll"],
    body: `## Overview
**CBS** (Component-Based Servicing) is executed by \`TiWorker.exe\` under the \`TrustedInstaller\` service account. Logs live at \`%SystemRoot%\\Logs\\CBS\\CBS.log\`.

## Common Diagnostics
\`\`\`powershell
Get-Service TrustedInstaller
Get-Content "$env:SystemRoot\\Logs\\CBS\\CBS.log" -Tail 40
\`\`\``,
  },
  {
    slug: "NTAPI_and_Undocumented_Kernel",
    title: "NTAPI and Undocumented Kernel",
    summary: "Native API entry points in ntdll.dll and ntoskrnl.exe, kernel struct layouts, and version-by-version diffs.",
    categories: ["Windows OS", "Undocumented"],
    nodeKey: "impl:ntapi",
    entityKind: "implementation",
    sliceTags: ["implementation", "sources"],
    aliases: ["ntdll.dll", "ntoskrnl.exe", "Zw*/Nt*"],
    body: `## Overview
While Win32 provides the documented application ABI, the NT kernel exposes its real primitives via **NTAPI** (\`ntdll.dll\` / \`ntoskrnl.exe\`). Struct layouts such as \`_EPROCESS\`, \`_PEB\`, and \`_KTHREAD\` drift across major Windows releases and servicing updates.

## Primary Unofficial Sources
- [[MiroKaku_Musa_Veil|MiroKaku/Musa.Veil]] — clean C/C++ header definitions for undocumented NT exports.
- [[NTInternals_and_Vergilius|NTInternals & Vergilius Project]] — historic NTAPI specs and automated PDB-derived kernel struct diffs.`,
  },
  {
    slug: "Registry_Schema_CurrentVersion",
    title: "Registry Schema: HKLM CurrentVersion",
    summary: "Structured subtree covering Run keys, Uninstall entries, ShellExtensions, Explorer policies, and App Paths.",
    categories: ["Windows OS", "Registry"],
    nodeKey: "reg:hklm-currentversion",
    entityKind: "registry_key",
    sliceTags: ["implementation"],
    aliases: ["HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion"],
    body: `## Overview
Instead of dumping ad-hoc registry hacks into flat blog posts, MSWiki models **every level of the Registry schema** as a deterministic subtree seeded from live Windows installations.

| Subkey | Role | Notes |
| --- | --- | --- |
| \`Run\` / \`RunOnce\` | Startup execution hooks | Dual view under \`WOW6432Node\` for 32-bit processes |
| \`Uninstall\` | MSI / Inno / EXE installer metadata | Aggregated by \`winget list\` and Settings > Apps |
| \`Explorer\\ShellIconOverlayIdentifiers\` | Icon overlay COM registrations | Hard OS limit of 15 active slots |
| \`App Paths\` | ShellExecute executable resolution | Distinct from \`PATH\` env lookup |

\`\`\`powershell
Get-ChildItem "HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion" -Name | Sort-Object
\`\`\``,
  },
  {
    slug: "ViVe_and_Feature_Management",
    title: "ViVe and Feature Management",
    summary: "Runtime feature-flag store (RTL_FEATURE_CONFIGURATION), Velocity IDs, and boot-persistent override semantics.",
    categories: ["Windows OS", "Feature Flags", "Undocumented"],
    nodeKey: "impl:vive-fm",
    entityKind: "implementation",
    sliceTags: ["implementation", "abstraction"],
    aliases: ["FeatureManagement", "RTL_FEATURE_CONFIGURATION"],
    body: `## Overview
Windows stores local feature-flag configurations in \`HKLM\\SYSTEM\\CurrentControlSet\\Control\\FeatureManagement\\Overrides\` and queries them at runtime via \`RtlQueryFeatureConfiguration\` in \`ntdll.dll\`.

## Inspecting Safely
Use [[thebookisclosed_ViVe|ViVeTool]] strictly in non-production VMs when testing undocumented Feature IDs, and always log build numbers and rollback commands in the **Claim Provenance** panel below.`,
  },
  {
    slug: "Group_Policy_and_ADMX_Templates",
    title: "Group Policy and ADMX Templates",
    summary: "Declarative XML policy schemas under %SystemRoot%\\PolicyDefinitions mapping enterprise controls to Registry keys.",
    categories: ["Windows OS", "Policy"],
    nodeKey: "pol:admx",
    entityKind: "policy_admx",
    sliceTags: ["implementation"],
    aliases: ["GPO", "PolicyDefinitions", "ADMX/ADML"],
    body: `## Overview
ADMX XML files are one of the highest-signal **deterministic seed sources** on any Windows machine: they declare official category hierarchies, supported OS minimums, registry paths, and exact value enums.

\`\`\`powershell
Get-ChildItem "$env:SystemRoot\\PolicyDefinitions\\*.admx" | Select-Object -First 15 -ExpandProperty Name
\`\`\``,
  },
  {
    slug: "Explorer_Shell_and_COM_Hooks",
    title: "Explorer Shell and COM Hooks",
    summary: "CLSID handlers, IExplorerCommand sparse packages, thumbnail providers, and Windows 11 modern context menu wiring.",
    categories: ["Windows OS", "Shell"],
    nodeKey: "impl:explorer-shell",
    entityKind: "implementation",
    sliceTags: ["implementation"],
    aliases: ["IExplorerCommand", "ShellExtensions", "CLSID"],
    body: `## Overview
Explorer extensions span legacy in-process \`IContextMenu\` DLLs (behind "Show more options") and modern sparse-package \`IExplorerCommand\` handlers tied to MSIX identity.

- Primary reverse-engineering notes: [[Geoff_Chappell_Research|Geoff Chappell Shell/COM Research]]
- Related abstraction: [[Atomic_OS_Servicing]] (for package identity staging).`,
  },
  {
    slug: "ETW_and_Event_Providers",
    title: "ETW and Event Providers",
    summary: "Event Tracing for Windows provider GUIDs, channels, and manifest-based high-speed telemetry/diagnostics.",
    categories: ["Windows OS", "Diagnostics"],
    nodeKey: "impl:etw",
    entityKind: "implementation",
    sliceTags: ["implementation"],
    body: `## Overview
Windows emits structured diagnostics via **Event Tracing for Windows (ETW)** rather than flat text logs. Provider manifests enumerate exact event IDs and payload schemas.

\`\`\`powershell
logman query providers | Select-Object -First 25
\`\`\``,
  },

  // --- Entry-Point Tier 1: Microsoft Cloud & Identity ---
  {
    slug: "Microsoft_Cloud_and_Identity",
    title: "Microsoft Cloud and Identity",
    summary: "Root anchor for online Microsoft services: Entra ID, Personal MSA, Microsoft Graph, M365, Exchange Online, and Intune.",
    categories: ["Cloud & Identity"],
    nodeKey: "cloud:root",
    entityKind: "cloud_service",
    entryPointTier: 1,
    sliceTags: ["cloud_interop"],
    body: `## Overview
MSWiki is explicitly **ecosystem-wide**, not just NT kernel internals. Microsoft's cloud control planes (Entra ID, Graph, Intune, Exchange Online, M365 admin portals) suffer from overlapping API versions, undocumented portal redirects, and tenant-policy surprises that interact directly with desktop OS clients.`,
  },
  {
    slug: "Entra_ID_vs_Personal_MSA",
    title: "Entra ID vs Personal MSA",
    summary: "Behavioral differences, token issuers, dual-identity collisions, and account-switching pitfalls across Microsoft logins.",
    categories: ["Cloud & Identity"],
    nodeKey: "cloud:entra-msa",
    entityKind: "cloud_service",
    sliceTags: ["cloud_interop", "abstraction"],
    aliases: ["Azure AD", "Work or School Account", "MSA"],
    body: `## Overview
A single email address can simultaneously own a **Personal MSA** and be invited as a guest into an **Entra ID** tenant. Windows Web Account Manager (WAM) caches both brokers under separate token authority strings, causing cryptic \`AADSTS\` or "that Microsoft account doesn't exist" errors.`,
  },
  {
    slug: "Microsoft_Graph_API",
    title: "Microsoft Graph API",
    summary: "Unified REST endpoint fronting Entra ID, M365, Exchange, Teams, and Intune — including v1.0 vs beta drift.",
    categories: ["Cloud & Identity"],
    nodeKey: "cloud:ms-graph",
    entityKind: "cloud_service",
    sliceTags: ["cloud_interop"],
    body: `## Overview
Many official portal actions exist only in \`/beta\` endpoints of Microsoft Graph long before landing in \`/v1.0\`. Tracking exact permission scopes (\`Delegated\` vs \`Application\`) and response paging quirks keeps automation predictable.`,
  },
  {
    slug: "Intune_MDM_and_Policy_CSPs",
    title: "Intune MDM and Policy CSPs",
    summary: "Cloud-delivered OMA-URI Configuration Service Providers and how they override or conflict with legacy ADMX GPOs.",
    categories: ["Cloud & Identity", "Policy"],
    nodeKey: "cloud:intune-csp",
    entityKind: "cloud_service",
    sliceTags: ["cloud_interop", "implementation"],
    body: `## Overview
Intune delivers configuration via **Policy CSPs**, which frequently map onto the same underlying Registry keys as [[Group_Policy_and_ADMX_Templates|ADMX Group Policy]] — creating silent precedence conflicts (\`MDMWinsOverGP\`).`,
  },

  // --- Entry-Point Tier 1: Cross-Platform & Interop ---
  {
    slug: "Cross_Platform_and_Interop",
    title: "Cross-Platform and Interop",
    summary: "Root anchor for Android Phone Link, WSL 2, Hyper-V, WinGet/MSIX, Edge, and WebView2 cross-ecosystem bridges.",
    categories: ["Interop"],
    nodeKey: "interop:root",
    entityKind: "interop_app",
    entryPointTier: 1,
    sliceTags: ["cloud_interop"],
    body: `## Overview
Tracks Microsoft's software running *outside* classic Win32 — including Android companion apps, Linux virtualization layers, modern package managers, and evergreen browser runtimes.`,
  },
  {
    slug: "Phone_Link_and_Android_Interop",
    title: "Phone Link and Android Interop",
    summary: "Windows Phone Link, Android Link to Windows, Cross Device Experience Host, and OEM preinstall privilege splits.",
    categories: ["Interop", "Android"],
    nodeKey: "interop:phone-link",
    entityKind: "interop_app",
    sliceTags: ["cloud_interop", "abstraction"],
    aliases: ["Your Phone", "Link to Windows", "CrossDeviceService"],
    body: `## Overview
Capabilities differ sharply between **OEM-integrated Android devices** (Samsung/Surface/Pixel-specific system flags) and standard Play Store installs of *Link to Windows*. Feature negotiation is split across the Android app, Microsoft Store *Phone Link*, and the separate *Cross Device Experience Host*.`,
  },
  {
    slug: "WSL_2_and_Hyper_V",
    title: "WSL 2 and Hyper-V",
    summary: "Lightweight Utility VM architecture, 9P/Plan9 vs virtiofs interop, mirrored networking mode, and vhdx compaction.",
    categories: ["Interop", "Windows OS"],
    nodeKey: "interop:wsl2",
    entityKind: "interop_app",
    sliceTags: ["cloud_interop", "implementation"],
    body: `## Overview
WSL 2 runs a Microsoft-maintained Linux kernel inside a Hyper-V Utility VM. Mirrored networking mode (\`networkingMode=mirrored\` in \`.wslconfig\`) solves most VPN and localhost forwarding quirks introduced by NAT mode.`,
  },
  {
    slug: "WinGet_MSIX_and_Microsoft_Store",
    title: "WinGet, MSIX, and Microsoft Store",
    summary: "Windows package manager graph, AppX/MSIX deployment identity, sparse packages, and dual-install PATH pitfalls.",
    categories: ["Interop", "Packaging"],
    nodeKey: "interop:winget-msix",
    entityKind: "interop_app",
    sliceTags: ["cloud_interop", "implementation"],
    body: `## Overview
Unlike Arch's unified \`pacman\` + PKGBUILD graph, Windows spreads packages across WinGet (\`winget-pkgs\`), MSIX/AppX, MSI, Inno/NSIS, and Scoop/Chocolatey. Documenting installer provenance prevents duplicate CLI shadowing on \`PATH\`.`,
  },

  // --- Entry-Point Tier 1: Unofficial Source Catalog ---
  {
    slug: "Unofficial_Source_Catalog",
    title: "Unofficial Source Catalog",
    summary: "Catalog of reverse-engineering repositories, struct diffs, community config specs, and offline Q&A dumps seeding MSWiki.",
    categories: ["Sources"],
    nodeKey: "src:root",
    entityKind: "source_repo",
    entryPointTier: 1,
    sliceTags: ["sources"],
    body: `## Overview
Rather than reinventing or discarding scattered community reverse-engineering knowledge, MSWiki catalogs these authoritative sources, cites every claim back to them, and invites maintainers to cross-link or co-author here.

| Source | Focus | Integration |
| --- | --- | --- |
| [[MiroKaku_Musa_Veil\|MiroKaku/Musa.Veil]] | Undocumented NTAPI headers | GitHub tree seed |
| [[thebookisclosed_ViVe\|thebookisclosed/ViVe]] | Feature IDs & CFR tooling | GitHub dictionary seed |
| [[nohuto_win_config\|nohuto/win-config]] | Undocumented configs & policies | Sitemap / Markdown seed |
| [[NTInternals_and_Vergilius\|NTInternals & Vergilius]] | NTAPI docs & kernel struct diffs | Index crawl seed |
| [[Geoff_Chappell_Research\|Geoff Chappell]] | Shell, COM & kernel research | Index citation catalog |
| [[UUP_Dump_and_Servicing_Metadata\|UUP Dump]] | Servicing stack & LCU metadata | Metadata reference |`,
  },
  {
    slug: "MiroKaku_Musa_Veil",
    title: "MiroKaku/Musa.Veil",
    summary: "Community collection of undocumented definitions extracted from ntoskrnl.exe, ntdll.dll, and kernelbase.dll.",
    categories: ["Sources", "Undocumented"],
    nodeKey: "src:musa-veil",
    entityKind: "source_repo",
    sliceTags: ["sources"],
    body: `## Overview
Repository: [MiroKaku/Musa.Veil](https://github.com/MiroKaku/Musa.Veil) — high-signal C/C++ declarations for undocumented Windows NT internals.`,
  },
  {
    slug: "thebookisclosed_ViVe",
    title: "thebookisclosed/ViVe",
    summary: "Open-source C# library and ViVeTool CLI for inspecting and toggling Windows A/B feature flags.",
    categories: ["Sources", "Feature Flags"],
    nodeKey: "src:vive",
    entityKind: "source_repo",
    sliceTags: ["sources"],
    body: `## Overview
Repository: [thebookisclosed/ViVe](https://github.com/thebookisclosed/ViVe) — community standard for Velocity / FeatureManagement discovery.`,
  },
  {
    slug: "nohuto_win_config",
    title: "nohuto/win-config",
    summary: "Community-maintained documentation covering undocumented Windows configuration paths, registry keys, and tuning internals.",
    categories: ["Sources", "Undocumented"],
    nodeKey: "src:win-config",
    entityKind: "source_repo",
    sliceTags: ["sources"],
    body: `## Overview
Repository: [nohuto/win-config](https://github.com/nohuto/win-config) (docs at [noverse.dev/docs/win-config](https://noverse.dev/docs/win-config)).`,
  },
  {
    slug: "NTInternals_and_Vergilius",
    title: "NTInternals and Vergilius Project",
    summary: "Historic NTAPI function reference and automated PDB-generated kernel struct diffs across Windows versions.",
    categories: ["Sources", "Undocumented"],
    nodeKey: "src:ntinternals-vergilius",
    entityKind: "source_repo",
    sliceTags: ["sources"],
    body: `## Overview
- **Vergilius Project** — compare exact field offsets of kernel structs (\`_EPROCESS\`, \`_PEB\`, etc.) across OS builds.
- **NTInternals** — foundational reverse-engineered NTAPI signature reference.`,
  },
  {
    slug: "Geoff_Chappell_Research",
    title: "Geoff Chappell Shell/COM Research",
    summary: "Deep reverse-engineering documentation covering Windows Shell, COM activation, kernel loader, and Explorer internals.",
    categories: ["Sources", "Undocumented"],
    nodeKey: "src:geoff-chappell",
    entityKind: "source_repo",
    sliceTags: ["sources"],
    body: `## Overview
Decades of methodical binary-level documentation on undocumented Windows internals, COM hooks, and loader behavior.`,
  },
  {
    slug: "UUP_Dump_and_Servicing_Metadata",
    title: "UUP Dump and Servicing Metadata",
    summary: "Community tooling tracking Unified Update Platform manifests, cumulative updates, and build lineage.",
    categories: ["Sources", "Servicing"],
    nodeKey: "src:uup-dump",
    entityKind: "source_repo",
    sliceTags: ["sources"],
    body: `## Overview
Tracks build-by-build servicing manifests and feature-enablement packages so claims in MSWiki can be anchored to exact build revisions.`,
  },
];

const SEED_EDGES: Array<{
  from: string;
  to: string;
  type: EdgeType;
  rootEligible?: boolean;
  label?: string;
  weight?: number;
}> = [
  // Abstraction slice
  { from: "abs:atomic-os-servicing", to: "impl:winsxs", type: "implements", label: "component store" },
  { from: "abs:atomic-os-servicing", to: "impl:cbs-tiworker", type: "implements", label: "servicing engine" },
  { from: "abs:feature-flag-management", to: "impl:vive-fm", type: "implements", label: "Velocity store" },
  { from: "abs:identity-federation", to: "cloud:entra-msa", type: "aliases", label: "dual-account model" },
  { from: "abs:identity-federation", to: "cloud:ms-graph", type: "implements", label: "unified API" },
  { from: "abs:cross-device-continuity", to: "interop:phone-link", type: "implements", label: "Android bridge" },

  // Implementation slice
  { from: "sub:windows-os", to: "impl:winsxs", type: "contains" },
  { from: "sub:windows-os", to: "impl:cbs-tiworker", type: "contains" },
  { from: "sub:windows-os", to: "impl:ntapi", type: "contains" },
  { from: "sub:windows-os", to: "reg:hklm-currentversion", type: "contains" },
  { from: "sub:windows-os", to: "impl:vive-fm", type: "configured_by" },
  { from: "sub:windows-os", to: "pol:admx", type: "configured_by" },
  { from: "sub:windows-os", to: "impl:explorer-shell", type: "contains" },
  { from: "sub:windows-os", to: "impl:etw", type: "contains" },
  { from: "pol:admx", to: "reg:hklm-currentversion", type: "configured_by", label: "writes policy values" },

  // Cloud & Interop slice
  { from: "cloud:root", to: "cloud:entra-msa", type: "contains" },
  { from: "cloud:root", to: "cloud:ms-graph", type: "contains" },
  { from: "cloud:root", to: "cloud:intune-csp", type: "contains" },
  { from: "interop:root", to: "interop:phone-link", type: "contains" },
  { from: "interop:root", to: "interop:wsl2", type: "contains" },
  { from: "interop:root", to: "interop:winget-msix", type: "contains" },

  // Contextual edges (rootEligible: false — hidden from global trees, shown in Ego-Graph & Dependency Lens!)
  { from: "impl:winsxs", to: "impl:cbs-tiworker", type: "depends_on", rootEligible: false, label: "serviced by" },
  { from: "impl:vive-fm", to: "impl:ntapi", type: "depends_on", rootEligible: false, label: "RtlQueryFeatureConfiguration" },
  { from: "cloud:intune-csp", to: "pol:admx", type: "conflicts_with", rootEligible: false, label: "MDMWinsOverGP precedence" },
  { from: "impl:explorer-shell", to: "interop:winget-msix", type: "depends_on", rootEligible: false, label: "sparse package identity" },
  { from: "impl:explorer-shell", to: "reg:hklm-currentversion", type: "configured_by", rootEligible: false, label: "ShellIconOverlayIdentifiers" },
  { from: "interop:phone-link", to: "cloud:entra-msa", type: "depends_on", rootEligible: false, label: "MSA relay token" },
  { from: "interop:wsl2", to: "impl:etw", type: "observed_in", rootEligible: false, label: "Hyper-V / WSL trace" },

  // Unofficial source catalog slice
  { from: "src:root", to: "src:musa-veil", type: "documents" },
  { from: "src:root", to: "src:vive", type: "documents" },
  { from: "src:root", to: "src:win-config", type: "documents" },
  { from: "src:root", to: "src:ntinternals-vergilius", type: "documents" },
  { from: "src:root", to: "src:geoff-chappell", type: "documents" },
  { from: "src:root", to: "src:uup-dump", type: "documents" },
  { from: "src:musa-veil", to: "impl:ntapi", type: "documents", label: "header defs" },
  { from: "src:ntinternals-vergilius", to: "impl:ntapi", type: "documents", label: "struct diffs" },
  { from: "src:vive", to: "impl:vive-fm", type: "documents", label: "feature IDs" },
  { from: "src:win-config", to: "reg:hklm-currentversion", type: "documents", label: "undocumented keys" },
  { from: "src:geoff-chappell", to: "impl:explorer-shell", type: "documents", label: "COM internals" },
  { from: "src:uup-dump", to: "impl:cbs-tiworker", type: "observed_in", label: "servicing manifests" },
];

export function seedMsWikiDatabase(db: DatabaseSync): { pagesSeeded: number; nodesSeeded: number } {
  const existingCount = (db.prepare("SELECT COUNT(*) AS c FROM pages").get() as { c: number }).c;
  if (existingCount > 0) return { pagesSeeded: 0, nodesSeeded: 0 };

  const graphRepo = new GraphRepository(db);
  const knownSlugs = new Set(SEED_PAGES.map((p) => p.slug));
  const nodeKeyToPageId = new Map<string, number>();

  for (const p of SEED_PAGES) {
    const rendered = renderWikiMarkup(p.body, { knownSlugs });
    const info = db
      .prepare(
        `INSERT INTO pages (slug, title, full_title, content_model, rendered_html, rendered_toc_json, plain_text, categories_json, summary)
         VALUES (?, ?, ?, 'markdown', ?, ?, ?, ?, ?)`
      )
      .run(
        p.slug,
        p.title,
        p.title,
        rendered.html,
        JSON.stringify(rendered.toc),
        rendered.plainText,
        JSON.stringify(p.categories),
        p.summary
      );
    const pageId = Number(info.lastInsertRowid);
    const revInfo = db
      .prepare(
        `INSERT INTO revisions (page_id, content_model, raw_content, summary, author_name, source_kind, size_bytes, size_delta)
         VALUES (?, 'markdown', ?, 'Initial starter compendium entry', 'MSWiki Seed', 'seed', ?, ?)`
      )
      .run(pageId, p.body, Buffer.byteLength(p.body), Buffer.byteLength(p.body));
    db.prepare("UPDATE pages SET latest_rev_id = ? WHERE id = ?").run(Number(revInfo.lastInsertRowid), pageId);

    for (const cat of p.categories) {
      db.prepare("INSERT OR IGNORE INTO categorylinks (page_id, category_name) VALUES (?, ?)").run(pageId, cat);
    }
    for (const linkSlug of rendered.internalLinks) {
      db.prepare("INSERT OR IGNORE INTO pagelinks (from_page_id, target_slug) VALUES (?, ?)").run(pageId, linkSlug);
    }
    db.prepare("INSERT INTO pages_fts (slug, title, categories, body) VALUES (?, ?, ?, ?)").run(
      p.slug,
      p.title,
      p.categories.join(" "),
      `${p.summary} ${rendered.plainText}`
    );

    const node = graphRepo.upsertNode({
      nodeKey: p.nodeKey,
      pageId,
      entityKind: p.entityKind,
      displayName: p.title,
      summary: p.summary,
      entryPointTier: p.entryPointTier ?? 0,
      sliceTags: p.sliceTags ?? [],
      metadata: p.aliases ? { aliases: p.aliases } : {},
    });
    db.prepare(
      "INSERT OR IGNORE INTO page_identities (page_id, page_uuid, previous_slugs_json, updated_at) VALUES (?, ?, '[]', ?)"
    ).run(pageId, deterministicUuid(`mswiki:${p.slug}`), new Date().toISOString());
    nodeKeyToPageId.set(p.nodeKey, pageId);
  }

  // Initial core-model ledger entry so Atom/RSS feeds are populated from first boot
  const eventCount = (db.prepare("SELECT COUNT(*) AS c FROM entity_change_events").get() as { c: number }).c;
  if (eventCount === 0) {
    db.prepare(
      `INSERT INTO entity_change_events (event_uuid, event_type, title, summary, model_version, payload_json, created_at)
       VALUES (?, 'core_model.changed', 'MSWiki core model 1.0.0 initialized', 'Initial Microsoft ecosystem graph taxonomy, Tier-1 anchors, and UUID map published.', '1.0.0', '{"version":"1.0.0"}', ?)`
    ).run(deterministicUuid("mswiki:event:core-model:1.0.0"), new Date().toISOString());
  }

  for (const e of SEED_EDGES) {
    graphRepo.addEdge({
      fromNodeKey: e.from,
      toNodeKey: e.to,
      edgeType: e.type,
      rootEligible: e.rootEligible,
      label: e.label,
      weight: e.weight ?? 0,
    });
  }

  // Seed verified contributor badges (bootstrapped reputation model)
  const badges = [
    ["ms-servicing-eng", "official_vendor", "Official MS Employee", "Microsoft", 1200],
    ["thebookisclosed", "recognized_expert", "Recognized Reverse Engineer", "ViVe Project", 980],
    ["MiroKaku", "recognized_expert", "Recognized Reverse Engineer", "Musa.Veil", 920],
    ["amdphreak", "maintainer", "MSWiki Maintainer", "DevCentr", 860],
  ];
  for (const [author, kind, label, org, score] of badges) {
    db.prepare(
      `INSERT OR IGNORE INTO user_badges (author_name, badge_kind, badge_label, organization, reputation_score, verified_by, verified_at)
       VALUES (?, ?, ?, ?, ?, 'system-bootstrap', ?)`
    ).run(author, kind, label, org, score, new Date().toISOString());
  }

  // Seed build-scoped claim provenance rows
  const claims = [
    {
      nodeKey: "impl:winsxs",
      summary: "DISM /AnalyzeComponentStore returns reclaimable superseded packages distinct from NTFS hard-link projections.",
      scopeKey: "win11-26100.2894",
      scopeLabel: "Windows 11 24H2 (26100.2894)",
      status: "verified",
      snippet: "dism /Online /Cleanup-Image /AnalyzeComponentStore",
      author: "ms-servicing-eng",
      tier: "official_vendor",
    },
    {
      nodeKey: "impl:vive-fm",
      summary: "Feature overrides under FeatureManagement\\Overrides take effect on next reboot unless flagged dynamic.",
      scopeKey: "win11-26100.2894",
      scopeLabel: "Windows 11 24H2 (26100.2894)",
      status: "undocumented",
      snippet: "reg query HKLM\\SYSTEM\\CurrentControlSet\\Control\\FeatureManagement\\Overrides",
      author: "thebookisclosed",
      tier: "recognized_expert",
    },
    {
      nodeKey: "cloud:intune-csp",
      summary: "When MDMWinsOverGP is enabled via Policy CSP, matching ADMX Registry keys stop winning refresh cycles.",
      scopeKey: "m365-2026-12",
      scopeLabel: "Intune / M365 (2026-12)",
      status: "verified",
      snippet: "Get-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\PolicyManager\\current\\device\\ControlPolicyConflict'",
      author: "amdphreak",
      tier: "maintainer",
    },
    {
      nodeKey: "interop:phone-link",
      summary: "Android clipboard sync requires both Link to Windows AND Cross Device Experience Host updates.",
      scopeKey: "android-ltw-1.2611",
      scopeLabel: "Link to Windows 1.2611 (Android)",
      status: "observed",
      snippet: "Get-AppxPackage MicrosoftWindows.CrossDevice | Select-Object Name, Version",
      author: "amdphreak",
      tier: "maintainer",
    },
  ];
  for (const c of claims) {
    const node = graphRepo.getNodeByKey(c.nodeKey);
    if (!node) continue;
    graphRepo.addClaim({
      pageId: nodeKeyToPageId.get(c.nodeKey) ?? null,
      nodeId: node.id,
      claimSummary: c.summary,
      scopeKey: c.scopeKey,
      scopeLabel: c.scopeLabel,
      verificationStatus: c.status,
      reproducibleSnippet: c.snippet,
      authorName: c.author,
      authorTier: c.tier,
      observedAt: "2026-12-27",
    });
  }

  return { pagesSeeded: SEED_PAGES.length, nodesSeeded: SEED_PAGES.length };
}
