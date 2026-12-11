import Link from "next/link";
import { Header } from "@/components/storefront/Header";
import { BottomNav } from "@/components/storefront/BottomNav";
import { Footer } from "@/components/storefront/Footer";
import { CartProvider } from "@/features/cart/CartProvider";
import { CartDrawer } from "@/components/storefront/CartDrawer";
import { loadStoreConfig } from "@/server/settings/load";
import { getSetupState } from "@/server/db/migrate";
import { buttonClasses } from "@/components/ui/classes";
import { categoryTree } from "@/server/catalog/queries";
import { ensureLegalPages } from "@/server/content/legal-seed";
import { TrackingPixels } from "@/components/storefront/TrackingPixels";
import { TrackingInit } from "@/components/storefront/TrackingInit";
export const dynamic = "force-dynamic";
export default async function StorefrontLayout({ children }: { children: React.ReactNode }) {
  // First run on shared hosting: auto-migrate, and until the owner account
  // exists show a clean setup screen instead of a 500 from missing tables.
  // After setup this check is cached in-process (see getSetupState).
  const { state, error } = await getSetupState();
  if (state === "needs-setup" || state === "error") {
    return (
      <main className="grid min-h-screen place-items-center px-4">
        <div className="w-full max-w-md rounded-2xl border border-border p-6 text-center">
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
  const [config, categories] = await Promise.all([
    loadStoreConfig(), categoryTree().catch(() => []), ensureLegalPages(),
  ]);
  const slugById = new Map(categories.map((c) => [c.id, c.slug]));
  return (
    <CartProvider freeDeliveryMin={config.shipping.freeDeliveryMin}>
      <TrackingPixels metaPixelId={config.tracking.metaPixelId} tiktokPixelId={config.tracking.tiktokPixelId} ga4Id={config.tracking.ga4Id} />
      <TrackingInit currency={config.currency.code} ecomateConnected={config.ecomateConnected} />
      <Header storeName={config.storeName}
        categories={categories.map((c) => ({
          slug: c.slug, name: c.name, count: c.count,
          parentSlug: c.parentId ? (slugById.get(c.parentId) ?? null) : null,
        }))} />
      <main className="pb-[calc(4.25rem+env(safe-area-inset-bottom))] md:pb-0">{children}</main>
      <Footer />
      <BottomNav />
      <CartDrawer />
    </CartProvider>
  );
}
