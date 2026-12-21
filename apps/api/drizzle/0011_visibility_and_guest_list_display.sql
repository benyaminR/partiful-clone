ALTER TABLE "events" ADD COLUMN "visibility" text DEFAULT 'Private' NOT NULL;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "guest_list_display" text DEFAULT 'All Guests' NOT NULL;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "address_hidden_until_going" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "location_city" text;