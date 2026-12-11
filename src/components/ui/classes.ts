/**
 * Shared class constants for the design system. Server components import
 * these directly (no client boundary); client primitives build on them.
 * Every interactive primitive: >=44px tap target, hover/active states,
 * focus-visible ring, disabled state, motion tokens.
 */
const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
const motion = "transition-[background-color,color,border-color,transform,opacity] duration-(--motion-fast) ease-out active:scale-[0.98] motion-reduce:transform-none";

export type ButtonVariant = "primary" | "ghost" | "outline" | "danger" | "accent";

export function buttonClasses(variant: ButtonVariant = "primary", extra = ""): string {
  const base = `inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold disabled:cursor-not-allowed disabled:bg-disabled disabled:text-disabled-foreground disabled:opacity-70 ${focus} ${motion}`;
  const variants: Record<ButtonVariant, string> = {
    primary: "bg-brand text-brand-foreground shadow-sm hover:bg-brand-hover active:bg-brand-active",
    accent: "bg-accent text-accent-foreground shadow-sm hover:bg-accent-hover active:bg-accent-active",
    danger: "bg-danger text-danger-foreground shadow-sm hover:bg-danger-hover",
    ghost: "text-foreground hover:bg-surface active:bg-surface-hover disabled:bg-transparent",
    outline: "border border-border-strong bg-background text-foreground hover:bg-surface active:bg-surface-hover",
  };
  return `${base} ${variants[variant]} ${extra}`.trim();
}
/** Admin/compact shape (rounded-md) of the same variants. */
export function adminButtonClasses(variant: ButtonVariant = "primary", extra = ""): string {
  return buttonClasses(variant, extra).replace("rounded-full", "rounded-md").replace("px-5", "px-4");
}
export const btnCls = adminButtonClasses("primary");
export const btnGhost = adminButtonClasses("outline");
export const btnDanger = adminButtonClasses("danger");

/** 16px text (no iOS zoom), visibly bordered, focus ring, invalid state. */
export const inputCls =
  "min-h-11 w-full rounded-md border border-border-strong bg-background px-3 py-2.5 text-base text-foreground placeholder:text-muted-foreground shadow-sm transition-[border-color,box-shadow] duration-(--motion-fast) hover:border-ring focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/40 disabled:bg-disabled disabled:text-disabled-foreground aria-[invalid=true]:border-danger aria-[invalid=true]:ring-danger/30";
export const labelCls = "mb-1.5 block text-sm font-medium text-foreground";
export const cardCls = "rounded-xl border border-border bg-surface-raised p-4 shadow-sm sm:p-5";
export const iconButtonCls =
  `grid min-h-11 min-w-11 place-items-center rounded-full text-foreground hover:bg-surface active:bg-surface-hover ${focus} ${motion}`;
