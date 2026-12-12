import { lowestFreeThreshold } from "@/commerce/shipping";
import { Fragment } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ProductRail } from "@/components/storefront/ProductRail";
import { ProductPurchase } from "@/components/storefront/ProductPurchase";
import { getProduct, recordProductView, relatedProducts } from "@/server/catalog/queries";
import { absoluteUrl, jsonLd } from "@/lib/seo";
import { approvedReviews, sizeChartFor } from "@/server/content/queries";
import { submitReview } from "@/server/content/review-action";
import { loadStoreConfig } from "@/server/settings/load";
import { inputCls } from "@/components/ui/classes";
import { SubmitButton } from "@/components/ui/button";
import { FeedbackBanner } from "@/components/ui/toast";
import {
  alertCls,
  breadcrumbCls,
  breadcrumbCurrentCls,
  breadcrumbLinkCls,
  cardCls,
  containerWide,
  textareaCls,
} from "@/components/storefront/recipes";
export const dynamic = "force-dynamic";
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const [p, config] = await Promise.all([getProduct(slug).catch(() => null), loadStoreConfig()]);
  if (!p) return { title: "Product", robots: { index: false, follow: false } };
  // Admin SEO fields win; short description next; long description clipped.
  const title = p.seoTitle || p.name;
  const description =
    p.seoDescription ||
    p.shortDescription ||
    p.description?.replace(/\s+/g, " ").slice(0, 160) ||
    undefined;
  const url = `/product/${p.slug}`;
  const images = p.images.length ? p.images : p.image ? [p.image] : [];
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      type: "website",
      url,
      siteName: config.storeName,
      locale: "en_BD",
      images: images.map((i) => ({ url: i, alt: p.name })),
    },
    twitter: {
      card: images.length ? "summary_large_image" : "summary",
      title,
      description,
      images: images.length ? [images[0]!] : undefined,
    },
  };
}
export default async function ProductPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ review?: string; msg?: string }>;
}) {
  const { slug } = await params;
  const { review, msg } = await searchParams;
  const product = await getProduct(slug);
  if (!product) notFound();
  recordProductView(product.id); // once per page view, never in metadata
  const [related, reviews, chart, config] = await Promise.all([
    relatedProducts(product.id, product.categorySlug),
    approvedReviews(product.id),
    sizeChartFor(product.id, product.categorySlug),
    loadStoreConfig(),
  ]);
  const avg = reviews.length ? reviews.reduce((a, r) => a + r.rating, 0) / reviews.length : 0;
  const productUrl = absoluteUrl(`/product/${product.slug}`);
  const schema = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    sku: product.sku,
    description:
      product.seoDescription || product.shortDescription || product.description || undefined,
    image: (product.images.length ? product.images : [product.image])
      .filter(Boolean)
      .map(absoluteUrl),
    url: productUrl,
    ...(product.brand ? { brand: { "@type": "Brand", name: product.brand } } : {}),
    ...(product.category ? { category: product.category } : {}),
    offers: {
      "@type": "Offer",
      url: productUrl,
      priceCurrency: config.currency.code,
      price: (product.price / 100).toFixed(2),
      itemCondition: "https://schema.org/NewCondition",
      availability: product.inStock
        ? "https://schema.org/InStock"
        : "https://schema.org/OutOfStock",
      seller: { "@type": "Organization", name: config.storeName },
    },
    ...(reviews.length
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: avg.toFixed(1),
            reviewCount: reviews.length,
          },
        }
      : {}),
  };
  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: absoluteUrl("/") },
      { "@type": "ListItem", position: 2, name: "Shop", item: absoluteUrl("/shop") },
      ...(product.categorySlug && product.category
        ? [
            {
              "@type": "ListItem",
              position: 3,
              name: product.category,
              item: absoluteUrl(`/shop?category=${product.categorySlug}`),
            },
          ]
        : []),
      {
        "@type": "ListItem",
        position: product.categorySlug ? 4 : 3,
        name: product.name,
        item: productUrl,
      },
    ],
  };
  return (
    <div className={`${containerWide} py-4 sm:py-6`}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(schema) }} />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLd(breadcrumbSchema) }}
      />
      {review === "submitted" ? (
        <FeedbackBanner
          show
          message="Thank you. Your review was submitted and will appear after moderation."
        />
      ) : null}
      {review === "error" ? (
        <p role="alert" className={alertCls("danger", "mb-4 font-medium")}>
          {msg?.slice(0, 160) || "Your review could not be submitted."}
        </p>
      ) : null}
      <nav aria-label="Breadcrumb" className={`${breadcrumbCls} mx-auto mb-3 w-full max-w-6xl`}>
        <Link href="/" className={breadcrumbLinkCls}>
          Home
        </Link>
        <span aria-hidden className="mx-1">
          /
        </span>
        <Link href="/shop" className={breadcrumbLinkCls}>
          Shop
        </Link>
        {product.categorySlug && product.category ? (
          <>
            <span aria-hidden className="mx-1">
              /
            </span>
            <Link href={`/shop?category=${product.categorySlug}`} className={breadcrumbLinkCls}>
              {product.category}
            </Link>
          </>
        ) : null}
        <span aria-hidden className="mx-1">
          /
        </span>
        <span aria-current="page" className={`${breadcrumbCurrentCls} [overflow-wrap:anywhere]`}>
          {product.name}
        </span>
      </nav>
      {/* key: reset size/colour/qty/gallery state when navigating products */}
      <ProductPurchase
        key={product.id}
        product={product}
        info={{
          codEnabled: config.codEnabled,
          freeDeliveryMin: lowestFreeThreshold(config.shipping),
          shipping: config.shipping,
          rating: reviews.length ? avg : undefined,
          reviewCount: reviews.length || undefined,
          sizeChart: chart ? (
            <div className="grid gap-2">
              {chart.image && (
                <img
                  src={chart.image}
                  alt={chart.title}
                  loading="lazy"
                  className="w-full rounded-lg border border-border object-contain"
                />
              )}
              <div className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full text-sm tabular-nums" aria-label={chart.title}>
                  <tbody>
                    {(chart.rows as string[][]).map((row, i) => (
                      <tr
                        key={i}
                        className={i === 0 ? "bg-surface font-semibold" : "border-t border-border"}
                      >
                        {row.map((cell, j) =>
                          i === 0 ? (
                            <th
                              key={j}
                              scope="col"
                              className="whitespace-nowrap px-3 py-2 text-left"
                            >
                              {cell}
                            </th>
                          ) : j === 0 ? (
                            <th
                              key={j}
                              scope="row"
                              className="whitespace-nowrap px-3 py-2 text-left font-medium"
                            >
                              {cell}
                            </th>
                          ) : (
                            <td key={j} className="whitespace-nowrap px-3 py-2">
                              {cell}
                            </td>
                          ),
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : undefined,
        }}
      />
      <section id="reviews" className="mx-auto mt-8 w-full max-w-6xl scroll-mt-24 md:mt-12">
        <h2 className="text-lg font-bold tabular-nums">
          Reviews
          {reviews.length ? (
            <>
              {" "}
              · <span aria-hidden>{avg.toFixed(1)} ★</span>
              <span className="sr-only">rated {avg.toFixed(1)} out of 5</span> ({reviews.length})
            </>
          ) : (
            ""
          )}
        </h2>
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <div className="grid content-start gap-4">
            {reviews.map((r) => (
              <article key={r.id} className={cardCls}>
                <p className="text-sm">
                  <span className="font-semibold">{r.authorName}</span> ·{" "}
                  <span aria-hidden>
                    {"★".repeat(r.rating)}
                    {"☆".repeat(Math.max(0, 5 - r.rating))}
                  </span>
                  <span className="sr-only">rated {r.rating} out of 5 stars</span>
                </p>
                {r.title && <p className="mt-1 font-medium">{r.title}</p>}
                <p className="mt-1 text-sm text-muted-foreground">{r.body}</p>
              </article>
            ))}
            {reviews.length === 0 && (
              <p className="text-sm text-muted-foreground">No reviews yet. Be the first.</p>
            )}
          </div>
          <details className={`${cardCls} group content-start !p-3 sm:!p-3.5`}>
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between font-semibold [&::-webkit-details-marker]:hidden">
              Write a review
              <span aria-hidden className="text-muted-foreground transition-transform duration-(--motion-fast) group-open:rotate-180">▾</span>
            </summary>
            <form action={submitReview} className="mt-2 grid content-start gap-2.5">
              <input type="hidden" name="productId" value={product.id} />
              <input type="hidden" name="returnTo" value={`/product/${product.slug}`} />
              <div className="grid gap-2.5 sm:grid-cols-[1fr_auto] sm:items-end">
                <div>
                  <label htmlFor="review-name" className="mb-1 block text-[13px] font-medium">Your name</label>
                  <input id="review-name" name="authorName" required autoComplete="name"
                    placeholder="Your name" className={`${inputCls} md:!min-h-10`} />
                </div>
                <fieldset>
                  <legend className="mb-1 text-[13px] font-medium">Rating</legend>
                  {/* Star tap, no JS: radios 5→1 in DOM, row-reverse shows
                      1→5; a checked radio fills its own + lower stars. */}
                  <div className="flex h-10 flex-row-reverse items-center justify-end">
                    {[5, 4, 3, 2, 1].map((n) => (
                      <Fragment key={n}>
                        <input type="radio" id={`review-rating-${n}`} name="rating" value={n}
                          defaultChecked={n === 5} className="peer sr-only" />
                        <label htmlFor={`review-rating-${n}`}
                          aria-label={`${n} star${n === 1 ? "" : "s"}`}
                          className="cursor-pointer px-0.5 text-[26px] leading-none text-border-strong transition-colors duration-(--motion-fast) hover:text-accent peer-checked:text-accent peer-focus-visible:outline-2 peer-focus-visible:outline-ring">
                          ★
                        </label>
                      </Fragment>
                    ))}
                  </div>
                </fieldset>
              </div>
              <div>
                <label htmlFor="review-title" className="mb-1 block text-[13px] font-medium">Title (optional)</label>
                <input id="review-title" name="title" placeholder="Summarise your review"
                  className={`${inputCls} md:!min-h-10`} />
              </div>
              <div>
                <label htmlFor="review-body" className="mb-1 block text-[13px] font-medium">Review</label>
                <textarea id="review-body" name="body" required rows={3}
                  placeholder="How was the fit and quality?" className={textareaCls} />
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <SubmitButton pendingLabel="Submitting..." className="!min-h-10 px-5">
                  Submit review
                </SubmitButton>
                <p className="text-xs text-muted-foreground">Reviews appear after moderation.</p>
              </div>
            </form>
          </details>
        </div>
      </section>
      {related.length > 0 && (
        <section className="mt-10 md:mt-14">
          <h2 className="text-lg font-bold">You may also like</h2>
          <div className="mt-4">
            <ProductRail products={related} label="Related products" />
          </div>
        </section>
      )}
    </div>
  );
}
