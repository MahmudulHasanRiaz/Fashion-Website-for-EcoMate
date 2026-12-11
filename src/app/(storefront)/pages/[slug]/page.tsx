import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getPage } from "@/server/content/queries";
import { RichText } from "@/components/storefront/RichText";
import { LEGAL_PAGES, LEGAL_SLUGS } from "@/features/content/legal-pages";
export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params; const page = await getPage(slug).catch(() => null);
  return page ? { title: page.seoTitle ?? page.title, description: page.seoDescription ?? undefined } : { title: "Page" };
}
export default async function CmsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params; const page = await getPage(slug);
  if (!page) notFound();
  const isLegal = LEGAL_SLUGS.has(slug);
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center text-sm text-muted-foreground">
        <Link href="/" className="flex min-h-11 items-center hover:underline">Home</Link>
        <span aria-hidden className="mx-1">/</span>
        <span aria-current="page" className="font-medium text-foreground">{page.title}</span>
      </nav>
      <h1 className="font-bold">{page.title}</h1>
      <div className="mt-6"><RichText body={page.body} /></div>
      {isLegal && (
        <nav aria-label="More policies" className="mt-12 border-t border-border pt-6">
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
