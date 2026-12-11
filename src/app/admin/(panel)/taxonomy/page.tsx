import { requireStaffPage } from "@/server/auth/session";
import { asc } from "drizzle-orm";
import { getDb } from "@/server/db";
import { brands, categories, tags } from "@/server/db/schema";
import { deleteTaxonomy, saveTaxonomy } from "@/server/admin/actions";
import { AdminEmptyState, Badge, Card, ConfirmButton, Field, PageHeader, SavedBanner, SearchableSelect, inputCls, SubmitButton } from "@/components/admin/ui";
import { RowEditor } from "@/components/admin/list-ui";
import { MediaPicker } from "@/components/admin/MediaPicker";
export const dynamic = "force-dynamic";
export const metadata = { title: "Categories" };

interface Row { id: string; name: string; slug: string; image?: string | null; parentId?: string | null; source?: string }

function TaxonomyFields({ kind, singular, row, parents }: {
  kind: string; singular: string; row?: Row; parents?: { value: string; label: string }[];
}) {
  return (
    <form action={saveTaxonomy} className="grid gap-3">
      <input type="hidden" name="kind" value={kind} />
      {row && <input type="hidden" name="id" value={row.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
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

function Section({ title, kind, singular, rows, parents, parentName }: {
  title: string; kind: string; singular: string; rows: Row[];
  parents?: { value: string; label: string }[]; parentName?: Map<string, string>;
}) {
  return (
    <Card title={`${title} (${rows.length})`}>
      <div className="grid gap-2">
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
          <AdminEmptyState title={`No ${title.toLowerCase()} yet`} body={`Add your first ${singular} below.`} />
        )}
        <div className="border-t border-border pt-4">
          <h3 className="mb-3 text-sm font-bold">Add {singular}</h3>
          <TaxonomyFields kind={kind} singular={singular} parents={parents} />
        </div>
      </div>
    </Card>
  );
}

export default async function TaxonomyPage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  await requireStaffPage("manager"); // page guard matches action guard
  const { saved } = await searchParams;
  const db = getDb();
  const [cats, brs, tgs] = await Promise.all([
    db.select().from(categories).orderBy(asc(categories.name)).limit(1000),
    db.select().from(brands).orderBy(asc(brands.name)).limit(1000),
    db.select().from(tags).orderBy(asc(tags.name)).limit(1000),
  ]);
  const catOptions = cats.map((c) => ({ value: c.id, label: c.name }));
  return (
    <div>
      <PageHeader title="Categories, brands & tags" /><SavedBanner saved={saved} />
      <div className="grid items-start gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <Section title="Categories" kind="category" singular="category" rows={cats}
          parents={catOptions} parentName={new Map(cats.map((c) => [c.id, c.name]))} />
        <Section title="Brands" kind="brand" singular="brand" rows={brs} />
        <Section title="Tags" kind="tag" singular="tag" rows={tgs} />
      </div>
    </div>
  );
}
