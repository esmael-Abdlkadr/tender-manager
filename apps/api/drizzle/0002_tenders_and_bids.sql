CREATE TABLE "ai_answer" (
	"key" text PRIMARY KEY NOT NULL,
	"task" text NOT NULL,
	"task_version" integer NOT NULL,
	"model" text NOT NULL,
	"answer" jsonb NOT NULL,
	"answered_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ai_usage" (
	"day" date NOT NULL,
	"spender" text NOT NULL,
	"calls" integer NOT NULL,
	CONSTRAINT "ai_usage_day_spender_pk" PRIMARY KEY("day","spender")
);
--> statement-breakpoint
CREATE TABLE "approval" (
	"visitor_id" uuid NOT NULL,
	"promise_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"sentence" text NOT NULL,
	"checks" jsonb NOT NULL,
	"source_versions" jsonb NOT NULL,
	"approved_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "approval_promise_id_version_pk" PRIMARY KEY("promise_id","version")
);
--> statement-breakpoint
ALTER TABLE "approval" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "bid" (
	"id" uuid PRIMARY KEY NOT NULL,
	"visitor_id" uuid NOT NULL,
	"notice_id" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "bid" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "bid_promise" (
	"id" uuid PRIMARY KEY NOT NULL,
	"visitor_id" uuid NOT NULL,
	"bid_id" uuid NOT NULL,
	"key" text NOT NULL,
	"position" integer NOT NULL,
	"title" text NOT NULL,
	CONSTRAINT "bid_promise_bidId_key_unique" UNIQUE("bid_id","key")
);
--> statement-breakpoint
ALTER TABLE "bid_promise" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "draft" (
	"promise_id" uuid PRIMARY KEY NOT NULL,
	"visitor_id" uuid NOT NULL,
	"meaning" text NOT NULL,
	"sentence" text NOT NULL,
	"checks" jsonb NOT NULL,
	"source_versions" jsonb NOT NULL,
	"unproven" jsonb NOT NULL,
	"model" text NOT NULL,
	"answered_at" timestamp with time zone NOT NULL,
	"is_saved_answer" boolean NOT NULL
);
--> statement-breakpoint
ALTER TABLE "draft" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "fact_version" (
	"visitor_id" uuid NOT NULL,
	"fact_id" text NOT NULL,
	"version" integer NOT NULL,
	"title" text NOT NULL,
	"value" jsonb NOT NULL,
	"is_private" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fact_version_visitor_id_fact_id_version_pk" PRIMARY KEY("visitor_id","fact_id","version")
);
--> statement-breakpoint
ALTER TABLE "fact_version" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "job" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"visitor_id" uuid NOT NULL,
	"promise_id" uuid NOT NULL,
	"state" text DEFAULT 'waiting' NOT NULL,
	"failure" text,
	"tries" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"touched_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "job" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "notice" (
	"id" text PRIMARY KEY NOT NULL,
	"tender_id" text NOT NULL,
	"url" text NOT NULL,
	"published_at" timestamp with time zone NOT NULL,
	"closes_at" timestamp with time zone NOT NULL,
	"sections" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rule_version" (
	"tender_id" text NOT NULL,
	"rule_id" text NOT NULL,
	"version" integer NOT NULL,
	"notice_id" text NOT NULL,
	"title" text NOT NULL,
	"value" jsonb NOT NULL,
	"quotes" jsonb NOT NULL,
	"other_way" jsonb,
	CONSTRAINT "rule_version_tender_id_rule_id_version_pk" PRIMARY KEY("tender_id","rule_id","version")
);
--> statement-breakpoint
CREATE TABLE "tender" (
	"id" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"buyer" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "approval" ADD CONSTRAINT "approval_visitor_id_visitor_id_fk" FOREIGN KEY ("visitor_id") REFERENCES "public"."visitor"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "approval" ADD CONSTRAINT "approval_promise_id_bid_promise_id_fk" FOREIGN KEY ("promise_id") REFERENCES "public"."bid_promise"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bid" ADD CONSTRAINT "bid_visitor_id_visitor_id_fk" FOREIGN KEY ("visitor_id") REFERENCES "public"."visitor"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bid" ADD CONSTRAINT "bid_notice_id_notice_id_fk" FOREIGN KEY ("notice_id") REFERENCES "public"."notice"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bid_promise" ADD CONSTRAINT "bid_promise_visitor_id_visitor_id_fk" FOREIGN KEY ("visitor_id") REFERENCES "public"."visitor"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bid_promise" ADD CONSTRAINT "bid_promise_bid_id_bid_id_fk" FOREIGN KEY ("bid_id") REFERENCES "public"."bid"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "draft" ADD CONSTRAINT "draft_promise_id_bid_promise_id_fk" FOREIGN KEY ("promise_id") REFERENCES "public"."bid_promise"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "draft" ADD CONSTRAINT "draft_visitor_id_visitor_id_fk" FOREIGN KEY ("visitor_id") REFERENCES "public"."visitor"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fact_version" ADD CONSTRAINT "fact_version_visitor_id_visitor_id_fk" FOREIGN KEY ("visitor_id") REFERENCES "public"."visitor"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job" ADD CONSTRAINT "job_visitor_id_visitor_id_fk" FOREIGN KEY ("visitor_id") REFERENCES "public"."visitor"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job" ADD CONSTRAINT "job_promise_id_bid_promise_id_fk" FOREIGN KEY ("promise_id") REFERENCES "public"."bid_promise"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notice" ADD CONSTRAINT "notice_tender_id_tender_id_fk" FOREIGN KEY ("tender_id") REFERENCES "public"."tender"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rule_version" ADD CONSTRAINT "rule_version_tender_id_tender_id_fk" FOREIGN KEY ("tender_id") REFERENCES "public"."tender"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rule_version" ADD CONSTRAINT "rule_version_notice_id_notice_id_fk" FOREIGN KEY ("notice_id") REFERENCES "public"."notice"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "approval_visitor_id_index" ON "approval" USING btree ("visitor_id");--> statement-breakpoint
CREATE INDEX "bid_visitor_id_index" ON "bid" USING btree ("visitor_id");--> statement-breakpoint
CREATE INDEX "job_visitor_id_index" ON "job" USING btree ("visitor_id");--> statement-breakpoint
CREATE UNIQUE INDEX "one_open_job" ON "job" USING btree ("promise_id") WHERE "job"."state" not in ('done', 'failed');--> statement-breakpoint
CREATE INDEX "notice_tender_id_published_at_index" ON "notice" USING btree ("tender_id","published_at");--> statement-breakpoint
CREATE POLICY "visible_to_owner" ON "approval" AS PERMISSIVE FOR ALL TO "tender_app" USING ("approval"."visitor_id" = nullif(current_setting('app.visitor_id', true), '')::uuid) WITH CHECK ("approval"."visitor_id" = nullif(current_setting('app.visitor_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "visible_to_owner" ON "bid" AS PERMISSIVE FOR ALL TO "tender_app" USING ("bid"."visitor_id" = nullif(current_setting('app.visitor_id', true), '')::uuid) WITH CHECK ("bid"."visitor_id" = nullif(current_setting('app.visitor_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "visible_to_owner" ON "bid_promise" AS PERMISSIVE FOR ALL TO "tender_app" USING ("bid_promise"."visitor_id" = nullif(current_setting('app.visitor_id', true), '')::uuid) WITH CHECK ("bid_promise"."visitor_id" = nullif(current_setting('app.visitor_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "visible_to_owner" ON "draft" AS PERMISSIVE FOR ALL TO "tender_app" USING ("draft"."visitor_id" = nullif(current_setting('app.visitor_id', true), '')::uuid) WITH CHECK ("draft"."visitor_id" = nullif(current_setting('app.visitor_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "visible_to_owner" ON "fact_version" AS PERMISSIVE FOR ALL TO "tender_app" USING ("fact_version"."visitor_id" = nullif(current_setting('app.visitor_id', true), '')::uuid) WITH CHECK ("fact_version"."visitor_id" = nullif(current_setting('app.visitor_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "visible_to_owner" ON "job" AS PERMISSIVE FOR ALL TO "tender_app" USING ("job"."visitor_id" = nullif(current_setting('app.visitor_id', true), '')::uuid) WITH CHECK ("job"."visitor_id" = nullif(current_setting('app.visitor_id', true), '')::uuid);