ALTER TABLE "events" ADD COLUMN "community_id" uuid;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_community_id_communities_id_fk" FOREIGN KEY ("community_id") REFERENCES "public"."communities"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "events_community_id_idx" ON "events" USING btree ("community_id");