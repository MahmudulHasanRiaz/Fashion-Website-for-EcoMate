import { requireStaffPage } from "@/server/auth/session";
import Link from "next/link";
import { asc } from "drizzle-orm";
import { ExternalLink } from "lucide-react";
import { getDb } from "@/server/db";
import { cmsPages, contentBlocks } from "@/server/db/schema";
import { deleteCmsPage, deleteContentBlock, saveCmsPage, saveContentBlock, saveSiteContent } from "@/server/admin/actions";
import { loadStoreConfig } from "@/server/settings/load";
import { SITE_CONTENT_GROUPS, type SiteContent } from "@/features/content/site-content";
import { heroImageSrc } from "@/components/storefront/HeroCarousel";
import { ensureLegalPages } from "@/server/content/legal-seed";
import { LEGAL_SLUGS } from "@/features/content/legal-pages";
import { AdminEmptyState, Badge, Card, ConfirmButton, Field, PageHeader, SavedBanner, btnCompactCls, checkboxCls, checkboxRowCls, inputCls, selectCls, textareaCls, SubmitButton } from "@/components/admin/ui";
import { RowEditor } from "@/components/admin/list-ui";
import { MediaPicker } from "@/components/admin/MediaPicker";
import { LinkField } from "@/components/admin/link-field";
export const dynamic = "force-dynamic";
export const metadata = { title: "Content" };
const TYPES = [["hero", "Hero slide"], ["section", "Homepage section"], ["testimonial", "Testimonial"], ["location", "Store location"], ["banner", "Banner"]] as const;
const typeLabel = (t: string) => TYPES.find(([v]) => v === t)?.[1] ?? t;

function PageFields({ page }: { page?: typeof cmsPages.$inferSelect }) {
  return (
    <form action={saveCmsPage} className="grid min-w-0 gap-3 [&>*]:min-w-0">
      {page && <input type="hidden" name="id" value={page.id} />}
      <div className="grid min-w-0 gap-3 [&>*]:min-w-0 sm:grid-cols-2">
        <Field label="Title" required>
          <input name="title" required defaultValue={page?.title ?? ""} className={inputCls} placeholder="e.g. About us" />
        </Field>
        <Field label="Slug (URL)" hint="Lowercase words with hyphens. Leave empty to generate from the title.">
          <input autoComplete="off" name="slug" defaultValue={page?.slug ?? ""} className={inputCls} placeholder="about-us" />
        </Field>
      </div>
      <Field label="Content" hint="Formatting: ## heading, - bullet list, 1. numbered list, **bold**, [link text](/shop), ![alt](image-url).">
        <textarea name="body" rows={6} defaultValue={page?.body ?? ""} className={textareaCls} />
      </Field>
      <div className="grid min-w-0 gap-3 [&>*]:min-w-0 sm:grid-cols-2">
        <Field label="SEO title"><input name="seoTitle" defaultValue={page?.seoTitle ?? ""} className={inputCls} /></Field>
        <Field label="Status">
          <select name="status" defaultValue={page?.status ?? "draft"} className={selectCls}>
            <option value="published">Published</option><option value="draft">Draft</option>
          </select>
        </Field>
      </div>
      <Field label="SEO description">
        <textarea name="seoDescription" rows={2} defaultValue={page?.seoDescription ?? ""} className={textareaCls} />
      </Field>
      <div><SubmitButton admin>{page ? "Save page" : "Add page"}</SubmitButton></div>
    </form>
  );
}

function BlockFields({ block }: { block?: typeof contentBlocks.$inferSelect }) {
  const heroWarnings = block?.type === "hero" ? [
    ...(block.title.trim().length > 60
      ? [`Headline is ${block.title.trim().length} characters — over 60 it shrinks and wraps. Shorter reads more premium.`] : []),
    ...((block.body ?? "").trim().length > 140
      ? [`Sub-line is ${(block.body ?? "").trim().length} characters — aim for about 90 so the hero stays clean.`] : []),
    ...(!block.image
      ? ["No image set — the hero shows the designed gradient panel. Add a landscape image (1600 × 900px+) for a photo banner."] : []),
    ...(block.image && !heroImageSrc(block.image)
      ? ["This is a bundled demo placeholder image — it is never shown behind hero text, so the gradient panel renders instead. Upload a real landscape photo to use a photo banner."] : []),
  ] : [];
  return (
    <form action={saveContentBlock} encType="multipart/form-data" className="grid min-w-0 gap-3 [&>*]:min-w-0">
      {heroWarnings.length > 0 && (
        <div role="note" className="rounded-lg border border-warning bg-warning-surface px-3.5 py-2.5 text-sm leading-relaxed">
          {heroWarnings.map((w) => <p key={w}>{w}</p>)}
        </div>
      )}
      {block && <input type="hidden" name="id" value={block.id} />}
      <div className="grid min-w-0 gap-3 [&>*]:min-w-0 sm:grid-cols-2">
        <Field label="Type">
          <select name="type" defaultValue={block?.type ?? "hero"} className={selectCls}>
            {TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </Field>
        <Field label="Title" required>
          <input name="title" required defaultValue={block?.title ?? ""} className={inputCls} />
        </Field>
      </div>
      <Field label="Text">
        <textarea name="body" rows={3} defaultValue={block?.body ?? ""} className={textareaCls} />
      </Field>
      {block?.image && (
        <img src={block.image} alt="" className="h-24 w-full rounded-lg object-cover" />
      )}
      <div className="grid min-w-0 gap-3 [&>*]:min-w-0 sm:grid-cols-2">
        <LinkField name="link" defaultValue={block?.link ?? ""} className="sm:col-span-2" />
        <MediaPicker name="image" label="Image" defaultValue={block?.image ?? ""} />
        <Field label="Sort order" hint="Lower numbers show first within the same type.">
          <input name="sortOrder" type="number" step="1" defaultValue={block?.sortOrder ?? 0} className={`${inputCls} tabular-nums`} />
        </Field>
      </div>
      <label className={checkboxRowCls}>
        <input type="checkbox" name="active" defaultChecked={block?.active ?? true} className={checkboxCls} /> Active (visible on storefront)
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
  const [pages, blocks, config] = await Promise.all([
    db.select().from(cmsPages).orderBy(asc(cmsPages.title)).limit(500),
    db.select().from(contentBlocks).orderBy(asc(contentBlocks.type), asc(contentBlocks.sortOrder), asc(contentBlocks.title)).limit(500),
    loadStoreConfig(),
  ]);
  return (
    <div>
      <PageHeader title="Content" /><SavedBanner saved={saved} />
      <div className="grid grid-cols-1 items-start gap-4 [&>*]:min-w-0 lg:grid-cols-2">
        <Card title={`Pages (${pages.length})`}>
          <p className="mb-3 text-sm text-muted-foreground">
            Store pages including the legal/policy pages. Edit any page inline; drafts stay hidden from customers.
          </p>
          <div className="grid min-w-0 gap-3 [&>*]:min-w-0">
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
                      className={btnCompactCls("ghost", "shrink-0")} aria-label={`Preview ${p.title}`}>
                      <ExternalLink size={16} aria-hidden /><span className="hidden min-[420px]:inline">Preview</span>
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
              <AdminEmptyState title="No pages yet" body="Add your first page below — for example an About page." />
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
          <div className="mb-3 rounded-lg border border-border bg-surface px-3.5 py-3 text-sm leading-relaxed">
            <p className="font-bold">Hero guide — for a clean, premium banner</p>
            <ul className="mt-1.5 list-disc space-y-1 pl-5 text-muted-foreground">
              <li><strong className="text-foreground">Image:</strong> landscape, at least 1600 × 900px (16:9). Keep the subject centre or right — headline text sits bottom-left over a dark overlay, so light or dark photos both stay readable. No text baked into the image. No image is fine too: a designed gradient panel shows instead.</li>
              <li><strong className="text-foreground">Headline:</strong> aim for 30 characters or fewer (e.g. “Eid Collection 2026”). Up to 60 still looks good; longer headlines shrink and wrap.</li>
              <li><strong className="text-foreground">Sub-line:</strong> one short sentence, about 90 characters max (e.g. “Cash on delivery, easy size exchange.”).</li>
              <li><strong className="text-foreground">Link:</strong> where the button goes — <code>/shop</code>, <code>/shop?sale=1</code> or <code>/shop?category=women</code>. The button label follows the link automatically.</li>
            </ul>
          </div>
          <div className="grid min-w-0 gap-3 [&>*]:min-w-0">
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
              <AdminEmptyState title="No homepage blocks yet"
                body="Add a hero slide below so the homepage opens with your best offer." />
            )}
            <div className="border-t border-border pt-4">
              <h3 className="mb-3 text-sm font-bold">Add a block</h3>
              <BlockFields />
            </div>
          </div>
        </Card>
      </div>
      <div className="mt-4">
        <Card title="Site copy">
          <p className="mb-3 text-sm text-muted-foreground">
            Every merchant text on the storefront — announcement, hero, trust strip, homepage
            headings, footer, delivery/COD lines, contact page and empty states. Clear a field
            to hide that element. Your edits are never overwritten by defaults or demo data.
          </p>
          <SiteCopyForm content={config.content} />
        </Card>
      </div>
    </div>
  );
}

function SiteCopyForm({ content }: { content: SiteContent }) {
  return (
    <form action={saveSiteContent} className="grid gap-2">
      {SITE_CONTENT_GROUPS.map((group, gi) => (
        <details key={group.id} open={gi === 0} className="rounded-lg border border-border">
          <summary className="flex min-h-11 cursor-pointer items-center px-3.5 text-sm font-bold">
            {group.title}
          </summary>
          <div className="grid gap-3 border-t border-border px-3.5 py-3">
            <p className="text-xs text-muted-foreground">{group.description}</p>
            <div className="grid min-w-0 gap-3 [&>*]:min-w-0 sm:grid-cols-2">
              {group.fields.map((field) => (
                <Field key={field.key} label={field.label} hint={field.hint}
                  className={field.multiline ? "sm:col-span-2" : undefined}>
                  {field.multiline ? (
                    <textarea name={field.key} rows={2} maxLength={field.maxLength}
                      defaultValue={content[field.key]} className={textareaCls} />
                  ) : (
                    <input name={field.key} maxLength={field.maxLength}
                      defaultValue={content[field.key]} className={inputCls} />
                  )}
                </Field>
              ))}
            </div>
          </div>
        </details>
      ))}
      <div><SubmitButton admin>Save site copy</SubmitButton></div>
    </form>
  );
}
