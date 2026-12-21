CREATE TABLE "chip_ins" (
	"event_id" uuid PRIMARY KEY NOT NULL,
	"requirement" text NOT NULL,
	"amount" numeric(8, 2) NOT NULL,
	"currency" text NOT NULL,
	"handles" jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "guests" ADD COLUMN "paid_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "chip_ins" ADD CONSTRAINT "chip_ins_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;