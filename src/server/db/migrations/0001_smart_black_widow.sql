CREATE TABLE `addresses` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`label` varchar(64) NOT NULL DEFAULT 'Home',
	`name` varchar(255) NOT NULL,
	`phone` varchar(32) NOT NULL,
	`district` varchar(128) NOT NULL,
	`thana` varchar(128),
	`address_line` text NOT NULL,
	`is_default` boolean NOT NULL DEFAULT false,
	`created_at` datetime NOT NULL,
	`updated_at` datetime NOT NULL,
	CONSTRAINT `addresses_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `blocked_contacts` (
	`id` varchar(36) NOT NULL,
	`phone` varchar(32),
	`ip` varchar(64),
	`reason` varchar(255),
	`created_at` datetime NOT NULL,
	CONSTRAINT `blocked_contacts_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `brands` (
	`id` varchar(36) NOT NULL,
	`name` varchar(255) NOT NULL,
	`slug` varchar(255) NOT NULL,
	`is_demo` boolean NOT NULL DEFAULT false,
	`source` varchar(16) NOT NULL DEFAULT 'local',
	`created_at` datetime NOT NULL,
	`updated_at` datetime NOT NULL,
	CONSTRAINT `brands_id` PRIMARY KEY(`id`),
	CONSTRAINT `brands_slug_unique` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE `categories` (
	`id` varchar(36) NOT NULL,
	`parent_id` varchar(36),
	`name` varchar(255) NOT NULL,
	`slug` varchar(255) NOT NULL,
	`image` text,
	`sort_order` int NOT NULL DEFAULT 0,
	`is_demo` boolean NOT NULL DEFAULT false,
	`source` varchar(16) NOT NULL DEFAULT 'local',
	`created_at` datetime NOT NULL,
	`updated_at` datetime NOT NULL,
	CONSTRAINT `categories_id` PRIMARY KEY(`id`),
	CONSTRAINT `categories_slug_unique` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE `coupons` (
	`id` varchar(36) NOT NULL,
	`code` varchar(64) NOT NULL,
	`type` varchar(16) NOT NULL DEFAULT 'percent',
	`value` int NOT NULL,
	`min_subtotal` int NOT NULL DEFAULT 0,
	`max_discount` int,
	`active` boolean NOT NULL DEFAULT true,
	`starts_at` datetime,
	`ends_at` datetime,
	`usage_limit` int,
	`used_count` int NOT NULL DEFAULT 0,
	`is_demo` boolean NOT NULL DEFAULT false,
	`created_at` datetime NOT NULL,
	`updated_at` datetime NOT NULL,
	CONSTRAINT `coupons_id` PRIMARY KEY(`id`),
	CONSTRAINT `coupons_code_unique` UNIQUE(`code`)
);
--> statement-breakpoint
CREATE TABLE `customers` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36),
	`name` varchar(255) NOT NULL,
	`phone` varchar(32) NOT NULL,
	`email` varchar(255),
	`created_at` datetime NOT NULL,
	`updated_at` datetime NOT NULL,
	CONSTRAINT `customers_id` PRIMARY KEY(`id`),
	CONSTRAINT `customers_user_id_unique` UNIQUE(`user_id`),
	CONSTRAINT `customers_phone_unique` UNIQUE(`phone`)
);
--> statement-breakpoint
CREATE TABLE `delivery_zones` (
	`id` varchar(36) NOT NULL,
	`name` varchar(128) NOT NULL,
	`charge` int NOT NULL,
	`sort_order` int NOT NULL DEFAULT 0,
	`is_demo` boolean NOT NULL DEFAULT false,
	`created_at` datetime NOT NULL,
	`updated_at` datetime NOT NULL,
	CONSTRAINT `delivery_zones_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `district_charges` (
	`district` varchar(128) NOT NULL,
	`charge` int NOT NULL,
	`zone_id` varchar(36),
	CONSTRAINT `district_charges_district` PRIMARY KEY(`district`)
);
--> statement-breakpoint
CREATE TABLE `manual_gateways` (
	`id` varchar(36) NOT NULL,
	`name` varchar(128) NOT NULL,
	`account_number` varchar(64) NOT NULL,
	`account_type` varchar(64),
	`instructions` text,
	`enabled` boolean NOT NULL DEFAULT true,
	`sort_order` int NOT NULL DEFAULT 0,
	`is_demo` boolean NOT NULL DEFAULT false,
	`created_at` datetime NOT NULL,
	`updated_at` datetime NOT NULL,
	CONSTRAINT `manual_gateways_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `media` (
	`id` varchar(36) NOT NULL,
	`product_id` varchar(36),
	`url` text NOT NULL,
	`alt` varchar(255),
	`sort_order` int NOT NULL DEFAULT 0,
	`is_demo` boolean NOT NULL DEFAULT false,
	`created_at` datetime NOT NULL,
	`updated_at` datetime NOT NULL,
	CONSTRAINT `media_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `order_items` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`order_id` bigint NOT NULL,
	`product_id` varchar(36),
	`variant_id` varchar(36),
	`name` varchar(255) NOT NULL,
	`sku` varchar(64) NOT NULL,
	`size` varchar(64),
	`colour` varchar(64),
	`price` int NOT NULL,
	`qty` int NOT NULL,
	CONSTRAINT `order_items_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `orders` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`number` varchar(32) NOT NULL,
	`user_id` varchar(36),
	`customer_name` varchar(255) NOT NULL,
	`phone` varchar(32) NOT NULL,
	`email` varchar(255),
	`district` varchar(128),
	`thana` varchar(128),
	`address_line` text NOT NULL,
	`status` varchar(32) NOT NULL DEFAULT 'pending',
	`payment_method` varchar(32) NOT NULL DEFAULT 'cod',
	`payment_status` varchar(32) NOT NULL DEFAULT 'unpaid',
	`manual_gateway_id` varchar(36),
	`manual_gateway_name` varchar(128),
	`transaction_id` varchar(128),
	`sender_number` varchar(32),
	`subtotal` int NOT NULL,
	`discount` int NOT NULL DEFAULT 0,
	`delivery_charge` int NOT NULL DEFAULT 0,
	`total` int NOT NULL,
	`coupon_code` varchar(64),
	`shipping_mode` varchar(32),
	`shipping_option` varchar(128),
	`ip_address` varchar(64),
	`attribution` json,
	`sync_state` varchar(32) NOT NULL DEFAULT 'local',
	`note` text,
	`created_at` datetime NOT NULL,
	`updated_at` datetime NOT NULL,
	CONSTRAINT `orders_id` PRIMARY KEY(`id`),
	CONSTRAINT `orders_number_unique` UNIQUE(`number`)
);
--> statement-breakpoint
CREATE TABLE `outbox` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`type` varchar(64) NOT NULL,
	`payload` json NOT NULL,
	`status` varchar(16) NOT NULL DEFAULT 'pending',
	`attempts` int NOT NULL DEFAULT 0,
	`next_attempt_at` datetime NOT NULL,
	`last_error` text,
	`created_at` datetime NOT NULL,
	`updated_at` datetime NOT NULL,
	CONSTRAINT `outbox_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `product_tags` (
	`product_id` varchar(36) NOT NULL,
	`tag_id` varchar(36) NOT NULL,
	CONSTRAINT `product_tags_pk` UNIQUE(`product_id`,`tag_id`)
);
--> statement-breakpoint
CREATE TABLE `products` (
	`id` varchar(36) NOT NULL,
	`name` varchar(255) NOT NULL,
	`slug` varchar(255) NOT NULL,
	`sku` varchar(64) NOT NULL,
	`description` text,
	`category_id` varchar(36),
	`brand_id` varchar(36),
	`status` varchar(16) NOT NULL DEFAULT 'published',
	`price` int NOT NULL DEFAULT 0,
	`compare_at_price` int,
	`in_stock` boolean NOT NULL DEFAULT true,
	`is_featured` boolean NOT NULL DEFAULT false,
	`sold_count` int NOT NULL DEFAULT 0,
	`view_count` int NOT NULL DEFAULT 0,
	`seo_title` varchar(255),
	`seo_description` text,
	`search_text` text,
	`is_demo` boolean NOT NULL DEFAULT false,
	`source` varchar(16) NOT NULL DEFAULT 'local',
	`external_id` varchar(128),
	`created_at` datetime NOT NULL,
	`updated_at` datetime NOT NULL,
	CONSTRAINT `products_id` PRIMARY KEY(`id`),
	CONSTRAINT `products_slug_unique` UNIQUE(`slug`),
	CONSTRAINT `products_sku_unique` UNIQUE(`sku`)
);
--> statement-breakpoint
CREATE TABLE `tags` (
	`id` varchar(36) NOT NULL,
	`name` varchar(255) NOT NULL,
	`slug` varchar(255) NOT NULL,
	`is_demo` boolean NOT NULL DEFAULT false,
	`created_at` datetime NOT NULL,
	`updated_at` datetime NOT NULL,
	CONSTRAINT `tags_id` PRIMARY KEY(`id`),
	CONSTRAINT `tags_slug_unique` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE `variants` (
	`id` varchar(36) NOT NULL,
	`product_id` varchar(36) NOT NULL,
	`sku` varchar(64) NOT NULL,
	`size` varchar(64),
	`colour` varchar(64),
	`price` int NOT NULL,
	`compare_at_price` int,
	`stock_qty` int NOT NULL DEFAULT 0,
	`stock_status` varchar(16) NOT NULL DEFAULT 'in_stock',
	`created_at` datetime NOT NULL,
	`updated_at` datetime NOT NULL,
	CONSTRAINT `variants_id` PRIMARY KEY(`id`),
	CONSTRAINT `variants_sku_unique` UNIQUE(`sku`)
);
--> statement-breakpoint
CREATE TABLE `wishlist_items` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`product_id` varchar(36) NOT NULL,
	`created_at` datetime NOT NULL,
	CONSTRAINT `wishlist_items_id` PRIMARY KEY(`id`),
	CONSTRAINT `wishlist_user_product` UNIQUE(`user_id`,`product_id`)
);
--> statement-breakpoint
ALTER TABLE `media` ADD CONSTRAINT `media_product_id_products_id_fk` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `order_items` ADD CONSTRAINT `order_items_order_id_orders_id_fk` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `product_tags` ADD CONSTRAINT `product_tags_product_id_products_id_fk` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `product_tags` ADD CONSTRAINT `product_tags_tag_id_tags_id_fk` FOREIGN KEY (`tag_id`) REFERENCES `tags`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `products` ADD CONSTRAINT `products_category_id_categories_id_fk` FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `products` ADD CONSTRAINT `products_brand_id_brands_id_fk` FOREIGN KEY (`brand_id`) REFERENCES `brands`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `variants` ADD CONSTRAINT `variants_product_id_products_id_fk` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `wishlist_items` ADD CONSTRAINT `wishlist_items_product_id_products_id_fk` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `addresses_user_idx` ON `addresses` (`user_id`);--> statement-breakpoint
CREATE INDEX `blocked_phone_idx` ON `blocked_contacts` (`phone`);--> statement-breakpoint
CREATE INDEX `blocked_ip_idx` ON `blocked_contacts` (`ip`);--> statement-breakpoint
CREATE INDEX `categories_parent_idx` ON `categories` (`parent_id`);--> statement-breakpoint
CREATE INDEX `media_product_idx` ON `media` (`product_id`,`sort_order`);--> statement-breakpoint
CREATE INDEX `order_items_order_idx` ON `order_items` (`order_id`);--> statement-breakpoint
CREATE INDEX `orders_phone_idx` ON `orders` (`phone`);--> statement-breakpoint
CREATE INDEX `orders_status_created_idx` ON `orders` (`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `orders_user_idx` ON `orders` (`user_id`);--> statement-breakpoint
CREATE INDEX `outbox_due_idx` ON `outbox` (`status`,`next_attempt_at`);--> statement-breakpoint
CREATE INDEX `product_tags_tag_idx` ON `product_tags` (`tag_id`);--> statement-breakpoint
CREATE INDEX `products_category_idx` ON `products` (`category_id`);--> statement-breakpoint
CREATE INDEX `products_brand_idx` ON `products` (`brand_id`);--> statement-breakpoint
CREATE INDEX `products_status_created_idx` ON `products` (`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `products_price_idx` ON `products` (`price`);--> statement-breakpoint
CREATE INDEX `variants_product_idx` ON `variants` (`product_id`);
--> statement-breakpoint
ALTER TABLE `products` ADD FULLTEXT INDEX `products_search_ft` (`name`, `sku`, `search_text`);
