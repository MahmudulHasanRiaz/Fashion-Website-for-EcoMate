import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { ADMIN_PER_PAGE, pageCount, pageRange } from "@/lib/admin-list";
import { adminButtonClasses } from "@/components/ui/classes";

/** "Showing 1–20 of 137" — every admin list states its total, no silent caps. */
export function ResultsSummary({ page, total, noun, perPage = ADMIN_PER_PAGE }: {
  page: number; total: number; noun: string; perPage?: number;
}) {
  const { from, to } = pageRange(page, total, perPage);
  return (
    <p className="text-sm text-muted-foreground" aria-live="polite">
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
  const linkCls = adminButtonClasses("outline", "min-w-11 px-3");
  return (
    <nav aria-label={label} className="mt-4 flex flex-wrap items-center gap-1.5">
      {page > 1 ? (
        <Link href={hrefFor(basePath, params, page - 1, pageParam)} className={linkCls} rel="prev">
          <ChevronLeft size={16} aria-hidden /> Prev
        </Link>
      ) : (
        <span aria-disabled className={`${linkCls} pointer-events-none opacity-50`}><ChevronLeft size={16} aria-hidden /> Prev</span>
      )}
      {window.map((p, i) => p === "…" ? (
        <span key={`gap-${i}`} className="px-1 text-muted-foreground" aria-hidden>…</span>
      ) : (
        <Link key={p} href={hrefFor(basePath, params, p, pageParam)}
          aria-current={p === page ? "page" : undefined} aria-label={`Page ${p}`}
          className={p === page ? adminButtonClasses("primary", "min-w-11 px-3") : linkCls}>{p}</Link>
      ))}
      {page < pages ? (
        <Link href={hrefFor(basePath, params, page + 1, pageParam)} className={linkCls} rel="next">
          Next <ChevronRight size={16} aria-hidden />
        </Link>
      ) : (
        <span aria-disabled className={`${linkCls} pointer-events-none opacity-50`}>Next <ChevronRight size={16} aria-hidden /></span>
      )}
    </nav>
  );
}

/** Clear-filters link shown whenever any filter is active. */
export function ClearFilters({ href, active }: { href: string; active: boolean }) {
  if (!active) return null;
  return <Link href={href} className={adminButtonClasses("ghost")}>Clear filters</Link>;
}

/**
 * Inline row editor: a list row (title + meta + actions) whose Edit toggle
 * expands the edit form in place — replaces the old duplicated
 * edit-form-list + delete-list pattern. Native <details>, no JS needed.
 * `actions` (preview link, delete confirm form) sit outside the details so
 * forms never nest.
 */
export function RowEditor({ title, meta, badge, actions, children, defaultOpen = false }: {
  title: React.ReactNode; meta?: React.ReactNode; badge?: React.ReactNode;
  actions?: React.ReactNode; children: React.ReactNode; defaultOpen?: boolean;
}) {
  return (
    <div className="rounded-xl border border-border bg-surface-raised">
      <div className="flex flex-wrap items-center gap-2 p-3">
        <div className="min-w-0 flex-1">
          <p className="break-words text-sm font-semibold">{title}</p>
          {meta ? <p className="break-words text-xs text-muted-foreground">{meta}</p> : null}
        </div>
        {badge}
        {actions}
      </div>
      <details open={defaultOpen} className="group border-t border-border">
        <summary className="flex min-h-11 cursor-pointer list-none items-center px-3 text-sm font-medium text-muted-foreground hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
          <span className="group-open:hidden">Edit</span>
          <span className="hidden group-open:inline">Close editor</span>
        </summary>
        <div className="border-t border-border p-3">{children}</div>
      </details>
    </div>
  );
}

/** Mobile card row for list tables (desktop keeps the table). */
export function MobileCard({ children }: { children: React.ReactNode }) {
  return <div className="rounded-xl border border-border bg-surface-raised p-3.5">{children}</div>;
}
