ALTER TABLE "events" ADD COLUMN "title_font" text DEFAULT 'Classic' NOT NULL;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "theme" text DEFAULT 'Midnight' NOT NULL;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "effect" text DEFAULT 'None' NOT NULL;