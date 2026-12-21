ALTER TYPE "public"."notification_kind" ADD VALUE 'Event change';--> statement-breakpoint
ALTER TABLE "feed_posts" ADD COLUMN "event_changes" jsonb;