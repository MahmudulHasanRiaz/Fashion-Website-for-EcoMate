import { sql } from "drizzle-orm";
import { CheckoutForm, type GatewayOption } from "@/components/storefront/CheckoutForm";
import { loadStoreConfig } from "@/server/settings/load";
import { getDb, isDbConfigured } from "@/server/db";
export const dynamic = "force-dynamic";
export const metadata = { title: "Checkout" };
export default async function CheckoutPage() {
  const config = await loadStoreConfig();
  let gateways: GatewayOption[] = [];
  if (isDbConfigured()) {
    const [rows] = await getDb().execute(sql`SELECT id,name,account_number,account_type,instructions FROM manual_gateways WHERE enabled=1 ORDER BY sort_order`);
    gateways = (rows as unknown as Record<string, unknown>[]).map((g) => ({
      id: String(g.id), name: String(g.name), accountNumber: String(g.account_number),
      accountType: g.account_type ? String(g.account_type) : null,
      instructions: g.instructions ? String(g.instructions) : null,
    }));
  }
  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      <h1 className="mb-6 text-2xl font-bold">Checkout</h1>
      <CheckoutForm shipping={config.shipping} codEnabled={config.codEnabled} gateways={gateways} />
    </div>
  );
}
