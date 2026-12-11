"use client";
import { createContext, useContext } from "react";
import {
  DEFAULT_SITE_CONTENT,
  type SiteContent,
} from "@/features/content/site-content";

/** Merchant site copy for client components (bag, wishlist, drawer).
 *  Server components read config.content from loadStoreConfig() instead. */
const Ctx = createContext<SiteContent>({ ...DEFAULT_SITE_CONTENT });

export function SiteContentProvider({
  content,
  children,
}: {
  content: SiteContent;
  children: React.ReactNode;
}) {
  return <Ctx.Provider value={content}>{children}</Ctx.Provider>;
}

export function useSiteContent(): SiteContent {
  return useContext(Ctx);
}
