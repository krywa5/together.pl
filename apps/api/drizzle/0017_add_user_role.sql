ALTER TABLE `users` ADD `role` text DEFAULT 'USER' NOT NULL;
--> statement-breakpoint
UPDATE `users` SET `role` = 'ADMIN' WHERE lower(`email`) = 'k.wasilewski92@gmail.com';
