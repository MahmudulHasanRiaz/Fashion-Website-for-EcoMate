ALTER TABLE `customers` ADD `is_demo` boolean NOT NULL DEFAULT false;--> statement-breakpoint
ALTER TABLE `orders` ADD `is_demo` boolean NOT NULL DEFAULT false;--> statement-breakpoint
ALTER TABLE `size_charts` ADD `is_demo` boolean NOT NULL DEFAULT false;
