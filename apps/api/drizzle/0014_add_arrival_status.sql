ALTER TABLE `meeting_responses` ADD `arrival_status` text;
--> statement-breakpoint
ALTER TABLE `meeting_responses` ADD `arrival_eta_minutes` integer;
--> statement-breakpoint
ALTER TABLE `meeting_responses` ADD `arrival_updated_at` text;
