ALTER TYPE "public"."notification_kind" ADD VALUE 'Mention';--> statement-breakpoint
CREATE TABLE "comment_photos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"uploader_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mentions" (
	"feed_post_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	CONSTRAINT "mentions_feed_post_id_user_id_pk" PRIMARY KEY("feed_post_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "cover_gif_id" text;--> statement-breakpoint
ALTER TABLE "feed_posts" ADD COLUMN "gif_id" text;--> statement-breakpoint
ALTER TABLE "feed_posts" ADD COLUMN "comment_photo_id" uuid;--> statement-breakpoint
ALTER TABLE "comment_photos" ADD CONSTRAINT "comment_photos_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comment_photos" ADD CONSTRAINT "comment_photos_uploader_id_users_id_fk" FOREIGN KEY ("uploader_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mentions" ADD CONSTRAINT "mentions_feed_post_id_feed_posts_id_fk" FOREIGN KEY ("feed_post_id") REFERENCES "public"."feed_posts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mentions" ADD CONSTRAINT "mentions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feed_posts" ADD CONSTRAINT "feed_posts_comment_photo_id_comment_photos_id_fk" FOREIGN KEY ("comment_photo_id") REFERENCES "public"."comment_photos"("id") ON DELETE set null ON UPDATE no action;