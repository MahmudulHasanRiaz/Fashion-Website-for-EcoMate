import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/seo";
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin", "/api", "/checkout", "/account", "/cart", "/wishlist",
        "/orders", "/order/", "/search", "/setup", "/forgot-password",
        "/reset-password", "/bridge"],
    },
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
