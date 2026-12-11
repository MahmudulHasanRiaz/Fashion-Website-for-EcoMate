import { requireStaff } from "@/server/auth/session";
import { asc, count, like, or } from "drizzle-orm";
import { getDb } from "@/server/db";
import { brands, categories, tags } from "@/server/db/schema";
import { deleteTaxonomy, saveTaxonomy } from "@/server/admin/actions";
import { ADMIN_PER_PAGE, clampPage, parsePage } from "@/lib/admin-list";
import { AdminEmptyState, Badge, Card, ConfirmButton, Field, PageHeader, SavedBanner, SearchableSelect, inputCls, SubmitButton } from "@/components/admin/ui";
import { AddAtTop, ForbiddenState, ListSearch, Pagination, ResultsSummary, RowEditor } from "@/components/admin/list-ui";
import { MediaPicker } from "@/components/admin/MediaPicker";
export const dynamic = "force-dynamic";
export const metadata = { title: "Categories" };

interface Row { id: string; name: string; slug: string; image?: string | null; parentId?: string | null; source?: string }

function TaxonomyFields({ kind, singular, row, parents }: {
  kind: string; singular: string; row?: Row; parents?: { value: string; label: string }[];
}) {
  return (
    <form action={saveTaxonomy} className="grid min-w-0 gap-3 [&>*]:min-w-0">
      <input type="hidden" name="kind" value={kind} />
      {row && <input type="hidden" name="id" value={row.id} />}
      <div className="grid min-w-0 gap-3 [&>*]:min-w-0 sm:grid-cols-2">
        <Field label="Name" required>
          <input autoComplete="off" name="name" required defaultValue={row?.name ?? ""} className={inputCls}
            placeholder={`New ${singular}`} />
        </Field>
        <Field label="Slug (URL)" hint="Leave empty to generate from the name.">
          <input autoComplete="off" name="slug" defaultValue={row?.slug ?? ""} className={inputCls} />
        </Field>
      </div>
      {parents && (
        <Field label="Parent category" hint="Leave empty for a top-level category. The current parent is kept unless you change it.">
          <SearchableSelect name="parentId" defaultValue={row?.parentId ?? ""}
            options={parents.filter((p) => p.value !== row?.id)} placeholder="No parent (top level)" />
        </Field>
      )}
      {kind === "category" && (
        <MediaPicker name="image" label="Tile image (optional)" defaultValue={row?.image ?? ""} />
      )}
      <div><SubmitButton admin>{row ? `Save ${singular}` : `Add ${singular}`}</SubmitButton></div>
    </form>
  );
}

function Section({ title, kind, singular, rows, total, page, pageParam, params, q, parents, parentName }: {
  title: string; kind: string; singular: string; rows: Row[]; total: number;
  page: number; pageParam: string; params: Record<string, string>; q: string;
  parents?: { value: string; label: string }[]; parentName?: Map<string, string>;
}) {
  return (
    <Card title={`${title} (${total})`}>
      <div className="grid min-w-0 gap-3 [&>*]:min-w-0">
        <AddAtTop label={`Add ${singular}`} defaultOpen={total === 0 && !q}>
          <TaxonomyFields kind={kind} singular={singular} parents={parents} />
        </AddAtTop>
        <ResultsSummary page={page} total={total} noun={title.toLowerCase()} />
        {rows.map((r) => (
          <RowEditor key={r.id} title={r.name}
            meta={[
              `/${r.slug}`,
              r.parentId ? `Parent: ${parentName?.get(r.parentId) ?? "—"}` : parents ? "Top level" : null,
              r.source === "ecomate" ? "EcoMate synced" : null,
            ].filter(Boolean).join(" · ")}
            badge={r.parentId ? <Badge tone="info">Sub-category</Badge> : undefined}
            actions={(
              <form action={deleteTaxonomy}>
                <input type="hidden" name="kind" value={kind} /><input type="hidden" name="id" value={r.id} />
                <ConfirmButton title={`Delete “${r.name}”?`}
                  body={kind === "category"
                    ? "Products in this category become uncategorised; sub-categories become top level."
                    : `The ${singular} is removed. Products keep selling without it.`} />
              </form>
            )}>
            <TaxonomyFields kind={kind} singular={singular} row={r} parents={parents} />
          </RowEditor>
        ))}
        {rows.length === 0 && (
          q
            ? <AdminEmptyState title={`No ${title.toLowerCase()} match “${q}”`} body="Try a different search."
                actionHref="/admin/taxonomy" actionLabel="Clear search" />
            : <AdminEmptyState title={`No ${title.toLowerCase()} yet`} body={`Add your first ${singular} above.`} />
        )}
        <Pagination basePath="/admin/taxonomy" pageParam={pageParam} params={params}
          page={page} total={total} label={`${title} pages`} />
      </div>
    </Card>
  );
}

export default async function TaxonomyPage({ searchParams }: {
  searchParams: Promise<{ saved?: string; q?: string; cp?: string; bp?: string; tp?: string }>;
}) {
  const staff = await requireStaff("manager").catch(() => null);
  if (!staff) return <ForbiddenState section="Categories" requiredRole="manager" />;
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 100);
  const likeQ = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  const db = getDb();
  const catWhere = q ? or(like(categories.name, likeQ), like(categories.slug, likeQ)) : undefined;
  const brandWhere = q ? or(like(brands.name, likeQ), like(brands.slug, likeQ)) : undefined;
  const tagWhere = q ? or(like(tags.name, likeQ), like(tags.slug, likeQ)) : undefined;
  const [catTotalRows, brandTotalRows, tagTotalRows, allCats] = await Promise.all([
    db.select({ c: count() }).from(categories).where(catWhere),
    db.select({ c: count() }).from(brands).where(brandWhere),
    db.select({ c: count() }).from(tags).where(tagWhere),
    // Parent picker + names need every category (id + name only, uncapped).
    db.select({ id: categories.id, name: categories.name }).from(categories).orderBy(asc(categories.name)),
  ]);
  const catTotal = catTotalRows[0]?.c ?? 0;
  const brandTotal = brandTotalRows[0]?.c ?? 0;
  const tagTotal = tagTotalRows[0]?.c ?? 0;
  const cp = clampPage(parsePage(sp.cp), catTotal);
  const bp = clampPage(parsePage(sp.bp), brandTotal);
  const tp = clampPage(parsePage(sp.tp), tagTotal);
  const [cats, brs, tgs] = await Promise.all([
    db.select().from(categories).where(catWhere).orderBy(asc(categories.name))
      .limit(ADMIN_PER_PAGE).offset((cp - 1) * ADMIN_PER_PAGE),
    db.select().from(brands).where(brandWhere).orderBy(asc(brands.name))
      .limit(ADMIN_PER_PAGE).offset((bp - 1) * ADMIN_PER_PAGE),
    db.select().from(tags).where(tagWhere).orderBy(asc(tags.name))
      .limit(ADMIN_PER_PAGE).offset((tp - 1) * ADMIN_PER_PAGE),
  ]);
  const catOptions = allCats.map((c) => ({ value: c.id, label: c.name }));
  const params = { q, cp: cp > 1 ? String(cp) : "", bp: bp > 1 ? String(bp) : "", tp: tp > 1 ? String(tp) : "" };
  return (
    <div>
      <PageHeader title="Categories, brands & tags" /><SavedBanner saved={sp.saved} />
      <ListSearch action="/admin/taxonomy" q={q} className="mb-4"
        placeholder="Search name or slug" label="Search categories, brands and tags" />
      <div className="grid grid-cols-1 items-start gap-4 [&>*]:min-w-0 lg:grid-cols-2 xl:grid-cols-3">
        <Section title="Categories" kind="category" singular="category" rows={cats} total={catTotal}
          page={cp} pageParam="cp" params={{ ...params, cp: "" }} q={q}
          parents={catOptions} parentName={new Map(allCats.map((c) => [c.id, c.name]))} />
        <Section title="Brands" kind="brand" singular="brand" rows={brs} total={brandTotal}
          page={bp} pageParam="bp" params={{ ...params, bp: "" }} q={q} />
        <Section title="Tags" kind="tag" singular="tag" rows={tgs} total={tagTotal}
          page={tp} pageParam="tp" params={{ ...params, tp: "" }} q={q} />
      </div>
    </div>
  );
}
