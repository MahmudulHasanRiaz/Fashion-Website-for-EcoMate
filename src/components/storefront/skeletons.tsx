import { Skeleton } from "@/components/ui/skeleton";
import {
  containerContent, containerNarrow, containerTransactional, containerWide,
} from "./recipes";

/**
 * Per-page loading skeletons that mirror the real page geometry exactly
 * (same container, grid, gaps, radius) so nothing shifts when content
 * lands (alignment audit 2026-12-11 #15). Fill is bg-surface-hover via
 * the shared Skeleton primitive — visible in both themes.
 */

function ProductCards({ count, gridCls }: { count: number; gridCls: string }) {
  return (
    <div className={gridCls}>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="min-w-0">
          <Skeleton className="product-image w-full rounded-[2px] sm:rounded-md" />
          <div className="px-1 pt-1.5 sm:px-0 sm:pt-2">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="mt-1 h-4 w-1/3" />
          </div>
        </div>
      ))}
    </div>
  );
}
/** Shop grid geometry (cap xl:4 — cards never shrink at 2xl). */
const SHOP_GRID = "-mx-2.5 grid min-w-0 grid-cols-2 gap-x-1.5 gap-y-3 sm:mx-0 sm:grid-cols-3 sm:gap-x-4 sm:gap-y-7 xl:grid-cols-4 2xl:grid-cols-5";
/** PRODUCT_GRID geometry (home/search/wishlist). */
const WIDE_GRID = "-mx-2.5 grid min-w-0 grid-cols-2 gap-x-1.5 gap-y-3 sm:mx-0 sm:grid-cols-3 sm:gap-x-4 sm:gap-y-7 lg:grid-cols-4 xl:grid-cols-5";

export function HomePageSkeleton() {
  return (
    <div role="status" aria-label="Loading home" className={`${containerWide} pb-4`}>
      <Skeleton className="-mx-4 min-h-[21rem] w-[calc(100%+2rem)] rounded-none sm:mx-0 sm:mt-4 sm:min-h-[26rem] sm:w-full sm:rounded-lg lg:min-h-[min(54svh,31rem)]" />
      <div className="mt-4 grid grid-cols-2 border-y border-border md:mt-6 md:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="flex items-start gap-2.5 px-3 py-3.5 sm:px-4">
            <Skeleton className="mt-0.5 h-[18px] w-[18px] shrink-0" />
            <span className="min-w-0 flex-1">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="mt-1 h-3 w-1/2" />
            </span>
          </div>
        ))}
      </div>
      <section className="mt-6 md:mt-10">
        <Skeleton className="h-8 w-48" />
        <div className="-mx-2 mt-3 grid grid-cols-3 gap-1.5 sm:mx-0 sm:mt-4 sm:gap-4 lg:grid-cols-4 xl:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="aspect-square rounded-lg sm:aspect-[4/5]" />
          ))}
        </div>
      </section>
      <section className="mt-6 md:mt-10">
        <Skeleton className="h-8 w-40" />
        <ProductCards count={10} gridCls={`mt-3 ${WIDE_GRID}`} />
      </section>
    </div>
  );
}

export function ShopPageSkeleton() {
  return (
    <div role="status" aria-label="Loading shop" className={`${containerWide} py-4 sm:py-6`}>
      <Skeleton className="h-8 w-40" />
      <div className="flex items-center justify-between gap-4">
        <Skeleton className="h-9 w-36" />
        <Skeleton className="h-5 w-24" />
      </div>
      <div className="mt-3 flex gap-2 overflow-hidden">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-10 w-24 shrink-0 rounded-md" />
        ))}
      </div>
      <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-x-8 gap-y-3 sm:mt-4 sm:gap-y-4 lg:grid-cols-[240px_minmax(0,1fr)] 2xl:grid-cols-[260px_minmax(0,1fr)]">
        <div className="hidden lg:block">
          <Skeleton className="h-11 w-full" />
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="mt-2 h-11 w-full" />
          ))}
        </div>
        <div className="min-w-0 lg:col-start-2">
          <Skeleton className="h-9 w-full rounded-md sm:h-10" />
          <ProductCards count={8} gridCls={`mt-4 ${SHOP_GRID}`} />
        </div>
      </div>
    </div>
  );
}

export function SearchPageSkeleton() {
  return (
    <div role="status" aria-label="Loading search" className={`${containerWide} py-4 sm:py-6`}>
      <Skeleton className="h-9 w-32" />
      <div className="mt-4 flex gap-2">
        <Skeleton className="h-10 min-w-0 flex-1 rounded-md" />
        <Skeleton className="h-8 w-24 shrink-0 rounded-md sm:h-10" />
      </div>
      <ProductCards count={10} gridCls={`mt-6 ${WIDE_GRID}`} />
    </div>
  );
}

export function WishlistPageSkeleton() {
  return (
    <div role="status" aria-label="Loading wishlist" className={`${containerWide} py-4 sm:py-6`}>
      <Skeleton className="h-9 w-36" />
      <Skeleton className="mt-1 h-5 w-24" />
      <ProductCards count={5} gridCls={`mt-4 ${WIDE_GRID}`} />
    </div>
  );
}

export function ProductPageSkeleton() {
  return (
    <div role="status" aria-label="Loading product" className={`${containerWide} py-4 sm:py-6`}>
      <Skeleton className="mb-3 h-8 w-56" />
      <div className="grid gap-5 md:grid-cols-2 md:gap-8 mx-auto w-full max-w-6xl lg:grid-cols-[minmax(0,36rem)_minmax(0,30rem)] lg:justify-center lg:gap-12">
        <div className="min-w-0">
          <Skeleton className="product-image -mx-4 w-[calc(100%+2rem)] rounded-none sm:mx-0 sm:w-full sm:rounded-lg" />
          <div className="mt-3 hidden gap-2 sm:flex">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-16 w-12 shrink-0" />
            ))}
          </div>
        </div>
        <div>
          <Skeleton className="h-5 w-28" />
          <Skeleton className="mt-1 h-9 w-3/4" />
          <Skeleton className="mt-1.5 h-5 w-40" />
          <Skeleton className="mt-2 h-5 w-full" />
          <Skeleton className="mt-2.5 h-8 w-40" />
          <Skeleton className="mt-2 h-5 w-48" />
          <Skeleton className="mt-5 h-5 w-24" />
          <div className="mt-2 flex flex-wrap gap-2">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-11 w-14" />
            ))}
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-2.5">
            <Skeleton className="h-11 w-32 shrink-0" />
            <Skeleton className="h-11 min-w-32 flex-1" />
            <Skeleton className="h-11 min-w-32 flex-1" />
            <Skeleton className="h-11 w-11 shrink-0 rounded-md" />
          </div>
          <div className="mt-6 border-y border-border">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="my-2.5 h-5 w-2/3" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function CartRows({ count }: { count: number }) {
  return (
    <div>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="flex gap-3 border-b border-border py-3">
          <Skeleton className="product-image w-[72px] shrink-0 rounded-md" />
          <div className="min-w-0 flex-1">
            <Skeleton className="h-5 w-2/3" />
            <Skeleton className="mt-1 h-4 w-1/3" />
            <Skeleton className="mt-1 h-5 w-1/2" />
            <Skeleton className="mt-2 h-11 w-40" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function CartPageSkeleton() {
  return (
    <div role="status" aria-label="Loading bag" className={`${containerWide} py-4 sm:py-6`}>
      <Skeleton className="h-9 w-32" />
      <div className="mt-6 grid items-start gap-6 mx-auto w-full max-w-6xl lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-10">
        <CartRows count={3} />
        <Skeleton className="h-80 rounded-lg" />
      </div>
    </div>
  );
}

function FormFields({ count }: { count: number }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i}>
          <Skeleton className="mb-1.5 h-5 w-28" />
          <Skeleton className="h-11 w-full" />
        </div>
      ))}
    </div>
  );
}

export function CheckoutPageSkeleton() {
  return (
    <div role="status" aria-label="Loading checkout" className={`${containerWide} py-4 sm:py-6`}>
      <Skeleton className="h-7 w-32" />
      <Skeleton className="mb-4 mt-1 h-4 w-64 max-w-full" />
      <div className="grid items-start gap-5 mx-auto w-full max-w-6xl lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-10">
        <div className="space-y-5">
          <Skeleton className="h-11 w-full rounded-md lg:hidden" />
          <div><Skeleton className="mb-2.5 h-6 w-32" /><FormFields count={2} /></div>
          <div><Skeleton className="mb-2.5 h-6 w-40" /><FormFields count={2} />
            <Skeleton className="mt-3 h-16 w-full" /></div>
          <div>
            <Skeleton className="mb-2.5 h-6 w-24" />
            <Skeleton className="h-14 w-full rounded-lg" />
            <Skeleton className="mt-2 h-14 w-full rounded-lg" />
          </div>
          <Skeleton className="h-12 w-full" />
        </div>
        <Skeleton className="h-80 rounded-lg" />
      </div>
    </div>
  );
}

export function AccountPageSkeleton() {
  return (
    <div role="status" aria-label="Loading account" className={containerWide}>
      <div className="mx-auto max-w-sm py-8">
        <Skeleton className="h-9 w-32" />
        <Skeleton className="mt-1 h-5 w-64" />
        <div className="mt-6 space-y-4">
          <div><Skeleton className="mb-1.5 h-5 w-20" /><Skeleton className="h-11 w-full" /></div>
          <div><Skeleton className="mb-1.5 h-5 w-24" /><Skeleton className="h-11 w-full" /></div>
          <Skeleton className="h-11 w-full" />
        </div>
      </div>
    </div>
  );
}

export function TrackOrderPageSkeleton() {
  return (
    <div role="status" aria-label="Loading order tracking" className={`${containerNarrow} py-8 sm:py-10`}>
      <Skeleton className="h-9 w-52" />
      <Skeleton className="mt-1 h-5 w-72 max-w-full" />
      <div className="mt-6 space-y-4">
        <div><Skeleton className="mb-1.5 h-5 w-32" /><Skeleton className="h-11 w-full" /></div>
        <div><Skeleton className="mb-1.5 h-5 w-32" /><Skeleton className="h-11 w-full" /></div>
        <Skeleton className="h-11 w-36" />
      </div>
    </div>
  );
}

export function OrderPageSkeleton() {
  return (
    <div role="status" aria-label="Loading order" className={`${containerTransactional} py-6 sm:py-8`}>
      <Skeleton className="h-44 rounded-lg" />
      <Skeleton className="mt-4 h-56 rounded-lg" />
      <div className="mt-6 space-y-3">
        {Array.from({ length: 2 }).map((_, i) => (
          <div key={i} className="flex items-center gap-3">
            <Skeleton className="product-image w-12 shrink-0 rounded-md" />
            <div className="min-w-0 flex-1">
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="mt-1 h-4 w-1/3" />
            </div>
            <Skeleton className="h-5 w-16 shrink-0" />
          </div>
        ))}
      </div>
      <Skeleton className="mt-4 h-28 w-full" />
    </div>
  );
}

export function ContactPageSkeleton() {
  return (
    <div role="status" aria-label="Loading contact" className={`${containerContent} py-8 sm:py-10`}>
      <Skeleton className="h-9 w-44" />
      <Skeleton className="mt-2 h-5 w-full max-w-md" />
      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-32 rounded-lg" />
        ))}
      </div>
      <section className="mt-10">
        <Skeleton className="h-8 w-44" />
        <div className="mt-4 max-w-xl space-y-4">
          <FormFields count={2} />
          <div><Skeleton className="mb-1.5 h-5 w-32" /><Skeleton className="h-11 w-full" /></div>
          <div><Skeleton className="mb-1.5 h-5 w-24" /><Skeleton className="h-28 w-full" /></div>
          <Skeleton className="h-11 w-36" />
        </div>
      </section>
    </div>
  );
}

export function CmsPageSkeleton() {
  return (
    <div role="status" aria-label="Loading page" className={`${containerContent} py-8 sm:py-10`}>
      <Skeleton className="h-8 w-44" />
      <Skeleton className="h-9 w-64 max-w-full" />
      <div className="mt-6 grid max-w-[65ch] gap-4">
        <Skeleton className="h-5 w-full" />
        <Skeleton className="h-5 w-11/12" />
        <Skeleton className="h-5 w-4/5" />
        <Skeleton className="mt-2 h-7 w-48" />
        <Skeleton className="h-5 w-full" />
        <Skeleton className="h-5 w-3/4" />
      </div>
    </div>
  );
}
