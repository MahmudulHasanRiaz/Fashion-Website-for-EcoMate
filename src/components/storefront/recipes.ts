/**
 * Storefront design recipes — the ONE place container/card/alert/chip/
 * control geometry is defined for storefront surfaces (alignment audit
 * 2026-12-11 #14: surfaces hand-rolled variants and drifted 2–30px).
 * Shared primitives (button/input/label) stay in components/ui/classes.ts;
 * everything storefront-specific composes from here. Geometry rule:
 * radius <= 10px on controls/cards/chips, pills only for search, badges
 * and icon buttons; flat hairlines, no routine shadows.
 */

/** Container scale. One left edge per tier, same gutters everywhere
 *  (header/footer included): 16px mobile, 24px sm, 32px lg. */
export const containerWide = "mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 2xl:max-w-[90rem]";
/** Reading pages (contact, CMS/legal). */
export const containerContent = "mx-auto w-full max-w-3xl px-4 sm:px-6 lg:px-8";
/** Single-column transactional pages (order detail). Cart and checkout
 *  both use containerWide so the summary edge never jumps between steps. */
export const containerTransactional = "mx-auto w-full max-w-xl px-4 sm:px-6";
/** Narrow form pages (track order). */
export const containerNarrow = "mx-auto w-full max-w-md px-4 sm:px-6";

/** The one card recipe: same radius/border/elevation/padding everywhere,
 *  light and dark (matches ui/classes cardCls). */
export const cardCls = "rounded-lg border border-border bg-surface-raised p-3 sm:p-3.5 lg:p-4";
/** Order-summary panel shared by cart + checkout (identical recipe and
 *  sticky behaviour; capped height so the CTA is never stranded). */
export const summaryCls =
  `${cardCls} h-fit text-sm lg:sticky lg:top-[4.5rem] lg:max-h-[calc(100svh-6rem)] lg:overflow-y-auto`;

export type AlertTone = "danger" | "success" | "warning" | "info";
const alertTones: Record<AlertTone, string> = {
  danger: "border-danger bg-danger-surface",
  success: "border-success bg-success-surface",
  warning: "border-warning bg-warning-surface",
  info: "border-info bg-info-surface",
};
/** The one alert recipe (boxed, tone border + surface, foreground text
 *  for AA in both themes). Inline field errors stay plain danger text. */
export function alertCls(tone: AlertTone, extra = ""): string {
  return `rounded-lg border px-3 py-2 text-sm ${alertTones[tone]} ${extra}`.trim();
}

const chipBase =
  "inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-md px-3 text-[13px] font-medium md:min-h-10 md:text-sm transition-colors duration-(--motion-fast) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
/** Navigation / option chip (sub-categories, popular searches, gateways). */
export function chipCls(active = false, extra = ""): string {
  return `${chipBase} border ${
    active
      ? "border-brand bg-brand font-semibold text-brand-foreground"
      : "border-border-strong bg-background hover:bg-surface"
  } ${extra}`.trim();
}
/** Removable active-filter chip. */
export const filterChipCls = `${chipBase} bg-surface hover:bg-surface-hover`;

/** Compact breadcrumb: 28px rows, not 44px (audit: 44px rows pushed
 *  products ~264px down the mobile shop page). */
export const breadcrumbCls = "flex flex-wrap items-center text-[13px] text-muted-foreground md:text-sm";
export const breadcrumbLinkCls =
  "flex min-h-10 items-center rounded-sm px-0.5 hover:underline focus-visible:outline-2 focus-visible:outline-ring";
export const breadcrumbCurrentCls = "min-h-10 content-center px-0.5 font-medium text-foreground";

import { inputCls } from "@/components/ui/classes";

/** Textarea: shared input look, but height follows rows (inputCls is
 *  min-h for single-line controls). */
export const textareaCls = `${inputCls} !h-auto py-2 leading-normal`;

/** Money, counts, dates, quantities: digits never jitter. */
export const numCls = "tabular-nums";

/** Home/section rhythm: one spacing value, heading row centred. */
export const sectionCls = "mt-5 md:mt-8";
export const sectionHeadingCls = "flex items-center justify-between gap-3";

/** Quantity stepper buttons: same control height as inputs/buttons. */
export const qtyBtnCls =
  "grid h-10 w-10 place-items-center rounded-md border border-border-strong md:h-11 md:w-11 transition-colors duration-(--motion-fast) hover:bg-surface active:bg-surface-hover focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-40";
export const qtyCountCls = "min-w-6 text-center text-sm font-semibold tabular-nums";

/** Pagination: 40/44px targets, tabular page numbers. */
export const paginationCls =
  "mt-5 flex flex-wrap items-center justify-center gap-1.5 md:mt-6 text-sm font-medium tabular-nums";
export const pageNumCls =
  "grid min-h-10 min-w-10 place-items-center rounded-md hover:bg-surface md:min-h-11 md:min-w-11 focus-visible:outline-2 focus-visible:outline-ring";
export const pageNumCurrentCls =
  "grid min-h-10 min-w-10 place-items-center rounded-md bg-brand md:min-h-11 md:min-w-11 font-bold text-brand-foreground";

/** Sticky shop toolbar offset: directly below the sticky header
 *  (52px mobile / 56px md+, mobile search is an icon + overlay). */
export const toolbarStickyCls =
  "sticky top-[calc(3.25rem+env(safe-area-inset-top))] z-(--z-toolbar) -mx-4 border-b border-border bg-background/95 px-4 py-1.5 backdrop-blur sm:-mx-6 sm:px-6 md:top-[calc(3.5rem+env(safe-area-inset-top))] lg:mx-0 lg:rounded-lg lg:border lg:px-2";
