ALTER TABLE `orders` ADD `courier_name` varchar(128);--> statement-breakpoint
ALTER TABLE `orders` ADD `courier_tracking_id` varchar(128);--> statement-breakpoint
ALTER TABLE `orders` ADD `courier_tracking_url` varchar(512);--> statement-breakpoint
ALTER TABLE `orders` ADD `status_note` varchar(500);--> statement-breakpoint
CREATE INDEX `reviews_external_idx` ON `reviews` (`external_id`);