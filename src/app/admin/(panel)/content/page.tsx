import { asc } from "drizzle-orm";
import { getDb } from "@/server/db";
import { cmsPages, contentBlocks } from "@/server/db/schema";
import { deleteCmsPage, deleteContentBlock, saveCmsPage, saveContentBlock } from "@/server/admin/actions";
import { Card, ConfirmButton, PageHeader, SavedBanner, inputCls, SubmitButton } from "@/components/admin/ui";
export const dynamic = "force-dynamic";
export const metadata = { title: "Content" };
const TYPES = [["hero", "Hero slide"], ["section", "Homepage section"], ["testimonial", "Testimonial"], ["location", "Store location"], ["banner", "Banner"]] as const;
export default async function ContentPage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const { saved } = await searchParams; const db = getDb();
  const [pages, blocks] = await Promise.all([
    db.select().from(cmsPages).orderBy(asc(cmsPages.title)),
    db.select().from(contentBlocks).orderBy(asc(contentBlocks.type), asc(contentBlocks.sortOrder)),
  ]);
  return <div><PageHeader title="Content" /><SavedBanner saved={saved} />
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Pages (CMS)"><p className="mb-3 text-xs text-muted-foreground">Formatting: ## heading, - bullet list, 1. numbered list, **bold**, [link text](/shop), ![alt](image-url). Legal pages are editable here like any page.</p>
        <div className="grid gap-4">
          {pages.map((p) => <form key={p.id} action={saveCmsPage} className="grid gap-2 border-b border-border pb-4">
            <input type="hidden" name="id" value={p.id} />
            <div className="flex gap-2"><input name="title" defaultValue={p.title} className={inputCls} /><input name="slug" defaultValue={p.slug} className={inputCls} /></div>
            <textarea name="body" rows={3} defaultValue={p.body} className={inputCls} />
            <div className="flex items-center gap-2">
              <select name="status" defaultValue={p.status} className={`${inputCls} max-w-36`}><option value="published">Published</option><option value="draft">Draft</option></select>
              <SubmitButton admin>Save</SubmitButton>
            </div></form>)}
          {pages.map((p) => <form key={`d${p.id}`} action={deleteCmsPage} className="flex items-center gap-2 text-sm">
            <input type="hidden" name="id" value={p.id} /><span className="min-w-40">/pages/{p.slug}</span><ConfirmButton /></form>)}
          <form action={saveCmsPage} className="grid gap-2 border-t border-border pt-4">
            <div className="flex gap-2"><input aria-label="New page title" name="title" required placeholder="New page title" className={inputCls} /><input aria-label="Slug" autoComplete="off" name="slug" placeholder="slug" className={inputCls} /></div>
            <textarea aria-label="Page content" name="body" rows={3} placeholder="Page content" className={inputCls} />
            <SubmitButton admin>Add page</SubmitButton>
          </form>
        </div>
      </Card>
      <Card title="Hero, sections, testimonials, locations, banners"><p className="mb-3 text-xs text-muted-foreground">Hero: title is the headline, text is the sub-line, image fills the banner, link is the Shop now destination. Add several hero slides for a carousel. A banner block shows as the promo strip under the hero.</p>
        <div className="grid gap-4">
          {blocks.map((b) => <form key={b.id} action={saveContentBlock} encType="multipart/form-data" className="grid gap-2 border-b border-border pb-4">
            <input type="hidden" name="id" value={b.id} />
            <div className="flex gap-2">
              <select name="type" defaultValue={b.type} className={`${inputCls} max-w-44`}>{TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
              <input name="title" defaultValue={b.title} className={inputCls} />
            </div>
            <textarea name="body" rows={2} defaultValue={b.body ?? ""} className={inputCls} />
            <div className="flex flex-wrap gap-2">
              <input aria-label="Link" autoComplete="url" name="link" defaultValue={b.link ?? ""} placeholder="Link" className={`${inputCls} max-w-52`} />
              <input aria-label="Image URL" autoComplete="url" name="image" defaultValue={b.image ?? ""} placeholder="Image URL" className={`${inputCls} max-w-52`} />
              <input name="sortOrder" type="number" defaultValue={b.sortOrder} className={`${inputCls} max-w-24`} />
              <label className="flex items-center gap-1.5 text-sm"><input type="checkbox" name="active" defaultChecked={b.active} /> Active</label>
              <SubmitButton admin>Save</SubmitButton>
            </div></form>)}
          {blocks.map((b) => <form key={`d${b.id}`} action={deleteContentBlock} className="flex items-center gap-2 text-sm">
            <input type="hidden" name="id" value={b.id} /><span className="min-w-40 capitalize">{b.type}: {b.title}</span><ConfirmButton /></form>)}
          <form action={saveContentBlock} encType="multipart/form-data" className="grid gap-2 border-t border-border pt-4">
            <div className="flex gap-2">
              <select name="type" className={`${inputCls} max-w-44`}>{TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
              <input aria-label="Title" name="title" required placeholder="Title" className={inputCls} />
            </div>
            <textarea aria-label="Text" name="body" rows={2} placeholder="Text" className={inputCls} />
            <div className="flex flex-wrap gap-2">
              <input aria-label="Link" autoComplete="url" name="link" placeholder="Link" className={`${inputCls} max-w-52`} />
              <input name="imageFile" type="file" accept="image/*" className="text-sm" />
              <label className="flex items-center gap-1.5 text-sm"><input type="checkbox" name="active" defaultChecked /> Active</label>
              <SubmitButton admin>Add block</SubmitButton>
            </div>
          </form>
        </div>
      </Card>
    </div></div>;
}
