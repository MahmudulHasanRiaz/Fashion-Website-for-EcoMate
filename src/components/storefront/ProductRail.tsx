"use client";
import { useRef } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { ProductSummary } from "@/features/catalog/types";
import { ProductCard } from "./ProductCard";

/** Horizontal product carousel: swipe on mobile, arrow buttons on desktop. */
export function ProductRail({ products, label }: { products: ProductSummary[]; label: string }) {
  const trackRef = useRef<HTMLDivElement>(null);
  const scrollBy = (dir: 1 | -1) => {
    const el = trackRef.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: "smooth" });
  };
  const btn = "hidden min-h-11 min-w-11 place-items-center rounded-full border border-border-strong hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring md:grid";
  return (
    <div className="relative">
      <div className="mb-2 hidden justify-end gap-2 md:flex">
        <button aria-label={`Scroll ${label} back`} onClick={() => scrollBy(-1)} className={btn}><ChevronLeft size={18} /></button>
        <button aria-label={`Scroll ${label} forward`} onClick={() => scrollBy(1)} className={btn}><ChevronRight size={18} /></button>
      </div>
      <div ref={trackRef} role="region" aria-label={label}
        className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:-mx-6 sm:gap-4 sm:px-6 lg:-mx-8 lg:px-8 [&::-webkit-scrollbar]:hidden">
        {products.map((p) => (
          <div key={p.id} className="w-[40vw] max-w-56 shrink-0 snap-start sm:w-52 lg:w-60">
            <ProductCard product={p} />
          </div>
        ))}
      </div>
    </div>
  );
}
