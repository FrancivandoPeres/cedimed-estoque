ALTER TABLE `medications` ADD `search_name` text;--> statement-breakpoint
CREATE INDEX `medications_search_name_idx` ON `medications` (`search_name`);