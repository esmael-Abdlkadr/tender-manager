grant select on tender, notice, rule_version to tender_app;
--> statement-breakpoint
grant select, insert on ai_answer to tender_app;
--> statement-breakpoint
grant select, insert, update on ai_usage, job to tender_app;
--> statement-breakpoint
grant select, insert, delete on bid to tender_app;
--> statement-breakpoint
grant select, insert, delete on fact_version, draft to tender_app;
--> statement-breakpoint
grant select, insert on bid_promise, approval to tender_app;
