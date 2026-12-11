import { redirect } from "next/navigation";
import { inputCls, labelCls } from "@/components/ui/classes";
import { alertCls, containerNarrow } from "@/components/storefront/recipes";
import { SubmitButton } from "@/components/ui/button";
import { headers } from "next/headers";
import { getOrder } from "@/server/orders/queries";
import { createOrderAccessToken, orderAccessClaimPath } from "@/server/orders/order-access";
import { checkOrderLookupLimit } from "@/server/orders/order-lookup-limit";
import { deriveClientIp } from "@/server/rate-limit";
export const dynamic = "force-dynamic";
export const metadata = { title: "Track your order", robots: { index: false, follow: false }, alternates: { canonical: "/orders" } };
export default async function TrackOrderPage({ searchParams }: { searchParams: Promise<{ number?: string; phone?: string; error?: string }> }) {
  const { number, phone, error } = await searchParams;
  // Legacy ?number&phone links: verify and swap to a signed-token URL.
  // Rate-limited identically to the POST form (audit H1): predictable
  // order numbers must not make this an unthrottled phone-guessing oracle.
  if (number && phone) {
    const ip = deriveClientIp(await headers());
    if (!(await checkOrderLookupLimit(ip, phone.slice(0, 32))))
      redirect("/orders?error=rate-limited");
    const order = await getOrder(number.slice(0, 32), phone.slice(0, 32)).catch(() => null);
    if (order) redirect(orderAccessClaimPath(order.number, createOrderAccessToken(order.number, order.phone)));
    redirect("/orders?error=not-found");
  }
  return (
    <div className={`${containerNarrow} py-8 sm:py-10`}>
      <h1 className="font-bold">Track your order</h1>
      <p className="mt-1 text-sm text-muted-foreground">Enter your order number and mobile number.</p>
      {error ? (
        <p role="alert" className={alertCls("danger", "mt-4 font-medium")}>
          {error === "rate-limited"
            ? "Too many attempts. Please wait a moment and try again."
            : "We could not find that order. Check the order number and mobile number, then try again."}
        </p>
      ) : null}
      <form method="post" action="/api/order-access" className="mt-6 space-y-4">
        <div><label htmlFor="track-number" className={labelCls}>Order number</label><input id="track-number" name="number" required autoComplete="off" placeholder="261212-0001" className={inputCls} /></div>
        <div><label htmlFor="track-phone" className={labelCls}>Mobile number</label><input id="track-phone" name="phone" required type="tel" autoComplete="tel" placeholder="01XXXXXXXXX" inputMode="tel" className={inputCls} /></div>
        <SubmitButton pendingLabel="Working...">Track order</SubmitButton>
      </form>
    </div>
  );
}
