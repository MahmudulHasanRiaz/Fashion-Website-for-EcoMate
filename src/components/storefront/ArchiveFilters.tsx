import type { Facet } from "@/server/catalog/queries";
import { SORT_MODES } from "@/server/catalog/queries";
import { formatMoney } from "@/lib/money";

interface Props {
  categories: (Facet & { id: string; parentId: string | null })[];
  brands: Facet[]; tags: Facet[]; price: { min: number; max: number };
  current: Record<string, string | string[] | undefined>;
  /** Unique id prefix — the panel renders twice (mobile + desktop). */
  idPrefix?: string;
}
function has(current: Props["current"], key: string, value: string): boolean {
  const v = current[key];
  return Array.isArray(v) ? v.includes(value) : v === value;
}
/** Archive filter panel: plain GET form (works without JS), searchable brand/tag facets. */
export function ArchiveFilters({ categories, brands, tags, price, current, idPrefix = "archive" }: Props) {
  const roots = categories.filter((c) => !c.parentId);
  const childrenOf = (id: string) => categories.filter((c) => c.parentId === id);
  const inputCls = "min-h-11 w-full rounded-md border border-border bg-background px-3 py-2 text-base outline-none focus-visible:outline-2 focus-visible:outline-brand";
  const rowCls = "flex min-h-11 cursor-pointer items-center gap-2";
  return (
    <form method="get" action="/shop" className="space-y-6 text-sm">
      <div>
        <label className="font-semibold" htmlFor={`${idPrefix}-q`}>Search in results</label>
        <input id={`${idPrefix}-q`} name="q" defaultValue={typeof current.q === "string" ? current.q : ""} placeholder="Search products" className={`${inputCls} mt-2`} />
      </div>
      <div>
        <p className="font-semibold">Category</p>
        <ul className="mt-2 space-y-1.5">
          <li><label className={rowCls}><input type="radio" className="h-5 w-5 shrink-0" name="category" value="" defaultChecked={!current.category} /> All <span className="text-muted-foreground">({categories.filter(c=>!c.parentId).reduce((n,c)=>n+c.count,0)})</span></label></li>
          {roots.map((c) => (
            <li key={c.id}>
              <label className={`${rowCls} font-medium`}><input type="radio" className="h-5 w-5 shrink-0" name="category" value={c.slug} defaultChecked={current.category === c.slug} /> {c.name} <span className="font-normal text-muted-foreground">({c.count})</span></label>
              {childrenOf(c.id).length > 0 && (
                <ul className="ml-6 mt-1 space-y-1">
                  {childrenOf(c.id).map((ch) => (
                    <li key={ch.id}><label className={rowCls}><input type="radio" className="h-5 w-5 shrink-0" name="category" value={ch.slug} defaultChecked={current.category === ch.slug} /> {ch.name} <span className="text-muted-foreground">({ch.count})</span></label></li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      </div>
      {brands.length > 0 && (
      <div>
        <p className="font-semibold">Brand</p>
        {brands.length > 5 && (
          <input placeholder="Search brands" aria-label="Search brands" className={`${inputCls} mt-2`}
            data-facet-search={`${idPrefix}-brand`} />
        )}
        <ul className="mt-2 space-y-1.5" data-facet-list={`${idPrefix}-brand`}>
          {brands.map((b) => (
            <li key={b.slug} data-facet-item={b.name.toLowerCase()}>
              <label className={rowCls}><input type="checkbox" className="h-5 w-5 shrink-0" name="brand" value={b.slug} defaultChecked={has(current, "brand", b.slug)} /> {b.name} <span className="text-muted-foreground">({b.count})</span></label>
            </li>
          ))}
        </ul>
      </div>
      )}
      {tags.length > 0 && (
      <div>
        <p className="font-semibold">Tags</p>
        {tags.length > 5 && (
          <input placeholder="Search tags" aria-label="Search tags" className={`${inputCls} mt-2`} data-facet-search={`${idPrefix}-tag`} />
        )}
        <ul className="mt-2 space-y-1.5" data-facet-list={`${idPrefix}-tag`}>
          {tags.map((t) => (
            <li key={t.slug} data-facet-item={t.name.toLowerCase()}>
              <label className={rowCls}><input type="checkbox" className="h-5 w-5 shrink-0" name="tag" value={t.slug} defaultChecked={has(current, "tag", t.slug)} /> {t.name} <span className="text-muted-foreground">({t.count})</span></label>
            </li>
          ))}
        </ul>
      </div>
      )}
      {price.max > 0 && (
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
      )}
      <div>
        <label className="font-semibold" htmlFor={`${idPrefix}-sort`}>Sort by</label>
        <select id={`${idPrefix}-sort`} name="sort" defaultValue={typeof current.sort === "string" ? current.sort : "default"} className={`${inputCls} mt-2`}>
          {SORT_MODES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
      </div>
      <div>
        <label className="font-semibold" htmlFor={`${idPrefix}-view`}>View</label>
        <select id={`${idPrefix}-view`} name="view" defaultValue={typeof current.view === "string" ? current.view : "grid"} className={`${inputCls} mt-2`}>
          <option value="grid">Grid</option><option value="list">List</option>
        </select>
      </div>
      {current.sale ? <input type="hidden" name="sale" value="1" /> : null}
      <button className="min-h-11 w-full rounded-full bg-brand py-2.5 font-semibold text-brand-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">Apply filters</button>
      <a href="/shop" className="flex min-h-11 items-center justify-center text-center font-medium underline">Clear all</a>
      <script dangerouslySetInnerHTML={{ __html: `
        document.querySelectorAll('[data-facet-search^="'+"PLACEHOLDER"]').forEach(function(inp){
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
