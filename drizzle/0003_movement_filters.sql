CREATE INDEX `stock_movements_type_created_idx` ON `stock_movements` (`type`,`created_at`);--> statement-breakpoint
CREATE INDEX `stock_movements_user_idx` ON `stock_movements` (`user_id`);