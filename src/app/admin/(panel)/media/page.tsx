import Link from "next/link";
import { Search } from "lucide-react";
import { requireStaffPage } from "@/server/auth/session";
import { deleteMedia, saveMediaAlt } from "@/server/media/actions";
import { formatBytes, formatDimensions, usageSummary } from "@/server/media/logic";
import { countAssets, listAssets, mediaUsageMany } from "@/server/media/service";
import { loadStorageConfig } from "@/server/storage";
import { CopyUrlButton, MediaUploader } from "@/components/admin/media-ui";
import {
  AdminAlert, AdminEmptyState, Badge, Card, ConfirmButton, PageHeader, SavedBanner,
  btnCompactCls, inputCls,
} from "@/components/admin/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Media" };

const PAGE_SIZE = 48;

export default async function MediaPage({ searchParams }: {
  searchParams: Promise<{ q?: string; page?: string; saved?: string; error?: string }>;
}) {
  await requireStaffPage("manager"); // owner + manager; staff has no library access
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 100);
  const page = Math.max(1, Number(sp.page) || 1);
  const [assets, total, storage] = await Promise.all([
    listAssets(q, PAGE_SIZE, (page - 1) * PAGE_SIZE),
    countAssets(q),
    loadStorageConfig().catch(() => ({ driver: "local" as const })),
  ]);
  const usageByUrl = await mediaUsageMany(assets.map((a) => a.url));
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const pageHref = (p: number) => `/admin/media?${new URLSearchParams({ ...(q ? { q } : {}), page: String(p) })}`;

  return (
    <div>
      <PageHeader title="Media" />
      <SavedBanner saved={sp.saved} />
      {sp.error && <AdminAlert tone="danger">{sp.error}</AdminAlert>}
      <Card title="Upload images">
        <MediaUploader />
        <p className="mt-2 text-xs text-muted-foreground">
          Storage: {storage.driver === "r2" ? "Cloudflare R2" : "Local (public/uploads)"}.
          Images here can be reused in products, categories, content, size charts and logo/favicon.
        </p>
      </Card>

      <form method="get" className="mt-4 flex items-center gap-2" role="search">
        <label className="relative min-w-44 flex-1 sm:max-w-sm">
          <Search size={16} aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input name="q" defaultValue={q} placeholder="Search name, alt text or URL"
            aria-label="Search media" className={`${inputCls} pl-8`} />
        </label>
        <button type="submit" className={btnCompactCls("outline")}>
          Search
        </button>
        <span className="text-sm text-muted-foreground tabular-nums">{total} image{total === 1 ? "" : "s"}</span>
      </form>

      {assets.length === 0 ? (
        <div className="mt-4">
          <AdminEmptyState title={q ? "No images match" : "Media library is empty"}
            body={q ? "Try a different search." : "Upload images above — they become reusable across the store."} />
        </div>
      ) : (
        <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4">
          {assets.map((a) => {
            const usage = usageByUrl.get(a.url) ?? { refs: [], total: 0 };
            const inUse = usage.total > 0;
            return (
              <li key={a.id} className="flex flex-col overflow-hidden rounded-lg border border-border bg-surface-raised">
                <img src={a.url} alt={a.alt ?? ""} loading="lazy"
                  className="aspect-[4/3] w-full bg-surface object-cover" />
                <div className="grid flex-1 content-start gap-1.5 p-2.5 text-xs">
                  <p className="truncate text-sm font-medium" title={a.originalName ?? a.url}>
                    {a.alt || a.originalName || "Untitled image"}
                  </p>
                  <p className="truncate text-muted-foreground tabular-nums">
                    {formatDimensions(a.width, a.height)} · {formatBytes(a.sizeBytes)}
                    {a.mime ? ` · ${a.mime.replace("image/", "").toUpperCase()}` : ""}
                  </p>
                  <p className="flex flex-wrap items-center gap-1.5">
                    <Badge tone={a.driver === "r2" ? "info" : "neutral"}>
                      {a.driver === "r2" ? "R2" : a.driver === "local" ? "Local" : "External"}
                    </Badge>
                    {a.isDemo && <Badge tone="neutral">Demo</Badge>}
                    <span className={inUse ? "font-medium" : "text-muted-foreground"}>
                      {usageSummary(usage)}
                    </span>
                  </p>
                  {inUse && (
                    <ul className="grid gap-0.5 text-muted-foreground">
                      {usage.refs.slice(0, 4).map((r, j) => (
                        <li key={j} className="truncate" title={`${r.kind}: ${r.label}`}>
                          {r.kind}: {r.label}
                        </li>
                      ))}
                      {usage.refs.length > 4 && <li>…and more</li>}
                    </ul>
                  )}
                  <p className="truncate text-muted-foreground" title={a.url}>{a.url}</p>
                  <form action={saveMediaAlt} className="mt-1 flex items-center gap-1.5">
                    <input type="hidden" name="id" value={a.id} />
                    <input name="alt" defaultValue={a.alt ?? ""} maxLength={255}
                      placeholder="Alt text" aria-label={`Alt text for ${a.originalName ?? "image"}`}
                      className={`${inputCls} min-w-0 flex-1 px-2.5`} />
                    <button type="submit"
                      className={btnCompactCls("outline", "shrink-0")}>
                      Save
                    </button>
                  </form>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <CopyUrlButton url={a.url} />
                    {inUse ? (
                      <span className="text-xs font-medium text-muted-foreground"
                        title="Remove this image from the places listed above before deleting it.">
                        Delete blocked — in use
                      </span>
                    ) : (
                      <form action={deleteMedia}>
                        <input type="hidden" name="id" value={a.id} />
                        <ConfirmButton label="Delete"
                          title="Delete this image?"
                          body="It is not used anywhere. The file and library record are permanently deleted." />
                      </form>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {pages > 1 && (
        <nav className="mt-4 flex items-center gap-2 text-sm" aria-label="Media pages">
          {page > 1 && <Link className={btnCompactCls("outline")} href={pageHref(page - 1)}>Previous</Link>}
          <span className="text-muted-foreground tabular-nums">Page {page} of {pages}</span>
          {page < pages && <Link className={btnCompactCls("outline")} href={pageHref(page + 1)}>Next</Link>}
        </nav>
      )}
    </div>
  );
}
