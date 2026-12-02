CREATE TABLE IF NOT EXISTS `users` (
  `id` text PRIMARY KEY NOT NULL,
  `email` text NOT NULL,
  `password_hash` text NOT NULL,
  `display_name` text NOT NULL,
  `notifications_enabled` integer DEFAULT 1 NOT NULL,
  `notification_radius_km` integer DEFAULT 10 NOT NULL,
  `home_lat` real,
  `home_lng` real,
  `home_location_label` text,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS `users_email_unique` ON `users` (`email`);
CREATE INDEX IF NOT EXISTS `users_notify_geo_idx` ON `users` (`notifications_enabled`, `home_lat`, `home_lng`);

CREATE TABLE IF NOT EXISTS `meetings` (
  `id` text PRIMARY KEY NOT NULL,
  `creator_id` text NOT NULL,
  `title` text NOT NULL,
  `description` text DEFAULT '' NOT NULL,
  `mode` text NOT NULL,
  `starts_at` text NOT NULL,
  `lat` real NOT NULL,
  `lng` real NOT NULL,
  `location_name` text NOT NULL,
  `max_participants` integer,
  `status` text DEFAULT 'OPEN' NOT NULL,
  `created_at` text NOT NULL,
  FOREIGN KEY (`creator_id`) REFERENCES `users`(`id`) ON UPDATE NO ACTION ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS `meetings_status_geo_idx` ON `meetings` (`status`, `lat`, `lng`);
CREATE INDEX IF NOT EXISTS `meetings_starts_at_idx` ON `meetings` (`starts_at`);

CREATE TABLE IF NOT EXISTS `meeting_responses` (
  `id` text PRIMARY KEY NOT NULL,
  `meeting_id` text NOT NULL,
  `user_id` text NOT NULL,
  `decision` text NOT NULL,
  `created_at` text NOT NULL,
  FOREIGN KEY (`meeting_id`) REFERENCES `meetings`(`id`) ON UPDATE NO ACTION ON DELETE CASCADE,
  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE NO ACTION ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS `meeting_responses_unique` ON `meeting_responses` (`meeting_id`, `user_id`);
CREATE INDEX IF NOT EXISTS `meeting_responses_user_idx` ON `meeting_responses` (`user_id`, `decision`);

CREATE TABLE IF NOT EXISTS `email_logs` (
  `id` text PRIMARY KEY NOT NULL,
  `to_email` text NOT NULL,
  `subject` text NOT NULL,
  `body_text` text NOT NULL,
  `kind` text NOT NULL,
  `status` text NOT NULL,
  `error` text,
  `created_at` text NOT NULL
);

CREATE INDEX IF NOT EXISTS `email_logs_created_idx` ON `email_logs` (`created_at`);
