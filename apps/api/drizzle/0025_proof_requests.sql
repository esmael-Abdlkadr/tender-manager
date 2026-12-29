CREATE TABLE "proof_request" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"visitor_id" uuid NOT NULL,
	"asked_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reminded_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "proof_request" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "proof_request" ADD CONSTRAINT "proof_request_visitor_id_visitor_id_fk" FOREIGN KEY ("visitor_id") REFERENCES "public"."visitor"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "proof_request_visitor_id_index" ON "proof_request" USING btree ("visitor_id");--> statement-breakpoint
CREATE POLICY "visible_to_owner" ON "proof_request" AS PERMISSIVE FOR ALL TO "tender_app" USING ("proof_request"."visitor_id" = nullif(current_setting('app.visitor_id', true), '')::uuid) WITH CHECK ("proof_request"."visitor_id" = nullif(current_setting('app.visitor_id', true), '')::uuid);