ALTER TYPE "public"."notification_kind" ADD VALUE 'Blast';--> statement-breakpoint
CREATE TABLE "blast_recipients" (
	"feed_post_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	CONSTRAINT "blast_recipients_feed_post_id_user_id_pk" PRIMARY KEY("feed_post_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "blasts" (
	"feed_post_id" uuid PRIMARY KEY NOT NULL,
	"recipient_choices" text[] NOT NULL,
	"image_key" text
);
--> statement-breakpoint
ALTER TABLE "blast_recipients" ADD CONSTRAINT "blast_recipients_feed_post_id_feed_posts_id_fk" FOREIGN KEY ("feed_post_id") REFERENCES "public"."feed_posts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "blast_recipients" ADD CONSTRAINT "blast_recipients_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "blasts" ADD CONSTRAINT "blasts_feed_post_id_feed_posts_id_fk" FOREIGN KEY ("feed_post_id") REFERENCES "public"."feed_posts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "blast_recipients_user_id_idx" ON "blast_recipients" USING btree ("user_id");