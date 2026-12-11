import Link from "next/link";
import { publishedPages } from "@/server/content/queries";
import { loadStoreConfig } from "@/server/settings/load";
import { ThemeToggle } from "@/components/ui/theme-toggle";

const linkCls = "flex min-h-11 items-center rounded-md transition-colors duration-(--motion-fast) hover:text-brand hover:underline";
export async function Footer() {
  const [config, pages] = await Promise.all([loadStoreConfig(), publishedPages()]);
  return (
    <footer className="mt-16 border-t border-border bg-surface/50 pb-24 md:pb-0">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 text-sm sm:grid-cols-3">
        <div>
          <p className="font-display text-base font-bold">{config.storeName}</p>
          <p className="mt-2 text-muted-foreground">Cash on delivery all over Bangladesh.</p>
          {config.storePhone ? (
            <a href={`tel:${config.storePhone.replace(/[^+\d]/g, "")}`} className={linkCls}>{config.storePhone}</a>
          ) : null}
          <div className="mt-2 flex items-center gap-2">
            <ThemeToggle />
            <span className="text-muted-foreground">Appearance</span>
          </div>
        </div>
        <nav aria-label="Help" className="flex flex-col">
          <p className="font-semibold">Help</p>
          <Link href="/orders" className={linkCls}>Track order</Link>
          <Link href="/contact" className={linkCls}>Contact</Link>
          <Link href="/wishlist" className={linkCls}>Wishlist</Link>
          <Link href="/account" className={linkCls}>Account</Link>
        </nav>
        <nav aria-label="Company" className="flex flex-col">
          <p className="font-semibold">Company</p>
          {pages.slice(0, 6).map((p) => <Link key={p.id} href={`/pages/${p.slug}`} className={linkCls}>{p.title}</Link>)}
          <Link href="/shop" className={linkCls}>Shop all</Link>
        </nav>
      </div>
    </footer>
  );
}
