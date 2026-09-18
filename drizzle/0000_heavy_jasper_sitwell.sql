CREATE TABLE `batches` (
	`id` text PRIMARY KEY NOT NULL,
	`medication_id` text NOT NULL,
	`batch_number` text NOT NULL,
	`expiry_date` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`medication_id`) REFERENCES `medications`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `batches_medication_number_uq` ON `batches` (`medication_id`,`batch_number`);--> statement-breakpoint
CREATE INDEX `batches_expiry_idx` ON `batches` (`expiry_date`);--> statement-breakpoint
CREATE TABLE `corridors` (
	`id` text PRIMARY KEY NOT NULL,
	`warehouse_id` text NOT NULL,
	`number` integer NOT NULL,
	`name` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "corridors_number_positive" CHECK("corridors"."number" > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `corridors_warehouse_number_uq` ON `corridors` (`warehouse_id`,`number`);--> statement-breakpoint
CREATE TABLE `levels` (
	`id` text PRIMARY KEY NOT NULL,
	`corridor_id` text NOT NULL,
	`number` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`corridor_id`) REFERENCES `corridors`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "levels_number_positive" CHECK("levels"."number" > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `levels_corridor_number_uq` ON `levels` (`corridor_id`,`number`);--> statement-breakpoint
CREATE TABLE `medications` (
	`id` text PRIMARY KEY NOT NULL,
	`code` text NOT NULL,
	`name` text NOT NULL,
	`min_stock` integer,
	`active` integer DEFAULT true NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `medications_code_unique` ON `medications` (`code`);--> statement-breakpoint
CREATE INDEX `medications_name_idx` ON `medications` (`name`);--> statement-breakpoint
CREATE TABLE `positions` (
	`id` text PRIMARY KEY NOT NULL,
	`level_id` text NOT NULL,
	`number` integer NOT NULL,
	`code` text NOT NULL,
	`status` text DEFAULT 'ACTIVE' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`level_id`) REFERENCES `levels`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "positions_number_positive" CHECK("positions"."number" > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `positions_level_number_uq` ON `positions` (`level_id`,`number`);--> statement-breakpoint
CREATE UNIQUE INDEX `positions_code_uq` ON `positions` (`code`);--> statement-breakpoint
CREATE TABLE `stock_items` (
	`id` text PRIMARY KEY NOT NULL,
	`batch_id` text NOT NULL,
	`position_id` text NOT NULL,
	`quantity` integer NOT NULL,
	`status` text DEFAULT 'AVAILABLE' NOT NULL,
	`notes` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`batch_id`) REFERENCES `batches`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`position_id`) REFERENCES `positions`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "stock_items_quantity_non_negative" CHECK("stock_items"."quantity" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `stock_items_batch_position_uq` ON `stock_items` (`batch_id`,`position_id`);--> statement-breakpoint
CREATE INDEX `stock_items_position_idx` ON `stock_items` (`position_id`);--> statement-breakpoint
CREATE TABLE `stock_movements` (
	`id` text PRIMARY KEY NOT NULL,
	`type` text NOT NULL,
	`batch_id` text NOT NULL,
	`from_position_id` text,
	`to_position_id` text,
	`quantity` integer NOT NULL,
	`reason` text,
	`user_id` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`batch_id`) REFERENCES `batches`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`from_position_id`) REFERENCES `positions`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`to_position_id`) REFERENCES `positions`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "stock_movements_quantity_positive" CHECK("stock_movements"."quantity" > 0)
);
--> statement-breakpoint
CREATE INDEX `stock_movements_batch_idx` ON `stock_movements` (`batch_id`);--> statement-breakpoint
CREATE INDEX `stock_movements_created_idx` ON `stock_movements` (`created_at`);--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`password_hash` text NOT NULL,
	`role` text NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_unique` ON `users` (`email`);--> statement-breakpoint
CREATE TABLE `warehouses` (
	`id` text PRIMARY KEY NOT NULL,
	`code` text NOT NULL,
	`name` text NOT NULL,
	`type` text DEFAULT 'GENERAL' NOT NULL,
	`code_prefix` text,
	`active` integer DEFAULT true NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `warehouses_code_unique` ON `warehouses` (`code`);