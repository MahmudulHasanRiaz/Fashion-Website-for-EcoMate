/**
 * Shared class constants for the design system. Server components import
 * these directly (no client boundary); client primitives build on them.
 * Compact premium scale (Boss 2026-12-11): 40px controls on mobile,
 * 44px from md up — slim visual height, still comfortable tap targets.
 * min-h (not h) so long/dynamic labels grow instead of clipping.
 * Hover/active states, focus-visible ring, disabled, motion tokens.
 */
const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
const motion = "transition-[background-color,color,border-color,transform,opacity] duration-(--motion-fast) ease-out active:scale-[0.98] motion-reduce:transform-none";

export type ButtonVariant = "primary" | "ghost" | "outline" | "danger" | "accent";

export function buttonClasses(variant: ButtonVariant = "primary", extra = ""): string {
  const base = `inline-flex min-h-10 items-center justify-center gap-1.5 rounded-md px-4 py-2 text-sm font-semibold md:min-h-11 md:px-5 disabled:cursor-not-allowed disabled:bg-disabled disabled:text-disabled-foreground disabled:opacity-70 ${focus} ${motion}`;
  const variants: Record<ButtonVariant, string> = {
    primary: "bg-brand text-brand-foreground hover:bg-brand-hover active:bg-brand-active",
    accent: "bg-accent text-accent-foreground hover:bg-accent-hover active:bg-accent-active",
    danger: "bg-danger text-danger-foreground hover:bg-danger-hover",
    ghost: "text-foreground hover:bg-surface active:bg-surface-hover disabled:bg-transparent",
    outline: "border border-border-strong bg-background text-foreground hover:bg-surface active:bg-surface-hover",
  };
  return `${base} ${variants[variant]} ${extra}`.trim();
}
/** Admin shape: same heights as storefront (aligns with admin inputs
 *  in a row at every width), narrower padding. Keeps a literal px-4 so
 *  admin btnCompactCls can .replace("px-4", "px-3"). */
export function adminButtonClasses(variant: ButtonVariant = "primary", extra = ""): string {
  return buttonClasses(variant, extra).replace(" md:px-5", "");
}
export const btnCls = adminButtonClasses("primary");
export const btnGhost = adminButtonClasses("outline");
export const btnDanger = adminButtonClasses("danger");

/** 16px text (no iOS zoom), visibly bordered, focus ring, invalid state.
 *  min-h not h: admin textareaCls derives via .replace("h-11", …) and
 *  textareas must keep auto height for rows=. */
export const inputCls =
  "min-h-10 w-full rounded-md border border-border-strong bg-background px-2.5 py-0 text-base md:min-h-11 md:px-3 leading-none text-foreground placeholder:text-muted-foreground transition-[border-color,box-shadow] duration-(--motion-fast) hover:border-ring focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/40 disabled:bg-disabled disabled:text-disabled-foreground aria-[invalid=true]:border-danger aria-[invalid=true]:ring-danger/30";
export const labelCls = "mb-1.5 block text-[13px] font-medium text-foreground md:text-sm";
export const cardCls = "min-w-0 max-w-full rounded-lg border border-border bg-surface-raised p-3 sm:p-3.5 lg:p-4";
export const iconButtonCls =
  `grid min-h-10 min-w-10 place-items-center rounded-full md:min-h-11 md:min-w-11 text-foreground hover:bg-surface active:bg-surface-hover ${focus} ${motion}`;

/** Skip-to-content link: hidden until keyboard focus. */
export const skipLinkCls =
  "sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-(--z-toast) focus:inline-flex focus:min-h-10 focus:items-center focus:rounded-md focus:bg-brand focus:px-4 focus:font-semibold focus:text-brand-foreground";
