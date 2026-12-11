import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ProductCard } from "@/components/storefront/ProductCard";
import { ProductPurchase } from "@/components/storefront/ProductPurchase";
import { getProduct, relatedProducts } from "@/server/catalog/queries";
import { approvedReviews, sizeChartFor } from "@/server/content/queries";
import { submitReview } from "@/server/content/review-action";
import { loadStoreConfig } from "@/server/settings/load";
import { inputCls } from "@/components/ui/classes";
import { Field } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/button";
import { FeedbackBanner } from "@/components/ui/toast";
export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const p = await getProduct(slug).catch(() => null);
  return p ? { title: p.name, description: p.description ?? undefined } : { title: "Product" };
}
export default async function ProductPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ review?: string }> }) {
  const { slug } = await params;
  const { review } = await searchParams;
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
    <div className="mx-auto max-w-7xl px-4 py-6">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replaceAll("<", "\\u003c") }} />
      {review === "submitted" ? <FeedbackBanner show message="Thank you. Your review was submitted and will appear after moderation." /> : null}
      <ProductPurchase product={product} />
      {chart && <section className="mt-12"><h2>{chart.title}</h2>
        <div className="mt-4 overflow-x-auto rounded-xl border border-border"><table className="w-full text-sm">
          <tbody>{(chart.rows as string[][]).map((row, i) => <tr key={i} className={i === 0 ? "bg-surface font-semibold" : "border-t border-border"}>
            {row.map((cell, j) => <td key={j} className="p-3">{cell}</td>)}</tr>)}</tbody></table></div></section>}
      <section className="mt-12">
        <h2>Reviews{reviews.length ? ` · ${avg.toFixed(1)} ★ (${reviews.length})` : ""}</h2>
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <div className="grid content-start gap-4">
            {reviews.map((r) => <article key={r.id} className="rounded-xl border border-border p-4">
              <p className="text-sm"><span className="font-semibold">{r.authorName}</span> · {"★".repeat(r.rating)}</p>
              {r.title && <p className="mt-1 font-medium">{r.title}</p>}<p className="mt-1 text-sm text-muted-foreground">{r.body}</p></article>)}
            {reviews.length === 0 && <p className="text-sm text-muted-foreground">No reviews yet. Be the first.</p>}
          </div>
          <form action={submitReview} className="grid content-start gap-3 rounded-xl border border-border p-4">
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
              <textarea id="review-body" name="body" required rows={3} placeholder="How was the fit and quality?" className={inputCls} />
            </Field>
            <SubmitButton pendingLabel="Submitting...">Submit review</SubmitButton>
            <p className="text-xs text-muted-foreground">Reviews appear after moderation.</p>
          </form>
        </div>
      </section>
      {related.length > 0 && (
        <section className="mt-14">
          <h2>You may also like</h2>
          <div className="mt-4 grid grid-cols-2 gap-4 md:grid-cols-4">
            {related.map((p) => <ProductCard key={p.id} product={p} />)}
          </div>
        </section>
      )}
    </div>
  );
}
