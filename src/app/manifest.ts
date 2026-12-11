import type { MetadataRoute } from "next";
import { loadStoreConfig } from "@/server/settings/load";
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const config = await loadStoreConfig();
  const brand = config.theme.brandColor.toLowerCase() === "#111111" ? "#111111" : config.theme.brandColor;
  const dark = config.theme.mode === "dark";
  return {
    name: config.storeName, short_name: config.storeName,
    description: config.seo.description || (config.codEnabled
      ? config.content.seoFallbackDescription
      : config.content.seoFallbackDescription.replace(/\s*cash on delivery[^.]*\.?/i, "").trim()),
    id: "/", start_url: "/", scope: "/", display: "standalone",
    orientation: "portrait", lang: "en-BD", dir: "ltr", categories: ["shopping"],
    background_color: dark ? "#0a0a0b" : "#f4f4f5", theme_color: dark ? "#0a0a0b" : brand,
    // Merchant icon/favicon first (any size — SVG scales to every slot);
    // bundled PNGs stay as install/maskable fallbacks.
    icons: [
      ...(config.theme.favicon
        ? [{ src: config.theme.favicon, sizes: "any" as const, purpose: "any" as const,
             ...(config.theme.favicon.endsWith(".svg") ? { type: "image/svg+xml" } : {}) }]
        : []),
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Shop", url: "/shop", icons: [{ src: config.theme.favicon || "/icons/icon-192.png", sizes: "any" }] },
      { name: "Your bag", url: "/cart", icons: [{ src: config.theme.favicon || "/icons/icon-192.png", sizes: "any" }] },
    ],
  };
}
