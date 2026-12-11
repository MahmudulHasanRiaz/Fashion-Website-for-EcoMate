-- Dashboard/report query shapes: demo-excluded date windows + status,
-- top-products join/group, pending-payment counts.
CREATE INDEX `orders_demo_created_status_idx` ON `orders` (`is_demo`, `created_at`, `status`);--> statement-breakpoint
CREATE INDEX `orders_demo_status_idx` ON `orders` (`is_demo`, `status`, `created_at`);--> statement-breakpoint
CREATE INDEX `orders_demo_payment_idx` ON `orders` (`is_demo`, `payment_status`);--> statement-breakpoint
CREATE INDEX `order_items_order_sku_idx` ON `order_items` (`order_id`, `sku`);--> statement-breakpoint
CREATE INDEX `products_status_stock_idx` ON `products` (`status`, `in_stock`);--> statement-breakpoint
CREATE INDEX `reviews_status_created_idx` ON `reviews` (`status`, `created_at`);--> statement-breakpoint
UPDATE `coupons` SET `active` = 0 WHERE `is_demo` = 1;
