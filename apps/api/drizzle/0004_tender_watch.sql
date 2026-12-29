CREATE TABLE "file_check" (
	"visitor_id" uuid NOT NULL,
	"bid_id" uuid NOT NULL,
	"notice_id" text NOT NULL,
	"note" text NOT NULL,
	"checked_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "file_check_bid_id_notice_id_pk" PRIMARY KEY("bid_id","notice_id")
);
--> statement-breakpoint
ALTER TABLE "file_check" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "tender" ADD COLUMN "checked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "tender" ADD COLUMN "latest_notice_id" text;--> statement-breakpoint
ALTER TABLE "tender" ADD COLUMN "latest_notice_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "file_check" ADD CONSTRAINT "file_check_visitor_id_visitor_id_fk" FOREIGN KEY ("visitor_id") REFERENCES "public"."visitor"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "file_check" ADD CONSTRAINT "file_check_bid_id_bid_id_fk" FOREIGN KEY ("bid_id") REFERENCES "public"."bid"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "file_check" ADD CONSTRAINT "file_check_notice_id_notice_id_fk" FOREIGN KEY ("notice_id") REFERENCES "public"."notice"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "file_check_visitor_id_index" ON "file_check" USING btree ("visitor_id");--> statement-breakpoint
CREATE POLICY "visible_to_owner" ON "file_check" AS PERMISSIVE FOR ALL TO "tender_app" USING ("file_check"."visitor_id" = nullif(current_setting('app.visitor_id', true), '')::uuid) WITH CHECK ("file_check"."visitor_id" = nullif(current_setting('app.visitor_id', true), '')::uuid);