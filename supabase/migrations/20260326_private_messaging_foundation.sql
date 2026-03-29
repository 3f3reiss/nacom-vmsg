-- Private messaging foundation for Nacom-VMSG
-- This migration is intentionally additive:
-- - leaves the legacy public.messages table untouched
-- - preserves the current auth flow
-- - prepares a conversation-based architecture for a future UI migration

create extension if not exists pgcrypto;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null,
  display_name text,
  bio text,
  avatar_path text,
  theme text not null default 'dark',
  language text not null default 'tr',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  last_seen_at timestamptz,
  constraint profiles_username_length check (char_length(username) between 3 and 24),
  constraint profiles_username_format check (username ~ '^[a-zA-Z0-9_]+$'),
  constraint profiles_bio_length check (bio is null or char_length(bio) <= 280),
  constraint profiles_theme_check check (theme in ('dark', 'light', 'system')),
  constraint profiles_language_check check (language in ('tr', 'en'))
);

alter table public.profiles
  add column if not exists username text,
  add column if not exists display_name text,
  add column if not exists bio text,
  add column if not exists avatar_path text,
  add column if not exists theme text default 'dark',
  add column if not exists language text default 'tr',
  add column if not exists created_at timestamptz default timezone('utc', now()),
  add column if not exists updated_at timestamptz default timezone('utc', now()),
  add column if not exists last_seen_at timestamptz;

create unique index if not exists profiles_username_lower_idx
  on public.profiles (lower(username));

create index if not exists profiles_language_idx
  on public.profiles (language);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  generated_username text;
  generated_display_name text;
begin
  generated_username := 'user_' || substring(replace(new.id::text, '-', '') from 1 for 8);
  generated_display_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    generated_username
  );

  insert into public.profiles (
    id,
    username,
    display_name,
    language
  )
  values (
    new.id,
    generated_username,
    generated_display_name,
    'tr'
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;

create trigger on_auth_user_created
after insert on auth.users
for each row
execute function public.handle_new_user();

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'direct',
  created_by uuid references auth.users (id) on delete set null,
  direct_key text,
  title text,
  description text,
  avatar_path text,
  last_message_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  archived_at timestamptz,
  constraint conversations_kind_check check (kind in ('direct', 'group', 'system')),
  constraint conversations_direct_key_required check (
    (kind = 'direct' and direct_key is not null and title is null)
    or (kind <> 'direct')
  )
);

alter table public.conversations
  add column if not exists kind text default 'direct',
  add column if not exists created_by uuid references auth.users (id) on delete set null,
  add column if not exists direct_key text,
  add column if not exists title text,
  add column if not exists description text,
  add column if not exists avatar_path text,
  add column if not exists last_message_at timestamptz,
  add column if not exists created_at timestamptz default timezone('utc', now()),
  add column if not exists updated_at timestamptz default timezone('utc', now()),
  add column if not exists archived_at timestamptz;

create unique index if not exists conversations_direct_key_idx
  on public.conversations (direct_key)
  where direct_key is not null;

create index if not exists conversations_last_message_at_idx
  on public.conversations (last_message_at desc nulls last, created_at desc);

create table if not exists public.conversation_participants (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'member',
  joined_at timestamptz not null default timezone('utc', now()),
  last_read_at timestamptz,
  muted_until timestamptz,
  archived_at timestamptz,
  left_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  primary key (conversation_id, user_id),
  constraint conversation_participants_role_check check (role in ('owner', 'admin', 'member'))
);

alter table public.conversation_participants
  add column if not exists role text default 'member',
  add column if not exists joined_at timestamptz default timezone('utc', now()),
  add column if not exists last_read_at timestamptz,
  add column if not exists muted_until timestamptz,
  add column if not exists archived_at timestamptz,
  add column if not exists left_at timestamptz,
  add column if not exists created_at timestamptz default timezone('utc', now()),
  add column if not exists updated_at timestamptz default timezone('utc', now());

create index if not exists conversation_participants_user_idx
  on public.conversation_participants (user_id, updated_at desc);

create table if not exists public.conversation_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id uuid references auth.users (id) on delete set null,
  message_type text not null default 'text',
  content text not null,
  metadata jsonb not null default '{}'::jsonb,
  reply_to_message_id uuid references public.conversation_messages (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  edited_at timestamptz,
  deleted_at timestamptz,
  constraint conversation_messages_type_check check (message_type in ('text', 'system')),
  constraint conversation_messages_content_length check (char_length(content) between 1 and 4000)
);

alter table public.conversation_messages
  add column if not exists sender_id uuid references auth.users (id) on delete set null,
  add column if not exists message_type text default 'text',
  add column if not exists content text,
  add column if not exists metadata jsonb default '{}'::jsonb,
  add column if not exists reply_to_message_id uuid references public.conversation_messages (id) on delete set null,
  add column if not exists created_at timestamptz default timezone('utc', now()),
  add column if not exists updated_at timestamptz default timezone('utc', now()),
  add column if not exists edited_at timestamptz,
  add column if not exists deleted_at timestamptz;

create index if not exists conversation_messages_conversation_created_idx
  on public.conversation_messages (conversation_id, created_at asc);

create index if not exists conversation_messages_sender_idx
  on public.conversation_messages (sender_id, created_at desc);

create or replace function public.touch_conversation_last_message_at()
returns trigger
language plpgsql
as $$
begin
  update public.conversations
  set
    last_message_at = new.created_at,
    updated_at = timezone('utc', now())
  where id = new.conversation_id;

  return new;
end;
$$;

drop trigger if exists set_profiles_updated_at on public.profiles;
create trigger set_profiles_updated_at
before update on public.profiles
for each row
execute function public.set_updated_at();

drop trigger if exists set_conversations_updated_at on public.conversations;
create trigger set_conversations_updated_at
before update on public.conversations
for each row
execute function public.set_updated_at();

drop trigger if exists set_conversation_participants_updated_at on public.conversation_participants;
create trigger set_conversation_participants_updated_at
before update on public.conversation_participants
for each row
execute function public.set_updated_at();

drop trigger if exists set_conversation_messages_updated_at on public.conversation_messages;
create trigger set_conversation_messages_updated_at
before update on public.conversation_messages
for each row
execute function public.set_updated_at();

drop trigger if exists touch_conversation_last_message_at on public.conversation_messages;
create trigger touch_conversation_last_message_at
after insert on public.conversation_messages
for each row
execute function public.touch_conversation_last_message_at();

alter table public.profiles enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_participants enable row level security;
alter table public.conversation_messages enable row level security;

drop policy if exists "profiles_select_authenticated" on public.profiles;
create policy "profiles_select_authenticated"
on public.profiles
for select
to authenticated
using (true);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
on public.profiles
for insert
to authenticated
with check (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
on public.profiles
for update
to authenticated
using (auth.uid() = id)
with check (auth.uid() = id);

drop policy if exists "conversations_select_participant" on public.conversations;
create policy "conversations_select_participant"
on public.conversations
for select
to authenticated
using (
  exists (
    select 1
    from public.conversation_participants cp
    where cp.conversation_id = conversations.id
      and cp.user_id = auth.uid()
      and cp.left_at is null
  )
);

drop policy if exists "conversations_insert_authenticated" on public.conversations;
create policy "conversations_insert_authenticated"
on public.conversations
for insert
to authenticated
with check (created_by = auth.uid());

drop policy if exists "conversations_update_creator_or_admin" on public.conversations;
create policy "conversations_update_creator_or_admin"
on public.conversations
for update
to authenticated
using (
  created_by = auth.uid()
  or exists (
    select 1
    from public.conversation_participants cp
    where cp.conversation_id = conversations.id
      and cp.user_id = auth.uid()
      and cp.role in ('owner', 'admin')
      and cp.left_at is null
  )
)
with check (
  created_by = auth.uid()
  or exists (
    select 1
    from public.conversation_participants cp
    where cp.conversation_id = conversations.id
      and cp.user_id = auth.uid()
      and cp.role in ('owner', 'admin')
      and cp.left_at is null
  )
);

drop policy if exists "conversation_participants_select_participant" on public.conversation_participants;
create policy "conversation_participants_select_participant"
on public.conversation_participants
for select
to authenticated
using (
  exists (
    select 1
    from public.conversation_participants cp
    where cp.conversation_id = conversation_participants.conversation_id
      and cp.user_id = auth.uid()
      and cp.left_at is null
  )
);

drop policy if exists "conversation_participants_insert_creator_or_self" on public.conversation_participants;
create policy "conversation_participants_insert_creator_or_self"
on public.conversation_participants
for insert
to authenticated
with check (
  user_id = auth.uid()
  or exists (
    select 1
    from public.conversations c
    where c.id = conversation_participants.conversation_id
      and c.created_by = auth.uid()
  )
);

drop policy if exists "conversation_participants_update_self_or_admin" on public.conversation_participants;
create policy "conversation_participants_update_self_or_admin"
on public.conversation_participants
for update
to authenticated
using (
  user_id = auth.uid()
  or exists (
    select 1
    from public.conversation_participants cp
    where cp.conversation_id = conversation_participants.conversation_id
      and cp.user_id = auth.uid()
      and cp.role in ('owner', 'admin')
      and cp.left_at is null
  )
)
with check (
  user_id = auth.uid()
  or exists (
    select 1
    from public.conversation_participants cp
    where cp.conversation_id = conversation_participants.conversation_id
      and cp.user_id = auth.uid()
      and cp.role in ('owner', 'admin')
      and cp.left_at is null
  )
);

drop policy if exists "conversation_messages_select_participant" on public.conversation_messages;
create policy "conversation_messages_select_participant"
on public.conversation_messages
for select
to authenticated
using (
  exists (
    select 1
    from public.conversation_participants cp
    where cp.conversation_id = conversation_messages.conversation_id
      and cp.user_id = auth.uid()
      and cp.left_at is null
  )
);

drop policy if exists "conversation_messages_insert_sender_participant" on public.conversation_messages;
create policy "conversation_messages_insert_sender_participant"
on public.conversation_messages
for insert
to authenticated
with check (
  sender_id = auth.uid()
  and exists (
    select 1
    from public.conversation_participants cp
    where cp.conversation_id = conversation_messages.conversation_id
      and cp.user_id = auth.uid()
      and cp.left_at is null
  )
);

drop policy if exists "conversation_messages_update_sender" on public.conversation_messages;
create policy "conversation_messages_update_sender"
on public.conversation_messages
for update
to authenticated
using (sender_id = auth.uid())
with check (sender_id = auth.uid());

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

insert into public.profiles (id, username, display_name, language)
select
  u.id,
  'user_' || substring(replace(u.id::text, '-', '') from 1 for 8),
  coalesce(
    nullif(trim(u.raw_user_meta_data ->> 'name'), ''),
    nullif(split_part(coalesce(u.email, ''), '@', 1), ''),
    'user_' || substring(replace(u.id::text, '-', '') from 1 for 8)
  ),
  'tr'
from auth.users u
on conflict (id) do nothing;

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'conversations'
  ) then
    alter publication supabase_realtime add table public.conversations;
  end if;
end;
$$;

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'conversation_participants'
  ) then
    alter publication supabase_realtime add table public.conversation_participants;
  end if;
end;
$$;

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'conversation_messages'
  ) then
    alter publication supabase_realtime add table public.conversation_messages;
  end if;
end;
$$;

drop policy if exists "avatars_select_authenticated" on storage.objects;
create policy "avatars_select_authenticated"
on storage.objects
for select
to authenticated
using (bucket_id = 'avatars');

drop policy if exists "avatars_insert_own_folder" on storage.objects;
create policy "avatars_insert_own_folder"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'avatars'
  and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists "avatars_update_own_folder" on storage.objects;
create policy "avatars_update_own_folder"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'avatars'
  and (storage.foldername(name))[1] = auth.uid()::text
)
with check (
  bucket_id = 'avatars'
  and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists "avatars_delete_own_folder" on storage.objects;
create policy "avatars_delete_own_folder"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'avatars'
  and (storage.foldername(name))[1] = auth.uid()::text
);
