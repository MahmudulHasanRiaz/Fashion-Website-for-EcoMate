import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { manualGateways } from "@/server/db/schema";
import { loadStoreConfig } from "@/server/settings/load";
import { requireStaffPage } from "@/server/auth/session";
import { AdminAlert, PageHeader } from "@/components/admin/ui";
import { ManualOrderForm } from "@/components/admin/ManualOrderForm";
export const dynamic = "force-dynamic";
export const metadata = { title: "New order" };

export default async function NewOrderPage() {
  // Manager+ per role matrix: staff PII is masked, taking a phone order
  // needs the full name/phone/address.
  await requireStaffPage("manager");
  const [config, gateways] = await Promise.all([
    loadStoreConfig(),
    getDb().select().from(manualGateways).where(and(eq(manualGateways.enabled, true), eq(manualGateways.isDemo, false)))
      .orderBy(manualGateways.sortOrder).limit(50),
  ]);
  return (
    <div>
      <Link href="/admin/orders"
        className="mb-3 inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
        <ArrowLeft size={16} aria-hidden /> Back to orders
      </Link>
      <PageHeader title="New order" />
      {config.ecomateConnected && (
        <AdminAlert tone="info">
          EcoMate is connected — this order syncs to EcoMate, stock follows
          EcoMate status, and payment verification happens there.
        </AdminAlert>
      )}
      <ManualOrderForm
        shipping={config.shipping}
        symbol={config.currency.symbol}
        connected={config.ecomateConnected}
        gateways={gateways.map((g) => ({ id: g.id, name: g.name, accountNumber: g.accountNumber }))}
      />
    </div>
  );
}
