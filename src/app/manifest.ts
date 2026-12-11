import type { MetadataRoute } from "next";
import { loadStoreConfig } from "@/server/settings/load";
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const config = await loadStoreConfig();
  const brand = config.theme.brandColor.toLowerCase() === "#111111" ? "#111111" : config.theme.brandColor;
  const dark = config.theme.mode === "dark";
  return {
    name: config.storeName, short_name: config.storeName,
    description: config.seo.description || "Fashion for everyone. Cash on delivery all over Bangladesh.",
    id: "/", start_url: "/", scope: "/", display: "standalone",
    orientation: "portrait", lang: "en-BD", dir: "ltr", categories: ["shopping"],
    background_color: dark ? "#0a0a0b" : "#f4f4f5", theme_color: dark ? "#0a0a0b" : brand,
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      ...(config.theme.favicon ? [{ src: config.theme.favicon, sizes: "any" as const }] : []),
    ],
    shortcuts: [
      { name: "Shop", url: "/shop", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Your bag", url: "/cart", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
