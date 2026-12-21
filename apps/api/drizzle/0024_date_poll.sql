ALTER TYPE "public"."notification_kind" ADD VALUE 'Date Poll result';--> statement-breakpoint
CREATE TABLE "date_poll_options" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone,
	"picked_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "date_poll_votes" (
	"option_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	CONSTRAINT "date_poll_votes_option_id_user_id_pk" PRIMARY KEY("option_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "feed_posts" ADD COLUMN "date_poll_option_id" uuid;--> statement-breakpoint
ALTER TABLE "date_poll_options" ADD CONSTRAINT "date_poll_options_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "date_poll_votes" ADD CONSTRAINT "date_poll_votes_option_id_date_poll_options_id_fk" FOREIGN KEY ("option_id") REFERENCES "public"."date_poll_options"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "date_poll_votes" ADD CONSTRAINT "date_poll_votes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "date_poll_options_event_id_idx" ON "date_poll_options" USING btree ("event_id");--> statement-breakpoint
ALTER TABLE "feed_posts" ADD CONSTRAINT "feed_posts_date_poll_option_id_date_poll_options_id_fk" FOREIGN KEY ("date_poll_option_id") REFERENCES "public"."date_poll_options"("id") ON DELETE cascade ON UPDATE no action;