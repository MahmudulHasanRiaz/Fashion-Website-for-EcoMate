import Link from "next/link";
import { Banknote, RotateCcw, ShieldCheck, Truck } from "lucide-react";
import { ProductCard } from "@/components/storefront/ProductCard";
import { ProductRail } from "@/components/storefront/ProductRail";
import { HeroCarousel } from "@/components/storefront/HeroCarousel";
import { categoryTree, listProducts } from "@/server/catalog/queries";
import { loadStoreConfig } from "@/server/settings/load";
import { activeBlocks } from "@/server/content/queries";
import { buttonClasses } from "@/components/ui/classes";
import { EmptyState } from "@/components/ui/empty-state";
import { PRODUCT_GRID } from "@/features/catalog/types";
import { formatMoney } from "@/lib/money";
export const dynamic = "force-dynamic";

function SectionHeading({ title, href }: { title: string; href?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <h2>{title}</h2>
      {href ? <Link href={href} className="flex min-h-11 shrink-0 items-center text-sm font-semibold underline hover:text-brand">View all</Link> : null}
    </div>
  );
}

export default async function HomePage() {
  const [config, categories, featured, newest, bestSellers, heroes, banners, sections, testimonials] = await Promise.all([
    loadStoreConfig(), categoryTree(),
    listProducts({ sort: "featured", perPage: 10 }),
    listProducts({ sort: "newest", perPage: 10 }),
    listProducts({ sort: "best-selling", perPage: 10 }),
    activeBlocks("hero"), activeBlocks("banner"), activeBlocks("section"), activeBlocks("testimonial"),
  ]);
  const roots = categories.filter((c) => !c.parentId && c.count > 0);
  const hasProducts = newest.total > 0;
  const fallbackImages = [...featured.items, ...newest.items].map((p) => p.image).filter(Boolean);
  const promo = banners[0];
  const trust = [
    ...(config.codEnabled ? [{ Icon: Banknote, title: "Cash on delivery", body: "Pay when your parcel arrives" }] : []),
    { Icon: Truck, title: "Delivery nationwide", body: config.shipping.freeDeliveryMin > 0
      ? `Free over ${formatMoney(config.shipping.freeDeliveryMin)}` : "All 64 districts" },
    { Icon: RotateCcw, title: "Easy size exchange", body: "Within 7 days, tags intact" },
    { Icon: ShieldCheck, title: "Check before you pay", body: "Inspect your parcel on delivery" },
  ];
  return (
    <div className="mx-auto max-w-7xl px-4 pb-4">
      <HeroCarousel storeName={config.storeName} fallbackImages={fallbackImages}
        slides={heroes.map((h) => ({ id: h.id, title: h.title, body: h.body, image: h.image, link: h.link }))} />

      {promo ? (
        <Link href={promo.link || "/shop"}
          className="mt-4 flex min-h-11 flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-xl bg-accent px-4 py-3 text-center text-sm font-semibold text-accent-foreground transition-colors duration-(--motion-fast) hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          <span>{promo.title}</span>
          {promo.body ? <span className="font-normal opacity-90">{promo.body}</span> : null}
        </Link>
      ) : null}

      <section aria-label="Why shop with us" className="mt-4 grid grid-cols-2 gap-2 md:mt-6 md:gap-3 lg:grid-cols-4">
        {trust.map(({ Icon, title, body }) => (
          <div key={title} className="flex items-start gap-2.5 rounded-xl border border-border bg-surface/60 p-3">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-success-surface text-success">
              <Icon size={18} aria-hidden />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-bold leading-tight">{title}</span>
              <span className="mt-0.5 block text-xs text-muted-foreground">{body}</span>
            </span>
          </div>
        ))}
      </section>

      {roots.length > 0 && (
        <section className="mt-8 md:mt-12">
          <SectionHeading title="Shop by category" href="/shop" />
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-6">
            {roots.map((c) => (
              <Link key={c.id} href={`/shop?category=${c.slug}`}
                className="group relative aspect-[4/5] overflow-hidden rounded-xl bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                {c.image ? (
                  <img src={c.image} alt="" loading="lazy" decoding="async"
                    className="absolute inset-0 h-full w-full object-cover transition-transform duration-(--motion-slow) group-hover:scale-105 motion-reduce:transform-none" />
                ) : (
                  <span aria-hidden className="absolute inset-0"
                    style={{ background: "linear-gradient(150deg, color-mix(in srgb, var(--brand) 42%, #000000), color-mix(in srgb, var(--accent) 55%, #000000))" }} />
                )}
                <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent" />
                <span className="absolute inset-x-0 bottom-0 p-3 text-white">
                  <span className="block font-bold leading-tight">{c.name}</span>
                  <span className="block text-xs text-white/85">{c.count} {c.count === 1 ? "product" : "products"}</span>
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {!hasProducts && (
        <section className="mt-8 md:mt-12">
          <EmptyState title="No products yet"
            body={`${config.storeName} is getting ready. Message us and we will tell you when the first collection lands.`}
            actionHref="/contact" actionLabel="Contact us" />
        </section>
      )}

      {featured.items.length > 0 && (
        <section className="mt-8 md:mt-12">
          <SectionHeading title="Featured" href="/shop?sort=featured" />
          <div className="mt-4"><ProductRail products={featured.items} label="Featured products" /></div>
        </section>
      )}

      {sections.map((sec) => (
        <section key={sec.id} className="relative mt-8 overflow-hidden md:mt-12 rounded-2xl bg-surface px-6 py-12 text-center">
          {sec.image ? (
            <>
              <img src={sec.image} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
              <div aria-hidden className="absolute inset-0 bg-black/50" />
            </>
          ) : null}
          <div className={`relative ${sec.image ? "text-white" : ""}`}>
            <h2 className="text-2xl font-bold">{sec.title}</h2>
            {sec.body && <p className={`mx-auto mt-2 max-w-md ${sec.image ? "text-white/90" : "text-muted-foreground"}`}>{sec.body}</p>}
            {sec.link && <Link href={sec.link} className={buttonClasses(sec.image ? "accent" : "primary", "mt-5")}>Explore</Link>}
          </div>
        </section>
      ))}

      {newest.items.length > 0 && (
        <section className="mt-8 md:mt-12">
          <SectionHeading title="New in" href="/shop?sort=newest" />
          <div className={`mt-4 ${PRODUCT_GRID}`}>
            {newest.items.map((p) => <ProductCard key={p.id} product={p} />)}
          </div>
        </section>
      )}

      {bestSellers.items.length > 0 && (
        <section className="mt-8 md:mt-12">
          <SectionHeading title="Best sellers" href="/shop?sort=best-selling" />
          <div className="mt-4"><ProductRail products={bestSellers.items} label="Best selling products" /></div>
        </section>
      )}

      {testimonials.length > 0 && (
        <section className="mt-14">
          <h2>Loved by customers</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {testimonials.map((t) => (
              <figure key={t.id} className="rounded-xl border border-border bg-surface/60 p-5">
                <p aria-hidden className="text-accent">★★★★★</p>
                <blockquote className="mt-2 text-sm leading-relaxed">{t.body}</blockquote>
                <figcaption className="mt-3 text-sm font-semibold">{t.title}</figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
