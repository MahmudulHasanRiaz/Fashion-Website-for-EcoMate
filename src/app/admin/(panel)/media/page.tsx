import { requireStaff } from "@/server/auth/session";
import { deleteMedia, saveMediaAlt } from "@/server/media/actions";
import { formatBytes, formatDimensions, usageSummary } from "@/server/media/logic";
import { countAssets, listAssets, mediaUsageMany } from "@/server/media/service";
import { loadStorageConfig } from "@/server/storage";
import { clampPage, parsePage } from "@/lib/admin-list";
import { CopyUrlButton, MediaUploader } from "@/components/admin/media-ui";
import { ForbiddenState, ListSearch, Pagination, ResultsSummary } from "@/components/admin/list-ui";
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
  const staff = await requireStaff("manager").catch(() => null); // owner + manager; staff has no library access
  if (!staff) return <ForbiddenState section="Media" requiredRole="manager" />;
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 100);
  const total = await countAssets(q);
  const page = clampPage(parsePage(sp.page), total, PAGE_SIZE);
  const [assets, storage] = await Promise.all([
    listAssets(q, PAGE_SIZE, (page - 1) * PAGE_SIZE),
    loadStorageConfig().catch(() => ({ driver: "local" as const })),
  ]);
  const usageByUrl = await mediaUsageMany(assets.map((a) => a.url));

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

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <ListSearch action="/admin/media" q={q} className="min-w-0 flex-1"
          placeholder="Search name, alt text or URL" label="Search media" />
        <ResultsSummary page={page} total={total} noun="images" perPage={PAGE_SIZE} />
      </div>

      {assets.length === 0 ? (
        <div className="mt-4">
          <AdminEmptyState title={q ? "No images match" : "Media library is empty"}
            body={q ? "Try a different search." : "Upload images above — they become reusable across the store."}
            actionHref={q ? "/admin/media" : undefined} actionLabel={q ? "Clear search" : undefined} />
        </div>
      ) : (
        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
          {assets.map((a) => {
            const usage = usageByUrl.get(a.url) ?? { refs: [], total: 0 };
            const inUse = usage.total > 0;
            return (
              <li key={a.id} className="flex flex-col overflow-hidden rounded-lg border border-border bg-surface-raised">
                <img src={a.url} alt={a.alt ?? ""} loading="lazy"
                  className="aspect-[4/3] w-full bg-surface object-cover" />
                <div className="grid flex-1 content-start gap-1 p-3 text-xs">
                  <p className="line-clamp-2 break-words text-sm font-medium" title={a.originalName ?? a.url}>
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
                  <details className="group mt-1">
                    <summary className="flex min-h-11 cursor-pointer list-none items-center text-sm font-semibold text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
                      <span className="group-open:hidden">Details & actions</span>
                      <span className="hidden group-open:inline">Close details</span>
                    </summary>
                    <div className="grid gap-2 pt-1">
                      {inUse && (
                        <ul className="grid gap-0.5 text-muted-foreground">
                          {usage.refs.slice(0, 4).map((r, j) => (
                            <li key={j} className="truncate" title={`${r.kind}: ${r.label}`}>
                              {r.kind}: {r.label}
                            </li>
                          ))}
                          {usage.refs.length > 4 && <li>…and {usage.refs.length - 4} more</li>}
                        </ul>
                      )}
                      <p className="break-all text-muted-foreground" title={a.url}>{a.url}</p>
                      <form action={saveMediaAlt} className="flex items-center gap-1.5">
                        <input type="hidden" name="id" value={a.id} />
                        <input name="alt" defaultValue={a.alt ?? ""} maxLength={255}
                          placeholder="Alt text" aria-label={`Alt text for ${a.originalName ?? "image"}`}
                          className={`${inputCls} min-w-0 flex-1 px-2.5`} />
                        <button type="submit" className={btnCompactCls("outline", "shrink-0")}>
                          Save
                        </button>
                      </form>
                      <div className="flex flex-wrap items-center gap-1.5">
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
                  </details>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <Pagination basePath="/admin/media" params={{ q }} page={page} total={total}
        perPage={PAGE_SIZE} label="Media pages" />
    </div>
  );
}
