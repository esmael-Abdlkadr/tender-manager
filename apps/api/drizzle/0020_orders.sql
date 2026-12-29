ALTER TABLE "shift" ADD COLUMN "order" text;--> statement-breakpoint
ALTER TABLE "shift" ADD COLUMN "answer" text;--> statement-breakpoint
ALTER TABLE "shift" ADD COLUMN "actions" jsonb;--> statement-breakpoint
ALTER TABLE "shift" ADD COLUMN "is_accepted" boolean;