"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { saveProduct } from "@/server/admin/actions";
import { AdminAlert, Card, Field, SearchableSelect, checkboxCls, fileInputCls, inputCls, selectCls, textareaCls } from "./ui";
import { GuardedForm } from "./guarded-form";
import { MediaPicker } from "./MediaPicker";
import { imageAssignmentValue } from "@/features/catalog/variant-images";
import { sortSizes, sortVariantsBySize } from "@/features/catalog/size-order";

interface Opt { value: string; label: string }
export interface ProductImage { id: string; url: string; colour?: string | null; variantId?: string | null }
export interface ProductFormData {
  id?: string; name: string; slug: string; sku: string; description: string;
  categoryId: string; brandId: string; status: string; price: number; compareAtPrice: number | null;
  sizes: string; colours: string; stockQty: number; isFeatured: boolean; tagIds: string[]; costPrice?: number | null;
  seoTitle: string; seoDescription: string; source?: string;
  variants?: { id: string; size: string | null; colour: string | null; price: number; stockQty: number }[];
}
const splitList = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean);

export function ProductForm({ data, categories, brands, tags, images = [], error, currencySymbol }: {
  data: ProductFormData; categories: Opt[]; brands: Opt[]; tags: Opt[];
  images?: ProductImage[]; error?: string; currencySymbol: string;
}) {
  const [sizes, setSizes] = useState(data.sizes);
  const [colours, setColours] = useState(data.colours);
  const [status, setStatus] = useState(data.status);
  const [price, setPrice] = useState(data.price > 0 ? String(data.price / 100) : "");
  const [newPreviews, setNewPreviews] = useState<string[]>([]);
  const readOnly = data.source === "ecomate";
  const combos = useMemo(() => {
    const s = sortSizes(splitList(sizes)); const c = splitList(colours);
    return (s.length ? s : ["—"]).flatMap((size) => (c.length ? c : ["—"]).map((colour) => ({ size, colour })));
  }, [sizes, colours]);
  const priceMissing = status === "published" && !(Number(price) > 0);
  // Smart variant images: assign each photo to a colour (usual), one exact
  // variant, or leave shared. Options follow the colours typed above.
  const assignOptions = (
    <>
      <option value="">All colours (shared)</option>
      {splitList(colours).map((c) => (
        <option key={`colour:${c}`} value={`colour:${c}`}>{c}</option>
      ))}
      {(data.variants ?? [])
        .filter((v) => v.size && v.colour)
        .map((v) => (
          <option key={`variant:${v.id}`} value={`variant:${v.id}`}>
            {v.colour} / {v.size} only
          </option>
        ))}
    </>
  );
  const assignSelectCls = "min-h-11 w-full min-w-0 rounded-md border border-border-strong bg-background px-1.5 text-xs";
  return (
    <div>
      <Link href="/admin/products"
        className="mb-4 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
        <ArrowLeft size={16} aria-hidden /> Back to products
      </Link>
      {readOnly && (
        <AdminAlert tone="info">
          This product is synced from EcoMate and stays sellable here. Edit it in EcoMate — changes sync back automatically.
        </AdminAlert>
      )}
      {error && <AdminAlert tone="danger">{error}</AdminAlert>}
      <GuardedForm action={saveProduct} encType="multipart/form-data"
        saveLabel={data.id ? "Save product" : "Create product"}
        cancelHref="/admin/products" cancelLabel="Cancel">
        <input type="hidden" name="id" value={data.id ?? ""} />
        <fieldset disabled={readOnly} className="grid gap-4 disabled:opacity-70 lg:grid-cols-3">
          <div className="grid content-start gap-4 lg:col-span-2">
            <Card title="Product">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Name" required><input autoComplete="off" name="name" required defaultValue={data.name} className={inputCls} /></Field>
                <Field label="SKU" hint="Leave empty to generate from the name."><input autoComplete="off" name="sku" defaultValue={data.sku} className={inputCls} /></Field>
                <Field label="Slug (URL)" hint="Leave empty to generate from the name."><input autoComplete="off" name="slug" defaultValue={data.slug} className={inputCls} /></Field>
                <Field label="Status" hint="New products start as draft until you publish.">
                  <select name="status" value={status} onChange={(e) => setStatus(e.target.value)} className={selectCls}>
                    <option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option>
                  </select>
                </Field>
              </div>
              <div className="mt-3"><Field label="Description"><textarea name="description" rows={4} defaultValue={data.description} className={textareaCls} /></Field></div>
            </Card>
            <Card title="Variants & stock">
              <p className="mb-3 text-sm text-muted-foreground">
                Every size × colour combination becomes a variant. Existing variants keep
                their own price and stock below — saving never resets them. Leave sizes or
                colours empty if the product has none.
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Sizes (comma separated)"><input name="sizes" value={sizes} onChange={(e) => setSizes(e.target.value)} placeholder="S, M, L, XL" className={inputCls} /></Field>
                <Field label="Colours (comma separated)"><input name="colours" value={colours} onChange={(e) => setColours(e.target.value)} placeholder="Black, White" className={inputCls} /></Field>
                <Field label={`Price (${currencySymbol})`} required={status === "published"}
                  error={priceMissing ? `A published product needs a price above ${currencySymbol}0 — otherwise it is saved as draft.` : undefined}>
                  <input name="price" type="number" step="0.01" max="1000000" min="0" inputMode="decimal" placeholder="e.g. 1450"
                    value={price} onChange={(e) => setPrice(e.target.value)}
                    aria-invalid={priceMissing || undefined} className={`${inputCls} tabular-nums`} />
                </Field>
                <Field label={`Compare-at price (${currencySymbol})`} hint="Shown struck through when higher than the price.">
                  <input name="compareAtPrice" type="number" step="0.01" max="1000000" min="0" inputMode="decimal" defaultValue={data.compareAtPrice ? data.compareAtPrice / 100 : ""} className={`${inputCls} tabular-nums`} />
                </Field>
                <Field label={`Cost price (${currencySymbol})`} hint="Private. Never shown to customers.">
                  <input name="costPrice" type="number" step="0.01" max="1000000" min="0" inputMode="decimal" placeholder="Optional"
                    defaultValue={data.costPrice ? data.costPrice / 100 : ""} className={`${inputCls} tabular-nums`} />
                </Field>
                <Field label="Stock quantity (per variant)">
                  <input name="stockQty" type="number" min="0" step="1" inputMode="numeric" placeholder="0" defaultValue={data.stockQty > 0 ? data.stockQty : ""} className={`${inputCls} tabular-nums`} />
                </Field>
                <label className="flex min-h-11 items-center gap-2 self-end text-sm font-medium">
                  <input type="checkbox" name="isFeatured" defaultChecked={data.isFeatured} className={checkboxCls} /> Featured
                </label>
              </div>
              {(data.variants?.length ?? 0) > 0 && (
                <div className="mt-3 grid gap-2">
                  <p className="text-sm font-semibold">Per-variant price &amp; stock</p>
                  {sortVariantsBySize(data.variants!).map((v, i) => (
                    <div key={v.id}
                      className={`grid grid-cols-[minmax(0,1fr)_6.5rem_5.5rem] items-end gap-2 sm:grid-cols-[minmax(0,1fr)_110px_110px] ${i > 0 ? "[&_label>span:first-child]:sr-only" : ""}`}>
                      <span className="truncate pb-2.5 text-sm" title={[v.size, v.colour].filter(Boolean).join(" / ") || "Default"}>
                        {[v.size, v.colour].filter(Boolean).join(" / ") || "Default"}
                      </span>
                      <Field label={`Price (${currencySymbol})`}>
                        <input name={`variantPrice_${v.id}`} type="number" min="0" step="0.01" max="1000000" inputMode="decimal"
                          defaultValue={v.price / 100} className={`${inputCls} text-right tabular-nums`} />
                      </Field>
                      <Field label="Stock">
                        <input name={`variantStock_${v.id}`} type="number" min="0" step="1" inputMode="numeric"
                          defaultValue={v.stockQty} className={`${inputCls} text-right tabular-nums`} />
                      </Field>
                    </div>
                  ))}
                </div>
              )}
              <div className="mt-3 rounded-lg bg-surface p-3" aria-live="polite">
                <p className="text-sm font-semibold tabular-nums">{combos.length} variant{combos.length === 1 ? "" : "s"} will be saved</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {combos.slice(0, 24).map((c, i) => (
                    <span key={i} className="max-w-full truncate rounded-md border border-border-strong bg-background px-2.5 py-1 text-xs font-medium">
                      {[c.size, c.colour].filter((x) => x !== "—").join(" / ") || "Default"}
                    </span>
                  ))}
                  {combos.length > 24 && <span className="px-1 py-1 text-xs text-muted-foreground">+{combos.length - 24} more</span>}
                </div>
              </div>
            </Card>
          </div>
          <div className="grid content-start gap-4">
            <Card title="Organise">
              <div className="grid gap-3">
                <Field label="Category"><SearchableSelect name="categoryId" options={categories} defaultValue={data.categoryId} placeholder="No category" /></Field>
                <Field label="Brand"><SearchableSelect name="brandId" options={brands} defaultValue={data.brandId} placeholder="No brand" /></Field>
                <Field label="Tags">
                  <div className="flex max-h-36 flex-wrap gap-2 overflow-auto">
                    {tags.map((tag) => (
                      <label key={tag.value} className="flex min-h-11 max-w-full cursor-pointer items-center gap-1.5 rounded-md border border-border-strong px-3 py-1 text-xs font-medium transition-colors duration-(--motion-fast) hover:bg-surface has-checked:border-brand has-checked:bg-surface">
                        <input type="checkbox" name="tagIds" value={tag.value} defaultChecked={data.tagIds.includes(tag.value)} className="h-4 w-4 shrink-0" /><span className="truncate">{tag.label}</span>
                      </label>
                    ))}
                    {tags.length === 0 && <span className="text-xs text-muted-foreground">No tags yet — add them under Categories.</span>}
                  </div>
                </Field>
              </div>
            </Card>
            <Card title={`Images (${images.length})`}>
              <div className="grid gap-3">
                {images.length > 0 && (
                  <ul className="grid grid-cols-3 gap-2">
                    {images.map((img) => (
                      <li key={img.id} className="grid content-start gap-1">
                        <img src={img.url} alt="" className="product-image w-full rounded-lg border border-border object-cover" />
                        <label className="grid gap-1 text-xs font-medium">
                          Shows for
                          <select name={`imageAssign_${img.id}`}
                            defaultValue={imageAssignmentValue({ colour: img.colour ?? null, variantId: img.variantId ?? null })}
                            className={assignSelectCls}>
                            {assignOptions}
                            {/* keep a stored link selectable even if its colour/variant was renamed away */}
                            {img.variantId && !(data.variants ?? []).some((v) => v.id === img.variantId) && (
                              <option value={`variant:${img.variantId}`}>Linked variant</option>
                            )}
                            {!img.variantId && img.colour && !splitList(colours).some((c) => c.toLowerCase() === img.colour!.toLowerCase()) && (
                              <option value={`colour:${img.colour}`}>{img.colour}</option>
                            )}
                          </select>
                        </label>
                        <label className="flex min-h-11 items-center gap-1.5 text-xs font-medium">
                          <input type="checkbox" name="removeMediaIds" value={img.id} className="h-4 w-4" /> Remove
                        </label>
                      </li>
                    ))}
                  </ul>
                )}
                {newPreviews.length > 0 && (
                  <div>
                    <p className="mb-1 text-xs font-medium text-muted-foreground">New images to upload</p>
                    <ul className="grid grid-cols-3 gap-2">
                      {newPreviews.map((src, i) => (
                        <li key={i}>
                          <img src={src} alt="" className="product-image w-full rounded-lg border border-accent object-cover" />
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                <Field label="New images show for" hint="Applies to uploads, library picks and the URL below. Colour photos jump to the front when that colour is selected on the product page.">
                  <select name="newImageAssign" defaultValue="" className={selectCls}>{assignOptions}</select>
                </Field>
                <Field label="Upload images" hint="Select one or more. The first image is the main product photo.">
                  <input name="image" type="file" accept="image/*" multiple className={fileInputCls}
                    onChange={(e) => {
                      newPreviews.forEach((u) => URL.revokeObjectURL(u));
                      setNewPreviews([...(e.target.files ?? [])].map((f) => URL.createObjectURL(f)));
                    }} />
                </Field>
                <MediaPicker name="imageUrl" multiple label="Or choose from media library"
                  hint="Picked images are added when you save." />
                <Field label="Or add image URL"><input autoComplete="url" type="url" name="imageUrl" className={inputCls} placeholder="https://…" /></Field>
              </div>
            </Card>
            <Card title="SEO">
              <div className="grid gap-3">
                <Field label="SEO title"><input name="seoTitle" defaultValue={data.seoTitle} className={inputCls} /></Field>
                <Field label="SEO description"><textarea name="seoDescription" rows={2} defaultValue={data.seoDescription} className={textareaCls} /></Field>
              </div>
            </Card>
          </div>
        </fieldset>
      </GuardedForm>
    </div>
  );
}
