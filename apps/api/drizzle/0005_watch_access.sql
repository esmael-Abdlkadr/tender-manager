grant update (checked_at, latest_notice_id, latest_notice_at) on tender to tender_app;
--> statement-breakpoint
grant insert on notice, rule_version to tender_app;
--> statement-breakpoint
grant update (notice_id) on bid to tender_app;
--> statement-breakpoint
grant select, insert on file_check to tender_app;
