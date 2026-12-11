import { redirect } from "next/navigation";
export const dynamic = "force-dynamic";
export const metadata = { title: "Track your order" };
export default async function TrackOrderPage({ searchParams }: { searchParams: Promise<{ number?: string; phone?: string }> }) {
  const { number, phone } = await searchParams;
  if (number && phone) redirect(`/order/${encodeURIComponent(number)}?phone=${encodeURIComponent(phone)}`);
  const inputCls = "mt-1 min-h-11 w-full rounded-md border border-border bg-background px-3 py-2.5 text-base outline-none focus-visible:outline-2 focus-visible:outline-brand";
  return (
    <div className="mx-auto max-w-md px-4 py-10">
      <h1 className="text-2xl font-bold">Track your order</h1>
      <p className="mt-1 text-sm text-muted-foreground">Enter your order number and mobile number.</p>
      <form method="get" action="/orders" className="mt-6 space-y-4">
        <label className="block text-sm font-medium">Order number<input name="number" required autoComplete="off" placeholder="FS-XXXXXX" className={inputCls} /></label>
        <label className="block text-sm font-medium">Mobile number<input name="phone" required type="tel" autoComplete="tel" placeholder="01XXXXXXXXX" inputMode="tel" className={inputCls} /></label>
        <button className="min-h-11 w-full rounded-full bg-brand py-3 text-sm font-semibold text-brand-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">Track order</button>
      </form>
    </div>
  );
}
