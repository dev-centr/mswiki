import type { JSX } from "@solidjs/web";
import { omit } from "solid-js";
import { cn } from "~/lib/utils";

export function Card(props: JSX.HTMLAttributes<HTMLDivElement> & { class?: string }) {
  const rest = omit(props, "class");
  return <div class={cn("mswiki-surface-panel", props.class)} {...rest} />;
}

export function CardHeader(props: JSX.HTMLAttributes<HTMLDivElement> & { class?: string }) {
  const rest = omit(props, "class");
  return <div class={cn("flex flex-col gap-1 p-5 pb-3", props.class)} {...rest} />;
}

export function CardTitle(props: JSX.HTMLAttributes<HTMLHeadingElement> & { class?: string }) {
  const rest = omit(props, "class");
  return <h3 class={cn("text-base font-semibold tracking-tight text-[var(--ink-primary)]", props.class)} {...rest} />;
}

export function CardDescription(props: JSX.HTMLAttributes<HTMLParagraphElement> & { class?: string }) {
  const rest = omit(props, "class");
  return <p class={cn("text-sm text-[var(--ink-secondary)]", props.class)} {...rest} />;
}

export function CardContent(props: JSX.HTMLAttributes<HTMLDivElement> & { class?: string }) {
  const rest = omit(props, "class");
  return <div class={cn("p-5 pt-0", props.class)} {...rest} />;
}

export function Skeleton(props: JSX.HTMLAttributes<HTMLDivElement> & { class?: string }) {
  const rest = omit(props, "class");
  return (
    <div
      aria-hidden="true"
      class={cn("animate-pulse rounded-[var(--radius-control)] bg-[var(--surface-subtle)] motion-reduce:animate-none", props.class)}
      {...rest}
    />
  );
}

export interface QuadBeamCardProps {
  class?: string;
  innerClass?: string;
  durationSec?: number;
  children?: JSX.Element;
}

/**
 * Thin (~1.5px) animated 4-color ecosystem border beam card.
 * Keeps padding strictly locked to the outer frame so `innerClass` handles inner spacing.
 */
export function QuadBeamCard(props: QuadBeamCardProps) {
  return (
    <div
      class={cn(
        "relative overflow-hidden rounded-[var(--radius-panel)] p-[1.5px] bg-[var(--border-subtle)] shadow-[var(--shadow-card)]",
        props.class
      )}
    >
      <div
        aria-hidden="true"
        class="mswiki-quad-beam-rotator pointer-events-none absolute top-1/2 left-1/2 aspect-square w-[190%] opacity-90"
        style={{ "--mswiki-beam-duration": `${props.durationSec ?? 9}s` }}
      />
      <div
        class={cn(
          "relative z-10 h-full w-full rounded-[calc(var(--radius-panel)-1.5px)] bg-[var(--surface-elevated)] p-6",
          props.innerClass
        )}
      >
        {props.children}
      </div>
    </div>
  );
}
