import Link from "next/link";
import { ProductCard } from "@/components/storefront/ProductCard";
import { categoryTree, listProducts } from "@/server/catalog/queries";
import { loadStoreConfig } from "@/server/settings/load";
import { activeBlocks } from "@/server/content/queries";
export const dynamic = "force-dynamic";
export default async function HomePage() {
  const [config, categories, featured, newest, heroes, sections, testimonials] = await Promise.all([
    loadStoreConfig(), categoryTree(),
    listProducts({ sort: "featured", perPage: 4 }),
    listProducts({ sort: "newest", perPage: 8 }),
    activeBlocks("hero"), activeBlocks("section"), activeBlocks("testimonial"),
  ]);
  const hero = heroes[0];
  const roots = categories.filter((c) => !c.parentId);
  return (
    <div className="mx-auto max-w-7xl px-4">
      <section className="mt-4 grid min-h-[52svh] place-items-center rounded-2xl bg-surface px-6 text-center">
        <div>
          <p className="text-sm font-semibold uppercase tracking-widest text-accent">{hero?.title ?? "New season"}</p>
          <h1 className="mt-2 text-4xl font-bold tracking-tight sm:text-5xl">{hero?.body ?? "Wear it your way"}</h1>
          <p className="mx-auto mt-3 max-w-md text-muted-foreground">Fresh fashion for women, men and kids at {config.storeName}. Cash on delivery, easy exchange.</p>
          <Link href={hero?.link ?? "/shop"} className="mt-6 inline-block rounded-full bg-brand px-7 py-3 text-sm font-semibold text-brand-foreground">Shop now</Link>
        </div>
      </section>
      {roots.length > 0 && (
        <section className="mt-10">
          <h2 className="text-xl font-bold">Shop by category</h2>
          <div className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-4">
            {roots.map((c) => (
              <Link key={c.id} href={`/shop?category=${c.slug}`} className="product-image grid place-items-end rounded-lg bg-surface p-3 text-sm font-semibold">
                <span>{c.name}<span className="block text-xs font-normal text-muted-foreground">{c.count} products</span></span>
              </Link>
            ))}
          </div>
        </section>
      )}
      {featured.items.length > 0 && (
        <section className="mt-12">
          <h2 className="text-xl font-bold">Featured</h2>
          <div className="mt-4 grid grid-cols-2 gap-4 md:grid-cols-4">
            {featured.items.map((p) => <ProductCard key={p.id} product={p} />)}
          </div>
        </section>
      )}
      {sections.map((sec) => (
        <section key={sec.id} className="mt-12 rounded-2xl bg-surface px-6 py-10 text-center">
          <h2 className="text-2xl font-bold">{sec.title}</h2>
          {sec.body && <p className="mx-auto mt-2 max-w-md text-muted-foreground">{sec.body}</p>}
          {sec.link && <Link href={sec.link} className="mt-4 inline-block rounded-full bg-brand px-6 py-2.5 text-sm font-semibold text-brand-foreground">Explore</Link>}
        </section>
      ))}
      <section className="mt-12">
        <div className="flex items-baseline justify-between">
          <h2 className="text-xl font-bold">New in</h2>
          <Link href="/shop" className="text-sm font-medium underline">View all</Link>
        </div>
        {newest.items.length === 0
          ? <p className="mt-4 text-sm text-muted-foreground">Products will appear here once the catalogue is ready.</p>
          : <div className="mt-4 grid grid-cols-2 gap-4 md:grid-cols-4">{newest.items.map((p) => <ProductCard key={p.id} product={p} />)}</div>}
      </section>
      {testimonials.length > 0 && (
        <section className="mt-14">
          <h2 className="text-xl font-bold">Loved by customers</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            {testimonials.map((t) => <figure key={t.id} className="rounded-xl border border-border p-4">
              <blockquote className="text-sm">{t.body}</blockquote>
              <figcaption className="mt-2 text-sm font-semibold">{t.title}</figcaption></figure>)}
          </div>
        </section>
      )}
    </div>
  );
}