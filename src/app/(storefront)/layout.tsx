import { Header } from "@/components/storefront/Header";
import { BottomNav } from "@/components/storefront/BottomNav";
import { Footer } from "@/components/storefront/Footer";
import { CartProvider } from "@/features/cart/CartProvider";
import { CartDrawer } from "@/components/storefront/CartDrawer";
import { loadStoreConfig } from "@/server/settings/load";
export const dynamic = "force-dynamic";
export default async function StorefrontLayout({ children }: { children: React.ReactNode }) {
  const config = await loadStoreConfig();
  return (
    <CartProvider>
      <Header storeName={config.storeName} />
      <main>{children}</main>
      <Footer />
      <BottomNav />
      <CartDrawer />
    </CartProvider>
  );
}
