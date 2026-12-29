CREATE TABLE "found_tender" (
	"id" text PRIMARY KEY NOT NULL,
	"notice_id" text NOT NULL,
	"title" text NOT NULL,
	"buyer" text NOT NULL,
	"description" text NOT NULL,
	"published_at" timestamp with time zone NOT NULL,
	"closes_at" timestamp with time zone NOT NULL,
	"starts_at" timestamp with time zone,
	"value" jsonb,
	"has_vat" boolean NOT NULL,
	"sections" jsonb NOT NULL,
	"rules" jsonb,
	"read_tries" integer DEFAULT 0 NOT NULL,
	"is_cancelled" boolean DEFAULT false NOT NULL,
	"announced_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "goal" (
	"visitor_id" uuid PRIMARY KEY NOT NULL,
	"words" text NOT NULL,
	"maximum_pounds" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "goal" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "scout_run" (
	"read_until" timestamp with time zone PRIMARY KEY NOT NULL,
	"read_notices" integer NOT NULL,
	"finished_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "goal" ADD CONSTRAINT "goal_visitor_id_visitor_id_fk" FOREIGN KEY ("visitor_id") REFERENCES "public"."visitor"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "found_tender_closes_at_index" ON "found_tender" USING btree ("closes_at");--> statement-breakpoint
CREATE POLICY "visible_to_owner" ON "goal" AS PERMISSIVE FOR ALL TO "tender_app" USING ("goal"."visitor_id" = nullif(current_setting('app.visitor_id', true), '')::uuid) WITH CHECK ("goal"."visitor_id" = nullif(current_setting('app.visitor_id', true), '')::uuid);