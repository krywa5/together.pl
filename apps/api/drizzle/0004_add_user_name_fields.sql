ALTER TABLE `users` ADD COLUMN `first_name` text DEFAULT '' NOT NULL;
ALTER TABLE `users` ADD COLUMN `last_name` text DEFAULT '' NOT NULL;
ALTER TABLE `users` ADD COLUMN `nickname` text;
ALTER TABLE `users` ADD COLUMN `display_name_mode` text DEFAULT 'FULL_NAME' NOT NULL;
UPDATE `users` SET `first_name` = `display_name` WHERE `first_name` = '';
