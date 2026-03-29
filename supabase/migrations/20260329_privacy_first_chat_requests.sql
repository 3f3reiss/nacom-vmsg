-- Privacy-first refinement:
-- - removes broad profile discovery
-- - adds chat request approval flow for brand-new direct conversations
-- - preserves existing conversations and current auth foundation

create table if not exists public.chat_requests (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references auth.users (id) on delete cascade,
  target_id uuid not null references auth.users (id) on delete cascade,
  pair_key text generated always as (
    least(requester_id::text, target_id::text) || ':' || greatest(requester_id::text, target_id::text)
  ) stored,
  status text not null default 'pending',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  responded_at timestamptz,
  conversation_id uuid references public.conversations (id) on delete set null,
  constraint chat_requests_requester_target_check check (requester_id <> target_id),
  constraint chat_requests_status_check check (status in ('pending', 'accepted', 'rejected', 'cancelled'))
);

create index if not exists chat_requests_requester_idx
  on public.chat_requests (requester_id, status, created_at desc);

create index if not exists chat_requests_target_idx
  on public.chat_requests (target_id, status, created_at desc);

create unique index if not exists chat_requests_pending_pair_idx
  on public.chat_requests (pair_key)
  where status = 'pending';

create unique index if not exists chat_requests_accepted_pair_idx
  on public.chat_requests (pair_key)
  where status = 'accepted';

drop trigger if exists set_chat_requests_updated_at on public.chat_requests;
create trigger set_chat_requests_updated_at
before update on public.chat_requests
for each row
execute function public.set_updated_at();

alter table public.chat_requests enable row level security;

drop policy if exists "chat_requests_select_involved" on public.chat_requests;
create policy "chat_requests_select_involved"
on public.chat_requests
for select
to authenticated
using (
  requester_id = auth.uid()
  or target_id = auth.uid()
);

drop policy if exists "chat_requests_insert_requester" on public.chat_requests;
create policy "chat_requests_insert_requester"
on public.chat_requests
for insert
to authenticated
with check (
  requester_id = auth.uid()
  and target_id <> auth.uid()
  and status = 'pending'
);

drop policy if exists "chat_requests_update_involved" on public.chat_requests;
create policy "chat_requests_update_involved"
on public.chat_requests
for update
to authenticated
using (
  requester_id = auth.uid()
  or target_id = auth.uid()
)
with check (
  requester_id = auth.uid()
  or target_id = auth.uid()
);

drop policy if exists "profiles_select_authenticated" on public.profiles;
drop policy if exists "profiles_select_self_or_related" on public.profiles;
create policy "profiles_select_self_or_related"
on public.profiles
for select
to authenticated
using (
  auth.uid() = id
  or exists (
    select 1
    from public.conversation_participants my_cp
    join public.conversation_participants other_cp
      on other_cp.conversation_id = my_cp.conversation_id
    where my_cp.user_id = auth.uid()
      and my_cp.left_at is null
      and other_cp.user_id = profiles.id
      and other_cp.left_at is null
  )
  or exists (
    select 1
    from public.chat_requests cr
    where cr.status in ('pending', 'accepted')
      and (
        (cr.requester_id = auth.uid() and cr.target_id = profiles.id)
        or (cr.target_id = auth.uid() and cr.requester_id = profiles.id)
      )
  )
);

create or replace function public.search_private_profile(identifier text)
returns table (
  id uuid,
  username text,
  display_name text,
  bio text,
  avatar_path text,
  language text,
  theme text,
  last_seen_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  normalized text;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  normalized := lower(trim(coalesce(identifier, '')));

  if normalized = '' then
    return;
  end if;

  return query
  select
    p.id,
    p.username,
    p.display_name,
    p.bio,
    p.avatar_path,
    p.language,
    p.theme,
    p.last_seen_at
  from public.profiles p
  where p.id <> auth.uid()
    and (
      p.id::text = normalized
      or lower(p.username) = replace(normalized, '@', '')
    )
  limit 1;
end;
$$;

grant execute on function public.search_private_profile(text) to authenticated;

create or replace function public.create_chat_request(target_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  current_user_id uuid;
  request_id uuid;
  sorted_key text;
  existing_request_id uuid;
  existing_conversation_id uuid;
begin
  current_user_id := auth.uid();

  if current_user_id is null then
    raise exception 'Not authenticated';
  end if;

  if target_user_id is null or target_user_id = current_user_id then
    raise exception 'A chat request requires another user';
  end if;

  sorted_key := least(current_user_id::text, target_user_id::text) || ':' || greatest(current_user_id::text, target_user_id::text);

  select c.id
  into existing_conversation_id
  from public.conversations c
  where c.kind = 'direct'
    and c.direct_key = sorted_key
  limit 1;

  if existing_conversation_id is not null then
    raise exception 'A direct conversation already exists';
  end if;

  select cr.id
  into existing_request_id
  from public.chat_requests cr
  where cr.pair_key = sorted_key
    and cr.status = 'pending'
  limit 1;

  if existing_request_id is not null then
    return existing_request_id;
  end if;

  insert into public.chat_requests (requester_id, target_id, status)
  values (current_user_id, target_user_id, 'pending')
  returning id into request_id;

  return request_id;
end;
$$;

grant execute on function public.create_chat_request(uuid) to authenticated;

create or replace function public.respond_to_chat_request(request_id uuid, decision text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  current_user_id uuid;
  request_row public.chat_requests%rowtype;
  convo_id uuid;
begin
  current_user_id := auth.uid();

  if current_user_id is null then
    raise exception 'Not authenticated';
  end if;

  if decision not in ('accepted', 'rejected') then
    raise exception 'Invalid decision';
  end if;

  select *
  into request_row
  from public.chat_requests
  where id = request_id
  for update;

  if not found then
    raise exception 'Chat request not found';
  end if;

  if request_row.target_id <> current_user_id then
    raise exception 'Only the target user can respond';
  end if;

  if request_row.status <> 'pending' then
    return request_row.conversation_id;
  end if;

  if decision = 'accepted' then
    update public.chat_requests
    set status = 'accepted',
        responded_at = timezone('utc', now())
    where id = request_row.id;

    convo_id := public.create_direct_conversation(request_row.requester_id);

    update public.chat_requests
    set conversation_id = convo_id
    where id = request_row.id;

    return convo_id;
  end if;

  update public.chat_requests
  set status = 'rejected',
      responded_at = timezone('utc', now())
  where id = request_row.id;

  return null;
end;
$$;

grant execute on function public.respond_to_chat_request(uuid, text) to authenticated;

create or replace function public.cancel_chat_request(request_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  current_user_id uuid;
begin
  current_user_id := auth.uid();

  if current_user_id is null then
    raise exception 'Not authenticated';
  end if;

  update public.chat_requests
  set status = 'cancelled',
      responded_at = timezone('utc', now())
  where id = request_id
    and requester_id = current_user_id
    and status = 'pending';
end;
$$;

grant execute on function public.cancel_chat_request(uuid) to authenticated;

create or replace function public.create_direct_conversation(other_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  current_user_id uuid;
  sorted_key text;
  found_conversation_id uuid;
begin
  current_user_id := auth.uid();

  if current_user_id is null then
    raise exception 'Not authenticated';
  end if;

  if other_user_id is null or other_user_id = current_user_id then
    raise exception 'A direct conversation requires another user';
  end if;

  sorted_key := (
    select string_agg(value, ':' order by value)
    from unnest(array[current_user_id::text, other_user_id::text]) as value
  );

  select c.id
  into found_conversation_id
  from public.conversations c
  where c.kind = 'direct'
    and c.direct_key = sorted_key
  limit 1;

  if found_conversation_id is not null then
    return found_conversation_id;
  end if;

  if not exists (
    select 1
    from public.chat_requests cr
    where cr.pair_key = sorted_key
      and cr.status = 'accepted'
  ) then
    raise exception 'Direct conversation requires an accepted chat request';
  end if;

  insert into public.conversations (
    kind,
    created_by,
    direct_key,
    last_message_at
  )
  values (
    'direct',
    current_user_id,
    sorted_key,
    timezone('utc', now())
  )
  returning id into found_conversation_id;

  insert into public.conversation_participants (conversation_id, user_id, role)
  values
    (found_conversation_id, current_user_id, 'owner'),
    (found_conversation_id, other_user_id, 'member')
  on conflict do nothing;

  return found_conversation_id;
end;
$$;

grant execute on function public.create_direct_conversation(uuid) to authenticated;

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'chat_requests'
  ) then
    alter publication supabase_realtime add table public.chat_requests;
  end if;
end;
$$;
