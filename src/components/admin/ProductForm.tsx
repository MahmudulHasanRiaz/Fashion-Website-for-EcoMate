import { saveProduct } from "@/server/admin/actions";
import { Card, Field, SearchableSelect, inputCls } from "./ui";
import { SubmitButton } from "@/components/ui/button";

interface Opt { value: string; label: string }
export interface ProductFormData {
  id?: string; name: string; slug: string; sku: string; description: string;
  categoryId: string; brandId: string; status: string; price: number; compareAtPrice: number | null;
  sizes: string; colours: string; stockQty: number; isFeatured: boolean; tagIds: string[];
  seoTitle: string; seoDescription: string;
}
export function ProductForm({ data, categories, brands, tags }: { data: ProductFormData; categories: Opt[]; brands: Opt[]; tags: Opt[] }) {
  return (
    <form action={saveProduct} className="grid gap-4 lg:grid-cols-3">
      <input type="hidden" name="id" value={data.id ?? ""} />
      <div className="grid gap-4 lg:col-span-2">
        <Card title="Product">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Name"><input autoComplete="name" name="name" required defaultValue={data.name} className={inputCls} /></Field>
            <Field label="SKU"><input name="sku" defaultValue={data.sku} className={inputCls} /></Field>
            <Field label="Slug"><input name="slug" defaultValue={data.slug} className={inputCls} /></Field>
            <Field label="Status">
              <select name="status" defaultValue={data.status} className={inputCls}>
                <option value="draft">Draft</option><option value="published">Published</option>
              </select>
            </Field>
          </div>
          <div className="mt-3"><Field label="Description"><textarea name="description" rows={4} defaultValue={data.description} className={inputCls} /></Field></div>
        </Card>
        <Card title="Variants & stock">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Sizes (comma separated)"><input name="sizes" defaultValue={data.sizes} placeholder="S, M, L, XL" className={inputCls} /></Field>
            <Field label="Colours (comma separated)"><input aria-label="Black, White" name="colours" defaultValue={data.colours} placeholder="Black, White" className={inputCls} /></Field>
            <Field label="Price (৳)"><input name="price" type="number" step="0.01" min="0" placeholder="e.g. 1450" defaultValue={data.price > 0 ? data.price / 100 : ""} className={inputCls} /></Field>
            <Field label="Compare-at price (৳)"><input name="compareAtPrice" type="number" step="0.01" min="0" defaultValue={data.compareAtPrice ? data.compareAtPrice / 100 : ""} className={inputCls} /></Field>
            <Field label="Stock quantity (per variant)"><input name="stockQty" type="number" min="0" step="1" placeholder="0" defaultValue={data.stockQty > 0 ? data.stockQty : ""} className={inputCls} /></Field>
            <label className="flex items-end gap-2 pb-2 text-sm font-medium"><input type="checkbox" name="isFeatured" defaultChecked={data.isFeatured} /> Featured</label>
          </div>
        </Card>
        <Card title="SEO">
          <div className="grid gap-3">
            <Field label="SEO title"><input name="seoTitle" defaultValue={data.seoTitle} className={inputCls} /></Field>
            <Field label="SEO description"><textarea name="seoDescription" rows={2} defaultValue={data.seoDescription} className={inputCls} /></Field>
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
                  <label key={tag.value} className="flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border border-border-strong px-3 py-1 text-xs font-medium transition-colors duration-(--motion-fast) hover:bg-surface has-checked:border-brand has-checked:bg-surface">
                    <input type="checkbox" name="tagIds" value={tag.value} defaultChecked={data.tagIds.includes(tag.value)} />{tag.label}
                  </label>
                ))}
                {tags.length === 0 && <span className="text-xs text-muted-foreground">No tags yet.</span>}
              </div>
            </Field>
          </div>
        </Card>
        <Card title="Image">
          <div className="grid gap-3">
            <Field label="Upload image"><input name="image" type="file" accept="image/*" className="text-sm" /></Field>
            <Field label="Or image URL"><input autoComplete="url" name="imageUrl" className={inputCls} placeholder="https://…" /></Field>
          </div>
        </Card>
        <SubmitButton admin>Save product</SubmitButton>
      </div>
    </form>
  );
}
