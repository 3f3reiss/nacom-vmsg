-- Locked chats + manual favorites foundation
-- Additive only:
-- - keeps the current conversation-based architecture
-- - adds per-user conversation preferences for favorites and locked chats
-- - adds a shared app-level password surface for locked chats
-- - adds per-user cleared_at support for chat history visibility

create extension if not exists pgcrypto;

alter table public.conversation_participants
  add column if not exists cleared_at timestamptz;

create table if not exists public.conversation_preferences (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  is_favorite boolean not null default false,
  is_locked boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  primary key (conversation_id, user_id)
);

create index if not exists conversation_preferences_user_idx
  on public.conversation_preferences (user_id, updated_at desc);

create index if not exists conversation_preferences_favorite_idx
  on public.conversation_preferences (user_id, is_favorite, updated_at desc);

create index if not exists conversation_preferences_locked_idx
  on public.conversation_preferences (user_id, is_locked, updated_at desc);

create table if not exists public.locked_chat_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  password_hash text not null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists set_conversation_preferences_updated_at on public.conversation_preferences;
create trigger set_conversation_preferences_updated_at
before update on public.conversation_preferences
for each row
execute function public.set_updated_at();

drop trigger if exists set_locked_chat_settings_updated_at on public.locked_chat_settings;
create trigger set_locked_chat_settings_updated_at
before update on public.locked_chat_settings
for each row
execute function public.set_updated_at();

alter table public.conversation_preferences enable row level security;
alter table public.locked_chat_settings enable row level security;

drop policy if exists "conversation_preferences_select_self_participant" on public.conversation_preferences;
create policy "conversation_preferences_select_self_participant"
on public.conversation_preferences
for select
to authenticated
using (
  user_id = auth.uid()
  and exists (
    select 1
    from public.conversation_participants cp
    where cp.conversation_id = conversation_preferences.conversation_id
      and cp.user_id = auth.uid()
      and cp.left_at is null
  )
);

drop policy if exists "conversation_preferences_insert_self_participant" on public.conversation_preferences;
create policy "conversation_preferences_insert_self_participant"
on public.conversation_preferences
for insert
to authenticated
with check (
  user_id = auth.uid()
  and exists (
    select 1
    from public.conversation_participants cp
    where cp.conversation_id = conversation_preferences.conversation_id
      and cp.user_id = auth.uid()
      and cp.left_at is null
  )
);

drop policy if exists "conversation_preferences_update_self_participant" on public.conversation_preferences;
create policy "conversation_preferences_update_self_participant"
on public.conversation_preferences
for update
to authenticated
using (
  user_id = auth.uid()
  and exists (
    select 1
    from public.conversation_participants cp
    where cp.conversation_id = conversation_preferences.conversation_id
      and cp.user_id = auth.uid()
      and cp.left_at is null
  )
)
with check (
  user_id = auth.uid()
  and exists (
    select 1
    from public.conversation_participants cp
    where cp.conversation_id = conversation_preferences.conversation_id
      and cp.user_id = auth.uid()
      and cp.left_at is null
  )
);

drop policy if exists "conversation_preferences_delete_self_participant" on public.conversation_preferences;
create policy "conversation_preferences_delete_self_participant"
on public.conversation_preferences
for delete
to authenticated
using (
  user_id = auth.uid()
  and exists (
    select 1
    from public.conversation_participants cp
    where cp.conversation_id = conversation_preferences.conversation_id
      and cp.user_id = auth.uid()
      and cp.left_at is null
  )
);

create or replace function public.get_locked_chat_password_state()
returns table (has_password boolean)
language sql
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.locked_chat_settings lcs
    where lcs.user_id = auth.uid()
  ) as has_password;
$$;

revoke all on function public.get_locked_chat_password_state() from public;
grant execute on function public.get_locked_chat_password_state() to authenticated;

create or replace function public.verify_locked_chat_password(input_password text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  current_user_id uuid;
  stored_hash text;
  normalized_password text;
begin
  current_user_id := auth.uid();

  if current_user_id is null then
    raise exception 'Not authenticated';
  end if;

  normalized_password := nullif(trim(coalesce(input_password, '')), '');

  if normalized_password is null then
    return false;
  end if;

  select password_hash
  into stored_hash
  from public.locked_chat_settings
  where user_id = current_user_id;

  if stored_hash is null then
    return false;
  end if;

  return crypt(normalized_password, stored_hash) = stored_hash;
end;
$$;

revoke all on function public.verify_locked_chat_password(text) from public;
grant execute on function public.verify_locked_chat_password(text) to authenticated;

create or replace function public.set_locked_chat_password(new_password text, current_password text default null)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  current_user_id uuid;
  existing_hash text;
  normalized_new_password text;
  normalized_current_password text;
begin
  current_user_id := auth.uid();

  if current_user_id is null then
    raise exception 'Not authenticated';
  end if;

  normalized_new_password := nullif(trim(coalesce(new_password, '')), '');
  normalized_current_password := nullif(trim(coalesce(current_password, '')), '');

  if normalized_new_password is null or char_length(normalized_new_password) < 6 then
    raise exception 'Locked chat password must be at least 6 characters';
  end if;

  select password_hash
  into existing_hash
  from public.locked_chat_settings
  where user_id = current_user_id
  for update;

  if existing_hash is not null then
    if normalized_current_password is null then
      raise exception 'Current locked chat password is required';
    end if;

    if crypt(normalized_current_password, existing_hash) <> existing_hash then
      raise exception 'Current locked chat password is incorrect';
    end if;
  end if;

  insert into public.locked_chat_settings (
    user_id,
    password_hash
  )
  values (
    current_user_id,
    crypt(normalized_new_password, gen_salt('bf'))
  )
  on conflict (user_id) do update
  set password_hash = excluded.password_hash;

  return true;
end;
$$;

revoke all on function public.set_locked_chat_password(text, text) from public;
grant execute on function public.set_locked_chat_password(text, text) to authenticated;

create or replace function public.resolve_locked_chat_downgrade(decision text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  current_user_id uuid;
  normalized_decision text;
begin
  current_user_id := auth.uid();

  if current_user_id is null then
    raise exception 'Not authenticated';
  end if;

  normalized_decision := lower(trim(coalesce(decision, '')));

  if normalized_decision not in ('unlock_chats', 'remove_lock_setup') then
    raise exception 'Invalid locked chat downgrade decision';
  end if;

  update public.conversation_preferences
  set is_locked = false
  where user_id = current_user_id
    and is_locked = true;

  delete from public.conversation_preferences
  where user_id = current_user_id
    and is_favorite = false
    and is_locked = false;

  if normalized_decision = 'remove_lock_setup' then
    delete from public.locked_chat_settings
    where user_id = current_user_id;
  end if;
end;
$$;

revoke all on function public.resolve_locked_chat_downgrade(text) from public;
grant execute on function public.resolve_locked_chat_downgrade(text) to authenticated;

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'conversation_preferences'
  ) then
    alter publication supabase_realtime add table public.conversation_preferences;
  end if;
end;
$$;
