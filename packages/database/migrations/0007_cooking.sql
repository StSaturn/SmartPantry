-- Task 008: confirmed post-cooking pantry deductions.
-- One transaction; see 0007_cooking.down.sql for rollback.
-- Additive only: one new table, one nullable column on inventory_events (no default,
-- so no rewrite and no backfill), one composite foreign key to the new table, and
-- one partial index. No existing policy, grant, or constraint is changed.
begin;

create table public.cooking_records (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  -- The recipe is derived from the version, so a version cannot be paired with another recipe.
  recipe_version_id uuid not null references public.recipe_versions (id),
  servings integer not null check (servings between 1 and 100),
  -- Start of the confirming transaction (Postgres now()).
  cooked_at timestamptz not null default now(),
  created_by uuid not null references public.user_profiles (id),
  -- Client-generated; unique per household so a repeated confirmation returns this record.
  idempotency_key uuid not null,
  -- SHA-256 hex of the canonical request (version, servings, final per-item totals).
  request_fingerprint text not null check (char_length(request_fingerprint) = 64),
  undone_at timestamptz,
  undone_by uuid references public.user_profiles (id),
  unique (household_id, idempotency_key),
  unique (id, household_id),
  check ((undone_at is null) = (undone_by is null))
);

alter table public.inventory_events add column cooking_record_id uuid;
alter table public.inventory_events
  add constraint inventory_events_cooking_household_fkey
  foreign key (cooking_record_id, household_id)
  references public.cooking_records (id, household_id);
create index inventory_events_cooking_idx on public.inventory_events (cooking_record_id)
  where cooking_record_id is not null;

alter table public.cooking_records enable row level security;
revoke all on public.cooking_records from public, anon, authenticated;
-- No delete: a cooking record is history.
grant select, insert on public.cooking_records to authenticated;
grant update (undone_at, undone_by) on public.cooking_records to authenticated;

create policy cooking_records_select on public.cooking_records
  for select to authenticated using (private.is_household_member(household_id));
-- The subquery runs under the caller's row-level security, so it only succeeds for a
-- recipe version the caller can read (curated, or the household's own).
create policy cooking_records_insert on public.cooking_records
  for insert to authenticated
  with check (
    private.is_household_member(household_id)
    and created_by = private.current_profile_id()
    and undone_at is null
    and exists (select 1 from public.recipe_versions v where v.id = recipe_version_id)
  );
-- A cook can be marked undone once; the mark cannot be cleared or attributed to someone else.
create policy cooking_records_update on public.cooking_records
  for update to authenticated
  using (private.is_household_member(household_id) and undone_at is null)
  with check (
    private.is_household_member(household_id)
    and undone_at is not null
    and undone_by = private.current_profile_id()
  );

commit;
