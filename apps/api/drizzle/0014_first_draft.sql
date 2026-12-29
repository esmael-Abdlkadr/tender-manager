CREATE TABLE "first_draft" (
	"id" uuid PRIMARY KEY NOT NULL,
	"visitor_id" uuid NOT NULL,
	"bid_id" uuid NOT NULL,
	"state" text DEFAULT 'writing' NOT NULL,
	"failure" text,
	"touched_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "first_draft_bidId_unique" UNIQUE("bid_id")
);
--> statement-breakpoint
ALTER TABLE "first_draft" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "bid" ADD COLUMN "started_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "bid_promise" ADD COLUMN "outline" jsonb;--> statement-breakpoint
ALTER TABLE "first_draft" ADD CONSTRAINT "first_draft_visitor_id_visitor_id_fk" FOREIGN KEY ("visitor_id") REFERENCES "public"."visitor"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "first_draft" ADD CONSTRAINT "first_draft_bid_id_bid_id_fk" FOREIGN KEY ("bid_id") REFERENCES "public"."bid"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "first_draft_visitor_id_index" ON "first_draft" USING btree ("visitor_id");--> statement-breakpoint
CREATE POLICY "visible_to_owner" ON "first_draft" AS PERMISSIVE FOR ALL TO "tender_app" USING ("first_draft"."visitor_id" = nullif(current_setting('app.visitor_id', true), '')::uuid) WITH CHECK ("first_draft"."visitor_id" = nullif(current_setting('app.visitor_id', true), '')::uuid);