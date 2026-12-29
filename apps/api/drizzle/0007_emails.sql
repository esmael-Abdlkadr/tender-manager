CREATE TABLE "email" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"visitor_id" uuid,
	"bid_id" uuid,
	"topic" text,
	"subject" text NOT NULL,
	"body" text NOT NULL,
	"state" text DEFAULT 'waiting' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"touched_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "email_topic_unique" UNIQUE("topic")
);
--> statement-breakpoint
ALTER TABLE "email" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "email_usage" (
	"day" date NOT NULL,
	"spender" text NOT NULL,
	"calls" integer NOT NULL,
	CONSTRAINT "email_usage_day_spender_pk" PRIMARY KEY("day","spender")
);
--> statement-breakpoint
ALTER TABLE "email" ADD CONSTRAINT "email_visitor_id_visitor_id_fk" FOREIGN KEY ("visitor_id") REFERENCES "public"."visitor"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email" ADD CONSTRAINT "email_bid_id_bid_id_fk" FOREIGN KEY ("bid_id") REFERENCES "public"."bid"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "email_bid_id_index" ON "email" USING btree ("bid_id");--> statement-breakpoint
CREATE POLICY "visible_to_owner" ON "email" AS PERMISSIVE FOR ALL TO "tender_app" USING ("email"."visitor_id" = nullif(current_setting('app.visitor_id', true), '')::uuid) WITH CHECK ("email"."visitor_id" = nullif(current_setting('app.visitor_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "visible_to_guard" ON "email" AS PERMISSIVE FOR ALL TO "tender_app" USING ("email"."visitor_id" is null) WITH CHECK ("email"."visitor_id" is null);