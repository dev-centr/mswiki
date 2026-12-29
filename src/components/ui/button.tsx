import * as ButtonPrimitive from "@kobalte/core/button";
import type { JSX } from "@solidjs/web";
import { cva, type VariantProps } from "class-variance-authority";
import { omit } from "solid-js";
import { cn } from "~/lib/utils";

export const buttonVariants = cva(
  "inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[var(--radius-control)] text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--ring))] disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        default: "bg-[var(--accent-primary-fill)] text-[var(--accent-on-primary)] hover:bg-[var(--accent-primary-fill-hover)] shadow-soft-sm",
        secondary: "bg-[var(--surface-muted)] text-[var(--ink-primary)] border border-[var(--border-subtle)] hover:bg-[var(--surface-subtle)]",
        outline: "border border-[var(--border-strong)] bg-transparent text-[var(--ink-primary)] hover:bg-[var(--surface-muted)]",
        ghost: "bg-transparent text-[var(--ink-secondary)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink-primary)]",
        verified: "bg-[var(--accent-verified-soft)] text-[var(--accent-verified)] border border-[var(--accent-verified)]/30 hover:opacity-90",
        destructive: "bg-[var(--accent-danger)] text-white hover:opacity-90",
      },
      size: {
        sm: "h-8 px-2.5 text-xs",
        md: "h-9 px-3.5 text-sm",
        lg: "h-10 px-5 text-sm",
        icon: "h-9 w-9 p-0",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "md",
    },
  }
);

export interface ButtonProps
  extends Omit<JSX.ButtonHTMLAttributes<HTMLButtonElement>, "disabled" | "tabindex">,
    VariantProps<typeof buttonVariants> {
  disabled?: boolean;
  tabindex?: number | string;
  class?: string;
}

export function Button(props: ButtonProps) {
  const rest = omit(props, "class", "variant", "size", "type", "disabled");
  return (
    <ButtonPrimitive.Root
      type={typeof props.type === "string" ? props.type : "button"}
      disabled={Boolean(props.disabled)}
      class={cn(buttonVariants({ variant: props.variant, size: props.size }), props.class)}
      {...rest}
    />
  );
}
