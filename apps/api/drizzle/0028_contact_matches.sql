CREATE TABLE "contact_matches" (
	"user_id" uuid NOT NULL,
	"matched_user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contact_matches_user_id_matched_user_id_pk" PRIMARY KEY("user_id","matched_user_id")
);
--> statement-breakpoint
ALTER TABLE "contact_matches" ADD CONSTRAINT "contact_matches_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contact_matches" ADD CONSTRAINT "contact_matches_matched_user_id_users_id_fk" FOREIGN KEY ("matched_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;