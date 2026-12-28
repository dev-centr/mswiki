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

/** Custom geometric unofficial MSWiki mark (layered knowledge-graph nodes, NOT a 4-pane logo). */
export function MsWikiMark(props: { class?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 32 32"
      class={props.class ?? "h-7 w-7 shrink-0"}
      aria-hidden="true"
    >
      <rect width="32" height="32" rx="8" fill="var(--accent-primary)" />
      <path d="M9 21 L16 10 L23 21" stroke="var(--accent-on-primary)" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M9 21 L23 21" stroke="var(--accent-on-primary)" stroke-width="1.6" stroke-opacity="0.55" fill="none" />
      <circle cx="16" cy="10" r="3" fill="var(--accent-verified)" stroke="var(--accent-on-primary)" stroke-width="1.5" />
      <circle cx="9" cy="21" r="2.75" fill="var(--accent-on-primary)" />
      <circle cx="23" cy="21" r="2.75" fill="var(--accent-on-primary)" />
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
