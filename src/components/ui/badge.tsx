import type { JSX } from "@solidjs/web";
import { cva, type VariantProps } from "class-variance-authority";
import { omit } from "solid-js";
import { cn } from "~/lib/utils";

export const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-[var(--radius-pill)] px-2.5 py-0.5 text-[0.72rem] font-medium leading-5 whitespace-nowrap border",
  {
    variants: {
      variant: {
        default: "bg-[var(--accent-primary-soft)] text-[var(--accent-primary)] border-[var(--accent-primary)]/25",
        verified: "bg-[var(--accent-verified-soft)] text-[var(--accent-verified)] border-[var(--accent-verified)]/30",
        expert: "bg-[var(--accent-primary-soft)] text-[var(--accent-primary)] border-[var(--accent-primary)]/35",
        undocumented: "bg-[var(--accent-advisory-soft)] text-[var(--accent-advisory)] border-[var(--accent-advisory)]/30",
        danger: "bg-[var(--accent-danger-soft)] text-[var(--accent-danger)] border-[var(--accent-danger)]/30",
        outline: "bg-[var(--surface-muted)] text-[var(--ink-secondary)] border-[var(--border-subtle)]",
      },
    },
    defaultVariants: {
      variant: "outline",
    },
  }
);

export interface BadgeProps extends JSX.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {
  class?: string;
}

export function Badge(props: BadgeProps) {
  const rest = omit(props, "class", "variant");
  return <span class={cn(badgeVariants({ variant: props.variant }), props.class)} {...rest} />;
}
