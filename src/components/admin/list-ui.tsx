"use client";
import { useId, useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronLeft, ChevronRight, Plus, Search } from "lucide-react";
import { ADMIN_PER_PAGE, pageCount, pageRange } from "@/lib/admin-list";
import { Skeleton } from "@/components/ui/skeleton";
import { btnCompactCls, inputCls } from "./ui";

/** "Showing 1–20 of 137" — every admin list states its total, no silent caps. */
export function ResultsSummary({ page, total, noun, perPage = ADMIN_PER_PAGE }: {
  page: number; total: number; noun: string; perPage?: number;
}) {
  const { from, to } = pageRange(page, total, perPage);
  return (
    <p className="text-sm text-muted-foreground tabular-nums" aria-live="polite">
      {total === 0 ? `No ${noun}` : `Showing ${from}–${to} of ${total} ${total === 1 ? noun.replace(/s$/, "") : noun}` }
    </p>
  );
}

function hrefFor(basePath: string, params: Record<string, string>, page: number, pageParam: string) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) sp.set(k, v);
  if (page > 1) sp.set(pageParam, String(page));
  const qs = sp.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}

/** Prev/next + windowed page numbers, preserving active filters. */
export function Pagination({ basePath, params = {}, page, total, perPage = ADMIN_PER_PAGE, pageParam = "page", label = "List pages" }: {
  basePath: string; params?: Record<string, string>; page: number; total: number;
  perPage?: number; pageParam?: string; label?: string;
}) {
  const pages = pageCount(total, perPage);
  if (pages <= 1) return null;
  const window: (number | "…")[] = [];
  for (let p = 1; p <= pages; p++) {
    if (p === 1 || p === pages || Math.abs(p - page) <= 1) window.push(p);
    else if (window[window.length - 1] !== "…") window.push("…");
  }
  const linkCls = btnCompactCls("outline", "min-w-11 tabular-nums");
  return (
    <nav aria-label={label} className="mt-4 flex flex-wrap items-center gap-1.5">
      {page > 1 ? (
        <Link href={hrefFor(basePath, params, page - 1, pageParam)} className={linkCls} rel="prev" aria-label="Previous page">
          <ChevronLeft size={16} aria-hidden /><span className="hidden sm:inline">Prev</span>
        </Link>
      ) : (
        <span aria-disabled className={`${linkCls} pointer-events-none opacity-50`}><ChevronLeft size={16} aria-hidden /><span className="hidden sm:inline">Prev</span></span>
      )}
      {window.map((p, i) => p === "…" ? (
        <span key={`gap-${i}`} className="px-1 text-muted-foreground" aria-hidden>…</span>
      ) : (
        <Link key={p} href={hrefFor(basePath, params, p, pageParam)}
          aria-current={p === page ? "page" : undefined} aria-label={`Page ${p}`}
          className={p === page ? btnCompactCls("primary", "min-w-11 tabular-nums") : linkCls}>{p}</Link>
      ))}
      {page < pages ? (
        <Link href={hrefFor(basePath, params, page + 1, pageParam)} className={linkCls} rel="next" aria-label="Next page">
          <span className="hidden sm:inline">Next</span><ChevronRight size={16} aria-hidden />
        </Link>
      ) : (
        <span aria-disabled className={`${linkCls} pointer-events-none opacity-50`}><span className="hidden sm:inline">Next</span><ChevronRight size={16} aria-hidden /></span>
      )}
    </nav>
  );
}

/** Clear-filters link shown whenever any filter is active (beside the summary). */
export function ClearFilters({ href, active }: { href: string; active: boolean }) {
  if (!active) return null;
  return <Link href={href} className={btnCompactCls("ghost", "shrink-0")}>Clear filters</Link>;
}

/**
 * Inline row editor: title/meta/badge/actions and the Edit toggle share ONE
 * header row (collapsed ≈60px; the old separate Edit bar made it 113px —
 * the main admin density problem). Title/meta clamp to two lines so long
 * names stay distinguishable without jungle rows; full text via title=.
 * `actions` (preview link, delete confirm form) sit outside the toggle so
 * forms never nest. Rows live inside Cards, so the row surface is
 * bg-background (raised-on-raised flattened in dark mode).
 */
export function RowEditor({ title, meta, badge, actions, children, defaultOpen = false }: {
  title: React.ReactNode; meta?: React.ReactNode; badge?: React.ReactNode;
  actions?: React.ReactNode; children: React.ReactNode; defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const panelId = useId();
  return (
    <div className="min-w-0 rounded-lg border border-border bg-background">
      <div className="flex items-center gap-2 px-3 py-2.5">
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 break-words text-sm font-semibold" title={typeof title === "string" ? title : undefined}>{title}</p>
          {meta ? (
            <p className="mt-0.5 line-clamp-2 break-words text-xs text-muted-foreground tabular-nums"
              title={typeof meta === "string" ? meta : undefined}>{meta}</p>
          ) : null}
        </div>
        {badge ? <span className="hidden shrink-0 min-[420px]:inline-flex">{badge}</span> : null}
        <button type="button" onClick={() => setOpen((o) => !o)}
          aria-expanded={open} aria-controls={panelId}
          className={btnCompactCls("ghost", "shrink-0")}>
          {open ? "Close" : "Edit"}
          <ChevronDown size={16} aria-hidden className={open ? "rotate-180" : undefined} />
        </button>
        {actions}
      </div>
      {open ? (
        <div id={panelId} className="min-w-0 border-t border-border p-4 [&>*]:min-w-0">{children}</div>
      ) : null}
    </div>
  );
}

/**
 * Mobile card row for list tables (desktop keeps the table).
 * tone="plain" inside a Card (avoids raised-on-raised in dark mode).
 */
export function MobileCard({ children, tone = "raised" }: {
  children: React.ReactNode; tone?: "raised" | "plain";
}) {
  return (
    <div className={`rounded-lg border border-border p-3 ${tone === "raised" ? "bg-surface-raised" : "bg-background"}`}>
      {children}
    </div>
  );
}

/**
 * Admin loading skeleton mirroring the real admin list geometry: page
 * header, search row, then the 1/2/3-column card grid (taxonomy /
 * marketing / content) with an add bar and compact rows per card — so
 * loading does not flash a different layout than the list that replaces it.
 */
export function AdminSkeleton({ label = "Loading admin", className = "" }: {
  label?: string; className?: string;
}) {
  return (
    <div role="status" aria-label={label} className={className}>
      <Skeleton className="h-7 w-40 max-w-full" />
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Skeleton className="h-11 min-w-44 flex-1 sm:max-w-sm" />
        <Skeleton className="h-11 w-24" />
      </div>
      <div className="mt-4 grid grid-cols-1 items-start gap-4 lg:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 3 }).map((_, card) => (
          <div key={card} className="min-w-0 rounded-lg border border-border bg-surface-raised p-4 sm:p-5">
            <Skeleton className="h-5 w-32 max-w-full" />
            <Skeleton className="mt-3 h-11 w-full" />
            <div className="mt-3 grid gap-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-[3.75rem] w-full rounded-lg" />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Forbidden state with a plain message, rendered by owned admin pages when
 * the signed-in role is below the section minimum — instead of a silent
 * redirect to the dashboard that looks like a bug.
 */
export function ForbiddenState({ section, requiredRole, role }: {
  section: string; requiredRole: string; role?: string;
}) {
  return (
    <div className="mx-auto mt-10 max-w-md rounded-lg border border-border bg-surface-raised p-5 text-center">
      <h1 className="text-base font-bold tracking-tight">No access to {section}</h1>
      <p className="mt-1.5 text-sm text-muted-foreground">
        Your role{role ? ` (${role})` : ""} cannot open this section. It needs the {requiredRole} role
        or above. Ask the store owner if you need access.
      </p>
      <Link href="/admin" className={btnCompactCls("primary", "mt-4")}>Back to dashboard</Link>
    </div>
  );
}

/**
 * Compact GET search for admin lists. Preserves other active params via
 * hidden inputs; submitting resets paging (page params are not preserved).
 * Subtle radius only (inputCls rounded-md) — no pill search bars.
 */
export function ListSearch({ action, q, placeholder, label, hidden = {}, className = "" }: {
  action: string; q: string; placeholder: string; label: string;
  hidden?: Record<string, string>; className?: string;
}) {
  return (
    <form method="get" action={action} role="search" className={`flex flex-wrap items-center gap-2 ${className}`}>
      {Object.entries(hidden).filter(([, v]) => v).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <label className="relative min-w-44 flex-1 sm:max-w-sm">
        <Search size={16} aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <input name="q" defaultValue={q} placeholder={placeholder} aria-label={label}
          autoComplete="off" className={`${inputCls} pl-8`} />
      </label>
      <button type="submit" className={btnCompactCls("outline")}>Search</button>
      {q ? <ClearFilters href={action} active /> : null}
    </form>
  );
}

/**
 * "Add …" form pinned at the TOP of a list card, collapsed until needed so
 * the list itself keeps breathing space at any scale.
 */
export function AddAtTop({ label, children, defaultOpen = false }: {
  label: string; children: React.ReactNode; defaultOpen?: boolean;
}) {
  return (
    <details open={defaultOpen} className="group min-w-0 rounded-lg border border-dashed border-border bg-background">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold tracking-tight hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
        <Plus size={16} aria-hidden className="shrink-0" />
        <span className="min-w-0 flex-1 truncate">{label}</span>
        <ChevronDown size={16} aria-hidden className="shrink-0 transition-transform group-open:rotate-180" />
      </summary>
      <div className="border-t border-border p-4">{children}</div>
    </details>
  );
}
