CREATE TABLE "cards" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"author_id" uuid NOT NULL,
	"title" text NOT NULL,
	"message" text NOT NULL,
	"theme" text DEFAULT 'Midnight' NOT NULL,
	"effect" text DEFAULT 'None' NOT NULL,
	"cover_poster_id" text,
	"cover_upload_key" text,
	"cover_gif_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "cards" ADD CONSTRAINT "cards_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cards_author_id_idx" ON "cards" USING btree ("author_id");