import type { JSX } from "@solidjs/web";
import { omit } from "solid-js";
import { cn } from "~/lib/utils";

export function Input(props: JSX.InputHTMLAttributes<HTMLInputElement> & { class?: string }) {
  const rest = omit(props, "class");
  return (
    <input
      class={cn(
        "flex h-9 w-full rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--surface-elevated)] px-3 py-1.5 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] transition-colors focus-visible:border-[var(--accent-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]/25 disabled:cursor-not-allowed disabled:opacity-50",
        props.class
      )}
      {...rest}
    />
  );
}

export function Textarea(props: JSX.TextareaHTMLAttributes<HTMLTextAreaElement> & { class?: string }) {
  const rest = omit(props, "class");
  return (
    <textarea
      class={cn(
        "flex min-h-[7rem] w-full rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--surface-elevated)] px-3 py-2 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] transition-colors focus-visible:border-[var(--accent-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]/25 disabled:cursor-not-allowed disabled:opacity-50",
        props.class
      )}
      {...rest}
    />
  );
}

export function Select(props: JSX.SelectHTMLAttributes<HTMLSelectElement> & { class?: string }) {
  const rest = omit(props, "class");
  return (
    <select
      class={cn(
        "flex h-9 w-full rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--surface-elevated)] px-2.5 py-1.5 text-sm text-[var(--ink-primary)] focus-visible:border-[var(--accent-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]/25 disabled:opacity-50",
        props.class
      )}
      {...rest}
    />
  );
}
