ALTER TABLE "users" ADD COLUMN "calendar_sync_token" text;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_calendar_sync_token_unique" UNIQUE("calendar_sync_token");