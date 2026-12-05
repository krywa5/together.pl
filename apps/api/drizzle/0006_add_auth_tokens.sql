ALTER TABLE `users` ADD COLUMN `email_verified` integer DEFAULT 0 NOT NULL;

CREATE TABLE IF NOT EXISTS `auth_tokens` (
  `id` text PRIMARY KEY NOT NULL,
  `user_id` text NOT NULL,
  `token_hash` text NOT NULL,
  `type` text NOT NULL,
  `expires_at` text NOT NULL,
  `used_at` text,
  `created_at` text NOT NULL,
  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE NO ACTION ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS `auth_tokens_hash_unique` ON `auth_tokens` (`token_hash`);
CREATE INDEX IF NOT EXISTS `auth_tokens_user_type_idx` ON `auth_tokens` (`user_id`, `type`);
