-- Task 004: ingredients (shared reference data), pantry items, and the
-- inventory event trail. One transaction; see 0002_pantry.down.sql for rollback.
begin;

-- Shared, read-only reference data (not household-owned): the project-authored
-- ingredient list. Readable by signed-in users, writable by nobody through the API.
create table public.ingredients (
  id text primary key check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null check (char_length(name) between 1 and 80),
  category text not null check (category in (
    'produce', 'dairy_eggs', 'meat_seafood', 'bakery', 'grains_pasta', 'baking',
    'canned_jarred', 'condiments_sauces', 'spices', 'oils_vinegars', 'snacks',
    'beverages', 'frozen', 'other')),
  aliases text[] not null default '{}'
);

alter table public.ingredients enable row level security;
revoke all on public.ingredients from public, anon, authenticated;
grant select on public.ingredients to authenticated;
create policy ingredients_select_signed_in on public.ingredients
  for select to authenticated using (true);

-- Lets child tables prove they reference a location of the SAME household.
alter table public.storage_locations
  add constraint storage_locations_id_household_key unique (id, household_id);

create table public.pantry_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  location_id uuid not null,
  name text not null check (char_length(name) between 1 and 120),
  -- null means free text: accepted and shown as unlinked.
  ingredient_id text references public.ingredients (id),
  category text not null default 'other' check (category in (
    'produce', 'dairy_eggs', 'meat_seafood', 'bakery', 'grains_pasta', 'baking',
    'canned_jarred', 'condiments_sauces', 'spices', 'oils_vinegars', 'snacks',
    'beverages', 'frozen', 'other')),
  -- Normalized to the base unit of the dimension (g, ml, each); decimal, never float.
  quantity_value numeric check (quantity_value is null or quantity_value >= 0),
  quantity_unit text check (quantity_unit in ('mg','g','kg','oz','lb','ml','l','tsp','tbsp','fl_oz','cup','pint','quart','gallon','each','dozen')),
  display_unit text check (display_unit in ('mg','g','kg','oz','lb','ml','l','tsp','tbsp','fl_oz','cup','pint','quart','gallon','each','dozen')),
  fullness text not null default 'unknown'
    check (fullness in ('unopened','mostly_full','half','low','empty','unknown')),
  original_text text not null default '' check (char_length(original_text) <= 200),
  confidence text not null default 'confirmed'
    check (confidence in ('confirmed','estimated','inferred')),
  quantity_issues text[] not null default '{}',
  expiry_date date,
  notes text check (notes is null or char_length(notes) <= 500),
  archived_at timestamptz,
  created_by uuid not null references public.user_profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, household_id),
  foreign key (location_id, household_id)
    references public.storage_locations (id, household_id)
);
create index pantry_items_household_idx on public.pantry_items (household_id, archived_at);
create index pantry_items_location_idx on public.pantry_items (location_id);

-- Event trail: who changed what and when. before/after hold only touched fields.
alter table public.inventory_events
  add column pantry_item_id uuid,
  add column payload jsonb not null default '{}'::jsonb,
  add column reverts_event_id uuid references public.inventory_events (id);
alter table public.inventory_events
  drop constraint inventory_events_event_type_check,
  add constraint inventory_events_event_type_check check (
    event_type in ('add', 'adjust', 'consume', 'move', 'expire', 'archive', 'restore', 'correct'));
alter table public.inventory_events
  add constraint inventory_events_item_household_fkey
  foreign key (pantry_item_id, household_id)
  references public.pantry_items (id, household_id);
create index inventory_events_item_idx on public.inventory_events (pantry_item_id, occurred_at);

alter table public.pantry_items enable row level security;
revoke all on public.pantry_items from public, anon, authenticated;
-- No delete: items are archived, and history stays intact.
grant select, insert on public.pantry_items to authenticated;
grant update (location_id, name, ingredient_id, category, quantity_value, quantity_unit,
  display_unit, fullness, original_text, confidence, quantity_issues, expiry_date, notes,
  archived_at, updated_at) on public.pantry_items to authenticated;

create policy pantry_items_select_member on public.pantry_items
  for select to authenticated using (private.is_household_member(household_id));
create policy pantry_items_insert_member on public.pantry_items
  for insert to authenticated
  with check (
    private.is_household_member(household_id)
    and created_by = private.current_profile_id()
  );
create policy pantry_items_update_member on public.pantry_items
  for update to authenticated
  using (private.is_household_member(household_id))
  with check (private.is_household_member(household_id));

commit;
