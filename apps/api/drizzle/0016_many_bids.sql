CREATE TABLE "bid_fact_version" (
	"visitor_id" uuid NOT NULL,
	"bid_id" uuid NOT NULL,
	"fact_id" text NOT NULL,
	"version" integer NOT NULL,
	"title" text NOT NULL,
	"value" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bid_fact_version_bid_id_fact_id_version_pk" PRIMARY KEY("bid_id","fact_id","version")
);
--> statement-breakpoint
ALTER TABLE "bid_fact_version" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "helper_question" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"visitor_id" uuid NOT NULL,
	"bid_id" uuid NOT NULL,
	"helper" text NOT NULL,
	"source_id" text NOT NULL,
	"title" text NOT NULL,
	"value" jsonb NOT NULL,
	"is_agreed" boolean,
	"asked_at" timestamp with time zone DEFAULT now() NOT NULL,
	"answered_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "helper_question" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "objection" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"visitor_id" uuid NOT NULL,
	"bid_id" uuid NOT NULL,
	"promise_id" uuid NOT NULL,
	"reason" text NOT NULL,
	"quote" text NOT NULL,
	"is_fixed" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "objection" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "shift" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"visitor_id" uuid NOT NULL,
	"state" text DEFAULT 'working' NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"touched_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "shift" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "shift_step" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "shift_step_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"visitor_id" uuid NOT NULL,
	"shift_id" uuid NOT NULL,
	"bid_id" uuid,
	"agent" text NOT NULL,
	"words" text NOT NULL,
	"detail" text,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "shift_step" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "bid" ADD COLUMN "stopped_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "file_rule" ADD COLUMN "is_answer" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "goal" ADD COLUMN "about" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "visitor" ADD COLUMN "works_alone" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "bid_fact_version" ADD CONSTRAINT "bid_fact_version_visitor_id_visitor_id_fk" FOREIGN KEY ("visitor_id") REFERENCES "public"."visitor"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bid_fact_version" ADD CONSTRAINT "bid_fact_version_bid_id_bid_id_fk" FOREIGN KEY ("bid_id") REFERENCES "public"."bid"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "helper_question" ADD CONSTRAINT "helper_question_visitor_id_visitor_id_fk" FOREIGN KEY ("visitor_id") REFERENCES "public"."visitor"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "helper_question" ADD CONSTRAINT "helper_question_bid_id_bid_id_fk" FOREIGN KEY ("bid_id") REFERENCES "public"."bid"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "objection" ADD CONSTRAINT "objection_visitor_id_visitor_id_fk" FOREIGN KEY ("visitor_id") REFERENCES "public"."visitor"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "objection" ADD CONSTRAINT "objection_bid_id_bid_id_fk" FOREIGN KEY ("bid_id") REFERENCES "public"."bid"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "objection" ADD CONSTRAINT "objection_promise_id_bid_promise_id_fk" FOREIGN KEY ("promise_id") REFERENCES "public"."bid_promise"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shift" ADD CONSTRAINT "shift_visitor_id_visitor_id_fk" FOREIGN KEY ("visitor_id") REFERENCES "public"."visitor"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shift_step" ADD CONSTRAINT "shift_step_visitor_id_visitor_id_fk" FOREIGN KEY ("visitor_id") REFERENCES "public"."visitor"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shift_step" ADD CONSTRAINT "shift_step_shift_id_shift_id_fk" FOREIGN KEY ("shift_id") REFERENCES "public"."shift"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shift_step" ADD CONSTRAINT "shift_step_bid_id_bid_id_fk" FOREIGN KEY ("bid_id") REFERENCES "public"."bid"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "bid_fact_version_visitor_id_index" ON "bid_fact_version" USING btree ("visitor_id");--> statement-breakpoint
CREATE INDEX "helper_question_visitor_id_index" ON "helper_question" USING btree ("visitor_id");--> statement-breakpoint
CREATE INDEX "helper_question_bid_id_index" ON "helper_question" USING btree ("bid_id");--> statement-breakpoint
CREATE INDEX "objection_visitor_id_index" ON "objection" USING btree ("visitor_id");--> statement-breakpoint
CREATE INDEX "objection_promise_id_index" ON "objection" USING btree ("promise_id");--> statement-breakpoint
CREATE INDEX "shift_visitor_id_index" ON "shift" USING btree ("visitor_id");--> statement-breakpoint
CREATE UNIQUE INDEX "one_open_shift" ON "shift" USING btree ("visitor_id") WHERE "shift"."state" = 'working';--> statement-breakpoint
CREATE INDEX "shift_step_visitor_id_index" ON "shift_step" USING btree ("visitor_id");--> statement-breakpoint
CREATE INDEX "shift_step_shift_id_index" ON "shift_step" USING btree ("shift_id");--> statement-breakpoint
CREATE POLICY "visible_to_owner" ON "bid_fact_version" AS PERMISSIVE FOR ALL TO "tender_app" USING ("bid_fact_version"."visitor_id" = nullif(current_setting('app.visitor_id', true), '')::uuid) WITH CHECK ("bid_fact_version"."visitor_id" = nullif(current_setting('app.visitor_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "visible_to_owner" ON "helper_question" AS PERMISSIVE FOR ALL TO "tender_app" USING ("helper_question"."visitor_id" = nullif(current_setting('app.visitor_id', true), '')::uuid) WITH CHECK ("helper_question"."visitor_id" = nullif(current_setting('app.visitor_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "visible_to_owner" ON "objection" AS PERMISSIVE FOR ALL TO "tender_app" USING ("objection"."visitor_id" = nullif(current_setting('app.visitor_id', true), '')::uuid) WITH CHECK ("objection"."visitor_id" = nullif(current_setting('app.visitor_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "visible_to_owner" ON "shift" AS PERMISSIVE FOR ALL TO "tender_app" USING ("shift"."visitor_id" = nullif(current_setting('app.visitor_id', true), '')::uuid) WITH CHECK ("shift"."visitor_id" = nullif(current_setting('app.visitor_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "visible_to_owner" ON "shift_step" AS PERMISSIVE FOR ALL TO "tender_app" USING ("shift_step"."visitor_id" = nullif(current_setting('app.visitor_id', true), '')::uuid) WITH CHECK ("shift_step"."visitor_id" = nullif(current_setting('app.visitor_id', true), '')::uuid);