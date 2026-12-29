CREATE TABLE "upload" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"visitor_id" uuid NOT NULL,
	"file_name" text NOT NULL,
	"content" "bytea" NOT NULL,
	"byte_size" integer GENERATED ALWAYS AS (octet_length(content)) STORED NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone DEFAULT now() + interval '7 days' NOT NULL
);
--> statement-breakpoint
ALTER TABLE "upload" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "visitor" (
	"id" uuid PRIMARY KEY NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "visitor" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "upload" ADD CONSTRAINT "upload_visitor_id_visitor_id_fk" FOREIGN KEY ("visitor_id") REFERENCES "public"."visitor"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "upload_visitor_id_index" ON "upload" USING btree ("visitor_id");--> statement-breakpoint
CREATE INDEX "upload_expires_at_index" ON "upload" USING btree ("expires_at");--> statement-breakpoint
CREATE POLICY "visible_to_owner" ON "upload" AS PERMISSIVE FOR ALL TO "tender_app" USING ("upload"."visitor_id" = nullif(current_setting('app.visitor_id', true), '')::uuid) WITH CHECK ("upload"."visitor_id" = nullif(current_setting('app.visitor_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "visible_to_owner" ON "visitor" AS PERMISSIVE FOR ALL TO "tender_app" USING ("visitor"."id" = nullif(current_setting('app.visitor_id', true), '')::uuid) WITH CHECK ("visitor"."id" = nullif(current_setting('app.visitor_id', true), '')::uuid);