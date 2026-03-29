-- Nacom Pass backend foundation
-- Phase 2 only:
-- - additive schema for memberships, codes, preferences, and audit events
-- - owner-only admin security in SQL
-- - code-based activation with downgrade protection
-- - no UI changes in this migration

create extension if not exists pgcrypto;

create or replace function public.nacom_pass_tier_rank(input_tier text)
returns integer
language sql
stable
as $$
  select case lower(coalesce(trim(input_tier), ''))
    when 'plus' then 1
    when 'premium' then 2
    when 'ultimate' then 3
    else 0
  end;
$$;

create or replace function public.is_nacom_pass_owner()
returns boolean
language sql
stable
as $$
  select lower(coalesce(auth.jwt() ->> 'email', '')) = 'harunefesari128@gmail.com';
$$;

create table if not exists public.nacom_pass_activation_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  tier text not null,
  status text not null default 'active',
  created_by uuid not null references auth.users (id) on delete restrict,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  expires_at timestamptz,
  redeemed_by uuid references auth.users (id) on delete set null,
  redeemed_at timestamptz,
  revoked_by uuid references auth.users (id) on delete set null,
  revoked_at timestamptz,
  note text,
  constraint nacom_pass_activation_codes_tier_check
    check (tier in ('plus', 'premium', 'ultimate')),
  constraint nacom_pass_activation_codes_status_check
    check (status in ('active', 'redeemed', 'revoked', 'expired')),
  constraint nacom_pass_activation_codes_format_check
    check (code ~ '^NACOM-(PLUS|PREMIUM|ULTIMATE)-[A-Z0-9]{4}$'),
  constraint nacom_pass_activation_codes_redeemed_state_check
    check (
      (status = 'redeemed' and redeemed_by is not null and redeemed_at is not null)
      or (status <> 'redeemed')
    ),
  constraint nacom_pass_activation_codes_revoked_state_check
    check (
      (status = 'revoked' and revoked_by is not null and revoked_at is not null)
      or (status <> 'revoked')
    )
);

create index if not exists nacom_pass_activation_codes_status_idx
  on public.nacom_pass_activation_codes (status, created_at desc);

create index if not exists nacom_pass_activation_codes_tier_idx
  on public.nacom_pass_activation_codes (tier, status, created_at desc);

create index if not exists nacom_pass_activation_codes_redeemed_by_idx
  on public.nacom_pass_activation_codes (redeemed_by, redeemed_at desc);

create table if not exists public.nacom_pass_memberships (
  user_id uuid primary key references auth.users (id) on delete cascade,
  tier text,
  status text not null default 'inactive',
  source text not null default 'manual',
  source_code_id uuid references public.nacom_pass_activation_codes (id) on delete set null,
  activated_at timestamptz,
  activated_by uuid references auth.users (id) on delete set null,
  revoked_at timestamptz,
  revoked_by uuid references auth.users (id) on delete set null,
  revoke_reason text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint nacom_pass_memberships_tier_check
    check (tier in ('plus', 'premium', 'ultimate') or tier is null),
  constraint nacom_pass_memberships_status_check
    check (status in ('inactive', 'active', 'revoked')),
  constraint nacom_pass_memberships_source_check
    check (source in ('code', 'owner', 'manual')),
  constraint nacom_pass_memberships_state_check
    check (
      (
        status = 'active'
        and tier is not null
        and activated_at is not null
      )
      or (
        status in ('inactive', 'revoked')
        and tier is null
      )
    )
);

create index if not exists nacom_pass_memberships_status_idx
  on public.nacom_pass_memberships (status, updated_at desc);

create index if not exists nacom_pass_memberships_tier_idx
  on public.nacom_pass_memberships (tier, updated_at desc)
  where tier is not null;

create table if not exists public.nacom_pass_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  font_style text not null default 'default',
  profile_background_style text not null default 'default',
  app_surface_effect text not null default 'default',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint nacom_pass_preferences_font_style_check
    check (font_style in ('default', 'modern', 'editorial', 'mono')),
  constraint nacom_pass_preferences_profile_background_style_check
    check (
      profile_background_style in (
        'default',
        'azure',
        'emerald',
        'rose',
        'sunset',
        'midnight',
        'rainbow'
      )
    ),
  constraint nacom_pass_preferences_app_surface_effect_check
    check (app_surface_effect in ('default', 'ultimate'))
);

create table if not exists public.nacom_pass_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade,
  actor_user_id uuid references auth.users (id) on delete set null,
  code_id uuid references public.nacom_pass_activation_codes (id) on delete set null,
  event_type text not null,
  from_tier text,
  to_tier text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  constraint nacom_pass_events_type_check
    check (
      event_type in (
        'code_created',
        'code_redeemed',
        'membership_granted',
        'membership_changed',
        'membership_revoked',
        'membership_removed'
      )
    ),
  constraint nacom_pass_events_from_tier_check
    check (from_tier in ('plus', 'premium', 'ultimate') or from_tier is null),
  constraint nacom_pass_events_to_tier_check
    check (to_tier in ('plus', 'premium', 'ultimate') or to_tier is null)
);

create index if not exists nacom_pass_events_user_idx
  on public.nacom_pass_events (user_id, created_at desc);

create index if not exists nacom_pass_events_type_idx
  on public.nacom_pass_events (event_type, created_at desc);

drop trigger if exists set_nacom_pass_activation_codes_updated_at on public.nacom_pass_activation_codes;
create trigger set_nacom_pass_activation_codes_updated_at
before update on public.nacom_pass_activation_codes
for each row
execute function public.set_updated_at();

drop trigger if exists set_nacom_pass_memberships_updated_at on public.nacom_pass_memberships;
create trigger set_nacom_pass_memberships_updated_at
before update on public.nacom_pass_memberships
for each row
execute function public.set_updated_at();

drop trigger if exists set_nacom_pass_preferences_updated_at on public.nacom_pass_preferences;
create trigger set_nacom_pass_preferences_updated_at
before update on public.nacom_pass_preferences
for each row
execute function public.set_updated_at();

create or replace function public.ensure_nacom_pass_preferences_row(target_user_id uuid)
returns void
language plpgsql
as $$
begin
  insert into public.nacom_pass_preferences (user_id)
  values (target_user_id)
  on conflict (user_id) do nothing;
end;
$$;

create or replace function public.normalize_nacom_pass_preferences_for_user(target_user_id uuid)
returns void
language plpgsql
as $$
declare
  active_tier text;
begin
  perform public.ensure_nacom_pass_preferences_row(target_user_id);

  select m.tier
  into active_tier
  from public.nacom_pass_memberships m
  where m.user_id = target_user_id
    and m.status = 'active'
  limit 1;

  if active_tier = 'ultimate' then
    return;
  end if;

  if active_tier = 'premium' then
    update public.nacom_pass_preferences
    set
      profile_background_style = case
        when profile_background_style = 'rainbow' then 'default'
        else profile_background_style
      end,
      app_surface_effect = 'default'
    where user_id = target_user_id;

    return;
  end if;

  update public.nacom_pass_preferences
  set
    font_style = 'default',
    profile_background_style = 'default',
    app_surface_effect = 'default'
  where user_id = target_user_id;
end;
$$;

create or replace function public.validate_nacom_pass_preferences()
returns trigger
language plpgsql
as $$
declare
  active_tier text;
  active_rank integer;
begin
  select m.tier
  into active_tier
  from public.nacom_pass_memberships m
  where m.user_id = new.user_id
    and m.status = 'active'
  limit 1;

  active_rank := public.nacom_pass_tier_rank(active_tier);

  if active_rank < 2 and new.font_style <> 'default' then
    raise exception 'Premium font customization requires an active premium or ultimate membership';
  end if;

  if active_rank < 2 and new.profile_background_style <> 'default' then
    raise exception 'Profile background customization requires an active premium or ultimate membership';
  end if;

  if active_rank < 3 and new.profile_background_style = 'rainbow' then
    raise exception 'Rainbow profile background requires an active ultimate membership';
  end if;

  if active_rank < 3 and new.app_surface_effect <> 'default' then
    raise exception 'Ultimate surface effects require an active ultimate membership';
  end if;

  return new;
end;
$$;

drop trigger if exists validate_nacom_pass_preferences on public.nacom_pass_preferences;
create trigger validate_nacom_pass_preferences
before insert or update on public.nacom_pass_preferences
for each row
execute function public.validate_nacom_pass_preferences();

alter table public.nacom_pass_activation_codes enable row level security;
alter table public.nacom_pass_memberships enable row level security;
alter table public.nacom_pass_preferences enable row level security;
alter table public.nacom_pass_events enable row level security;

drop policy if exists "nacom_pass_activation_codes_select_owner" on public.nacom_pass_activation_codes;
create policy "nacom_pass_activation_codes_select_owner"
on public.nacom_pass_activation_codes
for select
to authenticated
using (public.is_nacom_pass_owner());

drop policy if exists "nacom_pass_memberships_select_visible" on public.nacom_pass_memberships;
create policy "nacom_pass_memberships_select_visible"
on public.nacom_pass_memberships
for select
to authenticated
using (
  public.is_nacom_pass_owner()
  or auth.uid() = user_id
  or exists (
    select 1
    from public.conversation_participants my_cp
    join public.conversation_participants other_cp
      on other_cp.conversation_id = my_cp.conversation_id
    where my_cp.user_id = auth.uid()
      and my_cp.left_at is null
      and other_cp.user_id = nacom_pass_memberships.user_id
      and other_cp.left_at is null
  )
  or exists (
    select 1
    from public.chat_requests cr
    where cr.status in ('pending', 'accepted')
      and (
        (cr.requester_id = auth.uid() and cr.target_id = nacom_pass_memberships.user_id)
        or (cr.target_id = auth.uid() and cr.requester_id = nacom_pass_memberships.user_id)
      )
  )
);

drop policy if exists "nacom_pass_preferences_select_visible" on public.nacom_pass_preferences;
create policy "nacom_pass_preferences_select_visible"
on public.nacom_pass_preferences
for select
to authenticated
using (
  public.is_nacom_pass_owner()
  or auth.uid() = user_id
  or exists (
    select 1
    from public.conversation_participants my_cp
    join public.conversation_participants other_cp
      on other_cp.conversation_id = my_cp.conversation_id
    where my_cp.user_id = auth.uid()
      and my_cp.left_at is null
      and other_cp.user_id = nacom_pass_preferences.user_id
      and other_cp.left_at is null
  )
  or exists (
    select 1
    from public.chat_requests cr
    where cr.status in ('pending', 'accepted')
      and (
        (cr.requester_id = auth.uid() and cr.target_id = nacom_pass_preferences.user_id)
        or (cr.target_id = auth.uid() and cr.requester_id = nacom_pass_preferences.user_id)
      )
  )
);

drop policy if exists "nacom_pass_preferences_insert_self" on public.nacom_pass_preferences;
create policy "nacom_pass_preferences_insert_self"
on public.nacom_pass_preferences
for insert
to authenticated
with check (auth.uid() = user_id);

drop policy if exists "nacom_pass_preferences_update_self" on public.nacom_pass_preferences;
create policy "nacom_pass_preferences_update_self"
on public.nacom_pass_preferences
for update
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "nacom_pass_events_select_owner" on public.nacom_pass_events;
create policy "nacom_pass_events_select_owner"
on public.nacom_pass_events
for select
to authenticated
using (public.is_nacom_pass_owner());

create or replace function public.generate_nacom_pass_code(
  target_tier text,
  expires_at_input timestamptz default null,
  note_input text default null
)
returns public.nacom_pass_activation_codes
language plpgsql
security definer
set search_path = public
as $$
declare
  current_user_id uuid;
  normalized_tier text;
  tier_label text;
  generated_code text;
  attempt_count integer := 0;
  result_row public.nacom_pass_activation_codes%rowtype;
begin
  current_user_id := auth.uid();

  if current_user_id is null then
    raise exception 'Not authenticated';
  end if;

  if not public.is_nacom_pass_owner() then
    raise exception 'Only the Nacom Pass owner can generate activation codes';
  end if;

  normalized_tier := lower(trim(coalesce(target_tier, '')));

  if public.nacom_pass_tier_rank(normalized_tier) = 0 then
    raise exception 'Invalid Nacom Pass tier';
  end if;

  tier_label := upper(normalized_tier);

  loop
    attempt_count := attempt_count + 1;
    generated_code := 'NACOM-' || tier_label || '-' || upper(substring(encode(gen_random_bytes(4), 'hex') from 1 for 4));

    begin
      insert into public.nacom_pass_activation_codes (
        code,
        tier,
        status,
        created_by,
        expires_at,
        note
      )
      values (
        generated_code,
        normalized_tier,
        'active',
        current_user_id,
        expires_at_input,
        nullif(trim(coalesce(note_input, '')), '')
      )
      returning *
      into result_row;

      insert into public.nacom_pass_events (
        user_id,
        actor_user_id,
        code_id,
        event_type,
        to_tier,
        metadata
      )
      values (
        null,
        current_user_id,
        result_row.id,
        'code_created',
        result_row.tier,
        jsonb_build_object('code', result_row.code)
      );

      return result_row;
    exception
      when unique_violation then
        if attempt_count >= 20 then
          raise exception 'Could not generate a unique activation code';
        end if;
    end;
  end loop;
end;
$$;

revoke all on function public.generate_nacom_pass_code(text, timestamptz, text) from public;
grant execute on function public.generate_nacom_pass_code(text, timestamptz, text) to authenticated;

create or replace function public.redeem_nacom_pass_code(input_code text)
returns public.nacom_pass_memberships
language plpgsql
security definer
set search_path = public
as $$
declare
  current_user_id uuid;
  code_row public.nacom_pass_activation_codes%rowtype;
  membership_row public.nacom_pass_memberships%rowtype;
  current_rank integer := 0;
  next_rank integer := 0;
  previous_tier text;
begin
  current_user_id := auth.uid();

  if current_user_id is null then
    raise exception 'Not authenticated';
  end if;

  if trim(coalesce(input_code, '')) = '' then
    raise exception 'Activation code is required';
  end if;

  select *
  into code_row
  from public.nacom_pass_activation_codes
  where code = upper(trim(input_code))
  for update;

  if not found then
    raise exception 'Activation code not found';
  end if;

  if code_row.status = 'redeemed' then
    raise exception 'This activation code was already used';
  end if;

  if code_row.status = 'revoked' then
    raise exception 'This activation code was revoked';
  end if;

  if code_row.status = 'expired' then
    raise exception 'This activation code expired';
  end if;

  if code_row.expires_at is not null and code_row.expires_at <= timezone('utc', now()) then
    update public.nacom_pass_activation_codes
    set status = 'expired'
    where id = code_row.id;

    raise exception 'This activation code expired';
  end if;

  select *
  into membership_row
  from public.nacom_pass_memberships
  where user_id = current_user_id
  for update;

  if found and membership_row.status = 'active' then
    current_rank := public.nacom_pass_tier_rank(membership_row.tier);
    previous_tier := membership_row.tier;
  else
    current_rank := 0;
    previous_tier := null;
  end if;

  next_rank := public.nacom_pass_tier_rank(code_row.tier);

  if current_rank > next_rank then
    raise exception 'A higher Nacom Pass tier is already active';
  end if;

  if current_rank = next_rank and current_rank > 0 then
    raise exception 'This Nacom Pass tier is already active';
  end if;

  insert into public.nacom_pass_memberships (
    user_id,
    tier,
    status,
    source,
    source_code_id,
    activated_at,
    activated_by,
    revoked_at,
    revoked_by,
    revoke_reason
  )
  values (
    current_user_id,
    code_row.tier,
    'active',
    'code',
    code_row.id,
    timezone('utc', now()),
    current_user_id,
    null,
    null,
    null
  )
  on conflict (user_id) do update
  set
    tier = excluded.tier,
    status = excluded.status,
    source = excluded.source,
    source_code_id = excluded.source_code_id,
    activated_at = excluded.activated_at,
    activated_by = excluded.activated_by,
    revoked_at = null,
    revoked_by = null,
    revoke_reason = null
  returning *
  into membership_row;

  update public.nacom_pass_activation_codes
  set
    status = 'redeemed',
    redeemed_by = current_user_id,
    redeemed_at = timezone('utc', now())
  where id = code_row.id
  returning *
  into code_row;

  perform public.ensure_nacom_pass_preferences_row(current_user_id);
  perform public.normalize_nacom_pass_preferences_for_user(current_user_id);

  insert into public.nacom_pass_events (
    user_id,
    actor_user_id,
    code_id,
    event_type,
    from_tier,
    to_tier,
    metadata
  )
  values (
    current_user_id,
    current_user_id,
    code_row.id,
    'code_redeemed',
    previous_tier,
    membership_row.tier,
    jsonb_build_object('code', code_row.code)
  );

  insert into public.nacom_pass_events (
    user_id,
    actor_user_id,
    code_id,
    event_type,
    from_tier,
    to_tier,
    metadata
  )
  values (
    current_user_id,
    current_user_id,
    code_row.id,
    case when previous_tier is null then 'membership_granted' else 'membership_changed' end,
    previous_tier,
    membership_row.tier,
    '{}'::jsonb
  );

  return membership_row;
end;
$$;

revoke all on function public.redeem_nacom_pass_code(text) from public;
grant execute on function public.redeem_nacom_pass_code(text) to authenticated;

create or replace function public.owner_set_nacom_pass_tier(
  target_user_id uuid,
  target_tier text,
  reason_input text default null
)
returns public.nacom_pass_memberships
language plpgsql
security definer
set search_path = public
as $$
declare
  current_user_id uuid;
  normalized_tier text;
  previous_tier text;
  result_row public.nacom_pass_memberships%rowtype;
begin
  current_user_id := auth.uid();

  if current_user_id is null then
    raise exception 'Not authenticated';
  end if;

  if not public.is_nacom_pass_owner() then
    raise exception 'Only the Nacom Pass owner can change memberships';
  end if;

  normalized_tier := lower(trim(coalesce(target_tier, '')));

  if public.nacom_pass_tier_rank(normalized_tier) = 0 then
    raise exception 'Invalid Nacom Pass tier';
  end if;

  select tier
  into previous_tier
  from public.nacom_pass_memberships
  where user_id = target_user_id
    and status = 'active'
  limit 1;

  insert into public.nacom_pass_memberships (
    user_id,
    tier,
    status,
    source,
    source_code_id,
    activated_at,
    activated_by,
    revoked_at,
    revoked_by,
    revoke_reason
  )
  values (
    target_user_id,
    normalized_tier,
    'active',
    'owner',
    null,
    timezone('utc', now()),
    current_user_id,
    null,
    null,
    null
  )
  on conflict (user_id) do update
  set
    tier = excluded.tier,
    status = excluded.status,
    source = excluded.source,
    source_code_id = null,
    activated_at = excluded.activated_at,
    activated_by = excluded.activated_by,
    revoked_at = null,
    revoked_by = null,
    revoke_reason = null
  returning *
  into result_row;

  perform public.ensure_nacom_pass_preferences_row(target_user_id);
  perform public.normalize_nacom_pass_preferences_for_user(target_user_id);

  insert into public.nacom_pass_events (
    user_id,
    actor_user_id,
    event_type,
    from_tier,
    to_tier,
    metadata
  )
  values (
    target_user_id,
    current_user_id,
    case when previous_tier is null then 'membership_granted' else 'membership_changed' end,
    previous_tier,
    normalized_tier,
    jsonb_build_object('reason', nullif(trim(coalesce(reason_input, '')), ''))
  );

  return result_row;
end;
$$;

revoke all on function public.owner_set_nacom_pass_tier(uuid, text, text) from public;
grant execute on function public.owner_set_nacom_pass_tier(uuid, text, text) to authenticated;

create or replace function public.owner_revoke_nacom_pass(
  target_user_id uuid,
  reason_input text default null
)
returns public.nacom_pass_memberships
language plpgsql
security definer
set search_path = public
as $$
declare
  current_user_id uuid;
  previous_tier text;
  result_row public.nacom_pass_memberships%rowtype;
begin
  current_user_id := auth.uid();

  if current_user_id is null then
    raise exception 'Not authenticated';
  end if;

  if not public.is_nacom_pass_owner() then
    raise exception 'Only the Nacom Pass owner can revoke memberships';
  end if;

  select tier
  into previous_tier
  from public.nacom_pass_memberships
  where user_id = target_user_id
    and status = 'active'
  limit 1;

  insert into public.nacom_pass_memberships (
    user_id,
    tier,
    status,
    source,
    source_code_id,
    activated_at,
    activated_by,
    revoked_at,
    revoked_by,
    revoke_reason
  )
  values (
    target_user_id,
    null,
    'revoked',
    'owner',
    null,
    null,
    null,
    timezone('utc', now()),
    current_user_id,
    nullif(trim(coalesce(reason_input, '')), '')
  )
  on conflict (user_id) do update
  set
    tier = null,
    status = 'revoked',
    source = 'owner',
    source_code_id = null,
    activated_at = null,
    activated_by = null,
    revoked_at = timezone('utc', now()),
    revoked_by = current_user_id,
    revoke_reason = nullif(trim(coalesce(reason_input, '')), '')
  returning *
  into result_row;

  perform public.ensure_nacom_pass_preferences_row(target_user_id);
  perform public.normalize_nacom_pass_preferences_for_user(target_user_id);

  insert into public.nacom_pass_events (
    user_id,
    actor_user_id,
    event_type,
    from_tier,
    to_tier,
    metadata
  )
  values (
    target_user_id,
    current_user_id,
    'membership_revoked',
    previous_tier,
    null,
    jsonb_build_object('reason', nullif(trim(coalesce(reason_input, '')), ''))
  );

  return result_row;
end;
$$;

revoke all on function public.owner_revoke_nacom_pass(uuid, text) from public;
grant execute on function public.owner_revoke_nacom_pass(uuid, text) to authenticated;

create or replace function public.owner_clear_nacom_pass(
  target_user_id uuid,
  reason_input text default null
)
returns public.nacom_pass_memberships
language plpgsql
security definer
set search_path = public
as $$
declare
  current_user_id uuid;
  previous_tier text;
  result_row public.nacom_pass_memberships%rowtype;
begin
  current_user_id := auth.uid();

  if current_user_id is null then
    raise exception 'Not authenticated';
  end if;

  if not public.is_nacom_pass_owner() then
    raise exception 'Only the Nacom Pass owner can clear memberships';
  end if;

  select tier
  into previous_tier
  from public.nacom_pass_memberships
  where user_id = target_user_id
    and status = 'active'
  limit 1;

  insert into public.nacom_pass_memberships (
    user_id,
    tier,
    status,
    source,
    source_code_id,
    activated_at,
    activated_by,
    revoked_at,
    revoked_by,
    revoke_reason
  )
  values (
    target_user_id,
    null,
    'inactive',
    'owner',
    null,
    null,
    null,
    null,
    null,
    nullif(trim(coalesce(reason_input, '')), '')
  )
  on conflict (user_id) do update
  set
    tier = null,
    status = 'inactive',
    source = 'owner',
    source_code_id = null,
    activated_at = null,
    activated_by = null,
    revoked_at = null,
    revoked_by = null,
    revoke_reason = nullif(trim(coalesce(reason_input, '')), '')
  returning *
  into result_row;

  perform public.ensure_nacom_pass_preferences_row(target_user_id);
  perform public.normalize_nacom_pass_preferences_for_user(target_user_id);

  insert into public.nacom_pass_events (
    user_id,
    actor_user_id,
    event_type,
    from_tier,
    to_tier,
    metadata
  )
  values (
    target_user_id,
    current_user_id,
    'membership_removed',
    previous_tier,
    null,
    jsonb_build_object('reason', nullif(trim(coalesce(reason_input, '')), ''))
  );

  return result_row;
end;
$$;

revoke all on function public.owner_clear_nacom_pass(uuid, text) from public;
grant execute on function public.owner_clear_nacom_pass(uuid, text) to authenticated;

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'nacom_pass_memberships'
  ) then
    alter publication supabase_realtime add table public.nacom_pass_memberships;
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
      and tablename = 'nacom_pass_preferences'
  ) then
    alter publication supabase_realtime add table public.nacom_pass_preferences;
  end if;
end;
$$;
