/**
 * Admin design-system entry point. Primitives live in src/components/ui/;
 * this module re-exports them (existing admin imports keep working) and adds
 * admin-only composition (PageHeader, SavedBanner) plus the admin recipes
 * (alert / chip / compact button / filter bar / table / empty state) so
 * admin surfaces stop hand-rolling variants that drift by a few px.
 *
 * Geometry contract (alignment audit 2026-12-11):
 * - controls h-11 everywhere (input, button, select, chip, toggle)
 * - label -> control gap 6px (labelCls mb-1.5); manual labels use
 *   fieldLabelCls, never mt-1/mb-1 wrappers
 * - cards/panels rounded-lg, controls rounded-md, badges rounded-full
 * - money/counts/dates tabular-nums; numeric table columns text-right
 * - never append a conflicting utility (px-2 over px-4, w-32 over w-full):
 *   CSS order, not intent, would win — use a recipe built from scratch.
 */
export { btnCls, btnGhost, btnDanger, inputCls, buttonClasses, adminButtonClasses } from "@/components/ui/classes";
export { Button, SubmitButton } from "@/components/ui/button";
export { Input, Textarea, Select } from "@/components/ui/input";
export { Field } from "@/components/ui/field";
export { Card } from "@/components/ui/card";
export { Badge } from "@/components/ui/badge";
export { EmptyState } from "@/components/ui/empty-state";
export { ConfirmButton } from "@/components/ui/confirm-dialog";
export { SearchableSelect } from "@/components/ui/searchable-select";
export { FeedbackBanner } from "@/components/ui/toast";
import Link from "next/link";
import { FeedbackBanner } from "@/components/ui/toast";
import { adminButtonClasses, inputCls, type ButtonVariant } from "@/components/ui/classes";

export function PageHeader({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <h1 className="min-w-0 text-lg font-bold leading-tight tracking-tight sm:text-xl">{title}</h1>
      {children ? <div className="flex flex-wrap gap-2">{children}</div> : null}
    </div>
  );
}
/** Create/update/delete feedback: role=status, dismissible, URL cleaned. */
export function SavedBanner({ saved, message = "Saved." }: { saved?: string; message?: string }) {
  return <FeedbackBanner show={saved} message={message} />;
}

/* ---------------- Admin recipes ---------------- */

/** Manual label (outside Field): same 6px gap + size as labelCls. */
export const fieldLabelCls = "mb-1.5 block text-sm font-medium text-foreground";

/**
 * Textarea variant of inputCls: inputCls pins h-11, which silently
 * overrides rows= — textareas need min-height + normal leading instead.
 */
export const textareaCls = inputCls
  .replace("h-11", "min-h-11")
  .replace("py-0", "py-2.5")
  .replace("leading-none", "leading-normal");

/**
 * Native select with the same chevron inset as SearchableSelect
 * (right-3, 16px) instead of the OS default that varies per platform.
 */
export const selectCls =
  `${inputCls} appearance-none pr-9 ` +
  "bg-[url('data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns=%22http://www.w3.org/2000/svg%22%20width=%2216%22%20height=%2216%22%20viewBox=%220%200%2024%2024%22%20fill=%22none%22%20stroke=%22%2371717a%22%20stroke-width=%222%22%20stroke-linecap=%22round%22%20stroke-linejoin=%22round%22%3E%3Cpath%20d=%22m6%209%206%206%206-6%22/%3E%3C/svg%3E')] " +
  "bg-[length:1rem] bg-[position:right_0.75rem_center] bg-no-repeat";

/** File input on-system: same box as inputCls, compact native button. */
export const fileInputCls =
  "flex min-h-11 w-full items-center rounded-md border border-border-strong bg-background px-3 text-sm text-foreground " +
  "file:mr-3 file:rounded file:border-0 file:bg-surface file:px-2 file:py-1 file:text-xs file:font-semibold file:text-foreground " +
  "focus:outline-none focus:ring-2 focus:ring-ring/40";

/** Checkbox row: one alignment everywhere (centred in an h-11 row). */
export const checkboxRowCls = "flex min-h-11 items-center gap-2 text-sm font-medium";
export const checkboxCls = "h-5 w-5 shrink-0";

/**
 * Compact admin button (real px-3, built from scratch — appending px-3 to
 * adminButtonClasses is a dead override, px-4 wins in the stylesheet).
 * Still h-11: density comes from width, never from tap height.
 */
export function btnCompactCls(variant: ButtonVariant = "outline", extra = ""): string {
  return adminButtonClasses(variant).replace("px-4", "px-3") + (extra ? ` ${extra}` : "");
}

/** Settings-tab / filter chip: admin shape (rounded-md), h-11. */
export function chipCls(active: boolean): string {
  return (
    "inline-flex min-h-11 shrink-0 items-center rounded-md px-3.5 text-sm font-semibold " +
    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring " +
    (active
      ? "bg-brand text-brand-foreground"
      : "border border-border-strong text-foreground hover:bg-surface")
  );
}

export type AlertTone = "danger" | "warning" | "success" | "info" | "neutral";
const alertTones: Record<AlertTone, string> = {
  danger: "border-danger bg-danger-surface",
  warning: "border-warning bg-warning-surface",
  success: "border-success bg-success-surface",
  info: "border-info bg-info-surface",
  neutral: "border-border bg-surface",
};
/** The one admin alert recipe (was five hand-rolled variants + plain text). */
export function alertCls(tone: AlertTone = "info"): string {
  return `rounded-md border px-3 py-2 text-sm font-medium ${alertTones[tone]}`;
}
export function AdminAlert({ tone = "info", className = "mb-4", children }: {
  tone?: AlertTone; className?: string; children: React.ReactNode;
}) {
  return (
    <p role={tone === "danger" || tone === "warning" ? "alert" : "status"}
      className={`${alertCls(tone)} ${className}`}>
      {children}
    </p>
  );
}

/**
 * Filter bar: search + Filter button share row 1, remaining fields pair up
 * two-per-row at 360/390 (was 3-5 stacked rows, ~240-350px before the
 * list). Labels shrink to text-xs/4px gap inside filter bars only.
 * Clear-filters lives beside ResultsSummary, not as its own row.
 */
export const filterBarCls =
  "mb-3 flex flex-wrap items-end gap-2 " +
  "[&>label>span:first-child]:mb-1 [&>label>span:first-child]:text-xs [&>label>span:first-child]:leading-4";
export const filterSearchCls = "min-w-40 flex-1 sm:max-w-xs";
export const filterFieldCls = "w-[calc(50%-0.25rem)] min-w-0 sm:w-44";
export const filterFieldSmCls = "w-[calc(50%-0.25rem)] min-w-0 sm:w-36";

/** Admin table recipe: fixed layout (columns never shift with content). */
export const tableWrapCls = "hidden overflow-x-auto rounded-lg border border-border bg-surface-raised md:block";
export const tableCls = "w-full table-fixed text-sm";
export const thCls = "px-3 py-2 text-left text-xs font-semibold text-muted-foreground";
export const thNumCls = "px-3 py-2 text-right text-xs font-semibold text-muted-foreground";
export const tdCls = "px-3 py-2 align-middle";
export const tdNumCls = "px-3 py-2 text-right align-middle tabular-nums";
export const trCls = "border-b border-border last:border-0 hover:bg-surface/60";

/**
 * Compact in-card empty state. The shared EmptyState (px-6 py-12) is a
 * full-page pattern; inside admin cards it read as a 200px void.
 */
export function AdminEmptyState({ title, body, actionHref, actionLabel }: {
  title: string; body?: string; actionHref?: string; actionLabel?: string;
}) {
  return (
    <div className="grid place-items-center rounded-lg border border-dashed border-border-strong bg-surface/60 px-5 py-8 text-center">
      <p className="text-base font-bold">{title}</p>
      {body ? <p className="mt-1.5 max-w-sm text-sm text-muted-foreground">{body}</p> : null}
      {actionHref && actionLabel ? (
        <Link href={actionHref} className={adminButtonClasses("primary", "mt-4")}>{actionLabel}</Link>
      ) : null}
    </div>
  );
}
