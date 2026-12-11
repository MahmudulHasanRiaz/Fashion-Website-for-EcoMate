import { bigint, boolean, datetime, index, int, json, mysqlTable, text, uniqueIndex, varchar } from "drizzle-orm/mysql-core";
/* Charset: Drizzle mysql-core has no table charset/collation option, so
 * ENGINE=InnoDB + utf8mb4/utf8mb4_unicode_ci is pinned by migration
 * 0006_utf8mb4 for every table. New tables must get the same ALTER in
 * their migration (MariaDB defaults can be latin1 -> Bangla corruption). */

/**
 * Schema foundation (Phase 1): Better Auth tables + settings.
 * Commerce tables (products, orders, ...) arrive in Phase 2.
 * Money convention: integer poisha columns, never float/decimal for prices.
 */

export const user = mysqlTable("user", {
  id: varchar("id", { length: 36 }).primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  email: varchar("email", { length: 255 }).notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  // Staff role: owner | manager | staff | customer (customers use optional accounts)
  role: varchar("role", { length: 32 }).notNull().default("customer"),
  twoFactorEnabled: boolean("two_factor_enabled").notNull().default(false),
  createdAt: datetime("created_at").notNull(),
  updatedAt: datetime("updated_at").notNull(),
}, (t) => [index("user_role_created_idx").on(t.role, t.createdAt)]);

export const session = mysqlTable("session", {
  id: varchar("id", { length: 36 }).primaryKey(),
  expiresAt: datetime("expires_at").notNull(),
  token: varchar("token", { length: 255 }).notNull().unique(),
  ipAddress: varchar("ip_address", { length: 64 }),
  userAgent: text("user_agent"),
  userId: varchar("user_id", { length: 36 }).notNull().references(() => user.id, { onDelete: "cascade" }),
  createdAt: datetime("created_at").notNull(),
  updatedAt: datetime("updated_at").notNull(),
}, (t) => [index("session_user_idx").on(t.userId), index("session_expires_idx").on(t.expiresAt)]);

export const account = mysqlTable("account", {
  id: varchar("id", { length: 36 }).primaryKey(),
  accountId: varchar("account_id", { length: 255 }).notNull(),
  providerId: varchar("provider_id", { length: 64 }).notNull(),
  userId: varchar("user_id", { length: 36 }).notNull().references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: datetime("access_token_expires_at"),
  refreshTokenExpiresAt: datetime("refresh_token_expires_at"),
  scope: text("scope"),
  password: text("password"),
  createdAt: datetime("created_at").notNull(),
  updatedAt: datetime("updated_at").notNull(),
}, (t) => [index("account_user_provider_idx").on(t.userId, t.providerId)]);

export const verification = mysqlTable("verification", {
  id: varchar("id", { length: 36 }).primaryKey(),
  identifier: varchar("identifier", { length: 255 }).notNull(),
  value: text("value").notNull(),
  expiresAt: datetime("expires_at").notNull(),
  createdAt: datetime("created_at").notNull(),
  updatedAt: datetime("updated_at").notNull(),
}, (t) => [index("verification_identifier_idx").on(t.identifier), index("verification_expires_idx").on(t.expiresAt)]);

export const twoFactor = mysqlTable("two_factor", {
  id: varchar("id", { length: 36 }).primaryKey(),
  secret: text("secret").notNull(),
  backupCodes: text("backup_codes").notNull(),
  userId: varchar("user_id", { length: 36 }).notNull().references(() => user.id, { onDelete: "cascade" }),
  verified: boolean("verified").notNull().default(true),
  failedVerificationCount: int("failed_verification_count").notNull().default(0),
  lockedUntil: datetime("locked_until"),
}, (t) => [index("two_factor_user_idx").on(t.userId)]);

/** Key-value store settings (theme, currency, storage, SMTP, ...). Secrets stored encrypted. */
export const settings = mysqlTable("settings", {
  key: varchar("key", { length: 128 }).primaryKey(),
  value: json("value").notNull(),
  updatedAt: datetime("updated_at").notNull(),
});



/* ---------------- Commerce (Phase 2a) ----------------
 * Money columns are integer poisha. IDs are app-generated UUIDs.
 * `is_demo` marks seed data so admin can remove it in one click later.
 * `source` = local | ecomate (bridge-synced rows arrive in Phase 3).
 */
const id = () => varchar("id", { length: 36 }).primaryKey();
const ts = {
  createdAt: datetime("created_at").notNull(),
  updatedAt: datetime("updated_at").notNull(),
};

export const categories = mysqlTable("categories", {
  id: id(),
  externalId: varchar("external_id", { length: 128 }),
  parentId: varchar("parent_id", { length: 36 }),
  name: varchar("name", { length: 255 }).notNull(),
  slug: varchar("slug", { length: 255 }).notNull().unique(),
  image: text("image"),
  sortOrder: int("sort_order").notNull().default(0),
  isDemo: boolean("is_demo").notNull().default(false),
  source: varchar("source", { length: 16 }).notNull().default("local"),
  ...ts,
}, (t) => [index("categories_parent_idx").on(t.parentId), uniqueIndex("categories_external_uq").on(t.externalId)]);

export const brands = mysqlTable("brands", {
  id: id(),
  externalId: varchar("external_id", { length: 128 }),
  name: varchar("name", { length: 255 }).notNull(),
  slug: varchar("slug", { length: 255 }).notNull().unique(),
  isDemo: boolean("is_demo").notNull().default(false),
  source: varchar("source", { length: 16 }).notNull().default("local"),
  ...ts,
}, (t) => [uniqueIndex("brands_external_uq").on(t.externalId)]);

export const tags = mysqlTable("tags", {
  id: id(),
  name: varchar("name", { length: 255 }).notNull(),
  slug: varchar("slug", { length: 255 }).notNull().unique(),
  isDemo: boolean("is_demo").notNull().default(false),
  source: varchar("source", { length: 16 }).notNull().default("local"),
  externalId: varchar("external_id", { length: 128 }),
  ...ts,
}, (t) => [uniqueIndex("tags_external_uq").on(t.externalId)]);

export const products = mysqlTable("products", {
  id: id(),
  name: varchar("name", { length: 255 }).notNull(),
  slug: varchar("slug", { length: 255 }).notNull().unique(),
  sku: varchar("sku", { length: 64 }).notNull().unique(),
  description: text("description"),
  categoryId: varchar("category_id", { length: 36 }).references(() => categories.id, { onDelete: "set null" }),
  brandId: varchar("brand_id", { length: 36 }).references(() => brands.id, { onDelete: "set null" }),
  status: varchar("status", { length: 16 }).notNull().default("published"), // published | draft
  // Denormalised from variants for fast archive listing/sort:
  price: int("price").notNull().default(0),
  compareAtPrice: int("compare_at_price"),
  costPrice: int("cost_price"), // owner/manager only, never storefront
  inStock: boolean("in_stock").notNull().default(true),
  isFeatured: boolean("is_featured").notNull().default(false),
  soldCount: int("sold_count").notNull().default(0),
  viewCount: int("view_count").notNull().default(0),
  seoTitle: varchar("seo_title", { length: 255 }),
  seoDescription: text("seo_description"),
  searchText: text("search_text"),
  isDemo: boolean("is_demo").notNull().default(false),
  source: varchar("source", { length: 16 }).notNull().default("local"),
  externalId: varchar("external_id", { length: 128 }),
  shortDescription: text("short_description"),
  weight: varchar("weight", { length: 32 }),
  dimensions: json("dimensions"),
  customFields: json("custom_fields"),
  ...ts,
}, (t) => [
  index("products_category_idx").on(t.categoryId),
  index("products_brand_idx").on(t.brandId),
  index("products_status_created_idx").on(t.status, t.createdAt),
  index("products_price_idx").on(t.price),
  index("products_status_category_idx").on(t.status, t.categoryId),
  index("products_status_brand_idx").on(t.status, t.brandId),
  index("products_status_price_idx").on(t.status, t.price),
  index("products_status_sold_idx").on(t.status, t.soldCount),
  index("products_status_view_idx").on(t.status, t.viewCount),
  index("products_status_featured_idx").on(t.status, t.isFeatured, t.createdAt),
  uniqueIndex("products_external_uq").on(t.externalId),
  // FULLTEXT index products_search_ft (name, sku, search_text) added in migration SQL — drizzle mysql has no fulltext builder.
]);

export const productTags = mysqlTable("product_tags", {
  productId: varchar("product_id", { length: 36 }).notNull().references(() => products.id, { onDelete: "cascade" }),
  tagId: varchar("tag_id", { length: 36 }).notNull().references(() => tags.id, { onDelete: "cascade" }),
}, (t) => [uniqueIndex("product_tags_pk").on(t.productId, t.tagId), index("product_tags_tag_idx").on(t.tagId)]);

export const media = mysqlTable("media", {
  id: id(),
  externalId: varchar("external_id", { length: 128 }),
  hash: varchar("hash", { length: 128 }),
  productId: varchar("product_id", { length: 36 }).references(() => products.id, { onDelete: "cascade" }),
  url: text("url").notNull(),
  alt: varchar("alt", { length: 255 }),
  // Smart variant images: colour this image belongs to (null = shared,
  // shown for every variant) and/or the exact variant (local id from
  // admin, EcoMate external id from bridge — no FK so a bridge image can
  // arrive before its variant; colour is denormalised alongside).
  colour: varchar("colour", { length: 64 }),
  variantId: varchar("variant_id", { length: 128 }),
  source: varchar("source", { length: 16 }).notNull().default("local"), // local | ecomate
  sortOrder: int("sort_order").notNull().default(0),
  isDemo: boolean("is_demo").notNull().default(false),
  ...ts,
}, (t) => [index("media_product_idx").on(t.productId, t.sortOrder),
  index("media_product_colour_idx").on(t.productId, t.colour),
  uniqueIndex("media_external_uq").on(t.externalId), index("media_hash_idx").on(t.hash)]);

/** Media library assets (admin Media page + reusable picker). Separate from
 *  product `media` attachments on purpose: removing an image from a product
 *  must not delete the library asset, and deleting an asset is blocked while
 *  any product/category/block/settings/size-chart still references its URL.
 *  `driver` = local | r2 | external; `storageKey` is the object key under
 *  uploads/ (null for external URLs). `urlHash` (sha256 of url) dedupes. */
export const mediaAssets = mysqlTable("media_assets", {
  id: id(),
  url: text("url").notNull(),
  urlHash: varchar("url_hash", { length: 64 }).notNull(),
  storageKey: varchar("storage_key", { length: 512 }),
  driver: varchar("driver", { length: 16 }).notNull().default("local"),
  mime: varchar("mime", { length: 128 }),
  sizeBytes: int("size_bytes"),
  width: int("width"),
  height: int("height"),
  alt: varchar("alt", { length: 255 }),
  originalName: varchar("original_name", { length: 255 }),
  uploadedBy: varchar("uploaded_by", { length: 36 }),
  isDemo: boolean("is_demo").notNull().default(false),
  ...ts,
}, (t) => [uniqueIndex("media_assets_url_hash_uq").on(t.urlHash),
  index("media_assets_created_idx").on(t.createdAt)]);

export const variants = mysqlTable("variants", {
  id: id(),
  externalId: varchar("external_id", { length: 128 }),
  productId: varchar("product_id", { length: 36 }).notNull().references(() => products.id, { onDelete: "cascade" }),
  sku: varchar("sku", { length: 64 }).notNull().unique(),
  size: varchar("size", { length: 64 }),
  colour: varchar("colour", { length: 64 }),
  price: int("price").notNull(),
  compareAtPrice: int("compare_at_price"),
  stockQty: int("stock_qty").notNull().default(0),
  // Tracked = local quantity stock; untracked = EcoMate status-only stock.
  stockTracked: boolean("stock_tracked").notNull().default(true),
  isDefault: boolean("is_default").notNull().default(false), // bridge placeholder variant
  stockStatus: varchar("stock_status", { length: 16 }).notNull().default("in_stock"), // in_stock | out_of_stock (bridge carries status only)
  ...ts,
}, (t) => [index("variants_product_idx").on(t.productId),
  index("variants_product_stock_price_idx").on(t.productId, t.stockStatus, t.price),
  uniqueIndex("variants_external_uq").on(t.externalId)]);

export const customers = mysqlTable("customers", {
  id: id(),
  userId: varchar("user_id", { length: 36 }).unique(),
  name: varchar("name", { length: 255 }).notNull(),
  phone: varchar("phone", { length: 32 }).notNull().unique(),
  email: varchar("email", { length: 255 }),
  isDemo: boolean("is_demo").notNull().default(false),
  ...ts,
}, (t) => [index("customers_created_idx").on(t.createdAt)]);

export const addresses = mysqlTable("addresses", {
  id: id(),
  userId: varchar("user_id", { length: 36 }).notNull(),
  label: varchar("label", { length: 64 }).notNull().default("Home"),
  name: varchar("name", { length: 255 }).notNull(),
  phone: varchar("phone", { length: 32 }).notNull(),
  district: varchar("district", { length: 128 }).notNull(),
  thana: varchar("thana", { length: 128 }),
  addressLine: text("address_line").notNull(),
  isDefault: boolean("is_default").notNull().default(false),
  ...ts,
}, (t) => [index("addresses_user_idx").on(t.userId)]);

export const wishlistItems = mysqlTable("wishlist_items", {
  id: id(),
  userId: varchar("user_id", { length: 36 }).notNull(),
  productId: varchar("product_id", { length: 36 }).notNull().references(() => products.id, { onDelete: "cascade" }),
  createdAt: datetime("created_at").notNull(),
}, (t) => [uniqueIndex("wishlist_user_product").on(t.userId, t.productId),
  index("wishlist_product_idx").on(t.productId)]);

export const coupons = mysqlTable("coupons", {
  id: id(),
  code: varchar("code", { length: 64 }).notNull().unique(),
  type: varchar("type", { length: 16 }).notNull().default("percent"),
  value: int("value").notNull(),
  minSubtotal: int("min_subtotal").notNull().default(0),
  maxDiscount: int("max_discount"),
  active: boolean("active").notNull().default(true),
  startsAt: datetime("starts_at"),
  endsAt: datetime("ends_at"),
  usageLimit: int("usage_limit"),
  usedCount: int("used_count").notNull().default(0),
  source: varchar("source", { length: 16 }).notNull().default("local"), // local | ecomate
  isDemo: boolean("is_demo").notNull().default(false),
  ...ts,
});

export const manualGateways = mysqlTable("manual_gateways", {
  id: id(),
  name: varchar("name", { length: 128 }).notNull(), // e.g. bKash, Nagad
  accountNumber: varchar("account_number", { length: 64 }).notNull(),
  accountType: varchar("account_type", { length: 64 }), // Personal | Agent | Merchant
  instructions: text("instructions"),
  enabled: boolean("enabled").notNull().default(true),
  sortOrder: int("sort_order").notNull().default(0),
  isDemo: boolean("is_demo").notNull().default(false),
  ...ts,
});

export const deliveryZones = mysqlTable("delivery_zones", {
  id: id(),
  name: varchar("name", { length: 128 }).notNull(),
  charge: int("charge").notNull(),
  etaMin: int("eta_min"), etaMax: int("eta_max"),
  etaUnit: varchar("eta_unit", { length: 8 }),
  freeMin: int("free_min").notNull().default(0),
  sortOrder: int("sort_order").notNull().default(0),
  isDemo: boolean("is_demo").notNull().default(false),
  ...ts,
});

export const districtCharges = mysqlTable("district_charges", {
  district: varchar("district", { length: 128 }).primaryKey(),
  charge: int("charge").notNull(),
  zoneId: varchar("zone_id", { length: 36 }),
}, (t) => [index("district_charges_zone_idx").on(t.zoneId)]);

export const blockedContacts = mysqlTable("blocked_contacts", {
  id: id(),
  phone: varchar("phone", { length: 32 }),
  ip: varchar("ip", { length: 64 }),
  reason: varchar("reason", { length: 255 }),
  createdAt: datetime("created_at").notNull(),
}, (t) => [index("blocked_phone_idx").on(t.phone), index("blocked_ip_idx").on(t.ip)]);

export const orders = mysqlTable("orders", {
  id: bigint("id", { mode: "number" }).primaryKey().autoincrement(),
  number: varchar("number", { length: 32 }).notNull().unique(),
  userId: varchar("user_id", { length: 36 }),
  customerName: varchar("customer_name", { length: 255 }).notNull(),
  phone: varchar("phone", { length: 32 }).notNull(),
  email: varchar("email", { length: 255 }),
  district: varchar("district", { length: 128 }),
  thana: varchar("thana", { length: 128 }),
  addressLine: text("address_line").notNull(),
  status: varchar("status", { length: 32 }).notNull().default("pending"),
  paymentMethod: varchar("payment_method", { length: 32 }).notNull().default("cod"), // cod | manual
  paymentStatus: varchar("payment_status", { length: 32 }).notNull().default("unpaid"), // unpaid | pending_verification | paid | rejected
  manualGatewayId: varchar("manual_gateway_id", { length: 36 }),
  manualGatewayName: varchar("manual_gateway_name", { length: 128 }),
  transactionId: varchar("transaction_id", { length: 128 }),
  senderNumber: varchar("sender_number", { length: 32 }),
  subtotal: int("subtotal").notNull(),
  discount: int("discount").notNull().default(0),
  deliveryCharge: int("delivery_charge").notNull().default(0),
  total: int("total").notNull(),
  couponCode: varchar("coupon_code", { length: 64 }),
  shippingMode: varchar("shipping_mode", { length: 32 }),
  shippingOption: varchar("shipping_option", { length: 128 }),
  ipAddress: varchar("ip_address", { length: 64 }),
  attribution: json("attribution"), // fbp/fbc/ttclid/gclid for EcoMate Purchase event
  syncState: varchar("sync_state", { length: 32 }).notNull().default("local"), // local | pending | synced | failed
  lastPushedStatus: varchar("last_pushed_status", { length: 32 }),
  courierName: varchar("courier_name", { length: 128 }),
  courierTrackingId: varchar("courier_tracking_id", { length: 128 }),
  courierTrackingUrl: varchar("courier_tracking_url", { length: 512 }),
  statusNote: varchar("status_note", { length: 500 }), // customer-facing note from EcoMate status push
  paymentVerifiedAt: datetime("payment_verified_at"),
  idempotencyKey: varchar("idempotency_key", { length: 64 }),
  userAgent: text("user_agent"),
  purchaseOwner: varchar("purchase_owner", { length: 16 }), // starter | ecomate (stamped at placement)
  stockReleasedAt: datetime("stock_released_at"), // restock/coupon release once-only guard
  note: text("note"),
  source: varchar("source", { length: 16 }).notNull().default("website"), // website | phone | whatsapp | facebook | walk_in
  manualDiscount: int("manual_discount").notNull().default(0), // by-hand part of discount (admin orders)
  createdBy: varchar("created_by", { length: 36 }), // staff user id for admin manual orders
  isDemo: boolean("is_demo").notNull().default(false),
  ...ts,
}, (t) => [
  index("orders_phone_idx").on(t.phone),
  index("orders_status_created_idx").on(t.status, t.createdAt),
  index("orders_user_idx").on(t.userId),
  uniqueIndex("orders_idempotency_uq").on(t.idempotencyKey),
  uniqueIndex("orders_gateway_txn_uq").on(t.manualGatewayId, t.transactionId),
  index("orders_payment_status_idx").on(t.paymentStatus),
  index("orders_sync_state_idx").on(t.syncState),
  index("orders_updated_idx").on(t.updatedAt, t.id),
  index("orders_created_idx").on(t.createdAt, t.id),
  index("orders_source_created_idx").on(t.source, t.createdAt),
  index("orders_demo_created_status_idx").on(t.isDemo, t.createdAt, t.status),
  index("orders_demo_status_idx").on(t.isDemo, t.status, t.createdAt),
  index("orders_demo_payment_idx").on(t.isDemo, t.paymentStatus),
]);

/** Daily order-number sequence: one row per Asia/Dhaka day, incremented
 *  atomically inside the order transaction (row lock = no duplicates). */
export const orderNumberCounters = mysqlTable("order_number_counters", {
  day: varchar("day", { length: 6 }).primaryKey(), // YYMMDD
  seq: int("seq").notNull().default(0),
});

export const orderItems = mysqlTable("order_items", {
  id: bigint("id", { mode: "number" }).primaryKey().autoincrement(),
  orderId: bigint("order_id", { mode: "number" }).notNull().references(() => orders.id, { onDelete: "cascade" }),
  productId: varchar("product_id", { length: 36 }),
  variantId: varchar("variant_id", { length: 36 }),
  name: varchar("name", { length: 255 }).notNull(),
  sku: varchar("sku", { length: 64 }).notNull(),
  size: varchar("size", { length: 64 }),
  colour: varchar("colour", { length: 64 }),
  price: int("price").notNull(),
  qty: int("qty").notNull(),
}, (t) => [index("order_items_order_idx").on(t.orderId),
  index("order_items_sku_order_idx").on(t.sku, t.orderId)]);

/** Durable outbox for webhook/background work (no Redis). Drained by cron endpoint. */
export const outbox = mysqlTable("outbox", {
  id: bigint("id", { mode: "number" }).primaryKey().autoincrement(),
  type: varchar("type", { length: 64 }).notNull(),
  payload: json("payload").notNull(),
  status: varchar("status", { length: 16 }).notNull().default("pending"),
  deliveryId: varchar("delivery_id", { length: 36 }), // stable across retries
  dedupeKey: varchar("dedupe_key", { length: 191 }), // active-row coalescing, cleared when sent/dead
  attempts: int("attempts").notNull().default(0),
  nextAttemptAt: datetime("next_attempt_at").notNull(),
  lastError: text("last_error"),
  ...ts,
}, (t) => [index("outbox_due_idx").on(t.status, t.nextAttemptAt),
  index("outbox_status_updated_idx").on(t.status, t.updatedAt),
  uniqueIndex("outbox_delivery_uq").on(t.deliveryId),
  uniqueIndex("outbox_dedupe_uq").on(t.dedupeKey)]);

/* ---------------- Content, reviews, size charts (Phase 2b) ---------------- */
export const cmsPages = mysqlTable("cms_pages", {
  id: id(), title: varchar("title",{length:255}).notNull(), slug: varchar("slug",{length:255}).notNull().unique(),
  body: text("body").notNull().default(""), status: varchar("status",{length:16}).notNull().default("published"),
  seoTitle: varchar("seo_title",{length:255}), seoDescription: text("seo_description"), isDemo: boolean("is_demo").notNull().default(false), ...ts,
});
/** Generic admin-managed content: hero | section | testimonial | location | banner */
export const contentBlocks = mysqlTable("content_blocks", {
  id: id(), type: varchar("type",{length:32}).notNull(), title: varchar("title",{length:255}).notNull(),
  body: text("body"), image: text("image"), link: varchar("link",{length:512}),
  data: json("data"), sortOrder: int("sort_order").notNull().default(0),
  active: boolean("active").notNull().default(true), isDemo: boolean("is_demo").notNull().default(false), ...ts,
},(t)=>[index("content_type_idx").on(t.type,t.active,t.sortOrder)]);
export const reviews = mysqlTable("reviews", {
  id: id(), productId: varchar("product_id",{length:36}).notNull().references(()=>products.id,{onDelete:"cascade"}),
  authorName: varchar("author_name",{length:255}).notNull(), phone: varchar("phone",{length:32}),
  rating: int("rating").notNull().default(5), title: varchar("title",{length:255}), body: text("body").notNull(),
  status: varchar("status",{length:16}).notNull().default("pending"), // pending | approved | rejected
  externalId: varchar("external_id",{length:128}), source: varchar("source",{length:16}).notNull().default("local"),
  isDemo: boolean("is_demo").notNull().default(false), ...ts,
},(t)=>[index("reviews_product_idx").on(t.productId,t.status),index("reviews_status_idx").on(t.status,t.createdAt),uniqueIndex("reviews_external_uq").on(t.externalId)]);
export const sizeCharts = mysqlTable("size_charts", {
  id: id(), title: varchar("title",{length:255}).notNull(),
  categoryId: varchar("category_id",{length:36}).references(()=>categories.id,{onDelete:"cascade"}),
  productId: varchar("product_id",{length:36}).references(()=>products.id,{onDelete:"cascade"}),
  image: text("image"),
  rows: json("rows").notNull(), isDemo: boolean("is_demo").notNull().default(false), ...ts,
},(t)=>[index("size_charts_category_idx").on(t.categoryId),index("size_charts_product_idx").on(t.productId)]);

/* ---------------- Bridge (Phase 3a) ---------------- */
export const bridgeLogs = mysqlTable("bridge_logs", {
  id: bigint("id", { mode: "number" }).primaryKey().autoincrement(),
  direction: varchar("direction", { length: 16 }).notNull(), // inbound | outbound
  topic: varchar("topic", { length: 64 }).notNull(),
  status: varchar("status", { length: 16 }).notNull(), // ok | error
  detail: text("detail"),
  createdAt: datetime("created_at").notNull(),
}, (t) => [index("bridge_logs_created_idx").on(t.createdAt),
  index("bridge_logs_dir_topic_idx").on(t.direction, t.topic, t.createdAt)]);
/** Inbound delivery dedupe (replay protection for bridge deliveries). */
export const bridgeDeliveries = mysqlTable("bridge_deliveries", {
  deliveryId: varchar("delivery_id", { length: 128 }).primaryKey(),
  topic: varchar("topic", { length: 64 }).notNull(),
  receivedAt: datetime("received_at").notNull(),
}, (t) => [index("bridge_deliveries_received_idx").on(t.receivedAt)]);
export const checkoutLeads = mysqlTable("checkout_leads", {
  id: id(), name: varchar("name",{length:255}), phone: varchar("phone",{length:32}),
  email: varchar("email",{length:255}), items: json("items"), subtotal: int("subtotal").notNull().default(0),
  status: varchar("status",{length:16}).notNull().default("open"), // open | converted | synced
  attribution: json("attribution"), ...ts,
  // Generated in migration 0007: phone while open/synced, else NULL —
  // unique index enforces one active lead per phone.
  activePhone: varchar("active_phone",{length:32}),
},(t)=>[index("checkout_leads_phone_idx").on(t.phone),
  uniqueIndex("checkout_leads_active_phone_uq").on(t.activePhone),
  index("checkout_leads_status_idx").on(t.status,t.createdAt),
  index("checkout_leads_status_updated_idx").on(t.status,t.updatedAt)]);

/** Admin audit log: sensitive admin actions (gateway/coupon/payment-verify/
 *  staff/settings/bridge secrets). Detail never contains secret values. */
export const adminAuditLog = mysqlTable("admin_audit_log", {
  id: bigint("id", { mode: "number" }).primaryKey().autoincrement(),
  actorId: varchar("actor_id", { length: 36 }),
  actorEmail: varchar("actor_email", { length: 255 }),
  actorRole: varchar("actor_role", { length: 32 }),
  action: varchar("action", { length: 64 }).notNull(),
  target: varchar("target", { length: 255 }),
  detail: text("detail"),
  ipAddress: varchar("ip_address", { length: 64 }),
  createdAt: datetime("created_at").notNull(),
}, (t) => [index("admin_audit_created_idx").on(t.createdAt),
  index("admin_audit_actor_idx").on(t.actorId, t.createdAt)]);

export const schema = {
  user, session, account, verification, twoFactor, settings,
  categories, brands, tags, products, productTags, media, mediaAssets, variants,
  customers, addresses, wishlistItems, coupons, manualGateways, adminAuditLog,
  deliveryZones, districtCharges, blockedContacts, orders, orderItems, orderNumberCounters, outbox,
  cmsPages, contentBlocks, reviews, sizeCharts, bridgeLogs, bridgeDeliveries, checkoutLeads,
};
