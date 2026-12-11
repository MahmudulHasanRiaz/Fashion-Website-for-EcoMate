import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getPage } from "@/server/content/queries";
export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params; const page = await getPage(slug).catch(() => null);
  return page ? { title: page.seoTitle ?? page.title, description: page.seoDescription ?? undefined } : { title: "Page" };
}
export default async function CmsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params; const page = await getPage(slug);
  if (!page) notFound();
  return <div className="mx-auto max-w-3xl px-4 py-10">
    <h1 className="text-3xl font-bold">{page.title}</h1>
    <div className="mt-6 grid gap-4 leading-relaxed text-foreground/90">
      {page.body.split(/\n{2,}/).map((para, i) => <p key={i} className="whitespace-pre-line">{para}</p>)}
    </div></div>;
}
