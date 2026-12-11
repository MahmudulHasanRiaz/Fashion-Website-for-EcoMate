ALTER TABLE `delivery_zones` ADD `eta_min` int;--> statement-breakpoint
ALTER TABLE `delivery_zones` ADD `eta_max` int;--> statement-breakpoint
ALTER TABLE `delivery_zones` ADD `eta_unit` varchar(8);--> statement-breakpoint
ALTER TABLE `delivery_zones` ADD `free_min` int NOT NULL DEFAULT 0;
