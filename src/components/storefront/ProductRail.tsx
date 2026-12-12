"use client";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { ProductSummary } from "@/features/catalog/types";
import { ProductCard } from "./ProductCard";

/**
 * Horizontal product carousel: swipe on mobile, arrow buttons on desktop.
 * Arrows render only when the rail actually overflows; an empty rail
 * renders nothing. Mobile matches the grid frame (6px edge, 6px gap,
 * 46vw cards) so images stay king; sm+ returns to container gutters.
 */
export function ProductRail({ products, label }: { products: ProductSummary[]; label: string }) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [overflows, setOverflows] = useState(false);
  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    const measure = () => setOverflows(el.scrollWidth > el.clientWidth + 4);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [products.length]);
  if (products.length === 0) return null;
  const scrollBy = (dir: 1 | -1) => {
    const el = trackRef.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: "smooth" });
  };
  const btn = "hidden h-10 w-10 place-items-center rounded-md border border-border-strong hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring md:grid";
  return (
    <div className="relative min-w-0 max-w-full">
      {overflows && (
        <div className="mb-2 hidden justify-end gap-2 md:flex">
          <button type="button" aria-label={`Scroll ${label} back`} onClick={() => scrollBy(-1)} className={btn}><ChevronLeft size={18} /></button>
          <button type="button" aria-label={`Scroll ${label} forward`} onClick={() => scrollBy(1)} className={btn}><ChevronRight size={18} /></button>
        </div>
      )}
      <div ref={trackRef} role="region" aria-label={label} tabIndex={0}
        className="-mx-4 flex snap-x snap-mandatory [touch-action:pan-x_pan-y] gap-1.5 overflow-x-auto px-1.5 pb-2 [scrollbar-width:none] focus-visible:outline-2 focus-visible:outline-ring sm:-mx-6 sm:gap-4 sm:px-6 lg:-mx-8 lg:px-8 [&::-webkit-scrollbar]:hidden">
        {products.map((p) => (
          <div key={p.id} className="w-[46vw] max-w-60 shrink-0 snap-start sm:w-52 sm:max-w-none lg:w-60 xl:w-64">
            <ProductCard product={p} />
          </div>
        ))}
      </div>
    </div>
  );
}
