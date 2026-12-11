import Link from "next/link";
import { activeBlocks } from "@/server/content/queries";
import { loadStoreConfig } from "@/server/settings/load";
import { ContactForm } from "@/components/storefront/ContactForm";
import { normalizePhone } from "@/lib/phone";
export const dynamic = "force-dynamic";
export const metadata = { title: "Contact us" };
export default async function ContactPage() {
  const [config, locations] = await Promise.all([loadStoreConfig(), activeBlocks("location")]);
  const whatsapp = config.storePhone
    ? `https://wa.me/${normalizePhone(config.storePhone).replace("+", "")}`
    : null;
  const hasInfo = Boolean(config.storePhone || config.storeEmail || config.storeAddress);
  return <div className="mx-auto max-w-3xl px-4 py-10">
    <h1 className="text-3xl font-bold">Contact us</h1>
    <p className="mt-2 text-sm text-muted-foreground">
      Questions about an order, size or exchange? Message us below
      {config.storePhone ? ", call, or WhatsApp" : ""} — include your order number if you have one.
    </p>
    {hasInfo && (
      <div className="mt-6 grid gap-2 text-sm">
        {config.storePhone && (
          <p>Phone: <a className="font-semibold underline" href={`tel:${config.storePhone}`}>{config.storePhone}</a>
            {whatsapp && <> · <a className="font-semibold underline" href={whatsapp} target="_blank" rel="noopener noreferrer">WhatsApp</a></>}
          </p>
        )}
        {config.storeEmail && <p>Email: <a className="font-semibold underline" href={`mailto:${config.storeEmail}`}>{config.storeEmail}</a></p>}
        {config.storeAddress && <p>{config.storeAddress}</p>}
      </div>
    )}
    <section className="mt-8">
      <h2 className="text-xl font-bold">Send a message</h2>
      <div className="mt-4"><ContactForm /></div>
    </section>
    <p className="mt-8 text-sm text-muted-foreground">
      Looking for your parcel? <Link href="/orders" className="font-medium text-foreground underline">Track your order</Link>
    </p>
    {locations.length > 0 && <section className="mt-10"><h2 className="text-xl font-bold">Our stores</h2>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {locations.map((l) => <div key={l.id} className="rounded-xl border border-border p-4">
          <p className="font-semibold">{l.title}</p>{l.body && <p className="mt-1 whitespace-pre-line text-sm text-muted-foreground">{l.body}</p>}</div>)}
      </div></section>}
  </div>;
}
