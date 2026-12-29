ALTER TABLE "helper_question" ADD COLUMN "offer" jsonb;--> statement-breakpoint
ALTER TABLE "helper_question" ADD COLUMN "answer" text;--> statement-breakpoint
ALTER TABLE "helper_question" ADD COLUMN "reminded_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "helper_question" ADD COLUMN "gave_up_at" timestamp with time zone;