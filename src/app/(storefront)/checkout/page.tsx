import { sql } from "drizzle-orm";
import {
  CheckoutForm,
  type CheckoutPrefill,
  type GatewayOption,
} from "@/components/storefront/CheckoutForm";
import { loadStoreConfig } from "@/server/settings/load";
import { getDb, isDbConfigured } from "@/server/db";
import { getSession } from "@/server/auth/session";
import { containerWide } from "@/components/storefront/recipes";
export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false }, title: "Checkout", alternates: { canonical: "/checkout" } };

/** Signed-in prefill: default saved address first, then profile/customer
 *  phone. Guests get nothing here — the form restores their local draft. */
async function loadPrefill(): Promise<{ prefill: CheckoutPrefill; signedIn: boolean }> {
  if (!isDbConfigured()) return { prefill: {}, signedIn: false };
  let signedIn = false;
  try {
    const session = await getSession();
    if (!session?.user) return { prefill: {}, signedIn: false };
    signedIn = true;
    const db = getDb();
    const [addrRows] = await db.execute(sql`
      SELECT name, phone, district, thana, address_line FROM addresses
      WHERE user_id = ${session.user.id}
      ORDER BY is_default DESC, updated_at DESC LIMIT 1`);
    const addr = (addrRows as unknown as Record<string, unknown>[])[0];
    let phone = addr?.phone ? String(addr.phone) : "";
    if (!phone) {
      const [custRows] = await db.execute(sql`
        SELECT phone FROM customers WHERE user_id = ${session.user.id} LIMIT 1`);
      const cust = (custRows as unknown as Record<string, unknown>[])[0];
      if (cust?.phone) phone = String(cust.phone);
    }
    return {
      signedIn: true,
      prefill: {
        name: addr?.name ? String(addr.name) : (session.user.name ?? ""),
        phone,
        district: addr?.district ? String(addr.district) : "",
        thana: addr?.thana ? String(addr.thana) : "",
        address: addr?.address_line ? String(addr.address_line) : "",
      },
    };
  } catch {
    return { prefill: {}, signedIn };
  }
}

export default async function CheckoutPage() {
  const config = await loadStoreConfig();
  let gateways: GatewayOption[] = [];
  if (isDbConfigured()) {
    const [rows] = await getDb().execute(
      sql`SELECT id,name,account_number,account_type,instructions FROM manual_gateways WHERE enabled=1 AND is_demo=0 ORDER BY sort_order`,
    );
    gateways = (rows as unknown as Record<string, unknown>[]).map((g) => ({
      id: String(g.id),
      name: String(g.name),
      accountNumber: String(g.account_number),
      accountType: g.account_type ? String(g.account_type) : null,
      instructions: g.instructions ? String(g.instructions) : null,
    }));
  }
  const { prefill, signedIn } = await loadPrefill();
  // One short line max: guests get the no-account reassurance; signed-in
  // shoppers get the form's own prefill note instead of a second message.
  const subtitle = signedIn ? null : config.content.checkoutGuestNote || null;
  return (
    <div className={`${containerWide} py-3 sm:py-6`}>
      {/* Slim checkout chrome within page ownership: hide footer + bottom
          nav (header/logo stays for trust and exit), and drop the bottom
          -nav offset so the sticky total sits flush. */}
      <style>{`:root{--bottom-nav-h:0px}body>footer,footer,nav[aria-label="Main"]{display:none!important}`}</style>
      <div className="mx-auto w-full max-w-6xl">
      <h1 className="text-xl font-bold leading-tight sm:text-[1.375rem]">Checkout</h1>
      {subtitle ? (
        <p className="mb-3 mt-0.5 text-[13px] text-muted-foreground">{subtitle}</p>
      ) : (
        <div className="mb-3" />
      )}
      <CheckoutForm
        shipping={config.shipping}
        codEnabled={config.codEnabled}
        gateways={gateways}
        prefill={prefill}
        storePhone={config.storePhone}
        fieldOrder={config.checkoutFieldOrder}
      />
      </div>
    </div>
  );
}
