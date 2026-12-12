import Link from "next/link";
import { lowestFreeThreshold } from "@/commerce/shipping";
import { Suspense } from "react";
import { cookies } from "next/headers";
import { CART_COUNT_COOKIE, parseCartCountCookie } from "@/features/cart/cart-storage";
import { Header } from "@/components/storefront/Header";
import { BottomNav } from "@/components/storefront/BottomNav";
import { Footer } from "@/components/storefront/Footer";
import { CartProvider } from "@/features/cart/CartProvider";
import { CartDrawer } from "@/components/storefront/CartDrawer";
import { loadStoreConfig } from "@/server/settings/load";
import { getSetupState } from "@/server/db/migrate";
import { buttonClasses, skipLinkCls } from "@/components/ui/classes";
import { categoryTree, popularSearches } from "@/server/catalog/queries";
import { publishedPages } from "@/server/content/queries";
import { normalizePhone } from "@/lib/phone";
import { requireStaff } from "@/server/auth/session";
import { isAdminPath } from "@/lib/admin-link";
import { ensureLegalPages } from "@/server/content/legal-seed";
import { TrackingPixels } from "@/components/storefront/TrackingPixels";
import { TrackingInit } from "@/components/storefront/TrackingInit";
import { SiteContentProvider } from "@/components/storefront/SiteContentProvider";
export const dynamic = "force-dynamic";
export default async function StorefrontLayout({ children }: { children: React.ReactNode }) {
  // First run on shared hosting: auto-migrate, and until the owner account
  // exists show a clean setup screen instead of a 500 from missing tables.
  // After setup this check is cached in-process (see getSetupState).
  const { state, error } = await getSetupState();
  if (state === "needs-setup" || state === "error") {
    return (
      <main className="grid min-h-dvh place-items-center px-4 py-6">
        <div className="w-full max-w-md rounded-lg border border-border bg-surface-raised p-5 text-center sm:p-6">
          <h1 className="font-bold">Almost there</h1>
          <p className="mt-3 text-sm text-muted-foreground">
            {state === "error"
              ? (error ?? "Database setup failed. Check DATABASE_URL, then reload.")
              : "This store has not been set up yet. Create the owner account to open the shop."}
          </p>
          {state === "needs-setup" && (
            <Link href="/setup" className={buttonClasses("primary", "mt-5")}>
              Set up your store
            </Link>
          )}
        </div>
      </main>
    );
  }
  // Seed legal pages first (once per process) so the drawer Pages
  // section lists them on the very first request too.
  await ensureLegalPages();
  const { ensureDemoBrand } = await import("@/server/demo/seed-demo");
  await ensureDemoBrand();
  const [config, categories, pages, popular, staff] = await Promise.all([
    loadStoreConfig(), categoryTree().catch(() => []),
    publishedPages().catch(() => []), popularSearches(8).catch(() => []),
    requireStaff("staff").catch(() => null),
  ]);
  const slugById = new Map(categories.map((c) => [c.id, c.slug]));
  // Bag badge count mirrored in a cookie by CartProvider: rendering it
  // server-side keeps the badge correct on first paint after reload.
  const initialCartCount = parseCartCountCookie((await cookies()).get(CART_COUNT_COOKIE)?.value);
  const c = config.trust.exchange ? config.content : { ...config.content, pdpExchangeLine: "" };
  // A merchant-configured announcement link pointing at /admin is an
  // admin link: non-staff visitors see the text only, never the link.
  const announcementLink = isAdminPath(c.announcementLink) && !staff ? "" : c.announcementLink;
  const announcementExternal = announcementLink.startsWith("https://");
  return (
    <SiteContentProvider content={c}>
    <CartProvider freeDeliveryMin={lowestFreeThreshold(config.shipping)} initialCount={initialCartCount} currencySymbol={config.currency.symbol}>
      <TrackingPixels metaPixelId={config.tracking.metaPixelId} tiktokPixelId={config.tracking.tiktokPixelId} ga4Id={config.tracking.ga4Id} />
      <TrackingInit currency={config.currency.code} ecomateConnected={config.ecomateConnected} />
      <a href="#main-content" className={skipLinkCls}>Skip to content</a>
      {/* Announcement bar: admin-editable (Content → Site copy); empty = hidden. */}
      {c.announcementText ? (
        <div className="bg-brand px-4 py-1.5 text-center text-[13px] font-semibold leading-snug text-brand-foreground">
          {announcementLink && !c.announcementLinkLabel ? (
            <a href={announcementLink} {...(announcementExternal ? { target: "_blank", rel: "noopener noreferrer" } : {})}
              className="underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
              {c.announcementText}
            </a>
          ) : (
            <>
              <span>{c.announcementText}</span>
              {announcementLink && c.announcementLinkLabel ? (
                <>{" "}<a href={announcementLink} {...(announcementExternal ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                  className="underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                  {c.announcementLinkLabel}
                </a></>
              ) : null}
            </>
          )}
        </div>
      ) : null}
      {/* Suspense: Header reads useSearchParams for active nav state. */}
      <Suspense>
        <Header storeName={config.storeName} brand={config.theme}
          pages={pages.map((p) => ({ slug: p.slug, title: p.title }))}
          popular={popular} currencySymbol={config.currency.symbol} isAdmin={Boolean(staff)}
          whatsappHref={config.storePhone
            ? `https://wa.me/${normalizePhone(config.storePhone).replace("+", "")}` : null}
          categories={categories.map((c) => ({
            slug: c.slug, name: c.name, count: c.count,
            parentSlug: c.parentId ? (slugById.get(c.parentId) ?? null) : null,
          }))} />
      </Suspense>
      <main id="main-content" tabIndex={-1} className="min-w-0">{children}</main>
      <Footer />
      <BottomNav />
      <CartDrawer shipping={config.shipping} codEnabled={config.codEnabled} storePhone={config.storePhone} />
    </CartProvider>
    </SiteContentProvider>
  );
}
