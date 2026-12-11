import { redirect } from "next/navigation";
import { inputCls as sharedInputCls } from "@/components/ui/classes";
import { SubmitButton } from "@/components/ui/button";
import { getOrder } from "@/server/orders/queries";
import { createOrderAccessToken } from "@/server/orders/order-access";
export const dynamic = "force-dynamic";
export const metadata = { title: "Track your order", robots: { index: false, follow: false } };
export default async function TrackOrderPage({ searchParams }: { searchParams: Promise<{ number?: string; phone?: string; error?: string }> }) {
  const { number, phone, error } = await searchParams;
  // Legacy ?number&phone links: verify and swap to a signed-token URL.
  if (number && phone) {
    const order = await getOrder(number, phone).catch(() => null);
    if (order) redirect(`/order/${encodeURIComponent(order.number)}?t=${createOrderAccessToken(order.number, order.phone)}`);
    redirect("/orders?error=not-found");
  }
  const inputCls = `mt-1 ${sharedInputCls}`;
  return (
    <div className="mx-auto max-w-md px-4 py-10">
      <h1 className="font-bold">Track your order</h1>
      <p className="mt-1 text-sm text-muted-foreground">Enter your order number and mobile number.</p>
      {error ? (
        <p role="alert" className="mt-4 rounded-xl bg-surface p-3 text-sm font-medium text-danger">
          We could not find that order. Check the order number and mobile number, then try again.
        </p>
      ) : null}
      <form method="post" action="/api/order-access" className="mt-6 space-y-4">
        <label className="block text-sm font-medium">Order number<input aria-label="FS-XXXXXX" name="number" required autoComplete="off" placeholder="FS-XXXXXX" className={inputCls} /></label>
        <label className="block text-sm font-medium">Mobile number<input name="phone" required type="tel" autoComplete="tel" placeholder="01XXXXXXXXX" inputMode="tel" className={inputCls} /></label>
        <SubmitButton pendingLabel="Working...">Track order</SubmitButton>
      </form>
    </div>
  );
}
