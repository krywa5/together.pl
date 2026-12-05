ALTER TABLE `users` ADD COLUMN `bio` text DEFAULT '' NOT NULL;
ALTER TABLE `users` ADD COLUMN `interests` text DEFAULT '[]' NOT NULL;
ALTER TABLE `users` ADD COLUMN `age` integer;
