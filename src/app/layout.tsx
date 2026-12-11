import type { Metadata } from "next";
import "./globals.css";
import { loadStoreConfig } from "@/server/settings/load";
import { SwRegister } from "@/components/storefront/SwRegister";

export async function generateMetadata(): Promise<Metadata> {
  const config = await loadStoreConfig();
  const title = config.seo.title || config.storeName;
  const description = config.seo.description || "Fashion for everyone. Cash on delivery all over Bangladesh.";
  return {
    title: { default: title, template: `%s · ${config.storeName}` }, description,
    openGraph: { title, description, type: "website", siteName: config.storeName },
    icons: config.theme.favicon ? { icon: config.theme.favicon } : undefined,
  };
}
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const config = await loadStoreConfig();
  const themeAttr = config.theme.mode === "system" ? undefined : config.theme.mode;
  // Only inline brand/accent when the admin customised them: inlining the
  // defaults would override the dark-mode tokens (black button on black).
  const vars: Record<string, string> = {
    "--product-image-ratio": config.theme.productImageRatio, "--font-sans": config.theme.font,
  };
  if (config.theme.brandColor.toLowerCase() !== "#111111") {
    vars["--brand"] = config.theme.brandColor;
    vars["--brand-foreground"] = contrastOn(config.theme.brandColor);
  }
  if (config.theme.accentColor.toLowerCase() !== "#b91c1c") vars["--accent"] = config.theme.accentColor;
  const t = config.tracking;
  const showPixels = Boolean(t.metaPixelId || t.tiktokPixelId || t.ga4Id); // pre-purchase events always from starter; Purchase suppressed when EcoMate-connected (track.ts)
  return (
    <html lang="en" data-theme={themeAttr} style={vars as React.CSSProperties}>
      <body className="antialiased">
        {children}
        <SwRegister />
        {showPixels && (
          <>
            {t.metaPixelId && <script dangerouslySetInnerHTML={{ __html: `!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${t.metaPixelId}');fbq('track','PageView');` }} />}
            {t.ga4Id && <script async src={`https://www.googletagmanager.com/gtag/js?id=${t.ga4Id}`} />}
            {t.ga4Id && <script dangerouslySetInnerHTML={{ __html: `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${t.ga4Id}');` }} />}
            {t.tiktokPixelId && <script dangerouslySetInnerHTML={{ __html: `!function(w,d,t){w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie"];ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.instance=function(t){for(var e=ttq._i[t]||[],n=0;n<ttq.methods.length;n++)ttq.setAndDefer(e,ttq.methods[n]);return e};ttq.load=function(e,n){var i="https://analytics.tiktok.com/i18n/pixel/events.js";ttq._i=ttq._i||{};ttq._i[e]=[];ttq._i[e]._u=i;ttq._t=ttq._t||{};ttq._t[e]=+new Date;ttq._o=ttq._o||{};ttq._o[e]=n||{};var o=document.createElement("script");o.type="text/javascript";o.async=!0;o.src=i+"?sdkid="+e+"&lib="+t;var a=document.getElementsByTagName("script")[0];a.parentNode.insertBefore(o,a)};ttq.load('${t.tiktokPixelId}');ttq.page();}(window,document,'ttq');` }} />}
          </>
        )}
      </body>
    </html>
  );
}

/** Pick readable text colour on a custom brand colour. */
function contrastOn(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return "#ffffff";
  const n = parseInt(m[1]!, 16);
  const lum = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return lum > 0.6 ? "#111111" : "#ffffff";
}
