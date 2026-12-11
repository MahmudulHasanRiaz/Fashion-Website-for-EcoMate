"use client";
import { useState } from "react";
import type { Facet } from "@/server/catalog/queries";
import { formatMoney } from "@/lib/money";
import { buttonClasses, inputCls, labelCls } from "@/components/ui/classes";
import { PRICE_BANDS, effectivePriceRange, priceBandLabel, type VariantFacet } from "@/features/shop/filter-params";
import { ColourChipFace } from "./ColourChip";
import { compareSizes } from "@/features/catalog/size-order";
import { Check, Plus } from "lucide-react";

interface Props {
  categories: (Facet & { id: string; parentId: string | null })[];
  brands: Facet[]; tags: Facet[]; price: { min: number; max: number };
  /** In-stock variant facets with product counts, category-scoped. */
  sizes: VariantFacet[]; colours: VariantFacet[];
  current: Record<string, string | string[] | undefined>;
  currencySymbol?: string;
  /** Clear-all destination that keeps category/sale context. */
  clearHref: string;
}
function has(current: Props["current"], key: string, value: string): boolean {
  const v = current[key];
  return Array.isArray(v) ? v.includes(value) : v === value;
}
const rowCls = "flex min-h-8 cursor-pointer items-center gap-2 rounded-md px-1.5 py-0.5 leading-tight transition-colors duration-(--motion-fast) hover:bg-surface";
const summaryCls = "flex min-h-8 cursor-pointer list-none items-center justify-between text-[13px] font-semibold sm:text-sm [&::-webkit-details-marker]:hidden";
const compactInput = `${inputCls} !h-8 rounded-md !text-[13px] sm:!h-9 sm:!text-sm`;

/**
 * Archive filter panel — rendered ONCE. On mobile/tablet it lives in a
 * drawer, on desktop in the sticky sidebar (see ShopFilters shell).
 * Plain GET form (works without JS); facet search is progressive enhancement.
 * Order follows the fashion task: category → size → colour → brand →
 * price bands → availability → tags (demoted, collapsed). Sort/view live
 * in the toolbar above results, not here.
 * Radius discipline: subtle rounded-md, compact 32px rows/inputs/chips.
 */
export function ArchiveFilters({ categories, brands, tags, price, sizes, colours, current, currencySymbol, clearHref }: Props) {
  const roots = categories.filter((c) => !c.parentId);
  const childrenOf = (id: string) => categories.filter((c) => c.parentId === id);
  const activeCategory = typeof current.category === "string" ? current.category : "";
  type CategoryNode = (typeof categories)[number];
  // Category tree, any depth: a row with children carries a "+" toggle
  // that expands its children inline, nested — no separate subcategory
  // section/label. Selecting the radio filters; the branch holding the
  // active category starts expanded.
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => {
    const open = new Set<string>();
    let node = categories.find((c) => c.slug === activeCategory);
    while (node?.parentId) {
      open.add(node.parentId);
      node = categories.find((c) => c.id === node!.parentId);
    }
    return open;
  });
  const toggleCategory = (id: string) => setExpanded((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const categoryRow = (node: CategoryNode, depth: number): React.ReactNode => {
    const children = childrenOf(node.id);
    const isOpen = expanded.has(node.id);
    return (
      <li key={node.id}>
        <div className="flex items-center">
          <label className={`${rowCls} min-w-0 flex-1 ${depth === 0 ? "font-medium" : ""}`}>
            <input type="radio" className="h-4 w-4 shrink-0" name="category" value={node.slug} defaultChecked={activeCategory === node.slug} />
            <span className="min-w-0 flex-1 truncate">{node.name}</span>
            <span className="font-normal tabular-nums text-muted-foreground">({node.count})</span>
          </label>
          {children.length > 0 ? (
            <button type="button" aria-expanded={isOpen}
              aria-label={`${isOpen ? "Hide" : "Show"} categories inside ${node.name}`}
              onClick={() => toggleCategory(node.id)}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors duration-(--motion-fast) hover:bg-surface hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
              <Plus size={15} aria-hidden className={`transition-transform duration-(--motion-fast) motion-reduce:transition-none ${isOpen ? "rotate-45" : ""}`} />
            </button>
          ) : <span aria-hidden className="w-8 shrink-0" />}
        </div>
        {children.length > 0 && isOpen && (
          <ul className="ml-3 border-l border-border pl-1">
            {children.map((ch) => categoryRow(ch, depth + 1))}
          </ul>
        )}
      </li>
    );
  };
  const { band: activeBand } = effectivePriceRange(current);
  const facetSection = (title: string, name: "brand" | "tag", facets: Facet[], open = true) => (
    <details open={open} className="border-t border-border pt-2">
      <summary className={summaryCls}>{title}<span aria-hidden className="text-muted-foreground">▾</span></summary>
      {facets.length > 5 && (
        <input placeholder={`Search ${title.toLowerCase()}`} aria-label={`Search ${title.toLowerCase()}`}
          className={`${compactInput} mt-1`} data-facet-search={name} />
      )}
      <ul className="mt-0.5 max-h-60 space-y-0 overflow-y-auto scroll-pb-2 pb-1 pr-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" data-facet-list={name}>
        {facets.map((f) => (
          <li key={f.slug} data-facet-item={f.name.toLowerCase()}>
            <label className={rowCls}>
              <input type="checkbox" className="h-4 w-4 shrink-0" name={name} value={f.slug} defaultChecked={has(current, name, f.slug)} />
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
    <form key={JSON.stringify(current)} method="get" action="/shop" className="min-w-0 space-y-2.5 text-[13px] sm:text-sm">
      <div>
        <label className={`${labelCls} !mb-1`} htmlFor="archive-q">Search in results</label>
        <input autoComplete="off" id="archive-q" name="q" type="search"
          defaultValue={typeof current.q === "string" ? current.q : ""}
          placeholder="Search products" className={compactInput} />
      </div>
      <details open>
        <summary className={summaryCls}>Category<span aria-hidden className="text-muted-foreground">▾</span></summary>
        <ul className="mt-0.5 max-h-80 space-y-0 overflow-y-auto scroll-pb-2 pb-1 pr-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <li className="flex items-center">
            <label className={`${rowCls} min-w-0 flex-1`}>
              <input type="radio" className="h-4 w-4 shrink-0" name="category" value="" defaultChecked={!current.category} />
              <span className="min-w-0 flex-1">All categories</span>
              <span className="tabular-nums text-muted-foreground">({roots.reduce((n, c) => n + c.count, 0)})</span>
            </label>
            <span aria-hidden className="w-8 shrink-0" />
          </li>
          {roots.map((c) => categoryRow(c, 0))}
        </ul>
      </details>

      {sizes.length > 0 && (
        <details open className="border-t border-border pt-2">
          <summary className={summaryCls}>Size<span aria-hidden className="text-muted-foreground">▾</span></summary>
          <ul className="mt-1 flex flex-wrap gap-1.5" aria-label="Filter by size">
            {[...sizes].sort((a, b) => compareSizes(a.value, b.value)).map((s) => (
              <li key={s.value}>
                <label className="cursor-pointer">
                  <input type="checkbox" name="size" value={s.value}
                    defaultChecked={has(current, "size", s.value)} className="peer sr-only" />
                  <span className="inline-flex h-8 min-w-10 items-center justify-center gap-1 rounded-md border border-border-strong px-2 font-medium transition-colors duration-(--motion-fast) hover:bg-surface peer-checked:border-brand peer-checked:bg-brand peer-checked:font-semibold peer-checked:text-brand-foreground peer-focus-visible:outline-2 peer-focus-visible:outline-ring">
                    {s.value}
                    <span className="text-[11px] font-normal tabular-nums opacity-70">{s.count}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </details>
      )}

      {colours.length > 0 && (
        <details open className="border-t border-border pt-2">
          <summary className={summaryCls}>Colour<span aria-hidden className="text-muted-foreground">▾</span></summary>
          <ul className="mt-1.5 flex max-h-60 flex-wrap gap-1.5 overflow-y-auto scroll-pb-2 pb-1 pr-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {colours.map((c) => (
              <li key={c.value} className="min-w-0 max-w-full">
                <label className="cursor-pointer" title={c.value}>
                  <input type="checkbox" className="peer sr-only" name="colour" value={c.value}
                    defaultChecked={has(current, "colour", c.value)} />
                  <span className="flex h-10 min-w-0 max-w-full items-center gap-1.5 overflow-hidden rounded-md border border-border bg-background pr-2 text-[13px] font-medium transition-colors duration-(--motion-fast) hover:border-border-strong peer-checked:border-brand peer-checked:ring-1 peer-checked:ring-brand peer-focus-visible:outline-2 peer-focus-visible:outline-ring [&_.chip-check]:opacity-0 peer-checked:[&_.chip-check]:opacity-100">
                    <ColourChipFace colour={c.value} image={c.image} />
                    <span className="min-w-0 truncate">{c.value}</span>
                    <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">{c.count}</span>
                    <span aria-hidden className="chip-check grid h-4 w-4 shrink-0 place-items-center rounded-full bg-brand text-brand-foreground transition-opacity duration-(--motion-fast)">
                      <Check size={11} strokeWidth={3} />
                    </span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </details>
      )}

      {brands.length > 0 && facetSection("Brand", "brand", brands)}

      {price.max > 0 && (
        <details open className="border-t border-border pt-2">
          <summary className={summaryCls}>Price<span aria-hidden className="text-muted-foreground">▾</span></summary>
          <ul className="mt-0.5 space-y-0">
            <li>
              <label className={rowCls}>
                <input type="radio" className="h-4 w-4 shrink-0" name="band" value="" defaultChecked={!activeBand} />
                <span className="min-w-0 flex-1">Any price</span>
              </label>
            </li>
            {PRICE_BANDS.map((b) => (
              <li key={b.id}>
                <label className={rowCls}>
                  <input type="radio" className="h-4 w-4 shrink-0" name="band" value={b.id}
                    defaultChecked={activeBand?.id === b.id} />
                  <span className="min-w-0 flex-1 tabular-nums">{priceBandLabel(b, currencySymbol)}</span>
                </label>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs tabular-nums text-muted-foreground">
            Or set your own ({formatMoney(price.min, currencySymbol)} – {formatMoney(price.max, currencySymbol)} in store):
          </p>
          <div className="mt-1.5 flex items-center gap-2">
            <label className="min-w-0 flex-1">
              <span className="sr-only">Minimum price in taka</span>
              <input name="min" type="number" min={0} step={1} inputMode="numeric" placeholder={`Min ${currencySymbol ?? "৳"}`} className={compactInput}
                defaultValue={typeof current.min === "string" ? current.min : ""} />
            </label>
            <span aria-hidden>–</span>
            <label className="min-w-0 flex-1">
              <span className="sr-only">Maximum price in taka</span>
              <input name="max" type="number" min={0} step={1} inputMode="numeric" placeholder={`Max ${currencySymbol ?? "৳"}`} className={compactInput}
                defaultValue={typeof current.max === "string" ? current.max : ""} />
            </label>
          </div>
          <p className="mt-1.5 text-xs text-muted-foreground">A typed range replaces the band above.</p>
        </details>
      )}

      <div className="border-t border-border pt-2">
        <label className={`${rowCls} font-semibold`}>
          <input type="checkbox" className="h-4 w-4 shrink-0" name="stock" value="1"
            defaultChecked={current.stock === "1"} />
          <span className="min-w-0 flex-1">In stock only</span>
        </label>
      </div>

      {/* Tags demoted: collapsed, last — shoppers filter by size/colour. */}
      {tags.length > 0 && facetSection("Tags", "tag", tags, false)}

      {typeof current.sort === "string" && current.sort ? <input type="hidden" name="sort" value={current.sort} /> : null}
      {current.view === "list" ? <input type="hidden" name="view" value="list" /> : null}
      {current.sale ? <input type="hidden" name="sale" value="1" /> : null}
      {/* Sticky action bar: full-bleed with a top edge so rows scrolling
          beneath read as covered, not overlapped; the scroll container's
          scroll-pb-24 (ShopFilters) lets the last row clear this bar. */}
      <div className="sticky bottom-0 -mx-4 flex items-center gap-2 border-t border-border bg-background px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2.5 shadow-[0_-10px_24px_rgb(0_0_0/0.08)] lg:static lg:mx-0 lg:border-0 lg:px-0 lg:pb-1 lg:pt-2 lg:shadow-none">
        <button className={buttonClasses("primary", "!h-9 min-w-0 flex-1 whitespace-nowrap rounded-md !px-4")}>Apply filters</button>
        <a href={clearHref} className={buttonClasses("outline", "!h-9 flex-none shrink-0 whitespace-nowrap rounded-md !px-4")}>Clear all</a>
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
