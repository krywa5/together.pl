CREATE TABLE `meeting_waitlist` (
	`id` text PRIMARY KEY NOT NULL,
	`meeting_id` text NOT NULL,
	`user_id` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`meeting_id`) REFERENCES `meetings`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `meeting_waitlist_unique` ON `meeting_waitlist` (`meeting_id`, `user_id`);
--> statement-breakpoint
CREATE INDEX `meeting_waitlist_meeting_idx` ON `meeting_waitlist` (`meeting_id`, `created_at`);
