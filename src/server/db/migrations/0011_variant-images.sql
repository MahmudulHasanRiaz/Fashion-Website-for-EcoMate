-- Smart variant images: an image can belong to a colour (usual) and/or one
-- exact variant (local id from admin, EcoMate external id from bridge;
-- no FK so a bridge image may arrive before its variant). NULL/NULL =
-- shared image shown for every variant. Existing rows stay shared.
ALTER TABLE `media` ADD `colour` varchar(64);--> statement-breakpoint
ALTER TABLE `media` ADD `variant_id` varchar(128);--> statement-breakpoint
CREATE INDEX `media_product_colour_idx` ON `media` (`product_id`, `colour`);
