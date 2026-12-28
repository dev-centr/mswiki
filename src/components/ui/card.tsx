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
