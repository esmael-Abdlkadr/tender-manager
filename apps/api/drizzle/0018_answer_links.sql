create function find_question_owner(question_id uuid)
returns table (visitor_id uuid, bid_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select helper_question.visitor_id, helper_question.bid_id
  from public.helper_question
  where helper_question.id = question_id;
$$;
--> statement-breakpoint
revoke execute on function find_question_owner(uuid) from public;
--> statement-breakpoint
grant execute on function find_question_owner(uuid) to tender_app;
