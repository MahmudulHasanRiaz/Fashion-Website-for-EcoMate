/**
 * Merchant site copy — every merchant-facing text on the storefront that is
 * not a product/category/page/block lives here as an admin-editable field.
 *
 * Storage: one JSON value under the `site_content` key in the existing
 * key-value `settings` table (no migration). Defaults below are the seed:
 * they apply only while a field has never been saved. Once the merchant
 * saves in Admin → Content → Site copy, the stored value wins forever —
 * seeding/defaults never overwrite a merchant edit, and a field the
 * merchant deliberately empties stays empty (the element hides).
 *
 * Placeholders in some fields are filled at render time: {store},
 * {amount}, {gateways}, {year}. See fillTemplate().
 *
 * Code-level UI labels that intentionally stay in code (button verbs,
 * form labels, aria labels, status names, validation messages) are listed
 * in docs/site-content.md.
 */
export const DEFAULT_SITE_CONTENT = {
  /* Announcement bar (top of every page; empty text = no bar) */
  announcementText: "",
  announcementLink: "",
  announcementLinkLabel: "",
  /* Hero fallback (shown only when no active hero block exists) + CTA labels */
  heroFallbackTitle: "Wear it your way",
  heroFallbackBody:
    "Fresh fashion at {store}. Cash on delivery, easy size exchange.",
  heroCtaShopNow: "Shop now",
  heroCtaSale: "Shop sale",
  heroCtaCollection: "Shop the collection",
  heroCtaCategories: "Browse categories",
  /* Homepage trust strip */
  trustCodTitle: "Cash on delivery",
  trustCodBody: "Pay at your door",
  trustDeliveryTitle: "Nationwide delivery",
  trustDeliveryBodyFree: "Free over {amount}",
  trustDeliveryBody: "All 64 districts",
  trustExchangeTitle: "Easy size exchange",
  trustExchangeBody: "Within 7 days",
  trustInspectTitle: "Check before paying",
  trustInspectBody: "Inspect on delivery",
  /* Homepage sections */
  homeFeaturedTitle: "Featured",
  homeNewTitle: "New in",
  homeBestTitle: "Best sellers",
  homeCategoriesTitle: "Shop by category",
  homeTestimonialsTitle: "Loved by customers",
  homeViewAllLabel: "View all",
  homeExploreLabel: "Explore",
  homeEmptyTitle: "No products yet",
  homeEmptyBody:
    "{store} is getting ready. Message us and we will tell you when the first collection lands.",
  /* Footer */
  footerTagline: "Fashion for everyone, delivered all over Bangladesh.",
  footerTaglineCod:
    "Fashion for everyone, delivered all over Bangladesh — cash on delivery.",
  footerShopHeading: "Shop",
  footerHelpHeading: "Help",
  footerPoliciesHeading: "Policies",
  footerWhatsappLabel: "Chat on WhatsApp",
  footerCodLabel: "Cash on delivery",
  footerPayWithLabel: "Pay with {gateways}",
  footerFreeDeliveryLabel: "Free delivery over {amount}",
  footerDeliveryLabel: "Delivery all over Bangladesh",
  footerExchangeLabel: "Easy size exchange",
  footerCopyright: "© {year} {store}, all rights reserved",
  /* Delivery / COD / checkout / product-page info lines */
  // Extra delivery note only — charge/ETA/free lines are generated from
  // Admin → Settings → Delivery, never from copy.
  deliveryEta: "",
  codLine: "Cash on delivery — pay when your parcel arrives",
  checkoutGuestNote: "Guest checkout · no account needed",
  checkoutConfirmNote: "We call to confirm",
  checkoutConfirmNoteCod: "No advance · we call to confirm",
  pdpExchangeLine: "Easy size exchange within 7 days",
  freeDeliveryProgress: "Add {amount} more for free delivery",
  freeDeliveryUnlocked: "You have unlocked free delivery",
  freeDeliveryAddLabel: "Add something small to reach free delivery",
  /* Contact page */
  contactTitle: "Contact us",
  contactIntro:
    "Questions about an order, size or exchange? Reach us below — include your order number if you have one.",
  contactWhatsappTitle: "WhatsApp",
  contactWhatsappBody: "Fastest reply — send your order number",
  contactCallTitle: "Call us",
  contactEmailTitle: "Email",
  contactMessageHeading: "Send a message",
  contactStoresHeading: "Our stores",
  /* Categories page + empty states */
  categoriesIntro: "Browse the whole store by category — or jump straight in.",
  emptyShopTitle: "No products yet",
  emptyShopBody:
    "This store has no products yet. Message us and we will tell you when the first collection lands.",
  emptySearchTitle: "Nothing to search yet",
  emptySearchBody: "Products will appear here once the catalogue is ready.",
  emptyCategoriesTitle: "No categories yet",
  emptyCategoriesBody: "Categories will appear here once the catalogue is ready.",
  emptyWishlistTitle: "Nothing saved yet",
  emptyWishlistBody: "Tap the heart on any product to keep it here for later.",
  emptyBagTitle: "Your bag is empty",
  emptyBagBody: "Add something you love and it will show up here.",
  /* SEO fallback (used only while Settings → SEO description is empty) */
  seoFallbackDescription:
    "Fashion for everyone. Cash on delivery all over Bangladesh.",
} as const;

export type SiteContent = { -readonly [K in keyof typeof DEFAULT_SITE_CONTENT]: string };

/** Seeded fallback copy must never assert a service the merchant has not
 *  enabled: drop the COD / exchange clauses when those settings are off.
 *  Merchant-edited copy without those exact seeded phrases is untouched. */
export function gateFallbackClaims(
  body: string,
  opts: { codEnabled: boolean; trust: { exchange: boolean } },
): string {
  let out = body;
  if (!opts.codEnabled) out = out.replace(/cash on delivery,?\s*/i, "");
  if (!opts.trust.exchange) out = out.replace(/,?\s*easy size exchange\.?/i, ".");
  return out.replace(/\s{2,}/g, " ").replace(/\s+\./g, ".").replace(/\.{2,}/g, ".").trim();
}
export type SiteContentKey = keyof SiteContent;

export interface SiteContentField {
  key: SiteContentKey;
  label: string;
  hint?: string;
  multiline?: boolean;
  maxLength: number;
}
export interface SiteContentGroup {
  id: string;
  title: string;
  description: string;
  fields: SiteContentField[];
}

const HIDE = "Leave empty to hide.";
const f = (
  key: SiteContentKey,
  label: string,
  hint?: string,
  multiline = false,
  maxLength = 300,
): SiteContentField => ({ key, label, hint, multiline, maxLength });

/** Admin form registry — every field exactly once (unit-tested). */
export const SITE_CONTENT_GROUPS: SiteContentGroup[] = [
  {
    id: "announcement",
    title: "Announcement bar",
    description: "Thin bar above the header on every page. Empty text = no bar.",
    fields: [
      f("announcementText", "Announcement text", HIDE, false, 200),
      f("announcementLink", "Link (optional)", "e.g. /shop?sale=1 or https://…", false, 512),
      f("announcementLinkLabel", "Link label (optional)", "Empty = the whole bar is the link.", false, 80),
    ],
  },
  {
    id: "hero",
    title: "Hero fallback & buttons",
    description:
      "Fallback shows only when no active hero slide exists (add slides under Homepage blocks). {store} = store name.",
    fields: [
      f("heroFallbackTitle", "Fallback headline", HIDE, false, 120),
      f("heroFallbackBody", "Fallback sub-line", HIDE, true, 300),
      f("heroCtaShopNow", "Button: shop", undefined, false, 60),
      f("heroCtaSale", "Button: sale link", undefined, false, 60),
      f("heroCtaCollection", "Button: category/tag link", undefined, false, 60),
      f("heroCtaCategories", "Button: categories", undefined, false, 60),
    ],
  },
  {
    id: "trust",
    title: "Homepage trust strip",
    description: "The four promises under the hero. Empty title hides that item. {amount} = free-delivery threshold.",
    fields: [
      f("trustCodTitle", "Cash on delivery — title", "Shown only while COD is enabled. " + HIDE, false, 80),
      f("trustCodBody", "Cash on delivery — sub-line", HIDE, false, 120),
      f("trustDeliveryTitle", "Delivery — title", HIDE, false, 80),
      f("trustDeliveryBodyFree", "Delivery — sub-line (free-delivery threshold set)", "Use {amount}. " + HIDE, false, 120),
      f("trustDeliveryBody", "Delivery — sub-line (no threshold)", HIDE, false, 120),
      f("trustExchangeTitle", "Exchange — title", HIDE, false, 80),
      f("trustExchangeBody", "Exchange — sub-line", HIDE, false, 120),
      f("trustInspectTitle", "Inspect — title", HIDE, false, 80),
      f("trustInspectBody", "Inspect — sub-line", HIDE, false, 120),
    ],
  },
  {
    id: "home",
    title: "Homepage sections",
    description: "Section headings and the empty-catalogue message. {store} = store name.",
    fields: [
      f("homeFeaturedTitle", "Featured section heading", HIDE, false, 80),
      f("homeNewTitle", "New-in section heading", HIDE, false, 80),
      f("homeBestTitle", "Best-sellers section heading", HIDE, false, 80),
      f("homeCategoriesTitle", "Categories heading", HIDE, false, 80),
      f("homeTestimonialsTitle", "Testimonials heading", HIDE, false, 80),
      f("homeViewAllLabel", "“View all” link label", HIDE, false, 60),
      f("homeExploreLabel", "Section button label", HIDE, false, 60),
      f("homeEmptyTitle", "Empty catalogue — title", undefined, false, 120),
      f("homeEmptyBody", "Empty catalogue — text", HIDE, true, 400),
    ],
  },
  {
    id: "footer",
    title: "Footer",
    description: "{store}, {year}, {amount} and {gateways} are filled automatically.",
    fields: [
      f("footerTagline", "Tagline (COD off)", HIDE, true, 300),
      f("footerTaglineCod", "Tagline (COD on)", HIDE, true, 300),
      f("footerShopHeading", "Shop column heading", HIDE, false, 60),
      f("footerHelpHeading", "Help column heading", HIDE, false, 60),
      f("footerPoliciesHeading", "Policies column heading", HIDE, false, 60),
      f("footerWhatsappLabel", "WhatsApp link label", HIDE, false, 80),
      f("footerCodLabel", "Trust row: cash on delivery", HIDE, false, 80),
      f("footerPayWithLabel", "Trust row: payment gateways", "Use {gateways}. " + HIDE, false, 120),
      f("footerFreeDeliveryLabel", "Trust row: free delivery", "Use {amount}. " + HIDE, false, 120),
      f("footerDeliveryLabel", "Trust row: delivery (no threshold)", HIDE, false, 120),
      f("footerExchangeLabel", "Trust row: exchange", HIDE, false, 80),
      f("footerCopyright", "Copyright line", "Use {year} and {store}. " + HIDE, false, 200),
    ],
  },
  {
    id: "delivery",
    title: "Delivery, COD & checkout lines",
    description: "Info lines on the product page, bag and checkout.",
    fields: [
      f("deliveryEta", "Delivery time line", HIDE, true, 300),
      f("codLine", "Cash-on-delivery line", "Shown only while COD is enabled. " + HIDE, true, 300),
      f("pdpExchangeLine", "Product-page exchange line", HIDE, false, 200),
      f("checkoutGuestNote", "Checkout guest note", HIDE, false, 200),
      f("checkoutConfirmNote", "Checkout confirm note", HIDE, false, 200),
      f("checkoutConfirmNoteCod", "Checkout confirm note (COD chosen)", HIDE, false, 200),
      f("freeDeliveryProgress", "Free-delivery progress line", "Use {amount}. " + HIDE, false, 200),
      f("freeDeliveryUnlocked", "Free-delivery unlocked line", HIDE, false, 200),
      f("freeDeliveryAddLabel", "Free-delivery add-more link", HIDE, false, 120),
    ],
  },
  {
    id: "contact",
    title: "Contact page",
    description: "Phone, email, address and hours come from Settings → Store.",
    fields: [
      f("contactTitle", "Page title", undefined, false, 80),
      f("contactIntro", "Intro text", HIDE, true, 400),
      f("contactWhatsappTitle", "WhatsApp card title", undefined, false, 60),
      f("contactWhatsappBody", "WhatsApp card text", HIDE, false, 200),
      f("contactCallTitle", "Call card title", undefined, false, 60),
      f("contactEmailTitle", "Email card title", undefined, false, 60),
      f("contactMessageHeading", "Message form heading", HIDE, false, 80),
      f("contactStoresHeading", "Store locations heading", HIDE, false, 80),
    ],
  },
  {
    id: "empty",
    title: "Empty states",
    description: "Shown when a page has nothing to list yet.",
    fields: [
      f("categoriesIntro", "Categories page intro", HIDE, true, 300),
      f("emptyShopTitle", "Shop empty — title", undefined, false, 120),
      f("emptyShopBody", "Shop empty — text", HIDE, true, 400),
      f("emptySearchTitle", "Search empty — title", undefined, false, 120),
      f("emptySearchBody", "Search empty — text", HIDE, true, 400),
      f("emptyCategoriesTitle", "Categories empty — title", undefined, false, 120),
      f("emptyCategoriesBody", "Categories empty — text", HIDE, true, 400),
      f("emptyWishlistTitle", "Wishlist empty — title", undefined, false, 120),
      f("emptyWishlistBody", "Wishlist empty — text", HIDE, true, 400),
      f("emptyBagTitle", "Bag empty — title", undefined, false, 120),
      f("emptyBagBody", "Bag empty — text", HIDE, true, 400),
    ],
  },
  {
    id: "seo",
    title: "SEO fallback",
    description: "Used only while Settings → Store → SEO description is empty.",
    fields: [f("seoFallbackDescription", "Fallback meta description", HIDE, true, 400)],
  },
];

export const SITE_CONTENT_FIELDS: SiteContentField[] =
  SITE_CONTENT_GROUPS.flatMap((g) => g.fields);

/**
 * Merge stored merchant copy over defaults. A stored string always wins —
 * including "" (merchant hid the element; never refill the default).
 * Missing keys and non-string garbage fall back to the default, so adding
 * a new field later never breaks an existing store.
 */
export function mergeSiteContent(stored: unknown): SiteContent {
  const out = { ...DEFAULT_SITE_CONTENT } as SiteContent;
  if (!stored || typeof stored !== "object") return out;
  const rec = stored as Record<string, unknown>;
  for (const key of Object.keys(DEFAULT_SITE_CONTENT) as SiteContentKey[]) {
    if (typeof rec[key] === "string") out[key] = rec[key] as string;
  }
  return out;
}

/** Fill {store}/{amount}/{gateways}/{year} placeholders; unknown ones stay. */
export function fillTemplate(
  text: string,
  vars: Record<string, string | number>,
): string {
  return text.replace(/\{(\w+)\}/g, (m, name: string) =>
    name in vars ? String(vars[name]) : m,
  );
}
