import type { MetadataRoute } from "next";
import { loadStoreConfig } from "@/server/settings/load";
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const config = await loadStoreConfig();
  return {
    name: config.storeName, short_name: config.storeName, start_url: "/", display: "standalone",
    background_color: "#ffffff", theme_color: config.theme.brandColor,
    icons: config.theme.favicon ? [{ src: config.theme.favicon, sizes: "any" }] : [],
  };
}
