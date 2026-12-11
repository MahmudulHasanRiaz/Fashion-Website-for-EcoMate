-- Admin manual (phone/inbox) orders: where the order came from, the
-- by-hand discount part (discount column stays the total discount), and
-- which staff member took it. Website orders keep source='website'.
ALTER TABLE `orders` ADD `source` varchar(16) NOT NULL DEFAULT 'website';--> statement-breakpoint
ALTER TABLE `orders` ADD `manual_discount` int NOT NULL DEFAULT 0;--> statement-breakpoint
ALTER TABLE `orders` ADD `created_by` varchar(36);--> statement-breakpoint
CREATE INDEX `orders_source_created_idx` ON `orders` (`source`, `created_at`);
