-- Phase 4 data/perf: indexes for the actual query shapes (archive sorts,
-- dashboard/report date windows, auth lookups, variant enrichment).
-- MariaDB-safe plain CREATE INDEX; tables already utf8mb4 via 0006/0008/0009.
CREATE INDEX `session_user_idx` ON `session` (`user_id`);--> statement-breakpoint
CREATE INDEX `account_user_provider_idx` ON `account` (`user_id`, `provider_id`);--> statement-breakpoint
CREATE INDEX `verification_identifier_idx` ON `verification` (`identifier`);--> statement-breakpoint
CREATE INDEX `two_factor_user_idx` ON `two_factor` (`user_id`);--> statement-breakpoint
CREATE INDEX `user_role_created_idx` ON `user` (`role`, `created_at`);--> statement-breakpoint
CREATE INDEX `products_status_category_idx` ON `products` (`status`, `category_id`);--> statement-breakpoint
CREATE INDEX `products_status_brand_idx` ON `products` (`status`, `brand_id`);--> statement-breakpoint
CREATE INDEX `products_status_price_idx` ON `products` (`status`, `price`);--> statement-breakpoint
CREATE INDEX `products_status_sold_idx` ON `products` (`status`, `sold_count`);--> statement-breakpoint
CREATE INDEX `products_status_view_idx` ON `products` (`status`, `view_count`);--> statement-breakpoint
CREATE INDEX `products_status_featured_idx` ON `products` (`status`, `is_featured`, `created_at`);--> statement-breakpoint
CREATE INDEX `variants_product_stock_price_idx` ON `variants` (`product_id`, `stock_status`, `price`);--> statement-breakpoint
CREATE INDEX `orders_created_idx` ON `orders` (`created_at`, `id`);--> statement-breakpoint
CREATE INDEX `order_items_sku_order_idx` ON `order_items` (`sku`, `order_id`);--> statement-breakpoint
CREATE INDEX `customers_created_idx` ON `customers` (`created_at`);--> statement-breakpoint
CREATE INDEX `wishlist_product_idx` ON `wishlist_items` (`product_id`);--> statement-breakpoint
CREATE INDEX `bridge_logs_dir_topic_idx` ON `bridge_logs` (`direction`, `topic`, `created_at`);--> statement-breakpoint
CREATE INDEX `district_charges_zone_idx` ON `district_charges` (`zone_id`);
