ALTER TYPE "public"."notification_kind" ADD VALUE 'Approval request';--> statement-breakpoint
ALTER TYPE "public"."notification_kind" ADD VALUE 'Approval decision';--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "requires_guest_approval" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "guests" ADD COLUMN "rsvp_guest_status" "guest_status";