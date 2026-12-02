CREATE TABLE IF NOT EXISTS `meeting_comments` (
  `id` text PRIMARY KEY NOT NULL,
  `meeting_id` text NOT NULL,
  `author_id` text NOT NULL,
  `content` text NOT NULL,
  `created_at` text NOT NULL,
  FOREIGN KEY (`meeting_id`) REFERENCES `meetings`(`id`) ON UPDATE NO ACTION ON DELETE CASCADE,
  FOREIGN KEY (`author_id`) REFERENCES `users`(`id`) ON UPDATE NO ACTION ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS `meeting_comments_meeting_created_idx` ON `meeting_comments` (`meeting_id`, `created_at`);
