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
import { absoluteUrl, jsonLd } from "@/lib/seo";
import { cardCls, containerWide, sectionCls, sectionHeadingCls } from "@/components/storefront/recipes";
export const dynamic = "force-dynamic";

function SectionHeading({ title, href }: { title: string; href?: string }) {
  return (
    <div className={sectionHeadingCls}>
      <h2>{title}</h2>
      {href ? <Link href={href} className="flex min-h-11 shrink-0 items-center text-sm font-semibold underline hover:text-brand">View all</Link> : null}
    </div>
  );
}

export default async function HomePage() {
  const [config, categories, featuredRes, newestRes, bestRes, heroes, banners, sectionBlocks, testimonials] = await Promise.all([
    loadStoreConfig(), categoryTree(),
    // Fetch extra so sections can dedupe against each other and still fill.
    listProducts({ sort: "featured", perPage: 16 }),
    listProducts({ sort: "newest", perPage: 16 }),
    listProducts({ sort: "best-selling", perPage: 16 }),
    activeBlocks("hero"), activeBlocks("banner"), activeBlocks("section"), activeBlocks("testimonial"),
  ]);
  // Featured / New / Best must not repeat the same products: each section
  // excludes ids already shown above it and is capped at 8. A section left
  // empty by dedupe (small catalogue) is hidden by the length checks below.
  const seen = new Set<string>();
  const takeSection = (items: typeof featuredRes.items) => {
    const picked = items.filter((p) => !seen.has(p.id)).slice(0, 8);
    picked.forEach((p) => seen.add(p.id));
    return picked;
  };
  const featured = takeSection(featuredRes.items);
  const newest = takeSection(newestRes.items);
  const bestSellers = takeSection(bestRes.items);
  // Collection sections (e.g. "Eid collection") hide when nothing matches:
  // resolve the section link's tag/category/sale filter, and treat an
  // Eid-titled block with no link as the eid tag collection.
  const sections = (await Promise.all(sectionBlocks.map(async (sec) => {
    let tag: string | null = null;
    let category: string | null = null;
    let sale = false;
    if (sec.link?.startsWith("/shop")) {
      const q = new URLSearchParams(sec.link.split("?")[1] ?? "");
      tag = q.get("tag"); category = q.get("category"); sale = q.get("sale") === "1";
    } else if (/\beid\b/i.test(sec.title)) {
      tag = "eid";
    }
    if (!tag && !category && !sale) return sec;
    const match = await listProducts({
      tagSlugs: tag ? [tag] : undefined,
      categorySlug: category ?? undefined,
      onlySale: sale, perPage: 1,
    }).catch(() => null);
    return match && match.total > 0 ? sec : null;
  }))).filter((s): s is NonNullable<typeof s> => s !== null);
  const roots = categories.filter((c) => !c.parentId && c.count > 0);
  const hasProducts = newestRes.total > 0;
  const fallbackImages = [...featured, ...newest].map((p) => p.image).filter(Boolean);
  const promo = banners[0];
  const trust = [
    ...(config.codEnabled ? [{ Icon: Banknote, title: "Cash on delivery", body: "Pay when your parcel arrives" }] : []),
    { Icon: Truck, title: "Delivery nationwide", body: config.shipping.freeDeliveryMin > 0
      ? `Free over ${formatMoney(config.shipping.freeDeliveryMin, config.currency.symbol)}` : "All 64 districts" },
    { Icon: RotateCcw, title: "Easy size exchange", body: "Within 7 days, tags intact" },
    { Icon: ShieldCheck, title: "Check before you pay", body: "Inspect your parcel on delivery" },
  ];
  const orgSchema = {
    "@context": "https://schema.org", "@type": "Organization",
    name: config.storeName, url: absoluteUrl("/"),
    ...(config.theme.logo ? { logo: absoluteUrl(config.theme.logo) } : {}),
    ...(config.storeEmail ? { email: config.storeEmail } : {}),
    ...(config.storePhone ? { telephone: config.storePhone } : {}),
    ...(config.storeAddress ? { address: { "@type": "PostalAddress", streetAddress: config.storeAddress, addressCountry: "BD" } } : {}),
    sameAs: [config.social.facebook, config.social.instagram, config.social.tiktok, config.social.youtube].filter(Boolean),
  };
  const websiteSchema = {
    "@context": "https://schema.org", "@type": "WebSite",
    name: config.storeName, url: absoluteUrl("/"),
    potentialAction: { "@type": "SearchAction",
      target: { "@type": "EntryPoint", urlTemplate: `${absoluteUrl("/search")}?q={search_term_string}` },
      "query-input": "required name=search_term_string" },
  };
  return (
    <div className={`${containerWide} pb-4`}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(orgSchema) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(websiteSchema) }} />
      <HeroCarousel storeName={config.storeName} fallbackImages={fallbackImages}
        slides={heroes.map((h) => ({ id: h.id, title: h.title, body: h.body, image: h.image, link: h.link }))} />

      {promo ? (
        <Link href={promo.link || "/shop"}
          className="-mx-4 flex min-h-9 flex-wrap items-center justify-center gap-x-3 gap-y-0.5 bg-accent px-4 py-1.5 text-center text-[13px] font-semibold text-accent-foreground sm:mx-0 sm:mt-3 sm:rounded-md transition-colors duration-(--motion-fast) hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          <span>{promo.title}</span>
          {promo.body ? <span className="font-normal opacity-90">{promo.body}</span> : null}
        </Link>
      ) : null}

      <section aria-label="Why shop with us"
        className={`mt-3 grid grid-cols-2 border-y border-border md:mt-5 ${trust.length === 3 ? "md:grid-cols-3" : "md:grid-cols-4"}`}>
        {trust.map(({ Icon, title, body }, i) => (
          <div key={title} className={`flex items-center gap-2 px-2.5 py-2.5 ${i % 2 === 1 ? "border-l border-border" : ""} ${i >= 2 ? "border-t border-border md:border-t-0" : ""} ${i > 0 ? "md:border-l md:border-border" : ""} ${trust.length === 3 && i === 2 ? "col-span-2 md:col-span-1" : ""}`}>
            <Icon size={16} aria-hidden className="shrink-0 text-muted-foreground" />
            <span className="min-w-0 leading-tight">
              <span className="block truncate text-[13px] font-semibold">{title}</span>
              <span className="block truncate text-[11px] tabular-nums text-muted-foreground">{body}</span>
            </span>
          </div>
        ))}
      </section>

      {roots.length > 0 && (
        <section className={sectionCls}>
          <SectionHeading title="Shop by category" href="/shop" />
          <div className="mt-3 grid grid-cols-3 gap-2 sm:gap-3 lg:grid-cols-4 xl:grid-cols-6">
            {roots.map((c) => (
              <Link key={c.id} href={`/shop?category=${c.slug}`}
                className="group relative aspect-square overflow-hidden rounded-lg bg-surface sm:aspect-[4/5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                {c.image ? (
                  <img src={c.image} alt="" loading="lazy" decoding="async"
                    className="absolute inset-0 h-full w-full object-cover transition-transform duration-(--motion-slow) group-hover:scale-105 motion-reduce:transform-none" />
                ) : (
                  <span aria-hidden className="absolute inset-0"
                    style={{ background: "linear-gradient(150deg, color-mix(in srgb, var(--brand) 42%, #000000), color-mix(in srgb, var(--accent) 55%, #000000))" }} />
                )}
                <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent" />
                <span className="absolute inset-x-0 bottom-0 p-2 text-white sm:p-3">
                  <span className="block truncate text-sm font-bold leading-tight sm:text-base">{c.name}</span>
                  <span className="block text-xs tabular-nums text-white/85">{c.count} {c.count === 1 ? "product" : "products"}</span>
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {!hasProducts && (
        <section className={sectionCls}>
          <EmptyState title="No products yet"
            body={`${config.storeName} is getting ready. Message us and we will tell you when the first collection lands.`}
            actionHref="/contact" actionLabel="Contact us" />
        </section>
      )}

      {featured.length > 0 && (
        <section className={sectionCls}>
          <SectionHeading title="Featured" href="/shop?sort=featured" />
          <div className="mt-3"><ProductRail products={featured} label="Featured products" /></div>
        </section>
      )}

      {sections.map((sec) => (
        <section key={sec.id} className="relative mt-6 overflow-hidden rounded-lg bg-surface px-5 py-8 text-center md:mt-10 md:py-12">
          {sec.image ? (
            <>
              <img src={sec.image} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
              <div aria-hidden className="absolute inset-0 bg-black/50" />
            </>
          ) : null}
          <div className={`relative ${sec.image ? "text-white" : ""}`}>
            <h2 className="line-clamp-3 text-balance font-bold">{sec.title}</h2>
            {sec.body && <p className={`mx-auto mt-2 max-w-md ${sec.image ? "text-white/90" : "text-muted-foreground"}`}>{sec.body}</p>}
            {sec.link && <Link href={sec.link} className={buttonClasses(sec.image ? "accent" : "primary", "mt-5")}>Explore</Link>}
          </div>
        </section>
      ))}

      {newest.length > 0 && (
        <section className={sectionCls}>
          <SectionHeading title="New in" href="/shop?sort=newest" />
          <div className={`mt-3 ${PRODUCT_GRID}`}>
            {newest.map((p) => <ProductCard key={p.id} product={p} />)}
          </div>
        </section>
      )}

      {bestSellers.length > 0 && (
        <section className={sectionCls}>
          <SectionHeading title="Best sellers" href="/shop?sort=best-selling" />
          <div className="mt-3"><ProductRail products={bestSellers} label="Best selling products" /></div>
        </section>
      )}

      {testimonials.length > 0 && (
        <section className="mt-10 md:mt-14">
          <h2>Loved by customers</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {testimonials.map((t) => (
              <figure key={t.id} className={`${cardCls} flex flex-col`}>
                <p className="text-sm text-accent"><span aria-hidden>★★★★★</span><span className="sr-only">Rated 5 out of 5 stars</span></p>
                <blockquote className="mt-2 text-sm leading-relaxed">{t.body}</blockquote>
                <figcaption className="mt-auto pt-3 text-sm font-semibold">{t.title}</figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
