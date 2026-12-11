import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ProductRail } from "@/components/storefront/ProductRail";
import { ProductPurchase } from "@/components/storefront/ProductPurchase";
import { getProduct, relatedProducts } from "@/server/catalog/queries";
import { approvedReviews, sizeChartFor } from "@/server/content/queries";
import { submitReview } from "@/server/content/review-action";
import { loadStoreConfig } from "@/server/settings/load";
import { inputCls } from "@/components/ui/classes";
import { Field } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/button";
import { FeedbackBanner } from "@/components/ui/toast";
import {
  alertCls, breadcrumbCls, breadcrumbCurrentCls, breadcrumbLinkCls, cardCls, containerWide, textareaCls,
} from "@/components/storefront/recipes";
export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const p = await getProduct(slug).catch(() => null);
  return p ? { title: p.name, description: p.description ?? undefined } : { title: "Product" };
}
export default async function ProductPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ review?: string; msg?: string }> }) {
  const { slug } = await params;
  const { review, msg } = await searchParams;
  const product = await getProduct(slug);
  if (!product) notFound();
  const [related, reviews, chart, config] = await Promise.all([
    relatedProducts(product.id, product.categorySlug), approvedReviews(product.id),
    sizeChartFor(product.id, product.categorySlug), loadStoreConfig(),
  ]);
  const avg = reviews.length ? reviews.reduce((a, r) => a + r.rating, 0) / reviews.length : 0;
  const schema = { "@context": "https://schema.org", "@type": "Product", name: product.name, sku: product.sku,
    description: product.description ?? undefined, image: product.image,
    offers: { "@type": "Offer", priceCurrency: config.currency.code, price: (product.price / 100).toFixed(2),
      availability: product.inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock" },
    ...(reviews.length ? { aggregateRating: { "@type": "AggregateRating", ratingValue: avg.toFixed(1), reviewCount: reviews.length } } : {}) };
  return (
    <div className={`${containerWide} py-4 sm:py-6`}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replaceAll("<", "\\u003c") }} />
      {review === "submitted" ? <FeedbackBanner show message="Thank you. Your review was submitted and will appear after moderation." /> : null}
      {review === "error" ? <p role="alert" className={alertCls("danger", "mb-4 font-medium")}>{msg?.slice(0, 160) || "Your review could not be submitted."}</p> : null}
      <nav aria-label="Breadcrumb" className={`${breadcrumbCls} mb-3`}>
        <Link href="/" className={breadcrumbLinkCls}>Home</Link>
        <span aria-hidden className="mx-1">/</span>
        <Link href="/shop" className={breadcrumbLinkCls}>Shop</Link>
        {product.categorySlug && product.category ? (
          <>
            <span aria-hidden className="mx-1">/</span>
            <Link href={`/shop?category=${product.categorySlug}`} className={breadcrumbLinkCls}>{product.category}</Link>
          </>
        ) : null}
        <span aria-hidden className="mx-1">/</span>
        <span aria-current="page" className={`${breadcrumbCurrentCls} max-w-[50vw] truncate`}>{product.name}</span>
      </nav>
      {/* key: reset size/colour/qty/gallery state when navigating products */}
      <ProductPurchase key={product.id} product={product} info={{
        codEnabled: config.codEnabled,
        freeDeliveryMin: config.shipping.freeDeliveryMin,
        sizeChart: chart ? (
          <div className="grid gap-2">
            {chart.image && (
              <img src={chart.image} alt={chart.title} loading="lazy"
                className="w-full rounded-lg border border-border object-contain" />
            )}
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-sm tabular-nums" aria-label={chart.title}>
              <tbody>{(chart.rows as string[][]).map((row, i) => (
                <tr key={i} className={i === 0 ? "bg-surface font-semibold" : "border-t border-border"}>
                  {row.map((cell, j) => <td key={j} className="whitespace-nowrap px-3 py-2">{cell}</td>)}
                </tr>))}
              </tbody>
            </table>
          </div>
          </div>
        ) : undefined,
      }} />
      <section className="mt-8 md:mt-12">
        <h2 className="tabular-nums">Reviews{reviews.length ? ` · ${avg.toFixed(1)} ★ (${reviews.length})` : ""}</h2>
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <div className="grid content-start gap-4">
            {reviews.map((r) => <article key={r.id} className={cardCls}>
              <p className="text-sm"><span className="font-semibold">{r.authorName}</span> · {"★".repeat(r.rating)}</p>
              {r.title && <p className="mt-1 font-medium">{r.title}</p>}<p className="mt-1 text-sm text-muted-foreground">{r.body}</p></article>)}
            {reviews.length === 0 && <p className="text-sm text-muted-foreground">No reviews yet. Be the first.</p>}
          </div>
          <details className={`${cardCls} content-start`} open={reviews.length === 0}>
            <summary className="flex min-h-11 cursor-pointer list-none items-center font-semibold [&::-webkit-details-marker]:hidden">
              Write a review ▾
            </summary>
          <form action={submitReview} className="mt-3 grid content-start gap-3">
            <input type="hidden" name="productId" value={product.id} />
            <input type="hidden" name="returnTo" value={`/product/${product.slug}`} />
            <p className="font-semibold">Write a review</p>
            <Field label="Your name" htmlFor="review-name">
              <input id="review-name" name="authorName" required autoComplete="name" placeholder="Your name" className={inputCls} />
            </Field>
            <Field label="Rating" htmlFor="review-rating">
              <select id="review-rating" name="rating" defaultValue="5" className={inputCls}>
                {[5,4,3,2,1].map((n) => <option key={n} value={n}>{n} stars</option>)}
              </select>
            </Field>
            <Field label="Title (optional)" htmlFor="review-title">
              <input id="review-title" name="title" placeholder="Summarise your review" className={inputCls} />
            </Field>
            <Field label="Review" htmlFor="review-body">
              <textarea id="review-body" name="body" required rows={3} placeholder="How was the fit and quality?" className={textareaCls} />
            </Field>
            <SubmitButton pendingLabel="Submitting...">Submit review</SubmitButton>
            <p className="text-xs text-muted-foreground">Reviews appear after moderation.</p>
          </form>
          </details>
        </div>
      </section>
      {related.length > 0 && (
        <section className="mt-10 md:mt-14">
          <h2>You may also like</h2>
          <div className="mt-4"><ProductRail products={related} label="Related products" /></div>
        </section>
      )}
    </div>
  );
}
