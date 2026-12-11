import Link from "next/link";
import { publishedPages } from "@/server/content/queries";
import { loadStoreConfig } from "@/server/settings/load";
export async function Footer() {
  const [config, pages] = await Promise.all([loadStoreConfig(), publishedPages()]);
  return (
    <footer className="mt-16 border-t border-border pb-24 md:pb-0">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 text-sm sm:grid-cols-3">
        <div><p className="font-bold">{config.storeName}</p>
          <p className="mt-2 text-muted-foreground">Cash on delivery all over Bangladesh.</p>
          {config.storePhone && <p className="mt-1">{config.storePhone}</p>}</div>
        <div className="flex flex-col gap-2"><p className="font-semibold">Help</p>
          <Link href="/orders">Track order</Link><Link href="/contact">Contact</Link><Link href="/wishlist">Wishlist</Link></div>
        <div className="flex flex-col gap-2"><p className="font-semibold">Company</p>
          {pages.slice(0, 6).map((p) => <Link key={p.id} href={`/pages/${p.slug}`}>{p.title}</Link>)}
          {pages.length === 0 && <span className="text-muted-foreground">Pages coming soon</span>}</div>
      </div>
    </footer>
  );
}
