CREATE TABLE "ending_contract" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"visitor_id" uuid NOT NULL,
	"notice_id" text NOT NULL,
	"words" text NOT NULL,
	"title" text NOT NULL,
	"buyer" text NOT NULL,
	"holder" text NOT NULL,
	"price" jsonb NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"state" text DEFAULT 'offered' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contract_once_for_each_visitor" UNIQUE("visitor_id","notice_id")
);
--> statement-breakpoint
ALTER TABLE "ending_contract" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "ending_contract" ADD CONSTRAINT "ending_contract_visitor_id_visitor_id_fk" FOREIGN KEY ("visitor_id") REFERENCES "public"."visitor"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE POLICY "visible_to_owner" ON "ending_contract" AS PERMISSIVE FOR ALL TO "tender_app" USING ("ending_contract"."visitor_id" = nullif(current_setting('app.visitor_id', true), '')::uuid) WITH CHECK ("ending_contract"."visitor_id" = nullif(current_setting('app.visitor_id', true), '')::uuid);