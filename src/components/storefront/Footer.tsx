import Link from "next/link";
import { lowestFreeThreshold } from "@/commerce/shipping";
import { Banknote, Clock, Mail, MapPin, MessageCircle, Phone, RotateCcw, Truck } from "lucide-react";
import { publishedPages } from "@/server/content/queries";
import { loadStoreConfig } from "@/server/settings/load";
import { categoryTree } from "@/server/catalog/queries";
import { LEGAL_PAGES, LEGAL_SLUGS } from "@/features/content/legal-pages";
import { formatMoney } from "@/lib/money";
import { containerWide } from "./recipes";
import { normalizePhone } from "@/lib/phone";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { fillTemplate } from "@/features/content/site-content";

/* Mobile footer = clear stacked sections (brand/contact, Shop|Help,
   Policies, trust, copyright) split by hairlines, 40px tap rows,
   13px text; desktop = balanced 4 columns, 40px rows, 14px text.
   Link text flush with its heading (-mx/px pair = focus-ring room
   without shifting text); long names wrap inside their own column. */
const linkCls =
  "-mx-1.5 flex min-h-10 min-w-0 items-center break-words rounded-md px-1.5 py-0.5 leading-snug text-muted-foreground transition-colors duration-(--motion-fast) hover:text-brand hover:underline hover:underline-offset-4 focus-visible:outline-2 focus-visible:outline-ring lg:min-h-9";
const headingCls =
  "flex h-5 items-center text-[11px] font-bold uppercase tracking-[0.1em] text-foreground";
const contactCls =
  "-mx-1.5 flex min-h-10 min-w-0 items-center gap-2 break-words rounded-md px-1.5 py-1 leading-snug text-muted-foreground lg:min-h-9";
/* Policies: tidy wrap-chips on mobile (long titles never ragged-wrap in
   a half column), plain list rows in the desktop column. */
const policyLinkCls =
  "-mx-1.5 flex min-h-10 min-w-0 items-center break-words rounded-md px-1.5 py-0.5 leading-snug text-muted-foreground transition-colors duration-(--motion-fast) hover:text-brand hover:underline hover:underline-offset-4 focus-visible:outline-2 focus-visible:outline-ring lg:min-h-9";
const trustCls = "flex min-h-10 min-w-0 items-center gap-1.5 leading-snug";

async function enabledGatewayNames(): Promise<string[]> {
  try {
    const { getDb, isDbConfigured } = await import("@/server/db");
    if (!isDbConfigured()) return [];
    const { manualGateways } = await import("@/server/db/schema");
    const { and, eq, asc } = await import("drizzle-orm");
    const rows = await getDb().select({ name: manualGateways.name }).from(manualGateways)
      .where(and(eq(manualGateways.enabled, true), eq(manualGateways.isDemo, false)))
      .orderBy(asc(manualGateways.sortOrder));
    return rows.map((r) => r.name);
  } catch { return []; }
}

export async function Footer() {
  const [config, pages, categories, gateways] = await Promise.all([
    loadStoreConfig(), publishedPages(), categoryTree().catch(() => []), enabledGatewayNames(),
  ]);
  /* Caps balance Shop vs Help row-for-row (max 7 each) however many
     categories/pages exist; with none, the fixed links still fill them. */
  const roots = categories.filter((c) => !c.parentId && c.count > 0).slice(0, 3);
  const otherPages = pages.filter((p) => !LEGAL_SLUGS.has(p.slug)).slice(0, 2);
  const socials = [
    { label: "Facebook", href: config.social.facebook },
    { label: "Instagram", href: config.social.instagram },
    { label: "TikTok", href: config.social.tiktok },
    { label: "YouTube", href: config.social.youtube },
  ].filter((s) => s.href);
  const year = new Date().getFullYear();
  const c = config.content; // admin-editable copy; empty hides the element
  const rawTagline = config.codEnabled ? c.footerTaglineCod : c.footerTagline;
  const tagline = config.trust.delivery ? rawTagline
    : rawTagline.replace(/,?\s*delivered all over Bangladesh/i, "").replace(/\s{2,}/g, " ");
  return (
    <footer className="mt-6 border-t border-border bg-surface pb-(--bottom-nav-h) md:mt-10 md:pb-0 print:hidden">
      {/* Mobile sections: brand/contact, Shop|Help, Policies — hairline
          between each, no giant gaps. Desktop: 4 balanced columns. */}
      <div className={`${containerWide} grid grid-cols-2 gap-x-5 gap-y-3 pb-3 pt-4 text-[13px] sm:gap-x-8 lg:grid-cols-[1.5fr_0.8fr_0.9fr_1.1fr] lg:gap-x-8 lg:gap-y-0 lg:py-7 lg:text-sm`}>
        <div className="col-span-2 min-w-0 border-b border-border pb-4 lg:col-span-1 lg:border-0 lg:pb-0">
          <div className="flex min-h-6 items-center text-foreground">
            <BrandLogo storeName={config.storeName} brand={config.theme} size="footer" />
          </div>
          {tagline ? (
            <p className="mt-1 max-w-[38ch] leading-snug text-muted-foreground">{tagline}</p>
          ) : null}
          {(config.storePhone || config.storeEmail || config.storeAddress || config.openingHours) && (
            <address className="mt-1.5 not-italic">
              {/* 2-col contact grid on mobile: phone/WhatsApp/email/hours
                  pair up instead of five tall stacked rows; address (long)
                  spans both. Desktop: single column. */}
              <ul className="grid grid-cols-2 gap-x-5 lg:grid-cols-1">
                {config.storePhone ? (
                  <li>
                    <a href={`tel:${config.storePhone.replace(/[^+\d]/g, "")}`}
                      className={`${contactCls} tabular-nums transition-colors duration-(--motion-fast) hover:text-brand hover:underline hover:underline-offset-4 focus-visible:outline-2 focus-visible:outline-ring`}>
                      <Phone size={15} aria-hidden className="shrink-0" />
                      <span className="min-w-0">{config.storePhone}</span>
                    </a>
                  </li>
                ) : null}
                {config.storePhone && c.footerWhatsappLabel ? (
                  <li>
                    <a href={`https://wa.me/${normalizePhone(config.storePhone).replace("+", "")}`} target="_blank" rel="noreferrer"
                      className={`${contactCls} transition-colors duration-(--motion-fast) hover:text-brand hover:underline hover:underline-offset-4 focus-visible:outline-2 focus-visible:outline-ring`}>
                      <MessageCircle size={15} aria-hidden className="shrink-0" />
                      {c.footerWhatsappLabel ? <span className="min-w-0">{c.footerWhatsappLabel}</span> : null}
                    </a>
                  </li>
                ) : null}
                {config.storeEmail ? (
                  <li>
                    <a href={`mailto:${config.storeEmail}`}
                      className={`${contactCls} [overflow-wrap:anywhere] transition-colors duration-(--motion-fast) hover:text-brand hover:underline hover:underline-offset-4 focus-visible:outline-2 focus-visible:outline-ring`}>
                      <Mail size={15} aria-hidden className="shrink-0" />
                      <span className="min-w-0">{config.storeEmail}</span>
                    </a>
                  </li>
                ) : null}
                {config.storeAddress ? (
                  <li className={`${contactCls} order-last col-span-2 lg:col-span-1`}>
                    <MapPin size={15} aria-hidden className="shrink-0" />
                    <span className="min-w-0">{config.storeAddress}</span>
                  </li>
                ) : null}
                {config.openingHours ? (
                  <li className={contactCls}>
                    <Clock size={15} aria-hidden className="shrink-0" />
                    <span className="min-w-0">{config.openingHours}</span>
                  </li>
                ) : null}
              </ul>
            </address>
          )}
          {socials.length > 0 && (
            <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Social links">
              {socials.map((s) => (
                <li key={s.label}>
                  <a href={s.href} target="_blank" rel="noopener noreferrer" aria-label={`${config.storeName} on ${s.label}`}
                    className="inline-flex min-h-10 items-center rounded-md border border-border bg-background px-2.5 text-[13px] lg:min-h-10 lg:px-3 font-semibold text-foreground transition-colors duration-(--motion-fast) hover:border-brand hover:text-brand focus-visible:outline-2 focus-visible:outline-ring">
                    {s.label}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>

        <nav aria-label="Shop" className="min-w-0">
          {c.footerShopHeading ? <p className={headingCls}>{c.footerShopHeading}</p> : null}
          <ul className="mt-0.5">
            {roots.map((c) => (
              <li key={c.id}><Link href={`/shop?category=${c.slug}`} className={linkCls}>{c.name}</Link></li>
            ))}
            <li><Link href="/shop" className={linkCls}>Shop all</Link></li>
            <li><Link href="/categories" className={linkCls}>Categories</Link></li>
            <li><Link href="/shop?sale=1" className={`${linkCls} font-semibold text-accent`}>Sale</Link></li>
          </ul>
        </nav>

        <nav aria-label="Help" className="min-w-0">
          {c.footerHelpHeading ? <p className={headingCls}>{c.footerHelpHeading}</p> : null}
          <ul className="mt-0.5">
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

        {/* Policies: own full-width section, wrap-chips on mobile so
            long titles stay tidy at any count/length; desktop column list. */}
        <nav aria-label="Policies" className="col-span-2 min-w-0 border-t border-border pt-3 lg:col-span-1 lg:border-0 lg:pt-0">
          {c.footerPoliciesHeading ? <p className={headingCls}>{c.footerPoliciesHeading}</p> : null}
          <ul className="mt-0.5 grid grid-cols-2 gap-x-5 lg:flex lg:flex-col">
            {LEGAL_PAGES.map((p) => (
              <li key={p.slug} className="min-w-0 max-w-full">
                <Link href={`/pages/${p.slug}`} className={policyLinkCls}>{p.title}</Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>

      <div className="border-t border-border">
        <div className={`${containerWide} flex flex-col items-center gap-1 py-2.5 text-xs text-muted-foreground md:grid md:grid-cols-[1fr_auto_1fr] md:items-center md:gap-x-6`}>
          {/* One tidy trust/payment row that wraps cleanly at any
              gateway count/name length — never a ragged 2-col grid. */}
          <ul className="flex flex-wrap items-center justify-center gap-x-4 gap-y-0.5 text-center tabular-nums md:justify-start md:gap-x-5 md:text-left">
            {(config.codEnabled || gateways.length > 0) ? (
              <li className={`${trustCls} whitespace-nowrap`}><Banknote size={14} aria-hidden className="shrink-0" />
                Pay with {[config.codEnabled ? "COD" : null, ...gateways.slice(0, 4)].filter(Boolean).join(", ")}{gateways.length > 4 ? ` +${gateways.length - 4} more` : ""}
              </li>
            ) : null}
            {config.trust.delivery && (lowestFreeThreshold(config.shipping) > 0 ? c.footerFreeDeliveryLabel : c.footerDeliveryLabel) ? (
              <li className={trustCls}>
                <Truck size={14} aria-hidden className="shrink-0" />
                {lowestFreeThreshold(config.shipping) > 0
                  ? fillTemplate(c.footerFreeDeliveryLabel, { amount: formatMoney(lowestFreeThreshold(config.shipping), config.currency.symbol) })
                  : c.footerDeliveryLabel}
              </li>
            ) : null}
            {config.trust.exchange && c.footerExchangeLabel ? (
              <li className="min-w-0">
                <Link href="/pages/returns-and-refunds"
                  className={`${trustCls} -mx-1.5 rounded-md px-1.5 transition-colors duration-(--motion-fast) hover:text-brand hover:underline hover:underline-offset-4 focus-visible:outline-2 focus-visible:outline-ring`}>
                  <RotateCcw size={14} aria-hidden className="shrink-0" /> {c.footerExchangeLabel}
                </Link>
              </li>
            ) : null}
          </ul>
          <p className="w-full text-center leading-snug md:w-auto md:whitespace-nowrap">
            {c.footerCopyright
              ? fillTemplate(c.footerCopyright, { year, store: config.storeName })
                  // Older saved copy: "© 2026 Store. All rights reserved."
                  // reads as two sentences — one line, comma form (Boss).
                  .replace(/\.\s+All rights reserved\.?$/i, ", all rights reserved")
                  .replace(/\.$/, "")
              : null}
            {c.footerCopyright ? " · " : null}
            Built with <a href="https://ecomate.bd" target="_blank" rel="noreferrer" className="font-semibold hover:text-brand hover:underline hover:underline-offset-4">EcoMate</a>
          </p>
        </div>
      </div>
    </footer>
  );
}
