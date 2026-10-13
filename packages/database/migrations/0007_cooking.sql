-- Task 008: confirmed post-cooking pantry deductions.
-- One transaction; see 0007_cooking.down.sql for rollback.
-- Strictly additive: two new tables, two new private trigger functions, and triggers on
-- those new tables only. No existing table, column, policy, grant, or constraint is changed.
-- Authenticated users can write these tables directly, so the database itself keeps a cook
-- consistent with the pantry: deferred constraint triggers check, at commit, that a cook has
-- matching consume events and pantry quantities, and that an undo has the complete matching
-- correction events and restored quantities. A cook that fails the check cannot commit.
-- Scope of the guarantee: the check reads the pantry and the event trail as they stand when it
-- runs, at commit. It does not turn the pantry into an append-only table. A caller who defeats
-- the deferral (SET CONSTRAINTS ... IMMEDIATE) and then edits the pantry again in the same
-- transaction, edits the pantry after commit, or writes fabricated ordinary events can still
-- do so, exactly as before this migration; closing that needs triggers on the existing pantry
-- and event tables (Class B) or routing all pantry writes through database functions.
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
  -- The transaction that created the record. Deductions can only be added in that transaction.
  created_txid xid8 not null default pg_current_xact_id(),
  undone_at timestamptz,
  undone_by uuid references public.user_profiles (id),
  unique (household_id, idempotency_key),
  unique (id, household_id),
  check ((undone_at is null) = (undone_by is null))
);

-- What a cook did to each pantry item, tied to the exact events that recorded it.
create table public.cooking_deductions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null,
  cooking_record_id uuid not null,
  pantry_item_id uuid not null,
  -- Events are only ever removed with their household, so these cascade with it.
  consume_event_id uuid not null unique references public.inventory_events (id) on delete cascade,
  -- Set when the cook is undone: the correct event that restored the quantity.
  revert_event_id uuid unique references public.inventory_events (id) on delete set null,
  unit text not null check (unit in ('g', 'ml', 'each')),
  before_value numeric not null check (before_value > 0),
  after_value numeric not null check (after_value >= 0),
  check (after_value < before_value),
  unique (cooking_record_id, pantry_item_id),
  foreign key (cooking_record_id, household_id)
    references public.cooking_records (id, household_id) on delete cascade,
  foreign key (pantry_item_id, household_id)
    references public.pantry_items (id, household_id) on delete cascade
);

-- Insert guard: deductions can only be added in the transaction that created their cook.
create function private.cooking_deductions_guard() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if new.revert_event_id is not null or not exists (
    select 1 from public.cooking_records c
    where c.id = new.cooking_record_id and c.household_id = new.household_id
      and c.created_txid = pg_current_xact_id()
  ) then
    raise exception 'deductions can only be added in the transaction that creates the cooking record'
      using errcode = '23514';
  end if;
  return new;
end $$;

-- Commit-time invariant. Runs after the whole transaction's writes, as the caller, so it only
-- reads what the caller can read. A cook must have deductions, and every deduction must match
-- its consume event and the pantry. An undone cook must have every deduction reverted by a
-- matching correct event with the pantry restored.
create function private.cooking_integrity() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare
  cook uuid;
  c public.cooking_records%rowtype;
  total integer;
  bad integer;
begin
  if tg_table_name = 'cooking_records' then
    cook := new.id;
  else
    cook := new.cooking_record_id;
  end if;
  select * into c from public.cooking_records where id = cook;
  if not found then
    return null;
  end if;
  select count(*) into total from public.cooking_deductions where cooking_record_id = cook;
  if total = 0 then
    raise exception 'a cooking record needs at least one deduction' using errcode = '23514';
  end if;
  select count(*) into bad
  from public.cooking_deductions d
  left join public.inventory_events e on e.id = d.consume_event_id
  left join public.inventory_events r on r.id = d.revert_event_id
  left join public.pantry_items p on p.id = d.pantry_item_id and p.household_id = d.household_id
  where d.cooking_record_id = cook
    and not coalesce(
      e.household_id = d.household_id
      and e.event_type = 'consume'
      and e.pantry_item_id = d.pantry_item_id
      and (e.payload -> 'before' -> 'quantity' ->> 'value')::numeric = d.before_value
      and (e.payload -> 'after' -> 'quantity' ->> 'value')::numeric = d.after_value
      and (e.payload -> 'after' -> 'quantity' ->> 'unit') = d.unit
      and p.quantity_unit = d.unit
      and case
            when c.undone_at is null then
              d.revert_event_id is null and p.quantity_value = d.after_value and p.archived_at is null
            else
              r.household_id = d.household_id
              and r.event_type = 'correct'
              and r.pantry_item_id = d.pantry_item_id
              and r.reverts_event_id = d.consume_event_id
              and (r.payload -> 'after' -> 'quantity' ->> 'value')::numeric = d.before_value
              and p.quantity_value = d.before_value
          end,
      false);
  if bad > 0 then
    raise exception 'the cooking record does not match its pantry events' using errcode = '23514';
  end if;
  return null;
end $$;

create trigger cooking_deductions_guard before insert on public.cooking_deductions
  for each row execute function private.cooking_deductions_guard();
create constraint trigger cooking_records_integrity after insert or update on public.cooking_records
  deferrable initially deferred for each row execute function private.cooking_integrity();
create constraint trigger cooking_deductions_integrity after insert or update on public.cooking_deductions
  deferrable initially deferred for each row execute function private.cooking_integrity();

alter table public.cooking_records enable row level security;
alter table public.cooking_deductions enable row level security;
revoke all on public.cooking_records, public.cooking_deductions from public, anon, authenticated;
-- No delete on either: a cook is history.
grant select on public.cooking_records, public.cooking_deductions to authenticated;
grant insert on public.cooking_deductions to authenticated;
-- created_txid is filled in by the database and cannot be supplied by a client.
grant insert (id, household_id, recipe_version_id, servings, cooked_at, created_by,
  idempotency_key, request_fingerprint, undone_at, undone_by) on public.cooking_records to authenticated;
grant update (undone_at, undone_by) on public.cooking_records to authenticated;
grant update (revert_event_id) on public.cooking_deductions to authenticated;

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

create policy cooking_deductions_select on public.cooking_deductions
  for select to authenticated using (private.is_household_member(household_id));
create policy cooking_deductions_insert on public.cooking_deductions
  for insert to authenticated with check (private.is_household_member(household_id));
-- A deduction can be marked reverted once, never cleared.
create policy cooking_deductions_update on public.cooking_deductions
  for update to authenticated
  using (private.is_household_member(household_id) and revert_event_id is null)
  with check (private.is_household_member(household_id) and revert_event_id is not null);

commit;
