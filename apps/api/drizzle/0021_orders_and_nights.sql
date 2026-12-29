create or replace function list_night_visitors() returns setof uuid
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
        and shift."order" is null
        and (shift.started_at at time zone 'Europe/London')::date
          = (now() at time zone 'Europe/London')::date
    );
$$;
