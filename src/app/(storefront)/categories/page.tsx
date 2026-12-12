import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { categoryTree, type CategoryNode } from "@/server/catalog/queries";
import { loadStoreConfig } from "@/server/settings/load";
import { EmptyState } from "@/components/ui/empty-state";
import { chipCls, containerWide } from "@/components/storefront/recipes";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Categories",
  description: "Browse every category and subcategory in the store.",
  alternates: { canonical: "/categories" },
  openGraph: { title: "Categories", url: "/categories", type: "website" },
};

interface Node extends CategoryNode { children: Node[] }

function buildTree(categories: CategoryNode[]): Node[] {
  const byId = new Map<string, Node>(categories.map((c) => [c.id, { ...c, children: [] }]));
  const roots: Node[] = [];
  for (const node of byId.values()) {
    const parent = node.parentId ? byId.get(node.parentId) : undefined;
    if (parent && parent.id !== node.id) parent.children.push(node);
    else roots.push(node);
  }
  return roots;
}

/** Prefer categories that actually have products; a brand-new store with
 *  only empty categories still shows its structure. */
function visible(nodes: Node[]): Node[] {
  const withProducts = nodes.filter((n) => n.count > 0);
  return withProducts.length ? withProducts : nodes;
}

const countLabel = (count: number) => `${count} ${count === 1 ? "product" : "products"}`;

/** Subcategory rows, nested to any depth: indent + wrap, never truncate. */
function SubcategoryList({ nodes, depth }: { nodes: Node[]; depth: number }) {
  return (
    <ul className={depth === 0 ? "grid gap-x-6 sm:grid-cols-2 lg:grid-cols-3" : ""}>
      {nodes.map((node) => (
        <li key={node.id}>
          <Link href={`/shop?category=${node.slug}`}
            style={{ paddingLeft: `${0.75 + Math.min(depth, 4) * 1.25}rem` }}
            className="flex min-h-11 items-center gap-2 rounded-md py-2 pr-3 leading-snug hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring">
            <span className={`min-w-0 flex-1 break-words ${depth === 0 ? "font-medium" : "text-sm"}`}>
              {node.name}
            </span>
            <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{node.count}</span>
            <ChevronRight size={15} aria-hidden className="shrink-0 text-muted-foreground" />
          </Link>
          {node.children.length > 0 && (
            <SubcategoryList nodes={visible(node.children)} depth={depth + 1} />
          )}
        </li>
      ))}
    </ul>
  );
}

export default async function CategoriesPage() {
  const [categories, config] = await Promise.all([
    categoryTree().catch(() => [] as CategoryNode[]), loadStoreConfig(),
  ]);
  const c = config.content;
  const roots = visible(buildTree(categories));
  const withChildren = roots.filter((r) => r.children.length > 0);

  return (
    <div className={`${containerWide} py-5 sm:py-8`}>
      <h1 className="text-2xl font-bold leading-tight sm:text-3xl">Categories</h1>
      {c.categoriesIntro ? (
        <p className="mt-1 max-w-xl text-sm text-muted-foreground">{c.categoriesIntro}</p>
      ) : null}
      <div className="mt-4 flex flex-wrap gap-2">
        <Link href="/shop" className={chipCls()}>Shop all</Link>
        <Link href="/shop?sort=newest" className={chipCls()}>New in</Link>
        <Link href="/shop?sale=1" className={`${chipCls()} font-semibold text-accent`}>Sale</Link>
      </div>

      {roots.length === 0 ? (
        <div className="mt-8">
          <EmptyState title={c.emptyCategoriesTitle}
            body={c.emptyCategoriesBody || undefined}
            actionHref="/shop" actionLabel="Shop all products" />
        </div>
      ) : (
        <>
          <section aria-label="All categories" className="mt-6 sm:mt-8">
            <div className={`-mx-2.5 grid gap-1.5 sm:mx-0 sm:gap-4 ${
              roots.length === 1 ? "max-w-md grid-cols-1"
              : roots.length === 2 ? "grid-cols-2 lg:max-w-3xl"
              : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6"}`}>
              {roots.map((c) => (
                <Link key={c.id} href={`/shop?category=${c.slug}`}
                  className="group relative aspect-[4/5] overflow-hidden rounded-md bg-surface sm:rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                  {c.image ? (
                    <img src={c.image} alt="" loading="lazy" decoding="async"
                      className="absolute inset-0 h-full w-full object-cover transition-transform duration-(--motion-slow) group-hover:scale-105 motion-reduce:transform-none" />
                  ) : (
                    <span aria-hidden className="absolute inset-0"
                      style={{ background: "linear-gradient(150deg, color-mix(in srgb, var(--brand) 42%, #000000), color-mix(in srgb, var(--accent) 55%, #000000))" }} />
                  )}
                  <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
                  <span className="absolute inset-x-0 bottom-0 p-3 text-white sm:p-4">
                    <span className="block break-words text-base font-bold leading-snug sm:text-lg">{c.name}</span>
                    <span className="mt-0.5 block text-xs tabular-nums text-white/85">{countLabel(c.count)}</span>
                  </span>
                </Link>
              ))}
            </div>
          </section>

          {withChildren.length > 0 && (
            <div className="mt-8 grid gap-7 sm:mt-10">
              {withChildren.map((root) => (
                <section key={root.id} aria-label={`${root.name} subcategories`}>
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-border pb-2">
                    <h2 className="min-w-0 break-words text-lg leading-tight sm:text-xl">
                      {root.name}
                      <span className="ml-2 align-middle text-sm font-normal tabular-nums text-muted-foreground">
                        {countLabel(root.count)}
                      </span>
                    </h2>
                    <Link href={`/shop?category=${root.slug}`}
                      className="flex min-h-11 shrink-0 items-center text-sm font-semibold underline hover:text-brand focus-visible:outline-2 focus-visible:outline-ring">
                      Shop {root.name}
                    </Link>
                  </div>
                  <div className="mt-2">
                    <SubcategoryList nodes={visible(root.children)} depth={0} />
                  </div>
                </section>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
