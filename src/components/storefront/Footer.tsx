import Link from "next/link";
import { Banknote, Clock, Mail, MapPin, Phone, RotateCcw, ShieldCheck, Truck } from "lucide-react";
import { publishedPages } from "@/server/content/queries";
import { loadStoreConfig } from "@/server/settings/load";
import { categoryTree } from "@/server/catalog/queries";
import { LEGAL_PAGES, LEGAL_SLUGS } from "@/features/content/legal-pages";
import { formatMoney } from "@/lib/money";
import { normalizePhone } from "@/lib/phone";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { containerWide } from "./recipes";

const linkCls = "flex min-h-9 items-center rounded-md transition-colors duration-(--motion-fast) hover:text-brand hover:underline focus-visible:outline-2 focus-visible:outline-ring";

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
  const roots = categories.filter((c) => !c.parentId && c.count > 0).slice(0, 5);
  const otherPages = pages.filter((p) => !LEGAL_SLUGS.has(p.slug)).slice(0, 4);
  const socials = [
    { label: "Facebook", href: config.social.facebook },
    { label: "Instagram", href: config.social.instagram },
    { label: "TikTok", href: config.social.tiktok },
    { label: "YouTube", href: config.social.youtube },
  ].filter((s) => s.href);
  const whatsapp = config.storePhone
    ? `https://wa.me/${normalizePhone(config.storePhone).replace("+", "")}` : null;
  const year = new Date().getFullYear();
  return (
    <footer className="mt-10 border-t border-border bg-surface pb-(--bottom-nav-h) md:mt-16 md:pb-0 print:hidden">
      <div className={`${containerWide} grid grid-cols-2 gap-x-6 gap-y-6 py-7 text-sm md:gap-y-10 md:py-10 lg:grid-cols-[1.4fr_1fr_1fr_1fr]`}>
        <div className="col-span-2 lg:col-span-1">
          <p className="font-display text-lg font-bold">{config.storeName}</p>
          <p className="mt-2 max-w-xs text-muted-foreground">
            Fashion for everyone, delivered all over Bangladesh{config.codEnabled ? " — cash on delivery" : ""}.
          </p>
          <div className="mt-3 grid gap-1">
            {config.storePhone ? (
              <a href={`tel:${config.storePhone.replace(/[^+\d]/g, "")}`} className={`${linkCls} gap-2 tabular-nums`}>
                <Phone size={16} aria-hidden /> {config.storePhone}
                {whatsapp ? <span className="text-muted-foreground">· WhatsApp available</span> : null}
              </a>
            ) : null}
            {config.storeEmail ? (
              <a href={`mailto:${config.storeEmail}`} className={`${linkCls} gap-2 break-all`}>
                <Mail size={16} aria-hidden className="shrink-0" /> {config.storeEmail}
              </a>
            ) : null}
            {config.storeAddress ? (
              <p className="flex min-h-9 items-center gap-2"><MapPin size={16} aria-hidden className="shrink-0" /> {config.storeAddress}</p>
            ) : null}
            {config.openingHours ? (
              <p className="flex min-h-9 items-center gap-2"><Clock size={16} aria-hidden className="shrink-0" /> {config.openingHours}</p>
            ) : null}
          </div>
          {socials.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {socials.map((s) => (
                <a key={s.label} href={s.href} target="_blank" rel="noopener noreferrer" aria-label={`${config.storeName} on ${s.label}`}
                  className="inline-flex min-h-9 items-center rounded-md border border-border-strong px-3 text-xs font-semibold hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring">
                  {s.label}
                </a>
              ))}
            </div>
          )}
          <div className="mt-3 flex items-center gap-2">
            <ThemeToggle />
            <span className="text-muted-foreground">Appearance</span>
          </div>
        </div>
        <nav aria-label="Shop" className="flex flex-col">
          <p className="mb-2 text-xs font-bold uppercase tracking-wide">Shop</p>
          {roots.map((c) => <Link key={c.id} href={`/shop?category=${c.slug}`} className={linkCls}>{c.name}</Link>)}
          <Link href="/shop" className={linkCls}>Shop all</Link>
          <Link href="/shop?sale=1" className={`${linkCls} font-semibold text-accent`}>Sale</Link>
          <Link href="/search" className={linkCls}>Search</Link>
        </nav>
        <nav aria-label="Help" className="flex flex-col">
          <p className="mb-2 text-xs font-bold uppercase tracking-wide">Help</p>
          <Link href="/orders" className={linkCls}>Track order</Link>
          <Link href="/contact" className={linkCls}>Contact us</Link>
          <Link href="/account" className={linkCls}>My account</Link>
          <Link href="/wishlist" className={linkCls}>Wishlist</Link>
          <Link href="/cart" className={linkCls}>My bag</Link>
          {otherPages.map((p) => <Link key={p.id} href={`/pages/${p.slug}`} className={linkCls}>{p.title}</Link>)}
        </nav>
        <nav aria-label="Policies" className="flex flex-col">
          <p className="mb-2 text-xs font-bold uppercase tracking-wide">Policies</p>
          {LEGAL_PAGES.map((p) => <Link key={p.slug} href={`/pages/${p.slug}`} className={linkCls}>{p.title}</Link>)}
        </nav>
      </div>
      <div className="border-t border-border">
        <div className={`${containerWide} flex flex-wrap items-center gap-x-6 gap-y-1 py-3 text-xs tabular-nums text-muted-foreground`}>
          {config.codEnabled ? <span className="flex items-center gap-1.5"><Banknote size={16} aria-hidden /> Cash on delivery</span> : null}
          {gateways.length > 0 ? <span className="flex items-center gap-1.5"><ShieldCheck size={16} aria-hidden /> Pay with {gateways.join(", ")}</span> : null}
          <span className="flex items-center gap-1.5"><Truck size={16} aria-hidden />
            {config.shipping.freeDeliveryMin > 0
              ? `Free delivery over ${formatMoney(config.shipping.freeDeliveryMin, config.currency.symbol)}`
              : "Delivery all over Bangladesh"}</span>
          <Link href="/pages/returns-and-refunds" className="flex min-h-9 items-center gap-1.5 hover:underline">
            <RotateCcw size={16} aria-hidden /> Easy size exchange
          </Link>
          <span className="ml-auto">© {year} {config.storeName}. All rights reserved.</span>
        </div>
      </div>
    </footer>
  );
}
