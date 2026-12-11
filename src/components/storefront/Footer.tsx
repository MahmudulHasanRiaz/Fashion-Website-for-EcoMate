import Link from "next/link";
import { Banknote, Clock, Mail, MapPin, MessageCircle, Phone, RotateCcw, ShieldCheck, Truck } from "lucide-react";
import { publishedPages } from "@/server/content/queries";
import { loadStoreConfig } from "@/server/settings/load";
import { categoryTree } from "@/server/catalog/queries";
import { LEGAL_PAGES, LEGAL_SLUGS } from "@/features/content/legal-pages";
import { formatMoney } from "@/lib/money";
import { containerWide } from "./recipes";
import { normalizePhone } from "@/lib/phone";

/* One row geometry for every footer link: 44px target, text flush with the
   column heading (-mx/px pair gives the focus ring breathing room without
   shifting the text), wraps inside its own column only. */
const linkCls =
  "-mx-1.5 flex min-h-11 min-w-0 items-center break-words rounded-md px-1.5 py-1 leading-snug text-muted-foreground transition-colors duration-(--motion-fast) hover:text-brand hover:underline hover:underline-offset-4 focus-visible:outline-2 focus-visible:outline-ring";
const headingCls =
  "flex h-6 items-center text-xs font-bold uppercase tracking-[0.08em] text-foreground";
const contactCls =
  "-mx-1.5 flex min-h-11 min-w-0 items-start gap-2.5 break-words rounded-md px-1.5 py-2.5 leading-snug text-muted-foreground";
const trustCls = "flex min-h-11 min-w-0 items-center gap-1.5 leading-snug";

async function enabledGatewayNames(): Promise<string[]> {
  try {
    const { getDb, isDbConfigured } = await import("@/server/db");
    if (!isDbConfigured()) return [];
    const { manualGateways } = await import("@/server/db/schema");
    const { eq, asc } = await import("drizzle-orm");
    const rows = await getDb().select({ name: manualGateways.name }).from(manualGateways)
      .where(eq(manualGateways.enabled, true)).orderBy(asc(manualGateways.sortOrder));
    return rows.map((r) => r.name);
  } catch { return []; }
}

export async function Footer() {
  const [config, pages, categories, gateways] = await Promise.all([
    loadStoreConfig(), publishedPages(), categoryTree().catch(() => []), enabledGatewayNames(),
  ]);
  /* Caps keep the three link columns near-equal height however many
     categories/pages exist; with none, the fixed links still fill them. */
  const roots = categories.filter((c) => !c.parentId && c.count > 0).slice(0, 4);
  const otherPages = pages.filter((p) => !LEGAL_SLUGS.has(p.slug)).slice(0, 3);
  const socials = [
    { label: "Facebook", href: config.social.facebook },
    { label: "Instagram", href: config.social.instagram },
    { label: "TikTok", href: config.social.tiktok },
    { label: "YouTube", href: config.social.youtube },
  ].filter((s) => s.href);
  const year = new Date().getFullYear();
  return (
    <footer className="mt-10 border-t border-border bg-surface pb-(--bottom-nav-h) md:mt-16 md:pb-0 print:hidden">
      {/* Mobile: brand full width, Shop/Help side by side, Policies full
          width below (never a lone half-width column). Desktop: 4 columns. */}
      <div className={`${containerWide} grid grid-cols-2 gap-x-6 gap-y-8 py-8 text-sm sm:gap-x-8 md:py-10 lg:grid-cols-[1.35fr_1fr_1fr_1fr] lg:gap-x-10 lg:py-12`}>
        <div className="col-span-2 min-w-0 lg:col-span-1">
          <p className="flex min-h-6 items-center break-words font-display text-lg font-bold leading-tight text-foreground">
            {config.storeName}
          </p>
          <p className="mt-2.5 max-w-[34ch] leading-relaxed text-muted-foreground">
            Fashion for everyone, delivered all over Bangladesh{config.codEnabled ? " — cash on delivery" : ""}.
          </p>
          {(config.storePhone || config.storeEmail || config.storeAddress || config.openingHours) && (
            <address className="mt-3 not-italic">
              <ul>
                {config.storePhone ? (
                  <li>
                    <a href={`tel:${config.storePhone.replace(/[^+\d]/g, "")}`}
                      className={`${contactCls} tabular-nums transition-colors duration-(--motion-fast) hover:text-brand hover:underline hover:underline-offset-4 focus-visible:outline-2 focus-visible:outline-ring`}>
                      <Phone size={16} aria-hidden className="mt-0.5 shrink-0" />
                      <span className="min-w-0">{config.storePhone}</span>
                    </a>
                  </li>
                ) : null}
                {config.storePhone ? (
                  <li>
                    <a href={`https://wa.me/${normalizePhone(config.storePhone).replace("+", "")}`} target="_blank" rel="noreferrer"
                      className={`${contactCls} transition-colors duration-(--motion-fast) hover:text-brand hover:underline hover:underline-offset-4 focus-visible:outline-2 focus-visible:outline-ring`}>
                      <MessageCircle size={16} aria-hidden className="mt-0.5 shrink-0" />
                      <span className="min-w-0">Chat on WhatsApp</span>
                    </a>
                  </li>
                ) : null}
                {config.storeEmail ? (
                  <li>
                    <a href={`mailto:${config.storeEmail}`}
                      className={`${contactCls} [overflow-wrap:anywhere] transition-colors duration-(--motion-fast) hover:text-brand hover:underline hover:underline-offset-4 focus-visible:outline-2 focus-visible:outline-ring`}>
                      <Mail size={16} aria-hidden className="mt-0.5 shrink-0" />
                      <span className="min-w-0">{config.storeEmail}</span>
                    </a>
                  </li>
                ) : null}
                {config.storeAddress ? (
                  <li className={contactCls}>
                    <MapPin size={16} aria-hidden className="mt-0.5 shrink-0" />
                    <span className="min-w-0">{config.storeAddress}</span>
                  </li>
                ) : null}
                {config.openingHours ? (
                  <li className={contactCls}>
                    <Clock size={16} aria-hidden className="mt-0.5 shrink-0" />
                    <span className="min-w-0">{config.openingHours}</span>
                  </li>
                ) : null}
              </ul>
            </address>
          )}
          {socials.length > 0 && (
            <ul className="mt-4 flex flex-wrap gap-2" aria-label="Social links">
              {socials.map((s) => (
                <li key={s.label}>
                  <a href={s.href} target="_blank" rel="noopener noreferrer" aria-label={`${config.storeName} on ${s.label}`}
                    className="inline-flex min-h-11 items-center rounded-md border border-border bg-background px-3.5 text-[13px] font-semibold text-foreground transition-colors duration-(--motion-fast) hover:border-brand hover:text-brand focus-visible:outline-2 focus-visible:outline-ring">
                    {s.label}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>

        <nav aria-label="Shop" className="min-w-0">
          <p className={headingCls}>Shop</p>
          <ul className="mt-1.5">
            {roots.map((c) => (
              <li key={c.id}><Link href={`/shop?category=${c.slug}`} className={linkCls}>{c.name}</Link></li>
            ))}
            <li><Link href="/shop" className={linkCls}>Shop all</Link></li>
            <li><Link href="/categories" className={linkCls}>Categories</Link></li>
            <li><Link href="/shop?sale=1" className={`${linkCls} font-semibold text-accent`}>Sale</Link></li>
            <li><Link href="/search" className={linkCls}>Search</Link></li>
          </ul>
        </nav>

        <nav aria-label="Help" className="min-w-0">
          <p className={headingCls}>Help</p>
          <ul className="mt-1.5">
            <li><Link href="/orders" className={linkCls}>Track order</Link></li>
            <li><Link href="/contact" className={linkCls}>Contact us</Link></li>
            <li><Link href="/account" className={linkCls}>My account</Link></li>
            <li><Link href="/wishlist" className={linkCls}>Wishlist</Link></li>
            <li><Link href="/cart" className={linkCls}>My bag</Link></li>
            {otherPages.map((p) => (
              <li key={p.id}><Link href={`/pages/${p.slug}`} className={linkCls}>{p.title}</Link></li>
            ))}
          </ul>
        </nav>

        {/* Full width on mobile with its own 2-col list, so long policy
            titles get half the screen each instead of a quarter. */}
        <nav aria-label="Policies" className="col-span-2 min-w-0 lg:col-span-1">
          <p className={headingCls}>Policies</p>
          <ul className="mt-1.5 grid grid-cols-2 gap-x-6 sm:gap-x-8 lg:grid-cols-1 lg:gap-x-0">
            {LEGAL_PAGES.map((p) => (
              <li key={p.slug} className="min-w-0">
                <Link href={`/pages/${p.slug}`} className={linkCls}>{p.title}</Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>

      <div className="border-t border-border">
        <div className={`${containerWide} flex flex-col gap-1 py-4 text-xs text-muted-foreground md:flex-row md:items-center md:justify-between md:gap-x-8 md:py-3`}>
          <ul className="grid grid-cols-2 gap-x-6 tabular-nums sm:flex sm:flex-wrap sm:items-center sm:gap-x-6">
            {config.codEnabled ? (
              <li className={trustCls}><Banknote size={15} aria-hidden className="shrink-0" /> Cash on delivery</li>
            ) : null}
            {gateways.length > 0 ? (
              <li className={trustCls}><ShieldCheck size={15} aria-hidden className="shrink-0" /> Pay with {gateways.join(", ")}</li>
            ) : null}
            <li className={trustCls}>
              <Truck size={15} aria-hidden className="shrink-0" />
              {config.shipping.freeDeliveryMin > 0
                ? `Free delivery over ${formatMoney(config.shipping.freeDeliveryMin, config.currency.symbol)}`
                : "Delivery all over Bangladesh"}
            </li>
            <li className="min-w-0">
              <Link href="/pages/returns-and-refunds"
                className={`${trustCls} -mx-1.5 rounded-md px-1.5 transition-colors duration-(--motion-fast) hover:text-brand hover:underline hover:underline-offset-4 focus-visible:outline-2 focus-visible:outline-ring`}>
                <RotateCcw size={15} aria-hidden className="shrink-0" /> Easy size exchange
              </Link>
            </li>
          </ul>
          <p className="flex min-h-11 shrink-0 items-center leading-snug md:justify-end">
            © {year} {config.storeName}. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
}
