ALTER TABLE `meetings` ADD COLUMN `category` text DEFAULT 'OTHER' NOT NULL;
ALTER TABLE `users` ADD COLUMN `notification_categories` text DEFAULT '[]' NOT NULL;
CREATE INDEX IF NOT EXISTS `meetings_category_idx` ON `meetings` (`category`);
