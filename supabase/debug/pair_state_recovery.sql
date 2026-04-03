-- Pair-scoped recovery helper for stale direct-chat/request test data.
-- Internal use only. Prefer fixing UI/state behavior first.
-- Never delete auth users as a recovery step.

-- 1) Set the two user ids you want to inspect.
-- replace :user_a and :user_b with real UUID values before running.

with pair as (
  select
    cast(:user_a as uuid) as user_a,
    cast(:user_b as uuid) as user_b,
    least(cast(:user_a as text), cast(:user_b as text)) || ':' || greatest(cast(:user_a as text), cast(:user_b as text)) as pair_key
)
select
  'chat_requests' as source,
  cr.id::text as record_id,
  cr.status as state,
  cr.requester_id::text as actor_a,
  cr.target_id::text as actor_b,
  cr.conversation_id::text as conversation_id,
  cr.created_at,
  cr.updated_at
from public.chat_requests cr
join pair p on p.pair_key = cr.pair_key

union all

select
  'conversations' as source,
  c.id::text as record_id,
  c.kind as state,
  c.created_by::text as actor_a,
  null as actor_b,
  c.id::text as conversation_id,
  c.created_at,
  c.updated_at
from public.conversations c
join pair p on p.pair_key = c.direct_key

union all

select
  'conversation_participants' as source,
  cp.conversation_id::text || ':' || cp.user_id::text as record_id,
  coalesce(case when cp.left_at is not null then 'left' end, case when cp.archived_at is not null then 'archived' end, 'active') as state,
  cp.user_id::text as actor_a,
  null as actor_b,
  cp.conversation_id::text as conversation_id,
  cp.joined_at as created_at,
  cp.updated_at
from public.conversation_participants cp
join pair p
  on cp.user_id in (p.user_a, p.user_b)
where cp.conversation_id in (
  select c.id
  from public.conversations c
  where c.direct_key = p.pair_key
)
order by source, created_at desc;

-- Optional pair-scoped cleanup for impossible stale pending requests only.
-- Use only if a pending request remains for a pair that already has a reusable direct relationship.
--
-- with pair as (
--   select
--     cast(:user_a as uuid) as user_a,
--     cast(:user_b as uuid) as user_b,
--     least(cast(:user_a as text), cast(:user_b as text)) || ':' || greatest(cast(:user_a as text), cast(:user_b as text)) as pair_key
-- )
-- update public.chat_requests cr
-- set status = 'cancelled',
--     responded_at = timezone('utc', now())
-- from pair p
-- where cr.pair_key = p.pair_key
--   and cr.status = 'pending';
