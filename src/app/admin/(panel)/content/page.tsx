import { requireStaffPage } from "@/server/auth/session";
import Link from "next/link";
import { asc } from "drizzle-orm";
import { ExternalLink } from "lucide-react";
import { getDb } from "@/server/db";
import { cmsPages, contentBlocks } from "@/server/db/schema";
import { deleteCmsPage, deleteContentBlock, saveCmsPage, saveContentBlock } from "@/server/admin/actions";
import { ensureLegalPages } from "@/server/content/legal-seed";
import { LEGAL_SLUGS } from "@/features/content/legal-pages";
import { Badge, Card, ConfirmButton, EmptyState, Field, PageHeader, SavedBanner, inputCls, SubmitButton } from "@/components/admin/ui";
import { RowEditor } from "@/components/admin/list-ui";
import { adminButtonClasses } from "@/components/ui/classes";
export const dynamic = "force-dynamic";
export const metadata = { title: "Content" };
const TYPES = [["hero", "Hero slide"], ["section", "Homepage section"], ["testimonial", "Testimonial"], ["location", "Store location"], ["banner", "Banner"]] as const;
const typeLabel = (t: string) => TYPES.find(([v]) => v === t)?.[1] ?? t;

function PageFields({ page }: { page?: typeof cmsPages.$inferSelect }) {
  return (
    <form action={saveCmsPage} className="grid gap-3">
      {page && <input type="hidden" name="id" value={page.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Title" required>
          <input name="title" required defaultValue={page?.title ?? ""} className={inputCls} placeholder="e.g. About us" />
        </Field>
        <Field label="Slug (URL)" hint="Lowercase words with hyphens. Leave empty to generate from the title.">
          <input autoComplete="off" name="slug" defaultValue={page?.slug ?? ""} className={inputCls} placeholder="about-us" />
        </Field>
      </div>
      <Field label="Content" hint="Formatting: ## heading, - bullet list, 1. numbered list, **bold**, [link text](/shop), ![alt](image-url).">
        <textarea name="body" rows={6} defaultValue={page?.body ?? ""} className={inputCls} />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="SEO title"><input name="seoTitle" defaultValue={page?.seoTitle ?? ""} className={inputCls} /></Field>
        <Field label="Status">
          <select name="status" defaultValue={page?.status ?? "draft"} className={inputCls}>
            <option value="published">Published</option><option value="draft">Draft</option>
          </select>
        </Field>
      </div>
      <Field label="SEO description">
        <textarea name="seoDescription" rows={2} defaultValue={page?.seoDescription ?? ""} className={inputCls} />
      </Field>
      <div><SubmitButton admin>{page ? "Save page" : "Add page"}</SubmitButton></div>
    </form>
  );
}

function BlockFields({ block }: { block?: typeof contentBlocks.$inferSelect }) {
  return (
    <form action={saveContentBlock} encType="multipart/form-data" className="grid gap-3">
      {block && <input type="hidden" name="id" value={block.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Type">
          <select name="type" defaultValue={block?.type ?? "hero"} className={inputCls}>
            {TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </Field>
        <Field label="Title" required>
          <input name="title" required defaultValue={block?.title ?? ""} className={inputCls} />
        </Field>
      </div>
      <Field label="Text">
        <textarea name="body" rows={3} defaultValue={block?.body ?? ""} className={inputCls} />
      </Field>
      {block?.image && (
        <img src={block.image} alt="" className="h-24 w-full rounded-lg object-cover" />
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Link"><input autoComplete="url" type="url" name="link" defaultValue={block?.link ?? ""} placeholder="https://… or /shop" className={inputCls} /></Field>
        <Field label="Image URL"><input autoComplete="url" type="url" name="image" defaultValue={block?.image ?? ""} placeholder="https://…" className={inputCls} /></Field>
        <Field label="Upload image instead"><input name="imageFile" type="file" accept="image/*" className="min-h-11 w-full text-sm" /></Field>
        <Field label="Sort order" hint="Lower numbers show first within the same type.">
          <input name="sortOrder" type="number" step="1" defaultValue={block?.sortOrder ?? 0} className={inputCls} />
        </Field>
      </div>
      <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
        <input type="checkbox" name="active" defaultChecked={block?.active ?? true} className="h-5 w-5" /> Active (visible on storefront)
      </label>
      <div><SubmitButton admin>{block ? "Save block" : "Add block"}</SubmitButton></div>
    </form>
  );
}

export default async function ContentPage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  await requireStaffPage("manager"); // page guard matches action guard
  const { saved } = await searchParams;
  // Legal/policy defaults must be listed (and editable) here even on a
  // store where the storefront has not seeded them yet.
  await ensureLegalPages();
  const db = getDb();
  const [pages, blocks] = await Promise.all([
    db.select().from(cmsPages).orderBy(asc(cmsPages.title)),
    db.select().from(contentBlocks).orderBy(asc(contentBlocks.type), asc(contentBlocks.sortOrder), asc(contentBlocks.title)),
  ]);
  return (
    <div>
      <PageHeader title="Content" /><SavedBanner saved={saved} />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card title={`Pages (${pages.length})`}>
          <p className="mb-3 text-sm text-muted-foreground">
            Store pages including the legal/policy pages. Edit any page inline; drafts stay hidden from customers.
          </p>
          <div className="grid gap-3">
            {pages.map((p) => (
              <RowEditor key={p.id} title={p.title}
                meta={`/pages/${p.slug}`}
                badge={(
                  <span className="flex flex-wrap gap-1.5">
                    {LEGAL_SLUGS.has(p.slug) && <Badge tone="info">Legal</Badge>}
                    <Badge tone={p.status === "published" ? "success" : "neutral"}>{p.status}</Badge>
                  </span>
                )}
                actions={(
                  <>
                    <Link href={`/pages/${p.slug}`} target="_blank" rel="noreferrer"
                      className={adminButtonClasses("ghost", "px-3")} aria-label={`Preview ${p.title}`}>
                      <ExternalLink size={15} aria-hidden /> Preview
                    </Link>
                    <form action={deleteCmsPage}>
                      <input type="hidden" name="id" value={p.id} />
                      <ConfirmButton title={`Delete “${p.title}”?`}
                        body={LEGAL_SLUGS.has(p.slug)
                          ? "This is a legal/policy page. Deleting it removes it from the store; the default text will be re-added automatically."
                          : "The page is removed from the store. This cannot be undone."} />
                    </form>
                  </>
                )}>
                <PageFields page={p} />
              </RowEditor>
            ))}
            {pages.length === 0 && (
              <EmptyState title="No pages yet" body="Add your first page below — for example an About page." />
            )}
            <div className="border-t border-border pt-4">
              <h3 className="mb-3 text-sm font-bold">Add a page</h3>
              <PageFields />
            </div>
          </div>
        </Card>
        <Card title={`Homepage blocks (${blocks.length})`}>
          <p className="mb-3 text-sm text-muted-foreground">
            Hero: title is the headline, text is the sub-line, image fills the banner, link is the
            Shop now destination. Add several hero slides for a carousel. A banner block shows as
            the promo strip under the hero.
          </p>
          <div className="grid gap-3">
            {blocks.map((b) => (
              <RowEditor key={b.id} title={b.title}
                meta={`${typeLabel(b.type)} · order ${b.sortOrder}`}
                badge={<Badge tone={b.active ? "success" : "neutral"}>{b.active ? "Active" : "Hidden"}</Badge>}
                actions={(
                  <form action={deleteContentBlock}>
                    <input type="hidden" name="id" value={b.id} />
                    <ConfirmButton title={`Delete “${b.title}”?`} body="This block is removed from the homepage." />
                  </form>
                )}>
                <BlockFields block={b} />
              </RowEditor>
            ))}
            {blocks.length === 0 && (
              <EmptyState title="No homepage blocks yet"
                body="Add a hero slide below so the homepage opens with your best offer." />
            )}
            <div className="border-t border-border pt-4">
              <h3 className="mb-3 text-sm font-bold">Add a block</h3>
              <BlockFields />
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
