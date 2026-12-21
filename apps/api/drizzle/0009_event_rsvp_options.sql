ALTER TABLE "events" ADD COLUMN "maybe_enabled" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "rsvp_button_style" text DEFAULT 'Classic' NOT NULL;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "rsvp_deadline" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "rsvps_closed" boolean DEFAULT false NOT NULL;