CREATE TABLE "file_reading" (
	"upload_id" uuid PRIMARY KEY NOT NULL,
	"visitor_id" uuid NOT NULL,
	"notice_id" text NOT NULL,
	"state" text DEFAULT 'reading' NOT NULL,
	"failure" text,
	"read_pages" integer DEFAULT 0 NOT NULL,
	"page_count" integer DEFAULT 0 NOT NULL,
	"rules" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "file_reading" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "file_rule" (
	"visitor_id" uuid NOT NULL,
	"bid_id" uuid NOT NULL,
	"notice_id" text NOT NULL,
	"rule_id" text NOT NULL,
	"version" integer NOT NULL,
	"title" text NOT NULL,
	"value" jsonb NOT NULL,
	"quotes" jsonb NOT NULL,
	"other_way" jsonb,
	"upload_id" uuid NOT NULL,
	"file_name" text NOT NULL,
	"used_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "file_rule_bid_id_rule_id_version_pk" PRIMARY KEY("bid_id","rule_id","version")
);
--> statement-breakpoint
ALTER TABLE "file_rule" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "file_reading" ADD CONSTRAINT "file_reading_upload_id_upload_id_fk" FOREIGN KEY ("upload_id") REFERENCES "public"."upload"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "file_reading" ADD CONSTRAINT "file_reading_visitor_id_visitor_id_fk" FOREIGN KEY ("visitor_id") REFERENCES "public"."visitor"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "file_reading" ADD CONSTRAINT "file_reading_notice_id_notice_id_fk" FOREIGN KEY ("notice_id") REFERENCES "public"."notice"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "file_rule" ADD CONSTRAINT "file_rule_visitor_id_visitor_id_fk" FOREIGN KEY ("visitor_id") REFERENCES "public"."visitor"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "file_rule" ADD CONSTRAINT "file_rule_bid_id_bid_id_fk" FOREIGN KEY ("bid_id") REFERENCES "public"."bid"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "file_rule" ADD CONSTRAINT "file_rule_notice_id_notice_id_fk" FOREIGN KEY ("notice_id") REFERENCES "public"."notice"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "file_reading_visitor_id_index" ON "file_reading" USING btree ("visitor_id");--> statement-breakpoint
CREATE INDEX "file_rule_visitor_id_index" ON "file_rule" USING btree ("visitor_id");--> statement-breakpoint
CREATE POLICY "visible_to_owner" ON "file_reading" AS PERMISSIVE FOR ALL TO "tender_app" USING ("file_reading"."visitor_id" = nullif(current_setting('app.visitor_id', true), '')::uuid) WITH CHECK ("file_reading"."visitor_id" = nullif(current_setting('app.visitor_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "visible_to_owner" ON "file_rule" AS PERMISSIVE FOR ALL TO "tender_app" USING ("file_rule"."visitor_id" = nullif(current_setting('app.visitor_id', true), '')::uuid) WITH CHECK ("file_rule"."visitor_id" = nullif(current_setting('app.visitor_id', true), '')::uuid);