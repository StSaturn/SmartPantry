-- Task 005: recipes, immutable versions, ingredient lines, and steps.
-- One transaction; see 0004_recipes.down.sql for rollback.
begin;

-- A recipe is a stable identity. Content lives in immutable versions. Private
-- recipes belong to a household; curated recipes belong to nobody and are
-- readable (never writable) by every signed-in user.
create table public.recipes (
  id uuid primary key default gen_random_uuid(),
  visibility text not null check (visibility in ('private', 'curated')),
  household_id uuid references public.households (id) on delete cascade,
  created_by uuid references public.user_profiles (id),
  copied_from_recipe_id uuid references public.recipes (id) on delete set null,
  current_version_id uuid,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (visibility = 'private' and household_id is not null and created_by is not null)
    or (visibility = 'curated' and household_id is null and created_by is null)
  )
);
create index recipes_household_idx on public.recipes (household_id) where household_id is not null;

create table public.recipe_versions (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  version_number integer not null check (version_number >= 1),
  title text not null check (char_length(title) between 1 and 120),
  description text check (description is null or char_length(description) <= 500),
  -- Whole numbers only in Phase 1 (roadmap D13).
  base_servings integer not null check (base_servings between 1 and 100),
  prep_minutes integer check (prep_minutes is null or prep_minutes between 0 and 1440),
  cook_minutes integer check (cook_minutes is null or cook_minutes between 0 and 1440),
  tools_note text check (tools_note is null or char_length(tools_note) <= 200),
  source_label text check (source_label is null or char_length(source_label) <= 120),
  source_attribution text check (source_attribution is null or char_length(source_attribution) <= 300),
  -- Author-supplied metadata only; never verified.
  dietary_tags text[] not null default '{}'
    check (dietary_tags <@ array['vegetarian','vegan','gluten_free','dairy_free','nut_free','egg_free']),
  is_prototype_content boolean not null default false,
  created_by uuid references public.user_profiles (id),
  created_at timestamptz not null default now(),
  unique (recipe_id, version_number),
  unique (id, recipe_id)
);
alter table public.recipes
  add constraint recipes_current_version_fkey
  foreign key (current_version_id, id) references public.recipe_versions (id, recipe_id);

create table public.recipe_ingredients (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references public.recipe_versions (id) on delete cascade,
  position integer not null check (position >= 1),
  -- Exactly what the author typed, always kept.
  amount_text text not null default '' check (char_length(amount_text) <= 100),
  amount_kind text not null check (amount_kind in ('exact', 'range', 'count', 'text')),
  -- Authored unit: lets 1/3 cup scale as an exact 1/3, not a rounded decimal.
  amount_low numeric check (amount_low is null or amount_low >= 0),
  amount_high numeric check (amount_high is null or amount_high >= 0),
  amount_unit text check (amount_unit in ('mg','g','kg','oz','lb','ml','l','tsp','tbsp','fl_oz','cup','pint','quart','gallon','each','dozen')),
  unit_word text check (unit_word is null or char_length(unit_word) <= 40),
  amount_approximate boolean not null default false,
  -- Base-unit equivalents (g, ml, each) for later matching.
  normalized_low numeric,
  normalized_high numeric,
  normalized_unit text check (normalized_unit in ('g', 'ml', 'each')),
  name text not null check (char_length(name) between 1 and 120),
  preparation text check (preparation is null or char_length(preparation) <= 120),
  -- null means free text: accepted and shown as unlinked.
  ingredient_id text references public.ingredients (id),
  unique (version_id, position)
);

create table public.recipe_steps (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references public.recipe_versions (id) on delete cascade,
  position integer not null check (position >= 1),
  instruction text not null check (char_length(instruction) between 1 and 1000),
  unique (version_id, position)
);

create index recipe_ingredients_ingredient_idx on public.recipe_ingredients (ingredient_id);

-- Read access follows the recipe: curated is open to signed-in users, private is
-- household-only. SECURITY DEFINER keeps child policies from re-entering RLS.
create function private.can_read_recipe(target uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.recipes r
    where r.id = target
      and (r.visibility = 'curated' or private.is_household_member(r.household_id))
  )
$$;

create function private.can_write_recipe(target uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.recipes r
    where r.id = target
      and r.visibility = 'private'
      and private.is_household_member(r.household_id)
  )
$$;

revoke all on function private.can_read_recipe(uuid) from public, anon;
revoke all on function private.can_write_recipe(uuid) from public, anon;
grant execute on function private.can_read_recipe(uuid) to authenticated;
grant execute on function private.can_write_recipe(uuid) to authenticated;

alter table public.recipes enable row level security;
alter table public.recipe_versions enable row level security;
alter table public.recipe_ingredients enable row level security;
alter table public.recipe_steps enable row level security;

revoke all on public.recipes, public.recipe_versions, public.recipe_ingredients,
  public.recipe_steps from public, anon, authenticated;
-- Versions, ingredient lines, and steps are insert-only: no update, no delete.
grant select, insert on public.recipes to authenticated;
grant update (current_version_id, archived_at, updated_at) on public.recipes to authenticated;
grant select, insert on public.recipe_versions, public.recipe_ingredients,
  public.recipe_steps to authenticated;

create policy recipes_select on public.recipes
  for select to authenticated
  using (visibility = 'curated' or private.is_household_member(household_id));
create policy recipes_insert_private on public.recipes
  for insert to authenticated
  with check (
    visibility = 'private'
    and private.is_household_member(household_id)
    and created_by = private.current_profile_id()
  );
create policy recipes_update_private on public.recipes
  for update to authenticated
  using (visibility = 'private' and private.is_household_member(household_id))
  with check (visibility = 'private' and private.is_household_member(household_id));

create policy recipe_versions_select on public.recipe_versions
  for select to authenticated using (private.can_read_recipe(recipe_id));
create policy recipe_versions_insert on public.recipe_versions
  for insert to authenticated
  with check (private.can_write_recipe(recipe_id) and created_by = private.current_profile_id());

create policy recipe_ingredients_select on public.recipe_ingredients
  for select to authenticated
  using (private.can_read_recipe((select v.recipe_id from public.recipe_versions v where v.id = version_id)));
create policy recipe_ingredients_insert on public.recipe_ingredients
  for insert to authenticated
  with check (private.can_write_recipe((select v.recipe_id from public.recipe_versions v where v.id = version_id)));

create policy recipe_steps_select on public.recipe_steps
  for select to authenticated
  using (private.can_read_recipe((select v.recipe_id from public.recipe_versions v where v.id = version_id)));
create policy recipe_steps_insert on public.recipe_steps
  for insert to authenticated
  with check (private.can_write_recipe((select v.recipe_id from public.recipe_versions v where v.id = version_id)));

commit;
