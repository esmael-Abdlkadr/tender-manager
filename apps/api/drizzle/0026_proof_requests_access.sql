grant select, insert, update on proof_request to tender_app;
--> statement-breakpoint
create function find_proof_request_owner(request_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select proof_request.visitor_id
  from public.proof_request
  where proof_request.id = request_id;
$$;
--> statement-breakpoint
revoke execute on function find_proof_request_owner(uuid) from public;
--> statement-breakpoint
grant execute on function find_proof_request_owner(uuid) to tender_app;
