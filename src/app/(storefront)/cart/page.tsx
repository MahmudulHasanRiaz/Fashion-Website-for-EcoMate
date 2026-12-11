import { CartView } from "@/components/storefront/CartView";
import { loadStoreConfig } from "@/server/settings/load";
export const dynamic = "force-dynamic";
export const metadata = { title: "Your bag" };
export default async function CartPage() {
  const config = await loadStoreConfig();
  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      <h1 className="font-bold">Your bag</h1>
      <CartView codEnabled={config.codEnabled} />
    </div>
  );
}
