CREATE TABLE `cms_pages` (
	`id` varchar(36) NOT NULL,
	`title` varchar(255) NOT NULL,
	`slug` varchar(255) NOT NULL,
	`body` text NOT NULL DEFAULT (''),
	`status` varchar(16) NOT NULL DEFAULT 'published',
	`seo_title` varchar(255),
	`seo_description` text,
	`is_demo` boolean NOT NULL DEFAULT false,
	`created_at` datetime NOT NULL,
	`updated_at` datetime NOT NULL,
	CONSTRAINT `cms_pages_id` PRIMARY KEY(`id`),
	CONSTRAINT `cms_pages_slug_unique` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE `content_blocks` (
	`id` varchar(36) NOT NULL,
	`type` varchar(32) NOT NULL,
	`title` varchar(255) NOT NULL,
	`body` text,
	`image` text,
	`link` varchar(512),
	`data` json,
	`sort_order` int NOT NULL DEFAULT 0,
	`active` boolean NOT NULL DEFAULT true,
	`is_demo` boolean NOT NULL DEFAULT false,
	`created_at` datetime NOT NULL,
	`updated_at` datetime NOT NULL,
	CONSTRAINT `content_blocks_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `reviews` (
	`id` varchar(36) NOT NULL,
	`product_id` varchar(36) NOT NULL,
	`author_name` varchar(255) NOT NULL,
	`phone` varchar(32),
	`rating` int NOT NULL DEFAULT 5,
	`title` varchar(255),
	`body` text NOT NULL,
	`status` varchar(16) NOT NULL DEFAULT 'pending',
	`is_demo` boolean NOT NULL DEFAULT false,
	`created_at` datetime NOT NULL,
	`updated_at` datetime NOT NULL,
	CONSTRAINT `reviews_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `size_charts` (
	`id` varchar(36) NOT NULL,
	`title` varchar(255) NOT NULL,
	`category_id` varchar(36),
	`product_id` varchar(36),
	`rows` json NOT NULL,
	`created_at` datetime NOT NULL,
	`updated_at` datetime NOT NULL,
	CONSTRAINT `size_charts_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `reviews` ADD CONSTRAINT `reviews_product_id_products_id_fk` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `size_charts` ADD CONSTRAINT `size_charts_category_id_categories_id_fk` FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `size_charts` ADD CONSTRAINT `size_charts_product_id_products_id_fk` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `content_type_idx` ON `content_blocks` (`type`,`active`,`sort_order`);--> statement-breakpoint
CREATE INDEX `reviews_product_idx` ON `reviews` (`product_id`,`status`);--> statement-breakpoint
CREATE INDEX `reviews_status_idx` ON `reviews` (`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `size_charts_category_idx` ON `size_charts` (`category_id`);--> statement-breakpoint
CREATE INDEX `size_charts_product_idx` ON `size_charts` (`product_id`);