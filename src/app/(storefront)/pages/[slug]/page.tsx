import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getPage } from "@/server/content/queries";
import { RichText } from "@/components/storefront/RichText";
import { LEGAL_PAGES, LEGAL_SLUGS } from "@/features/content/legal-pages";
import {
  breadcrumbCls, breadcrumbCurrentCls, breadcrumbLinkCls, containerContent,
} from "@/components/storefront/recipes";
export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params; const page = await getPage(slug).catch(() => null);
  if (!page) return { title: "Page", robots: { index: false, follow: false } };
  const title = page.seoTitle ?? page.title;
  const description = page.seoDescription ?? undefined;
  return {
    title, description,
    alternates: { canonical: `/pages/${slug}` },
    openGraph: { title, description, url: `/pages/${slug}`, type: "article" },
    twitter: { card: "summary", title, description },
  };
}
export default async function CmsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params; const page = await getPage(slug);
  if (!page) notFound();
  const isLegal = LEGAL_SLUGS.has(slug);
  return (
    <div className={`${containerContent} py-8 sm:py-10`}>
      <nav aria-label="Breadcrumb" className={breadcrumbCls}>
        <Link href="/" className={breadcrumbLinkCls}>Home</Link>
        <span aria-hidden className="mx-1">/</span>
        <span aria-current="page" className={breadcrumbCurrentCls}>{page.title}</span>
      </nav>
      <h1 className="font-bold">{page.title}</h1>
      <div className="mt-6 max-w-[65ch]"><RichText body={page.body} /></div>
      {isLegal && (
        <nav aria-label="More policies" className="mt-10 border-t border-border pt-6">
          <p className="font-semibold">More policies</p>
          <div className="mt-2 flex flex-wrap gap-x-5">
            {LEGAL_PAGES.filter((p) => p.slug !== slug).map((p) => (
              <Link key={p.slug} href={`/pages/${p.slug}`}
                className="inline-flex min-h-11 items-center text-sm font-medium underline hover:text-brand">{p.title}</Link>
            ))}
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            Questions? <Link href="/contact" className="inline-flex min-h-11 items-center font-semibold text-foreground underline">Contact us</Link>
          </p>
        </nav>
      )}
    </div>
  );
}
