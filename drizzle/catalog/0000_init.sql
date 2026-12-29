CREATE TABLE `products` (
	`id` char(36) NOT NULL,
	`name` varchar(200) NOT NULL,
	`price_cents` int NOT NULL,
	`owner_id` varchar(64) NOT NULL,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `products_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `products_owner_id_idx` ON `products` (`owner_id`);--> statement-breakpoint
CREATE INDEX `products_created_at_id_idx` ON `products` (`created_at`,`id`);