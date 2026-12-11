import { CartView } from "@/components/storefront/CartView";
import { loadStoreConfig } from "@/server/settings/load";
import { containerWide } from "@/components/storefront/recipes";
export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false }, title: "Your bag" };
export default async function CartPage() {
  const config = await loadStoreConfig();
  return (
    <div className={`${containerWide} py-4 sm:py-6`}>
      <h1 className="font-bold">Your bag</h1>
      <CartView codEnabled={config.codEnabled} />
    </div>
  );
}
