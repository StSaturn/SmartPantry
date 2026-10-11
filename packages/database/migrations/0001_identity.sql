-- Task 003: identity, household boundary, preferences, storage locations.
-- Targets Supabase (auth.users, auth.uid(), roles anon/authenticated).
-- Runs as one transaction: a failure on the hosted database leaves nothing
-- partially applied. Rollback: see 0001_identity.down.sql for what it reverses.
begin;

-- Default privileges are locked down BEFORE anything is created, so nothing
-- below (or created later by this role) is exposed implicitly.
--
-- Tables/sequences/functions: Supabase grants new public objects to
-- anon/authenticated/service_role; remove those defaults.
alter default privileges in schema public revoke all on tables from anon, authenticated, service_role;
alter default privileges in schema public revoke all on sequences from anon, authenticated, service_role;
alter default privileges in schema public revoke all on functions from anon, authenticated, service_role;
-- Functions: PostgreSQL grants EXECUTE to PUBLIC on every new function. A
-- schema-scoped revoke cannot remove that built-in default, so this is the
-- role-wide form (it applies to functions this role creates in any schema,
-- including `public` and `private`). Every function therefore needs an explicit
-- grant. It does not affect functions created by other roles (for example
-- Supabase-owned ones); review those separately.
alter default privileges revoke execute on functions from public;

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- Application profile, separate from Supabase-managed auth.users. No email is
-- copied here: the email stays in auth.users only.
create table public.user_profiles (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid not null unique references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.households (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references public.user_profiles (id),
  created_at timestamptz not null default now()
);

create table public.household_members (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  user_id uuid not null references public.user_profiles (id) on delete cascade,
  role text not null check (role in ('owner')),
  status text not null default 'active' check (status in ('active')),
  created_at timestamptz not null default now(),
  unique (household_id, user_id)
);
-- Backstop for idempotent provisioning: one owner membership per user (D2).
create unique index household_members_one_owner_per_user
  on public.household_members (user_id) where role = 'owner';

create table public.preference_profiles (
  household_id uuid primary key references public.households (id) on delete cascade,
  measurement_system text not null default 'us_customary'
    check (measurement_system in ('us_customary', 'metric')),
  updated_at timestamptz not null default now()
);

-- Hard constraints: allergies, medical and religious exclusions.
create table public.dietary_restrictions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  kind text not null check (kind in ('allergy', 'medical', 'religious', 'other_exclusion')),
  label text not null check (char_length(label) between 1 and 80),
  severity text not null default 'hard' check (severity = 'hard'),
  normalized_label text not null,
  created_at timestamptz not null default now(),
  unique (household_id, kind, normalized_label)
);

-- Soft preferences: dislikes may be overridden, restrictions may not.
create table public.food_dislikes (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  label text not null check (char_length(label) between 1 and 80),
  normalized_label text not null,
  created_at timestamptz not null default now(),
  unique (household_id, normalized_label)
);

create table public.storage_locations (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  kind text not null check (kind in ('pantry', 'refrigerator', 'freezer', 'custom')),
  name text not null check (char_length(name) between 1 and 80),
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create unique index storage_locations_one_per_builtin_kind
  on public.storage_locations (household_id, kind) where kind <> 'custom';

-- Append-only skeleton; quantities are decimal strings, never floats.
create table public.inventory_events (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  actor_user_id uuid not null references public.user_profiles (id),
  event_type text not null
    check (event_type in ('add', 'adjust', 'consume', 'move', 'expire', 'archive', 'correct')),
  quantity_value numeric,
  quantity_unit text,
  original_text text,
  confidence text check (confidence in ('confirmed', 'estimated', 'inferred')),
  occurred_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index household_members_user_idx on public.household_members (user_id);
create index dietary_restrictions_household_idx on public.dietary_restrictions (household_id);
create index food_dislikes_household_idx on public.food_dislikes (household_id);
create index storage_locations_household_idx on public.storage_locations (household_id);
create index inventory_events_household_idx on public.inventory_events (household_id, occurred_at);

-- Authorization helpers. SECURITY DEFINER so policies on household_members do
-- not recurse; they only answer questions about auth.uid().
create function private.current_profile_id() returns uuid
language sql stable security definer set search_path = ''
as $$
  select id from public.user_profiles where auth_user_id = auth.uid()
$$;

create function private.is_household_member(target uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.household_members m
    join public.user_profiles p on p.id = m.user_id
    where m.household_id = target
      and m.status = 'active'
      and p.auth_user_id = auth.uid()
  )
$$;

-- Explicit grants: authenticated only (PUBLIC and anon get nothing).
revoke all on function private.current_profile_id() from public, anon;
revoke all on function private.is_household_member(uuid) from public, anon;
grant execute on function private.current_profile_id() to authenticated;
grant execute on function private.is_household_member(uuid) to authenticated;

-- First-sign-in provisioning. Idempotent and safe under concurrent callbacks:
-- an advisory lock serializes work per auth user, and every insert is guarded
-- by a unique constraint as a backstop. Callable only by authenticated users
-- and only ever acts on auth.uid().
create function private.provision_account()
returns table (profile_id uuid, household_id uuid)
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  pid uuid;
  hid uuid;
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(uid::text, 0));

  insert into public.user_profiles (auth_user_id) values (uid)
    on conflict (auth_user_id) do nothing;
  select id into pid from public.user_profiles where auth_user_id = uid;

  select m.household_id into hid
    from public.household_members m
    where m.user_id = pid and m.role = 'owner';

  if hid is null then
    insert into public.households (created_by) values (pid) returning id into hid;
    insert into public.household_members (household_id, user_id, role)
      values (hid, pid, 'owner');
    insert into public.preference_profiles (household_id) values (hid);
    insert into public.storage_locations (household_id, kind, name, sort_order) values
      (hid, 'pantry', 'Pantry', 1),
      (hid, 'refrigerator', 'Refrigerator', 2),
      (hid, 'freezer', 'Freezer', 3);
  end if;

  return query select pid, hid;
end;
$$;

revoke all on function private.provision_account() from public, anon;
grant execute on function private.provision_account() to authenticated;

-- Row-level security enabled on every table. The table owner (migration role)
-- bypasses it so the SECURITY DEFINER helpers can read membership without
-- recursing; the application always connects as `authenticated` (see session.ts).
alter table public.user_profiles enable row level security;
alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.preference_profiles enable row level security;
alter table public.dietary_restrictions enable row level security;
alter table public.food_dislikes enable row level security;
alter table public.storage_locations enable row level security;
alter table public.inventory_events enable row level security;

-- Explicit grants: nothing for anon; minimal verbs for authenticated.
revoke all on public.user_profiles, public.households, public.household_members,
  public.preference_profiles, public.dietary_restrictions, public.food_dislikes,
  public.storage_locations, public.inventory_events from anon, authenticated, public;

grant select on public.user_profiles, public.households, public.household_members,
  public.storage_locations to authenticated;
grant select, update (measurement_system, updated_at) on public.preference_profiles to authenticated;
grant select, insert, delete on public.dietary_restrictions, public.food_dislikes to authenticated;
grant select, insert on public.inventory_events to authenticated;

create policy user_profiles_select_own on public.user_profiles
  for select to authenticated using (auth_user_id = auth.uid());

create policy households_select_member on public.households
  for select to authenticated using (private.is_household_member(id));

create policy household_members_select_own on public.household_members
  for select to authenticated using (private.is_household_member(household_id));

create policy storage_locations_select_member on public.storage_locations
  for select to authenticated using (private.is_household_member(household_id));

create policy preference_profiles_select_member on public.preference_profiles
  for select to authenticated using (private.is_household_member(household_id));
create policy preference_profiles_update_member on public.preference_profiles
  for update to authenticated
  using (private.is_household_member(household_id))
  with check (private.is_household_member(household_id));

create policy dietary_restrictions_select_member on public.dietary_restrictions
  for select to authenticated using (private.is_household_member(household_id));
create policy dietary_restrictions_insert_member on public.dietary_restrictions
  for insert to authenticated with check (private.is_household_member(household_id));
create policy dietary_restrictions_delete_member on public.dietary_restrictions
  for delete to authenticated using (private.is_household_member(household_id));

create policy food_dislikes_select_member on public.food_dislikes
  for select to authenticated using (private.is_household_member(household_id));
create policy food_dislikes_insert_member on public.food_dislikes
  for insert to authenticated with check (private.is_household_member(household_id));
create policy food_dislikes_delete_member on public.food_dislikes
  for delete to authenticated using (private.is_household_member(household_id));

create policy inventory_events_select_member on public.inventory_events
  for select to authenticated using (private.is_household_member(household_id));
create policy inventory_events_insert_member on public.inventory_events
  for insert to authenticated
  with check (
    private.is_household_member(household_id)
    and actor_user_id = private.current_profile_id()
  );

commit;
