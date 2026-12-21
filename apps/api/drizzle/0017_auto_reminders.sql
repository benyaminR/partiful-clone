ALTER TYPE "public"."notification_kind" ADD VALUE 'Auto-Reminder';--> statement-breakpoint
CREATE TABLE "auto_reminders" (
	"event_id" uuid PRIMARY KEY NOT NULL,
	"is_rsvp_reminder_enabled" boolean NOT NULL,
	"rsvp_reminder_days_before" integer NOT NULL,
	"rsvp_reminder_sent_at" timestamp with time zone,
	"is_start_reminder_enabled" boolean NOT NULL,
	"start_reminder_hours_before" integer NOT NULL,
	"start_reminder_sent_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "auto_reminders" ADD CONSTRAINT "auto_reminders_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;