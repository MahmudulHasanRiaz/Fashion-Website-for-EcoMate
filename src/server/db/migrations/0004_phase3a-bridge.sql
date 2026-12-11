CREATE TABLE `bridge_deliveries` (
	`delivery_id` varchar(128) NOT NULL,
	`topic` varchar(64) NOT NULL,
	`received_at` datetime NOT NULL,
	CONSTRAINT `bridge_deliveries_delivery_id` PRIMARY KEY(`delivery_id`)
);
--> statement-breakpoint
CREATE TABLE `bridge_logs` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`direction` varchar(16) NOT NULL,
	`topic` varchar(64) NOT NULL,
	`status` varchar(16) NOT NULL,
	`detail` text,
	`created_at` datetime NOT NULL,
	CONSTRAINT `bridge_logs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `checkout_leads` (
	`id` varchar(36) NOT NULL,
	`name` varchar(255),
	`phone` varchar(32),
	`email` varchar(255),
	`items` json,
	`subtotal` int NOT NULL DEFAULT 0,
	`status` varchar(16) NOT NULL DEFAULT 'open',
	`attribution` json,
	`created_at` datetime NOT NULL,
	`updated_at` datetime NOT NULL,
	CONSTRAINT `checkout_leads_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `brands` ADD `external_id` varchar(128);--> statement-breakpoint
ALTER TABLE `categories` ADD `external_id` varchar(128);--> statement-breakpoint
ALTER TABLE `media` ADD `external_id` varchar(128);--> statement-breakpoint
ALTER TABLE `media` ADD `hash` varchar(128);--> statement-breakpoint
ALTER TABLE `orders` ADD `last_pushed_status` varchar(32);--> statement-breakpoint
ALTER TABLE `orders` ADD `payment_verified_at` datetime;--> statement-breakpoint
ALTER TABLE `products` ADD `short_description` text;--> statement-breakpoint
ALTER TABLE `products` ADD `weight` varchar(32);--> statement-breakpoint
ALTER TABLE `products` ADD `dimensions` json;--> statement-breakpoint
ALTER TABLE `products` ADD `custom_fields` json;--> statement-breakpoint
ALTER TABLE `reviews` ADD `external_id` varchar(128);--> statement-breakpoint
ALTER TABLE `reviews` ADD `source` varchar(16) DEFAULT 'local' NOT NULL;--> statement-breakpoint
ALTER TABLE `tags` ADD `source` varchar(16) DEFAULT 'local' NOT NULL;--> statement-breakpoint
ALTER TABLE `tags` ADD `external_id` varchar(128);--> statement-breakpoint
ALTER TABLE `variants` ADD `external_id` varchar(128);--> statement-breakpoint
CREATE INDEX `bridge_logs_created_idx` ON `bridge_logs` (`created_at`);--> statement-breakpoint
CREATE INDEX `checkout_leads_phone_idx` ON `checkout_leads` (`phone`);