-- Phase 2 commerce integrity. MariaDB-safe, utf8mb4 tables already pinned
-- by 0006. Dedupe steps run before unique indexes so existing duplicate
-- bridge identities / reused transaction ids cannot wedge the migration:
-- the newest row keeps the identity, older rows lose only the duplicate key.
UPDATE `products` p JOIN `products` q ON p.external_id = q.external_id AND (p.created_at < q.created_at OR (p.created_at = q.created_at AND p.id < q.id)) SET p.external_id = NULL WHERE p.external_id IS NOT NULL;--> statement-breakpoint
UPDATE `variants` p JOIN `variants` q ON p.external_id = q.external_id AND (p.created_at < q.created_at OR (p.created_at = q.created_at AND p.id < q.id)) SET p.external_id = NULL WHERE p.external_id IS NOT NULL;--> statement-breakpoint
UPDATE `categories` p JOIN `categories` q ON p.external_id = q.external_id AND (p.created_at < q.created_at OR (p.created_at = q.created_at AND p.id < q.id)) SET p.external_id = NULL WHERE p.external_id IS NOT NULL;--> statement-breakpoint
UPDATE `brands` p JOIN `brands` q ON p.external_id = q.external_id AND (p.created_at < q.created_at OR (p.created_at = q.created_at AND p.id < q.id)) SET p.external_id = NULL WHERE p.external_id IS NOT NULL;--> statement-breakpoint
UPDATE `tags` p JOIN `tags` q ON p.external_id = q.external_id AND (p.created_at < q.created_at OR (p.created_at = q.created_at AND p.id < q.id)) SET p.external_id = NULL WHERE p.external_id IS NOT NULL;--> statement-breakpoint
UPDATE `media` p JOIN `media` q ON p.external_id = q.external_id AND (p.created_at < q.created_at OR (p.created_at = q.created_at AND p.id < q.id)) SET p.external_id = NULL WHERE p.external_id IS NOT NULL;--> statement-breakpoint
UPDATE `reviews` p JOIN `reviews` q ON p.external_id = q.external_id AND (p.created_at < q.created_at OR (p.created_at = q.created_at AND p.id < q.id)) SET p.external_id = NULL WHERE p.external_id IS NOT NULL;--> statement-breakpoint
UPDATE `orders` o JOIN `orders` q ON o.manual_gateway_id = q.manual_gateway_id AND o.transaction_id = q.transaction_id AND o.id > q.id SET o.transaction_id = CONCAT(o.transaction_id, '-dup-', o.id) WHERE o.manual_gateway_id IS NOT NULL AND o.transaction_id IS NOT NULL;--> statement-breakpoint
UPDATE `checkout_leads` l JOIN `checkout_leads` q ON l.phone = q.phone AND l.status IN ('open','synced') AND q.status IN ('open','synced') AND (l.created_at < q.created_at OR (l.created_at = q.created_at AND l.id < q.id)) SET l.status = 'expired' WHERE l.phone IS NOT NULL;--> statement-breakpoint
ALTER TABLE `media` ADD `source` varchar(16) NOT NULL DEFAULT 'local';--> statement-breakpoint
ALTER TABLE `variants` ADD `stock_tracked` boolean NOT NULL DEFAULT true, ADD `is_default` boolean NOT NULL DEFAULT false;--> statement-breakpoint
UPDATE `variants` v JOIN `products` p ON p.id = v.product_id SET v.stock_tracked = 0 WHERE p.source = 'ecomate';--> statement-breakpoint
UPDATE `variants` v JOIN `products` p ON p.id = v.product_id SET v.is_default = 1 WHERE p.source = 'ecomate' AND v.sku = p.sku AND v.size IS NULL AND v.colour IS NULL AND v.external_id IS NULL;--> statement-breakpoint
ALTER TABLE `coupons` ADD `source` varchar(16) NOT NULL DEFAULT 'local';--> statement-breakpoint
ALTER TABLE `orders` ADD `idempotency_key` varchar(64), ADD `user_agent` text, ADD `purchase_owner` varchar(16), ADD `stock_released_at` datetime;--> statement-breakpoint
ALTER TABLE `outbox` ADD `delivery_id` varchar(36), ADD `dedupe_key` varchar(191);--> statement-breakpoint
UPDATE `outbox` SET `delivery_id` = UUID() WHERE `delivery_id` IS NULL;--> statement-breakpoint
ALTER TABLE `checkout_leads` ADD `active_phone` varchar(32) GENERATED ALWAYS AS (IF(`status` IN ('open','synced'), `phone`, NULL)) STORED;--> statement-breakpoint
CREATE UNIQUE INDEX `categories_external_uq` ON `categories` (`external_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `brands_external_uq` ON `brands` (`external_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `tags_external_uq` ON `tags` (`external_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `products_external_uq` ON `products` (`external_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `media_external_uq` ON `media` (`external_id`);--> statement-breakpoint
CREATE INDEX `media_hash_idx` ON `media` (`hash`);--> statement-breakpoint
CREATE UNIQUE INDEX `variants_external_uq` ON `variants` (`external_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `orders_idempotency_uq` ON `orders` (`idempotency_key`);--> statement-breakpoint
CREATE UNIQUE INDEX `orders_gateway_txn_uq` ON `orders` (`manual_gateway_id`, `transaction_id`);--> statement-breakpoint
CREATE INDEX `orders_payment_status_idx` ON `orders` (`payment_status`);--> statement-breakpoint
CREATE INDEX `orders_sync_state_idx` ON `orders` (`sync_state`);--> statement-breakpoint
CREATE INDEX `orders_updated_idx` ON `orders` (`updated_at`, `id`);--> statement-breakpoint
CREATE UNIQUE INDEX `outbox_delivery_uq` ON `outbox` (`delivery_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `outbox_dedupe_uq` ON `outbox` (`dedupe_key`);--> statement-breakpoint
DROP INDEX `reviews_external_idx` ON `reviews`;--> statement-breakpoint
CREATE UNIQUE INDEX `reviews_external_uq` ON `reviews` (`external_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `checkout_leads_active_phone_uq` ON `checkout_leads` (`active_phone`);--> statement-breakpoint
CREATE INDEX `checkout_leads_status_idx` ON `checkout_leads` (`status`, `created_at`);
