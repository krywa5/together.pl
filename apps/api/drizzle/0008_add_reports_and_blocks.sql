CREATE TABLE IF NOT EXISTS `reports` (
  `id` text PRIMARY KEY NOT NULL,
  `reporter_id` text NOT NULL,
  `target_type` text NOT NULL,
  `target_id` text NOT NULL,
  `reason` text NOT NULL,
  `details` text DEFAULT '' NOT NULL,
  `created_at` text NOT NULL,
  FOREIGN KEY (`reporter_id`) REFERENCES `users`(`id`) ON UPDATE NO ACTION ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS `reports_target_idx` ON `reports` (`target_type`, `target_id`);

CREATE TABLE IF NOT EXISTS `user_blocks` (
  `id` text PRIMARY KEY NOT NULL,
  `blocker_id` text NOT NULL,
  `blocked_id` text NOT NULL,
  `created_at` text NOT NULL,
  FOREIGN KEY (`blocker_id`) REFERENCES `users`(`id`) ON UPDATE NO ACTION ON DELETE CASCADE,
  FOREIGN KEY (`blocked_id`) REFERENCES `users`(`id`) ON UPDATE NO ACTION ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS `user_blocks_unique` ON `user_blocks` (`blocker_id`, `blocked_id`);
CREATE INDEX IF NOT EXISTS `user_blocks_blocked_idx` ON `user_blocks` (`blocked_id`);
