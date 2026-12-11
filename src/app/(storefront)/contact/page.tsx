import Link from "next/link";
import { Clock, Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import { activeBlocks } from "@/server/content/queries";
import { loadStoreConfig } from "@/server/settings/load";
import { ContactForm } from "@/components/storefront/ContactForm";
import { normalizePhone } from "@/lib/phone";
import { cardCls, containerContent } from "@/components/storefront/recipes";
export const dynamic = "force-dynamic";
export const metadata = { title: "Contact us", alternates: { canonical: "/contact" }, openGraph: { title: "Contact us", url: "/contact", type: "website" } };
export default async function ContactPage() {
  const [config, locations] = await Promise.all([loadStoreConfig(), activeBlocks("location")]);
  const whatsapp = config.storePhone
    ? `https://wa.me/${normalizePhone(config.storePhone).replace("+", "")}` : null;
  const c = config.content;
  const cards = [
    ...(whatsapp ? [{ Icon: MessageCircle, title: c.contactWhatsappTitle, body: c.contactWhatsappBody, href: whatsapp, external: true }] : []),
    ...(config.storePhone ? [{ Icon: Phone, title: c.contactCallTitle, body: config.storePhone, href: `tel:${config.storePhone.replace(/[^+\d]/g, "")}`, external: false }] : []),
    ...(config.storeEmail ? [{ Icon: Mail, title: c.contactEmailTitle, body: config.storeEmail, href: `mailto:${config.storeEmail}`, external: false }] : []),
  ];
  return (
    <div className={`${containerContent} py-8 sm:py-10`}>
      <h1 className="font-bold">{c.contactTitle}</h1>
      {c.contactIntro ? (
        <p className="mt-2 text-sm text-muted-foreground">{c.contactIntro}</p>
      ) : null}
      {config.openingHours ? (
        <p className="mt-3 flex items-center gap-2 text-sm font-medium">
          <Clock size={16} aria-hidden className="text-muted-foreground" /> {config.openingHours}
        </p>
      ) : null}
      {cards.length > 0 && (
        <div className="mt-6 grid gap-3 sm:grid-cols-[repeat(auto-fit,minmax(10rem,1fr))]">
          {cards.map(({ Icon, title, body, href, external }) => (
            <a key={title} href={href} {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
              className={`${cardCls} transition-colors duration-(--motion-fast) hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring`}>
              <span className="grid h-10 w-10 place-items-center rounded-full bg-surface text-foreground">
                <Icon size={18} aria-hidden />
              </span>
              <span className="mt-2 block font-bold">{title}</span>
              <span className="mt-0.5 block break-all text-sm text-muted-foreground">{body}</span>
            </a>
          ))}
        </div>
      )}
      {config.storeAddress ? (
        <p className="mt-4 flex items-start gap-2 text-sm"><MapPin size={16} aria-hidden className="mt-0.5 shrink-0" /> {config.storeAddress}</p>
      ) : null}
      <section className="mt-10">
        {c.contactMessageHeading ? <h2>{c.contactMessageHeading}</h2> : null}
        <div className="mt-4 max-w-xl"><ContactForm /></div>
      </section>
      <p className="mt-8 text-sm text-muted-foreground">
        Looking for your parcel? <Link href="/orders" className="inline-flex min-h-11 items-center font-semibold text-foreground underline">Track your order</Link>
        {" · "}
        <Link href="/pages/returns-and-refunds" className="inline-flex min-h-11 items-center font-semibold text-foreground underline">Exchange &amp; returns</Link>
      </p>
      {locations.length > 0 && (
        <section className="mt-10">
          {c.contactStoresHeading ? <h2>{c.contactStoresHeading}</h2> : null}
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {locations.map((l) => (
              <div key={l.id} className={cardCls}>
                <p className="font-semibold">{l.title}</p>
                {l.body && <p className="mt-1 whitespace-pre-line text-sm text-muted-foreground">{l.body}</p>}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
