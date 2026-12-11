import type { Facet } from "@/server/catalog/queries";
import { SORT_MODES } from "@/server/catalog/queries";
import { formatMoney } from "@/lib/money";

interface Props {
  categories: (Facet & { id: string; parentId: string | null })[];
  brands: Facet[]; tags: Facet[]; price: { min: number; max: number };
  current: Record<string, string | string[] | undefined>;
}
function has(current: Props["current"], key: string, value: string): boolean {
  const v = current[key];
  return Array.isArray(v) ? v.includes(value) : v === value;
}
/** Archive filter panel: plain GET form (works without JS), searchable brand/tag facets. */
export function ArchiveFilters({ categories, brands, tags, price, current }: Props) {
  const roots = categories.filter((c) => !c.parentId);
  const childrenOf = (id: string) => categories.filter((c) => c.parentId === id);
  const inputCls = "w-full rounded-md border border-border bg-background px-3 py-2 text-sm";
  return (
    <form method="get" action="/shop" className="space-y-6 text-sm">
      <div>
        <label className="font-semibold" htmlFor="archive-q">Search in results</label>
        <input id="archive-q" name="q" defaultValue={typeof current.q === "string" ? current.q : ""} placeholder="Search products" className={`${inputCls} mt-2`} />
      </div>
      <div>
        <p className="font-semibold">Category</p>
        <ul className="mt-2 space-y-1.5">
          <li><label className="flex gap-2"><input type="radio" name="category" value="" defaultChecked={!current.category} /> All <span className="text-muted-foreground">({categories.filter(c=>!c.parentId).reduce((n,c)=>n+c.count,0)})</span></label></li>
          {roots.map((c) => (
            <li key={c.id}>
              <label className="flex gap-2 font-medium"><input type="radio" name="category" value={c.slug} defaultChecked={current.category === c.slug} /> {c.name} <span className="font-normal text-muted-foreground">({c.count})</span></label>
              {childrenOf(c.id).length > 0 && (
                <ul className="ml-6 mt-1 space-y-1">
                  {childrenOf(c.id).map((ch) => (
                    <li key={ch.id}><label className="flex gap-2"><input type="radio" name="category" value={ch.slug} defaultChecked={current.category === ch.slug} /> {ch.name} <span className="text-muted-foreground">({ch.count})</span></label></li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      </div>
      <div>
        <p className="font-semibold">Brand</p>
        <input name="brand-q" placeholder="Search brands" aria-label="Search brands" className={`${inputCls} mt-2`}
          onChange={undefined} data-facet-search="brand" />
        <ul className="mt-2 space-y-1.5" data-facet-list="brand">
          {brands.map((b) => (
            <li key={b.slug} data-facet-item={b.name.toLowerCase()}>
              <label className="flex gap-2"><input type="checkbox" name="brand" value={b.slug} defaultChecked={has(current, "brand", b.slug)} /> {b.name} <span className="text-muted-foreground">({b.count})</span></label>
            </li>
          ))}
        </ul>
      </div>
      <div>
        <p className="font-semibold">Tags</p>
        <input name="tag-q" placeholder="Search tags" aria-label="Search tags" className={`${inputCls} mt-2`} data-facet-search="tag" />
        <ul className="mt-2 space-y-1.5" data-facet-list="tag">
          {tags.map((t) => (
            <li key={t.slug} data-facet-item={t.name.toLowerCase()}>
              <label className="flex gap-2"><input type="checkbox" name="tag" value={t.slug} defaultChecked={has(current, "tag", t.slug)} /> {t.name} <span className="text-muted-foreground">({t.count})</span></label>
            </li>
          ))}
        </ul>
      </div>
      <div>
        <p className="font-semibold">Price ({formatMoney(price.min)} – {formatMoney(price.max)})</p>
        <div className="mt-2 flex items-center gap-2">
          <input name="min" type="number" min={0} placeholder="Min ৳" aria-label="Minimum price in taka" className={inputCls}
            defaultValue={typeof current.min === "string" ? current.min : ""} />
          <span>–</span>
          <input name="max" type="number" min={0} placeholder="Max ৳" aria-label="Maximum price in taka" className={inputCls}
            defaultValue={typeof current.max === "string" ? current.max : ""} />
        </div>
      </div>
      <div>
        <label className="font-semibold" htmlFor="archive-sort">Sort by</label>
        <select id="archive-sort" name="sort" defaultValue={typeof current.sort === "string" ? current.sort : "default"} className={`${inputCls} mt-2`}>
          {SORT_MODES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
      </div>
      <div>
        <label className="font-semibold" htmlFor="archive-view">View</label>
        <select id="archive-view" name="view" defaultValue={typeof current.view === "string" ? current.view : "grid"} className={`${inputCls} mt-2`}>
          <option value="grid">Grid</option><option value="list">List</option>
        </select>
      </div>
      {current.sale ? <input type="hidden" name="sale" value="1" /> : null}
      <button className="w-full rounded-full bg-brand py-2.5 font-semibold text-brand-foreground">Apply filters</button>
      <a href="/shop" className="block text-center font-medium underline">Clear all</a>
      <script dangerouslySetInnerHTML={{ __html: `
        document.querySelectorAll('[data-facet-search]').forEach(function(inp){
          inp.addEventListener('input',function(){
            var q=inp.value.toLowerCase();
            document.querySelectorAll('[data-facet-list="'+inp.dataset.facetSearch+'"] [data-facet-item]').forEach(function(li){
              li.style.display=li.dataset.facetItem.includes(q)?'':'none';
            });
          });
        });` }} />
    </form>
  );
}
