import { createUniqueId } from "solid-js";
import type { JSX } from "@solidjs/web";

function IconBase(props: { class?: string; children: JSX.Element; viewBox?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={props.viewBox ?? "0 0 24 24"}
      fill="none"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
      class={props.class ?? "h-4 w-4 shrink-0"}
      aria-hidden="true"
    >
      {props.children}
    </svg>
  );
}

/** Custom geometric unofficial MSWiki mark (connected 4-node knowledge graph, distinct from the 4-pane window mark). */
export function MsWikiMark(props: { class?: string; gradId?: string }) {
  const gradId = () => props.gradId ?? "mswiki-bg";
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 32 32"
      class={props.class ?? "h-7 w-7 shrink-0"}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId()} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#004578" />
          <stop offset="100%" stop-color="#002b4e" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="8" fill={`url(#${gradId()})`} />
      <rect x="0.5" y="0.5" width="31" height="31" rx="7.5" fill="none" stroke="#ffffff" stroke-opacity="0.16" stroke-width="1" />
      <line x1="24.6" y1="10.4" x2="18.0" y2="24.6" stroke="#DCE8F5" stroke-opacity="0.65" stroke-width="1.75" stroke-linecap="round" />
      <g stroke="#DCE8F5" stroke-opacity="0.94" stroke-width="2" stroke-linecap="round" fill="none">
        <line x1="14.0" y1="15.4" x2="7.4" y2="7.4" />
        <line x1="14.0" y1="15.4" x2="24.6" y2="10.4" />
        <line x1="14.0" y1="15.4" x2="18.0" y2="24.6" />
      </g>
      <circle cx="7.4" cy="7.4" r="3" fill="#F25022" />
      <circle cx="24.6" cy="10.4" r="3" fill="#7FBA00" />
      <circle cx="18.0" cy="24.6" r="3" fill="#FFB900" />
      <circle cx="14.0" cy="15.4" r="3.5" fill="#4CC2FF" />
    </svg>
  );
}

export const SearchIcon = (p: { class?: string }) => (
  <IconBase class={p.class}>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </IconBase>
);

export const GraphIcon = (p: { class?: string }) => (
  <IconBase class={p.class}>
    <circle cx="6" cy="12" r="2.5" />
    <circle cx="18" cy="6" r="2.5" />
    <circle cx="18" cy="18" r="2.5" />
    <path d="m8.3 10.9 7.4-3.8" />
    <path d="m8.3 13.1 7.4 3.8" />
  </IconBase>
);

export const LayersIcon = (p: { class?: string }) => (
  <IconBase class={p.class}>
    <path d="m12 3 9 5-9 5-9-5 9-5Z" />
    <path d="m3 12 9 5 9-5" />
    <path d="m3 16 9 5 9-5" />
  </IconBase>
);

export const ShieldCheckIcon = (p: { class?: string }) => (
  <IconBase class={p.class}>
    <path d="M12 3 5 6v6c0 4.5 3 8 7 9 4-1 7-4.5 7-9V6l-7-3Z" />
    <path d="m9 12 2 2 4-4" />
  </IconBase>
);

export const LinkIcon = (p: { class?: string }) => (
  <IconBase class={p.class}>
    <path d="M10 13a5 5 0 0 0 7.07 0l2.83-2.83a5 5 0 0 0-7.07-7.07L11 4" />
    <path d="M14 11a5 5 0 0 0-7.07 0L4.1 13.83a5 5 0 0 0 7.07 7.07L13 20" />
  </IconBase>
);

export const GlobeIcon = (p: { class?: string }) => (
  <IconBase class={p.class}>
    <circle cx="12" cy="12" r="9" />
    <path d="M3 12h18" />
    <path d="M12 3a14 14 0 0 1 0 18 14 14 0 0 1 0-18Z" />
  </IconBase>
);

export const SunIcon = (p: { class?: string }) => (
  <IconBase class={p.class}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2m-7.07-17.07 1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2m-17.07 7.07 1.41-1.41m11.32-11.32 1.41-1.41" />
  </IconBase>
);

export const MoonIcon = (p: { class?: string }) => (
  <IconBase class={p.class}>
    <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />
  </IconBase>
);

export const BellIcon = (p: { class?: string }) => (
  <IconBase class={p.class}>
    <path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8Z" />
    <path d="M10.3 20a2 2 0 0 0 3.4 0" />
  </IconBase>
);

export const FocusIcon = (p: { class?: string }) => (
  <IconBase class={p.class}>
    <circle cx="12" cy="12" r="3" />
    <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
    <circle cx="12" cy="12" r="7" stroke-dasharray="3 3" />
  </IconBase>
);

export const ArrowRightIcon = (p: { class?: string }) => (
  <IconBase class={p.class}>
    <path d="M5 12h14" />
    <path d="m13 6 6 6-6 6" />
  </IconBase>
);

export const CloseIcon = (p: { class?: string }) => (
  <IconBase class={p.class}>
    <path d="M18 6 6 18M6 6l12 12" />
  </IconBase>
);

export const MenuIcon = (p: { class?: string }) => (
  <IconBase class={p.class}>
    <path d="M4 7h16" />
    <path d="M4 12h16" />
    <path d="M4 17h16" />
  </IconBase>
);

export const EditIcon = (p: { class?: string }) => (
  <IconBase class={p.class}>
    <path d="M12 20h9" />
    <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
  </IconBase>
);

export const TerminalIcon = (p: { class?: string }) => (
  <IconBase class={p.class}>
    <path d="m4 17 6-6-6-6" />
    <path d="M12 19h8" />
  </IconBase>
);

export const FeaturedStarIcon = (p: { class?: string }) => (
  <IconBase class={p.class}>
    <path d="M12 3l2.2 5.3L19.5 10.5l-5.3 2.2L12 18l-2.2-5.3L4.5 10.5l5.3-2.2L12 3Z" />
    <path d="M18.5 3.5v3M17 5h3" />
  </IconBase>
);

/** Outbound subscription ("I subscribe to"): flat left edge, pointed right arrow edge (blue). */
export const SubOutboundArrowBlock = (p: { class?: string }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 36 18"
    class={p.class ?? "h-4 w-8 shrink-0 text-[#0078D4] dark:text-[#4CC2FF]"}
    aria-hidden="true"
  >
    <path d="M2 2.5 H24.5 L34 9 L24.5 15.5 H2 Z" fill="currentColor" />
    <path d="M7 9 H22.5 M18.5 5.5 L22.5 9 L18.5 12.5" stroke="#ffffff" stroke-opacity="0.72" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" fill="none" />
  </svg>
);

/** Inbound subscriber ("Subscribes to me"): pointed left arrow edge, flat right edge (emerald green). */
export const SubInboundArrowBlock = (p: { class?: string }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 36 18"
    class={p.class ?? "h-4 w-8 shrink-0 text-[#107C10] dark:text-[#54B054]"}
    aria-hidden="true"
  >
    <path d="M34 2.5 H11.5 L2 9 L11.5 15.5 H34 Z" fill="currentColor" />
    <path d="M29 9 H13.5 M17.5 5.5 L13.5 9 L17.5 12.5" stroke="#ffffff" stroke-opacity="0.72" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" fill="none" />
  </svg>
);

/** Mutual Friend Wiki (both wikis subscribe to each other): double-headed green -> blue arrow block. */
export const SubMutualArrowBlock = (p: { class?: string }) => {
  const gradId = createUniqueId();
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 36 18"
      class={p.class ?? "h-4 w-8 shrink-0"}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#107C10" />
          <stop offset="100%" stop-color="#0078D4" />
        </linearGradient>
      </defs>
      <path d="M10.5 2.5 H25.5 L34 9 L25.5 15.5 H10.5 L2 9 Z" fill={`url(#${gradId})`} />
      <path d="M13 6 L9.5 9 L13 12 M23 6 L26.5 9 L23 12 M10 9 H26" stroke="#ffffff" stroke-opacity="0.76" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" fill="none" />
    </svg>
  );
};
