export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden className={`animate-pulse rounded-md bg-surface-hover motion-reduce:animate-none ${className}`} />;
}
export function ProductGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div role="status" aria-label="Loading products" className="mx-auto max-w-7xl px-4 py-8">
      <Skeleton className="h-9 w-48" />
      <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: count }).map((_, i) => (
          <div key={i}><Skeleton className="product-image w-full" /><Skeleton className="mt-3 h-4 w-3/4" /><Skeleton className="mt-2 h-4 w-1/3" /></div>
        ))}
      </div>
    </div>
  );
}
export function PageSkeleton({ label = "Loading" }: { label?: string }) {
  return (
    <div role="status" aria-label={label} className="mx-auto max-w-7xl px-4 py-8">
      <Skeleton className="h-9 w-56" />
      <Skeleton className="mt-4 h-4 w-full max-w-xl" />
      <Skeleton className="mt-2 h-4 w-full max-w-md" />
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-36" />)}
      </div>
    </div>
  );
}
export function HomeSkeleton() {
  return (
    <div role="status" aria-label="Loading home" className="mx-auto max-w-7xl px-4 py-4">
      <Skeleton className="-mx-4 min-h-[320px] w-[calc(100%+2rem)] rounded-none sm:mx-0 sm:min-h-[400px] sm:w-full sm:rounded-lg md:min-h-[56svh]" />
      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-20 rounded-xl" />)}
      </div>
      <Skeleton className="mt-12 h-8 w-56" />
      <div className="mt-4 grid grid-cols-2 gap-4 md:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i}><Skeleton className="product-image w-full" /><Skeleton className="mt-3 h-4 w-3/4" /></div>
        ))}
      </div>
    </div>
  );
}
export function ProductDetailSkeleton() {
  return (
    <div role="status" aria-label="Loading product" className="mx-auto grid max-w-7xl gap-8 px-4 py-8 lg:grid-cols-2">
      <Skeleton className="product-image w-full rounded-2xl" />
      <div>
        <Skeleton className="h-9 w-3/4" /><Skeleton className="mt-3 h-6 w-32" />
        <Skeleton className="mt-6 h-11 w-full" /><Skeleton className="mt-3 h-11 w-full" />
        <Skeleton className="mt-6 h-4 w-full max-w-md" /><Skeleton className="mt-2 h-4 w-full max-w-sm" />
      </div>
    </div>
  );
}
export function FormSkeleton({ label = "Loading" }: { label?: string }) {
  return (
    <div role="status" aria-label={label} className="mx-auto max-w-3xl px-4 py-8">
      <Skeleton className="h-9 w-48" />
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="mt-5"><Skeleton className="h-4 w-32" /><Skeleton className="mt-2 h-11 w-full" /></div>
      ))}
      <Skeleton className="mt-6 h-11 w-40 rounded-full" />
    </div>
  );
}
export function ListSkeleton({ label = "Loading" }: { label?: string }) {
  return (
    <div role="status" aria-label={label} className="mx-auto max-w-4xl px-4 py-8">
      <Skeleton className="h-9 w-48" />
      {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="mt-4 h-24 rounded-xl" />)}
    </div>
  );
}
