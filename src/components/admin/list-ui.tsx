"use client";
import { useId, useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { ADMIN_PER_PAGE, pageCount, pageRange } from "@/lib/admin-list";
import { Skeleton } from "@/components/ui/skeleton";
import { btnCompactCls } from "./ui";

/** "Showing 1–20 of 137" — every admin list states its total, no silent caps. */
export function ResultsSummary({ page, total, noun, perPage = ADMIN_PER_PAGE }: {
  page: number; total: number; noun: string; perPage?: number;
}) {
  const { from, to } = pageRange(page, total, perPage);
  return (
    <p className="text-sm text-muted-foreground tabular-nums" aria-live="polite">
      {total === 0 ? `No ${noun}` : `Showing ${from}–${to} of ${total} ${noun}`}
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
 * the main admin density problem). Title/meta truncate to one line each so
 * rows never wrap unevenly; full text stays available via title=.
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
    <div className="rounded-lg border border-border bg-background">
      <div className="flex items-center gap-1.5 p-2 pl-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold" title={typeof title === "string" ? title : undefined}>{title}</p>
          {meta ? (
            <p className="truncate text-xs text-muted-foreground tabular-nums"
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
        <div id={panelId} className="border-t border-border p-3">{children}</div>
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
 * Admin loading skeleton mirroring the real shell geometry (max-w-6xl
 * content column, page header, list rows) instead of the storefront
 * PageSkeleton, which was wider than admin content and flashed a
 * different page.
 */
export function AdminSkeleton({ label = "Loading admin", className = "" }: {
  label?: string; className?: string;
}) {
  return (
    <div role="status" aria-label={label} className={className}>
      <Skeleton className="h-8 w-48" />
      <Skeleton className="mt-4 h-11 w-full max-w-md" />
      <div className="mt-4 grid gap-2">
        {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-15 rounded-lg" />)}
      </div>
    </div>
  );
}
