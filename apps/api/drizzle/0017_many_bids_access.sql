grant insert on tender to tender_app;
--> statement-breakpoint
grant update (stopped_at) on bid to tender_app;
--> statement-breakpoint
grant select, insert on bid_fact_version to tender_app;
--> statement-breakpoint
grant select, insert, update on helper_question, objection, shift to tender_app;
--> statement-breakpoint
grant delete on shift to tender_app;
--> statement-breakpoint
grant select, insert on shift_step to tender_app;
--> statement-breakpoint
create function list_night_visitors() returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select visitor.id
  from public.visitor
  where visitor.works_alone
    and not exists (
      select from public.shift
      where shift.visitor_id = visitor.id
        and (shift.started_at at time zone 'Europe/London')::date
          = (now() at time zone 'Europe/London')::date
    );
$$;
--> statement-breakpoint
revoke execute on function list_night_visitors() from public;
--> statement-breakpoint
grant execute on function list_night_visitors() to tender_app;
