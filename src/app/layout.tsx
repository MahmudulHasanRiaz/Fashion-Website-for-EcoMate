import type { Metadata, Viewport } from "next";
import { DM_Sans, Fraunces, Inter, Manrope, Playfair_Display } from "next/font/google";
import "./globals.css";
import { loadStoreConfig } from "@/server/settings/load";
import { SwRegister } from "@/components/storefront/SwRegister";
import { ToastProvider } from "@/components/ui/toast";
import { siteUrl } from "@/lib/seo";

/* Curated font set (admin picks one id in Settings — see theme/fonts.ts).
   next/font self-hosts + subsets; a face downloads only when used. */
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const manrope = Manrope({ subsets: ["latin"], variable: "--font-manrope", display: "swap" });
const dmSans = DM_Sans({ subsets: ["latin"], variable: "--font-dm-sans", display: "swap" });
const fraunces = Fraunces({ subsets: ["latin"], variable: "--font-fraunces", display: "swap" });
const playfair = Playfair_Display({ subsets: ["latin"], variable: "--font-playfair", display: "swap" });
/* Only the selected face's variable class goes on <html>, so next/font
   preloads just that font (serif options pair with Inter for body). */
const FONT_VARS: Record<string, string> = {
  inter: inter.variable,
  manrope: manrope.variable,
  "dm-sans": dmSans.variable,
  fraunces: `${inter.variable} ${fraunces.variable}`,
  playfair: `${inter.variable} ${playfair.variable}`,
  system: "",
};

/* Default brand/accent sentinels: only customised colours are inlined (as
   --*-custom so dark-mode derivations in tokens.css still apply). */
const DEFAULT_BRAND = "#111111";
const DEFAULT_ACCENT = "#b91c1c";
const EFFECTIVE_BRAND = "#111111";

export async function generateMetadata(): Promise<Metadata> {
  const config = await loadStoreConfig();
  const title = config.seo.title || config.storeName;
  const description = config.seo.description || (config.codEnabled
    ? config.content.seoFallbackDescription
    : config.content.seoFallbackDescription.replace(/\s*cash on delivery[^.]*\.?/i, "").trim());
  return {
    metadataBase: new URL(siteUrl()),
    title: { default: title, template: `%s · ${config.storeName}` }, description,
    alternates: { canonical: "/" },
    openGraph: {
      title, description, type: "website", siteName: config.storeName, url: "/",
      locale: "en_BD",
      images: config.theme.logo ? [{ url: config.theme.logo, alt: config.storeName }] : undefined,
    },
    twitter: {
      card: config.theme.logo ? "summary_large_image" : "summary",
      title, description,
      images: config.theme.logo ? [config.theme.logo] : undefined,
    },
    robots: { index: true, follow: true },
    icons: config.theme.favicon
      ? {
          icon: [{ url: config.theme.favicon, ...(config.theme.favicon.endsWith(".svg") ? { type: "image/svg+xml" } : {}) }],
          apple: config.theme.favicon,
        }
      : { icon: "/icons/icon-192.png", apple: "/icons/icon-192.png" },
  };
}
export async function generateViewport(): Promise<Viewport> {
  const config = await loadStoreConfig();
  const brand = config.theme.brandColor.toLowerCase() === DEFAULT_BRAND ? EFFECTIVE_BRAND : config.theme.brandColor;
  return {
    width: "device-width", initialScale: 1, viewportFit: "cover",
    colorScheme: config.theme.mode === "system" ? "light dark" : config.theme.mode,
    themeColor: [
      { media: "(prefers-color-scheme: light)", color: brand },
      { media: "(prefers-color-scheme: dark)", color: "#0a0a0b" },
    ],
  };
}
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const config = await loadStoreConfig();
  const mode = config.theme.mode;
  // Only inline customised colours, as --*-custom so tokens.css dark
  // derivations (lightened brand/accent, AA foregrounds) still apply.
  const vars: Record<string, string> = { "--product-image-ratio": config.theme.productImageRatio };
  if (config.theme.brandColor.toLowerCase() !== DEFAULT_BRAND) {
    vars["--brand-custom"] = config.theme.brandColor;
    vars["--brand-foreground-custom"] = contrastOn(config.theme.brandColor);
  }
  if (config.theme.accentColor.toLowerCase() !== DEFAULT_ACCENT) {
    vars["--accent-custom"] = config.theme.accentColor;
    vars["--accent-foreground-custom"] = contrastOn(config.theme.accentColor);
  }
  // Pre-paint theme resolution: visitor toggle > store setting > OS.
  // Always sets data-theme so dark: variants + tokens agree, no flash.
  const themeScript = `(function(){try{var m=${JSON.stringify(mode)};var t=localStorage.getItem("theme-preference");if(t!=="light"&&t!=="dark")t=m==="system"?(window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"):m;document.documentElement.dataset.theme=t;}catch(e){document.documentElement.dataset.theme=${JSON.stringify(mode === "dark" ? "dark" : "light")};}})();`;
  // Pixels live in the storefront layout only — never admin/login/setup.
  return (
    <html lang="en" data-theme={mode === "system" ? undefined : mode} data-theme-mode={mode} data-font={config.theme.font} className={FONT_VARS[config.theme.font] ?? inter.variable} style={vars as React.CSSProperties} suppressHydrationWarning>
      <body className="antialiased">
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <ToastProvider>{children}</ToastProvider>
        <SwRegister />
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
