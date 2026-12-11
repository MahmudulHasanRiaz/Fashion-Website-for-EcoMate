import type { Facet } from "@/server/catalog/queries";
import { formatMoney } from "@/lib/money";
import { buttonClasses, inputCls, labelCls } from "@/components/ui/classes";

interface Props {
  categories: (Facet & { id: string; parentId: string | null })[];
  brands: Facet[]; tags: Facet[]; price: { min: number; max: number };
  current: Record<string, string | string[] | undefined>;
  currencySymbol?: string;
}
function has(current: Props["current"], key: string, value: string): boolean {
  const v = current[key];
  return Array.isArray(v) ? v.includes(value) : v === value;
}
const rowCls = "flex min-h-11 cursor-pointer items-center gap-2 rounded-md px-2 transition-colors duration-(--motion-fast) hover:bg-surface";
const summaryCls = "flex min-h-11 cursor-pointer list-none items-center justify-between font-semibold [&::-webkit-details-marker]:hidden";

/**
 * Archive filter panel — rendered ONCE. On mobile/tablet it lives in a
 * drawer, on desktop in the sticky sidebar (see ShopFilters shell).
 * Plain GET form (works without JS); facet search is progressive enhancement.
 * Sort/view live in the toolbar above results, not here.
 */
export function ArchiveFilters({ categories, brands, tags, price, current, currencySymbol }: Props) {
  const roots = categories.filter((c) => !c.parentId);
  const childrenOf = (id: string) => categories.filter((c) => c.parentId === id);
  const activeCategory = typeof current.category === "string" ? current.category : "";
  const rootHasActive = (root: (typeof roots)[number]) =>
    activeCategory === root.slug || childrenOf(root.id).some((ch) => ch.slug === activeCategory);
  const facetSection = (title: string, name: "brand" | "tag", facets: Facet[]) => (
    <details open className="border-t border-border pt-4">
      <summary className={summaryCls}>{title}<span aria-hidden className="text-muted-foreground">▾</span></summary>
      {facets.length > 5 && (
        <input placeholder={`Search ${title.toLowerCase()}`} aria-label={`Search ${title.toLowerCase()}`}
          className={`${inputCls} mt-2`} data-facet-search={name} />
      )}
      <ul className="mt-2 max-h-60 space-y-0.5 overflow-y-auto pr-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" data-facet-list={name}>
        {facets.map((f) => (
          <li key={f.slug} data-facet-item={f.name.toLowerCase()}>
            <label className={rowCls}>
              <input type="checkbox" className="h-5 w-5 shrink-0" name={name} value={f.slug} defaultChecked={has(current, name, f.slug)} />
              <span className="min-w-0 flex-1 truncate">{f.name}</span>
              <span className="tabular-nums text-muted-foreground">({f.count})</span>
            </label>
          </li>
        ))}
      </ul>
    </details>
  );
  return (
    // key: inputs are uncontrolled (defaultChecked/defaultValue); remounting
    // on param change prevents stale filter state after category navigation.
    <form key={JSON.stringify(current)} method="get" action="/shop" className="space-y-5 text-sm">
      <div>
        <label className={labelCls} htmlFor="archive-q">Search in results</label>
        <input autoComplete="off" id="archive-q" name="q" type="search"
          defaultValue={typeof current.q === "string" ? current.q : ""}
          placeholder="Search products" className={inputCls} />
      </div>
      <details open>
        <summary className={summaryCls}>Category<span aria-hidden className="text-muted-foreground">▾</span></summary>
        <ul className="mt-2 max-h-80 space-y-0.5 overflow-y-auto pr-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <li>
            <label className={rowCls}>
              <input type="radio" className="h-5 w-5 shrink-0" name="category" value="" defaultChecked={!current.category} />
              <span className="min-w-0 flex-1">All categories</span>
              <span className="tabular-nums text-muted-foreground">({roots.reduce((n, c) => n + c.count, 0)})</span>
            </label>
          </li>
          {roots.map((c) => {
            const children = childrenOf(c.id);
            return (
              <li key={c.id}>
                <label className={`${rowCls} font-medium`}>
                  <input type="radio" className="h-5 w-5 shrink-0" name="category" value={c.slug} defaultChecked={activeCategory === c.slug} />
                  <span className="min-w-0 flex-1 truncate">{c.name}</span>
                  <span className="font-normal tabular-nums text-muted-foreground">({c.count})</span>
                </label>
                {children.length > 0 && (
                  <details open={rootHasActive(c)} className="ml-7">
                    <summary className="flex min-h-8 cursor-pointer list-none items-center text-xs font-medium text-muted-foreground [&::-webkit-details-marker]:hidden">
                      Subcategories ▾
                    </summary>
                    <ul className="space-y-0.5">
                      {children.map((ch) => (
                        <li key={ch.id}>
                          <label className={rowCls}>
                            <input type="radio" className="h-5 w-5 shrink-0" name="category" value={ch.slug} defaultChecked={activeCategory === ch.slug} />
                            <span className="min-w-0 flex-1 truncate">{ch.name}</span>
                            <span className="tabular-nums text-muted-foreground">({ch.count})</span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </li>
            );
          })}
        </ul>
      </details>
      {brands.length > 0 && facetSection("Brand", "brand", brands)}
      {tags.length > 0 && facetSection("Tags", "tag", tags)}
      {price.max > 0 && (
        <details open className="border-t border-border pt-4">
          <summary className={summaryCls}>Price<span aria-hidden className="text-muted-foreground">▾</span></summary>
          <p className="mt-1 text-xs tabular-nums text-muted-foreground">{formatMoney(price.min, currencySymbol)} – {formatMoney(price.max, currencySymbol)}</p>
          <div className="mt-2 flex items-center gap-2">
            <label className="min-w-0 flex-1">
              <span className="sr-only">Minimum price in taka</span>
              <input name="min" type="number" min={0} step={1} inputMode="numeric" placeholder="Min ৳" className={inputCls}
                defaultValue={typeof current.min === "string" ? current.min : ""} />
            </label>
            <span aria-hidden>–</span>
            <label className="min-w-0 flex-1">
              <span className="sr-only">Maximum price in taka</span>
              <input name="max" type="number" min={0} step={1} inputMode="numeric" placeholder="Max ৳" className={inputCls}
                defaultValue={typeof current.max === "string" ? current.max : ""} />
            </label>
          </div>
          <p className="mt-1.5 text-xs text-muted-foreground">Leave a box empty for no limit.</p>
        </details>
      )}
      {typeof current.sort === "string" && current.sort ? <input type="hidden" name="sort" value={current.sort} /> : null}
      {current.view === "list" ? <input type="hidden" name="view" value="list" /> : null}
      {current.sale ? <input type="hidden" name="sale" value="1" /> : null}
      <div className="sticky bottom-0 flex gap-2 bg-background pb-1 pt-2 lg:static">
        <button className={buttonClasses("primary", "min-w-0 flex-1")}>Apply filters</button>
        <a href="/shop" className={buttonClasses("outline", "shrink-0")}>Clear all</a>
      </div>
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
