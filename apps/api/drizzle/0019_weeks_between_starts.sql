insert into fact_version (visitor_id, fact_id, version, title, value, is_private)
select distinct
  visitor_id,
  'weeks-between-starts',
  1,
  'Weeks between two project starts',
  '{"kind": "number", "amount": 8}'::jsonb,
  true
from fact_version
on conflict do nothing;
