grant usage on schema public to tender_app;
--> statement-breakpoint
grant select, insert, update on visitor to tender_app;
--> statement-breakpoint
grant select, insert, delete on upload to tender_app;
--> statement-breakpoint
create function delete_expired_uploads() returns integer
language sql
security definer
set search_path = ''
as $$
  with expired as (
    delete from public.upload where expires_at <= now() returning 1
  )
  select count(*)::integer from expired;
$$;
--> statement-breakpoint
revoke execute on function delete_expired_uploads() from public;
--> statement-breakpoint
grant execute on function delete_expired_uploads() to tender_app;
