-- Task 010: equipment types, household equipment, and recipe equipment requirements.
-- One transaction; see 0009_equipment.down.sql for rollback.
-- Strictly additive: THREE NEW tables with their own policies, grants, and seed rows. No change to any
-- existing table, column, row, policy, grant, constraint, trigger, or function, no UPDATE, no backfill,
-- and no CHECK on an existing table (the CHECKs below belong to the new tables). The only coupling to
-- existing objects is foreign keys FROM the new tables TO public.recipe_versions and public.households.
-- Not sure is the ABSENCE of a household_equipment row. Requirements attach to an immutable recipe
-- VERSION: recipe_equipment has no UPDATE or DELETE grant, like recipe_ingredients.
-- Seed rows are new data in new tables: the 24 equipment types and the project-authored, UNREVIEWED
-- equipment tags for the 12 curated recipe versions created by 0005 (founder review of curated content,
-- roadmap D6, is NOT satisfied by these tags). The values mirror packages/domain/src/equipment.ts; a
-- test fails if they drift.
begin;

create table public.equipment_types (
  id text primary key,
  name text not null check (char_length(name) between 1 and 60),
  group_key text not null check (group_key in ('heat_and_appliances', 'cookware', 'bakeware', 'tools')),
  -- Gapped (10, 20, ...) so a later type can be inserted without renumbering.
  sort_order integer not null
);

create table public.household_equipment (
  household_id uuid not null references public.households (id) on delete cascade,
  equipment_type_id text not null references public.equipment_types (id),
  -- Not sure is never stored: it is the absence of a row.
  state text not null check (state in ('have', 'unavailable')),
  preferred boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (household_id, equipment_type_id),
  check (not preferred or state = 'have')
);

create table public.recipe_equipment (
  version_id uuid not null references public.recipe_versions (id) on delete cascade,
  equipment_type_id text not null references public.equipment_types (id),
  requirement text not null check (requirement in ('required', 'optional')),
  -- curated_unreviewed is written only by this migration; the API can only write 'user'.
  source text not null check (source in ('curated_unreviewed', 'user')),
  primary key (version_id, equipment_type_id)
);

alter table public.equipment_types enable row level security;
alter table public.household_equipment enable row level security;
alter table public.recipe_equipment enable row level security;

revoke all on public.equipment_types, public.household_equipment, public.recipe_equipment
  from public, anon, authenticated;
-- Shared reference data: read-only for every signed-in user, same shape as public.ingredients.
grant select on public.equipment_types to authenticated;
grant select, insert, delete on public.household_equipment to authenticated;
grant update (state, preferred, updated_at) on public.household_equipment to authenticated;
-- A version's requirements are insert-only, like its ingredient lines: no update, no delete.
grant select, insert on public.recipe_equipment to authenticated;

create policy equipment_types_select_signed_in on public.equipment_types
  for select to authenticated using (true);

create policy household_equipment_select on public.household_equipment
  for select to authenticated using (private.is_household_member(household_id));
create policy household_equipment_insert on public.household_equipment
  for insert to authenticated with check (private.is_household_member(household_id));
create policy household_equipment_update on public.household_equipment
  for update to authenticated
  using (private.is_household_member(household_id))
  with check (private.is_household_member(household_id));
create policy household_equipment_delete on public.household_equipment
  for delete to authenticated using (private.is_household_member(household_id));

create policy recipe_equipment_select on public.recipe_equipment
  for select to authenticated
  using (private.can_read_recipe((select v.recipe_id from public.recipe_versions v where v.id = version_id)));
create policy recipe_equipment_insert on public.recipe_equipment
  for insert to authenticated
  with check (
    private.can_write_recipe((select v.recipe_id from public.recipe_versions v where v.id = version_id))
    and source = 'user'
  );

insert into public.equipment_types (id, name, group_key, sort_order) values
  ('oven', 'Oven', 'heat_and_appliances', 10),
  ('stovetop', 'Stovetop', 'heat_and_appliances', 20),
  ('microwave', 'Microwave', 'heat_and_appliances', 30),
  ('toaster', 'Toaster', 'heat_and_appliances', 40),
  ('toaster-oven', 'Toaster oven', 'heat_and_appliances', 50),
  ('grill', 'Grill', 'heat_and_appliances', 60),
  ('slow-cooker', 'Slow cooker', 'heat_and_appliances', 70),
  ('pressure-cooker', 'Pressure cooker', 'heat_and_appliances', 80),
  ('rice-cooker', 'Rice cooker', 'heat_and_appliances', 90),
  ('air-fryer', 'Air fryer', 'heat_and_appliances', 100),
  ('blender', 'Blender', 'heat_and_appliances', 110),
  ('immersion-blender', 'Immersion blender', 'heat_and_appliances', 120),
  ('food-processor', 'Food processor', 'heat_and_appliances', 130),
  ('mixer', 'Stand or hand mixer', 'heat_and_appliances', 140),
  ('large-pot', 'Large pot', 'cookware', 150),
  ('saucepan', 'Saucepan', 'cookware', 160),
  ('skillet', 'Skillet or frying pan', 'cookware', 170),
  ('dutch-oven', 'Dutch oven', 'cookware', 180),
  ('baking-sheet', 'Baking sheet', 'bakeware', 190),
  ('baking-dish', 'Baking dish', 'bakeware', 200),
  ('colander', 'Colander', 'tools', 210),
  ('mixing-bowls', 'Mixing bowls', 'tools', 220),
  ('instant-read-thermometer', 'Instant-read thermometer', 'tools', 230),
  ('cutting-board-and-knife', 'Cutting board and knife', 'tools', 240);

-- Project-authored, UNREVIEWED tags for the 12 curated recipe versions (0005).
insert into public.recipe_equipment (version_id, equipment_type_id, requirement, source) values
  ('c0ffee01-0000-4000-8000-000000000001', 'stovetop', 'required', 'curated_unreviewed'),
  ('c0ffee01-0000-4000-8000-000000000001', 'large-pot', 'required', 'curated_unreviewed'),
  ('c0ffee01-0000-4000-8000-000000000001', 'skillet', 'required', 'curated_unreviewed'),
  ('c0ffee01-0000-4000-8000-000000000001', 'colander', 'optional', 'curated_unreviewed'),
  ('c0ffee01-0000-4000-8000-000000000002', 'stovetop', 'required', 'curated_unreviewed'),
  ('c0ffee01-0000-4000-8000-000000000002', 'skillet', 'required', 'curated_unreviewed'),
  ('c0ffee01-0000-4000-8000-000000000003', 'oven', 'required', 'curated_unreviewed'),
  ('c0ffee01-0000-4000-8000-000000000003', 'baking-sheet', 'required', 'curated_unreviewed'),
  ('c0ffee01-0000-4000-8000-000000000003', 'instant-read-thermometer', 'optional', 'curated_unreviewed'),
  ('c0ffee01-0000-4000-8000-000000000004', 'stovetop', 'required', 'curated_unreviewed'),
  ('c0ffee01-0000-4000-8000-000000000004', 'large-pot', 'required', 'curated_unreviewed'),
  ('c0ffee01-0000-4000-8000-000000000004', 'blender', 'optional', 'curated_unreviewed'),
  ('c0ffee01-0000-4000-8000-000000000004', 'immersion-blender', 'optional', 'curated_unreviewed'),
  ('c0ffee01-0000-4000-8000-000000000005', 'stovetop', 'required', 'curated_unreviewed'),
  ('c0ffee01-0000-4000-8000-000000000005', 'skillet', 'optional', 'curated_unreviewed'),
  ('c0ffee01-0000-4000-8000-000000000006', 'stovetop', 'required', 'curated_unreviewed'),
  ('c0ffee01-0000-4000-8000-000000000006', 'skillet', 'optional', 'curated_unreviewed'),
  ('c0ffee01-0000-4000-8000-000000000006', 'mixing-bowls', 'optional', 'curated_unreviewed'),
  ('c0ffee01-0000-4000-8000-000000000007', 'stovetop', 'required', 'curated_unreviewed'),
  ('c0ffee01-0000-4000-8000-000000000007', 'saucepan', 'optional', 'curated_unreviewed'),
  ('c0ffee01-0000-4000-8000-000000000007', 'skillet', 'optional', 'curated_unreviewed'),
  ('c0ffee01-0000-4000-8000-000000000008', 'oven', 'required', 'curated_unreviewed'),
  ('c0ffee01-0000-4000-8000-000000000008', 'baking-dish', 'required', 'curated_unreviewed'),
  ('c0ffee01-0000-4000-8000-000000000009', 'stovetop', 'required', 'curated_unreviewed'),
  ('c0ffee01-0000-4000-8000-000000000009', 'large-pot', 'required', 'curated_unreviewed'),
  ('c0ffee01-0000-4000-8000-000000000010', 'mixing-bowls', 'optional', 'curated_unreviewed'),
  ('c0ffee01-0000-4000-8000-000000000011', 'stovetop', 'required', 'curated_unreviewed'),
  ('c0ffee01-0000-4000-8000-000000000011', 'skillet', 'required', 'curated_unreviewed'),
  ('c0ffee01-0000-4000-8000-000000000011', 'toaster', 'optional', 'curated_unreviewed'),
  ('c0ffee01-0000-4000-8000-000000000012', 'oven', 'required', 'curated_unreviewed'),
  ('c0ffee01-0000-4000-8000-000000000012', 'baking-sheet', 'required', 'curated_unreviewed'),
  ('c0ffee01-0000-4000-8000-000000000012', 'mixing-bowls', 'optional', 'curated_unreviewed');

commit;
