import { getDb } from "@/server/db";
import { brands, categories, tags } from "@/server/db/schema";
import { deleteTaxonomy, saveTaxonomy } from "@/server/admin/actions";
import { Card, ConfirmButton, PageHeader, SavedBanner, SearchableSelect, inputCls, SubmitButton } from "@/components/admin/ui";
export const dynamic = "force-dynamic";
export const metadata = { title: "Categories" };
function Section({ title, kind, rows, parents }: { title: string; kind: string; rows: { id: string; name: string; slug: string; image?: string | null; parentId?: string | null }[]; parents?: { value: string; label: string }[] }) {
  return <Card title={title}>
    <div className="grid gap-2">
      {rows.map((r) => (
        <form key={r.id} action={saveTaxonomy} className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="kind" value={kind} /><input type="hidden" name="id" value={r.id} />
          <input autoComplete="name" name="name" defaultValue={r.name} className={`${inputCls} max-w-52`} />
          <input name="slug" defaultValue={r.slug} className={`${inputCls} max-w-44`} />
          {parents && <div className="w-44"><SearchableSelect name="parentId" options={parents.filter((p) => p.value !== r.id)} defaultValue={r.parentId ?? undefined} placeholder="Parent" /></div>}
          {kind === "category" && <input aria-label="Category image URL" autoComplete="url" name="image" defaultValue={r.image ?? ""} placeholder="Tile image URL (optional)" className={`${inputCls} max-w-64`} />}
          <SubmitButton admin variant="outline">Save</SubmitButton>
        </form>
      ))}
      {rows.map((r) => (
        <form key={`d-${r.id}`} action={deleteTaxonomy} className="flex items-center gap-2 text-sm text-muted-foreground">
          <input type="hidden" name="kind" value={kind} /><input type="hidden" name="id" value={r.id} />
          <span className="min-w-40">{r.name}</span><ConfirmButton />
        </form>
      ))}
      <form action={saveTaxonomy} className="mt-2 flex flex-wrap gap-2 border-t border-border pt-3">
        <input type="hidden" name="kind" value={kind} />
        <input autoComplete="name" name="name" required placeholder={`New ${title.slice(0, -1).toLowerCase()}`} className={`${inputCls} max-w-52`} />
        {parents && <div className="w-44"><SearchableSelect name="parentId" options={parents} placeholder="Parent" /></div>}
        {kind === "category" && <input aria-label="Category image URL" autoComplete="url" name="image" placeholder="Tile image URL (optional)" className={`${inputCls} max-w-64`} />}
        <SubmitButton admin>Add</SubmitButton>
      </form>
    </div>
  </Card>;
}
export default async function TaxonomyPage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const { saved } = await searchParams; const db = getDb();
  const [cats, brs, tgs] = await Promise.all([db.select().from(categories), db.select().from(brands), db.select().from(tags)]);
  return <div><PageHeader title="Categories, brands & tags" /><SavedBanner saved={saved} />
    <div className="grid gap-4 lg:grid-cols-2">
      <Section title="Categories" kind="category" rows={cats} parents={cats.map((c) => ({ value: c.id, label: c.name }))} />
      <Section title="Brands" kind="brand" rows={brs} />
      <Section title="Tags" kind="tag" rows={tgs} />
    </div></div>;
}
