import type { MetadataRoute } from "next";
import { loadStoreConfig } from "@/server/settings/load";
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const config = await loadStoreConfig();
  const brand = config.theme.brandColor.toLowerCase() === "#111111" ? "#111111" : config.theme.brandColor;
  const dark = config.theme.mode === "dark";
  return {
    name: config.storeName, short_name: config.storeName, start_url: "/", display: "standalone",
    background_color: dark ? "#0a0a0b" : "#f4f4f5", theme_color: dark ? "#0a0a0b" : brand,
    icons: config.theme.favicon ? [{ src: config.theme.favicon, sizes: "any" }] : [],
  };
}
