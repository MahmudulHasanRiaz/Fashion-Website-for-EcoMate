import Link from "next/link";
import { lowestFreeThreshold } from "@/commerce/shipping";
import { Banknote, RotateCcw, ShieldCheck, Truck } from "lucide-react";
import { ProductCard } from "@/components/storefront/ProductCard";
import { ProductRail } from "@/components/storefront/ProductRail";
import { HeroCarousel } from "@/components/storefront/HeroCarousel";
import { heroImageSrc } from "@/features/content/hero";
import { fillTemplate, gateFallbackClaims } from "@/features/content/site-content";
import { categoryTree, listProducts } from "@/server/catalog/queries";
import { loadStoreConfig } from "@/server/settings/load";
import { activeBlocks } from "@/server/content/queries";
import { buttonClasses } from "@/components/ui/classes";
import { EmptyState } from "@/components/ui/empty-state";
import { PRODUCT_GRID } from "@/features/catalog/types";
import { formatMoney } from "@/lib/money";
import { absoluteUrl, jsonLd } from "@/lib/seo";
import { cardCls, containerWide, sectionCls, sectionHeadingCls } from "@/components/storefront/recipes";
import { requireStaff } from "@/server/auth/session";
import { publicLink } from "@/lib/admin-link";
export const dynamic = "force-dynamic";

function SectionHeading({ title, href, viewAllLabel }: { title: string; href?: string; viewAllLabel: string }) {
  if (!title && !(href && viewAllLabel)) return null;
  return (
    <div className={sectionHeadingCls}>
      {title ? <h2 className="min-w-0 break-words text-lg leading-tight sm:text-xl">{title}</h2> : <span />}
      {href && viewAllLabel ? <Link href={href} className="flex min-h-11 shrink-0 items-center text-sm font-semibold underline hover:text-brand">{viewAllLabel}</Link> : null}
    </div>
  );
}

export default async function HomePage() {
  // Homepage must never crash on a missing column/setting/block: each
  // source falls back independently (empty section) instead of taking
  // the whole page down. Config already falls back internally.
  const emptyList = { items: [], total: 0, page: 1, pages: 1 };
  const [config, categories, featuredRes, newestRes, bestRes, heroes, banners, sectionBlocks, testimonials] = await Promise.all([
    loadStoreConfig(),
    categoryTree().catch(() => []),
    // Fetch extra so sections can dedupe against each other and still fill.
    listProducts({ sort: "featured", perPage: 16 }).catch(() => emptyList),
    listProducts({ sort: "newest", perPage: 16 }).catch(() => emptyList),
    listProducts({ sort: "best-selling", perPage: 16 }).catch(() => emptyList),
    activeBlocks("hero").catch(() => []), activeBlocks("banner").catch(() => []),
    activeBlocks("section").catch(() => []), activeBlocks("testimonial").catch(() => []),
  ]);
  // Merchant-configured links pointing at /admin render only for
  // signed-in staff; everyone else gets the public fallback.
  const isAdmin = Boolean(await requireStaff("staff").catch(() => null));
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
  // Max two product sections on home (audit: three look-alike sections
  // buried the page). Priority Featured → New in → Best sellers; a thin
  // catalogue simply shows fewer, never repeats.
  const c = config.content;
  const productSections = [
    { key: "featured", title: c.homeFeaturedTitle, href: "/shop?sort=featured", items: featured, layout: "rail" as const },
    { key: "newest", title: c.homeNewTitle, href: "/shop?sort=newest", items: newest, layout: "grid" as const },
    { key: "best", title: c.homeBestTitle, href: "/shop?sort=best-selling", items: bestSellers, layout: "rail" as const },
  ].filter((sec) => sec.items.length > 0).slice(0, 2);
  // Collection sections (e.g. "Eid collection") hide when nothing matches:
  // resolve the section link's tag/category/sale filter, and treat an
  // Eid-titled block with no link as the eid tag collection.
  // Dedupe collection blocks (live bug: duplicate Eid section, one a
  // dead end): same normalised title + link renders once; a block with
  // no link still gets a destination below instead of dead-ending.
  const seenSections = new Set<string>();
  const uniqueSectionBlocks = sectionBlocks.filter((sec) => {
    const key = `${sec.title.trim().toLowerCase()}|${(sec.link ?? "").trim()}`;
    if (seenSections.has(key)) return false;
    seenSections.add(key);
    return true;
  });
  const sections = (await Promise.all(uniqueSectionBlocks.map(async (sec) => {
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
  const allRoots = categories.filter((c) => !c.parentId && c.count > 0);
  const roots = allRoots; // ALL categories, sliding row (Boss 2026-12-11)
  const hasProducts = newestRes.total > 0;
  const promo = banners[0];
  // Trust copy is admin-editable (Content → Site copy); empty title hides
  // the item, empty body hides just the sub-line.
  const trust = [
    ...(config.codEnabled ? [{ Icon: Banknote, title: c.trustCodTitle, body: c.trustCodBody }] : []),
    ...(config.trust.delivery ? [{ Icon: Truck, title: c.trustDeliveryTitle, body: lowestFreeThreshold(config.shipping) > 0
      ? fillTemplate(c.trustDeliveryBodyFree, { amount: formatMoney(lowestFreeThreshold(config.shipping), config.currency.symbol) })
      : c.trustDeliveryBody }] : []),
    ...(config.trust.exchange ? [{ Icon: RotateCcw, title: c.trustExchangeTitle, body: c.trustExchangeBody }] : []),
    ...(config.trust.inspect ? [{ Icon: ShieldCheck, title: c.trustInspectTitle, body: c.trustInspectBody }] : []),
  ].filter((t) => t.title.trim());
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
      <HeroCarousel storeName={config.storeName}
        content={{
          fallbackTitle: c.heroFallbackTitle, fallbackBody: gateFallbackClaims(c.heroFallbackBody, config),
          ctaShopNow: c.heroCtaShopNow, ctaSale: c.heroCtaSale,
          ctaCollection: c.heroCtaCollection, ctaCategories: c.heroCtaCategories,
        }}
        slides={heroes.map((h) => ({ id: h.id, title: h.title, body: h.body, image: h.image, link: publicLink(h.link, isAdmin, "/shop") }))} />

      {promo ? (
        <Link href={publicLink(promo.link, isAdmin, "/shop")}
          className="-mx-4 flex min-h-10 flex-wrap items-center justify-center gap-x-3 gap-y-0.5 bg-accent px-4 py-1.5 text-center text-[13px] font-semibold text-accent-foreground sm:mx-0 sm:mt-3 sm:rounded-md transition-colors duration-(--motion-fast) hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          <span>{promo.title}</span>
          {promo.body ? <span className="font-normal opacity-90">{promo.body}</span> : null}
        </Link>
      ) : null}

      {trust.length > 0 && (
      <section aria-label="Why shop with us"
        className={`mt-4 grid grid-cols-2 border-y border-border md:mt-6 ${trust.length === 1 ? "grid-cols-1 md:grid-cols-1" : trust.length === 2 ? "md:mx-auto md:max-w-3xl md:grid-cols-2" : trust.length === 3 ? "md:grid-cols-3" : "md:grid-cols-4"}`}>
        {trust.map(({ Icon, title, body }, i) => (
          <div key={title} className={`flex items-start gap-2.5 px-3 py-3.5 sm:px-4 md:justify-center ${i % 2 === 1 && trust.length > 1 ? "border-l border-border" : ""} ${i >= 2 ? "border-t border-border md:border-t-0" : ""} ${i > 0 ? "md:border-l md:border-border" : ""} ${trust.length === 3 && i === 2 ? "col-span-2 md:col-span-1" : ""} ${trust.length === 1 ? "justify-center text-center md:py-4" : ""}`}>
            <Icon size={18} aria-hidden className="mt-0.5 shrink-0 text-muted-foreground" />
            <span className="min-w-0">
              <span className="block break-words text-sm font-semibold leading-snug">{title}</span>
              {body ? <span className="mt-0.5 block break-words text-[13px] leading-snug tabular-nums text-muted-foreground">{body}</span> : null}
            </span>
          </div>
        ))}
      </section>
      )}

      {roots.length > 0 && (
        <section className={sectionCls}>
          <SectionHeading title={c.homeCategoriesTitle} href="/categories" viewAllLabel={c.homeViewAllLabel} />
          <div className={roots.length <= 2
            ? `-mx-2.5 mt-3 grid gap-1.5 sm:mx-0 sm:mt-4 sm:gap-4 ${roots.length === 1 ? "max-w-md grid-cols-1" : "grid-cols-2 lg:max-w-3xl"}`
            : "-mx-4 mt-3 flex snap-x snap-proximity [touch-action:pan-x_pan-y] gap-1.5 overflow-x-auto scroll-smooth overscroll-x-contain px-1.5 pb-1 [scrollbar-width:none] sm:-mx-6 sm:mt-4 sm:gap-3 sm:px-6 lg:-mx-8 lg:px-8 [&::-webkit-scrollbar]:hidden"}>
            {roots.map((c) => (
              <Link key={c.id} href={`/shop?category=${c.slug}`}
                className={`group relative aspect-square overflow-hidden rounded-md bg-surface sm:aspect-[4/5] sm:rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${roots.length > 2 ? "w-[31%] shrink-0 snap-start sm:w-[23.5%] lg:w-[15.8%]" : ""}`}>
                {c.image ? (
                  <img src={c.image} alt="" loading="lazy" decoding="async"
                    className="absolute inset-0 h-full w-full object-cover transition-transform duration-(--motion-slow) group-hover:scale-105 motion-reduce:transform-none" />
                ) : (
                  <span aria-hidden className="absolute inset-0"
                    style={{ background: "linear-gradient(150deg, color-mix(in srgb, var(--brand) 42%, #000000), color-mix(in srgb, var(--accent) 55%, #000000))" }} />
                )}
                <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
                <span className="absolute inset-x-0 bottom-0 p-2.5 text-white sm:p-3">
                  <span className="block break-words text-sm font-bold leading-snug sm:text-base">{c.name}</span>
                  <span className="block text-xs tabular-nums text-white/85">{c.count} {c.count === 1 ? "product" : "products"}</span>
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {!hasProducts && (
        <section className={sectionCls}>
          <EmptyState title={c.homeEmptyTitle}
            body={fillTemplate(c.homeEmptyBody, { store: config.storeName }) || undefined}
            actionHref="/contact" actionLabel="Contact us" />
        </section>
      )}

      {productSections[0] && (
        <section className={sectionCls}>
          <SectionHeading title={productSections[0].title} href={productSections[0].href} viewAllLabel={c.homeViewAllLabel} />
          {productSections[0].layout === "grid" ? (
            <div className={`mt-4 ${PRODUCT_GRID}`}>
              {productSections[0].items.map((p) => <ProductCard key={p.id} product={p} />)}
            </div>
          ) : (
            <div className="mt-4"><ProductRail products={productSections[0].items} label={`${productSections[0].title} products`} /></div>
          )}
        </section>
      )}

      {sections.map((sec) => (
        <section key={sec.id} className="relative mt-6 overflow-hidden rounded-lg bg-surface px-5 py-8 text-center md:mt-10 md:py-10">
          {heroImageSrc(sec.image) ? (
            <>
              <img src={heroImageSrc(sec.image)!} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
              <div aria-hidden className="absolute inset-0 bg-black/50" />
            </>
          ) : null}
          <div className={`relative ${heroImageSrc(sec.image) ? "text-white" : ""}`}>
            <h2 className="text-balance break-words text-xl font-bold leading-tight sm:text-2xl">{sec.title}</h2>
            {sec.body && <p className={`mx-auto mt-2 max-w-md break-words ${heroImageSrc(sec.image) ? "text-white/90" : "text-muted-foreground"}`}>{sec.body}</p>}
            {c.homeExploreLabel ? (
              <Link href={publicLink(sec.link, isAdmin, /\beid\b/i.test(sec.title) ? "/shop?tag=eid" : "/shop")} className={buttonClasses(heroImageSrc(sec.image) ? "accent" : "primary", "mt-5")}>{c.homeExploreLabel}</Link>
            ) : null}
          </div>
        </section>
      ))}


      {productSections[1] && (
        <section className={sectionCls}>
          <SectionHeading title={productSections[1].title} href={productSections[1].href} viewAllLabel={c.homeViewAllLabel} />
          {productSections[1].layout === "grid" ? (
            <div className={`mt-4 ${PRODUCT_GRID}`}>
              {productSections[1].items.map((p) => <ProductCard key={p.id} product={p} />)}
            </div>
          ) : (
            <div className="mt-4"><ProductRail products={productSections[1].items} label={`${productSections[1].title} products`} /></div>
          )}
        </section>
      )}

      {testimonials.length > 0 && (
        <section className="mt-10 md:mt-14">
          {c.homeTestimonialsTitle ? <h2 className="text-lg leading-tight sm:text-xl">{c.homeTestimonialsTitle}</h2> : null}
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:gap-4">
            {testimonials.map((t) => (
              <figure key={t.id} className={`${cardCls} flex flex-col lg:p-5`}>
                <p className="text-sm text-accent"><span aria-hidden>★★★★★</span><span className="sr-only">Rated 5 out of 5 stars</span></p>
                <blockquote className="mt-2 text-sm leading-relaxed lg:text-[15px]">{t.body}</blockquote>
                <figcaption className="mt-auto pt-3 text-sm font-semibold">{t.title}</figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
