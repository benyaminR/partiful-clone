ALTER TYPE "public"."notification_kind" ADD VALUE 'Guest invite';--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "allows_guests_to_invite_mutuals" boolean DEFAULT false NOT NULL;