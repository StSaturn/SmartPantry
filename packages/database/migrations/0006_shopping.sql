-- Task 007: one active shopping list per household and its items.
-- One transaction; see 0006_shopping.down.sql for rollback.
begin;

create table public.shopping_lists (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null unique references public.households (id) on delete cascade,
  status text not null default 'active' check (status in ('active')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, household_id)
);

create table public.shopping_list_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  list_id uuid not null,
  name text not null check (char_length(name) between 1 and 120),
  -- null means free text: accepted and shown as unlinked.
  ingredient_id text references public.ingredients (id),
  -- Normalized to the base unit (g, ml, each); decimal, never float. Null = no amount.
  quantity_value numeric check (quantity_value is null or quantity_value >= 0),
  quantity_unit text check (quantity_unit in ('g', 'ml', 'each')),
  unit_word text check (unit_word is null or char_length(unit_word) <= 40),
  approximate boolean not null default false,
  -- What the user typed for a manual item or an edit, kept as written.
  original_text text not null default '' check (char_length(original_text) <= 100),
  checked boolean not null default false,
  checked_at timestamptz,
  edited boolean not null default false,
  -- Recipes and servings that contributed: [{recipeId, title, servings}].
  sources jsonb not null default '[]'::jsonb,
  created_by uuid not null references public.user_profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((quantity_value is null) = (quantity_unit is null)),
  foreign key (list_id, household_id) references public.shopping_lists (id, household_id) on delete cascade
);
create index shopping_list_items_list_idx on public.shopping_list_items (list_id, checked);

alter table public.shopping_lists enable row level security;
alter table public.shopping_list_items enable row level security;

revoke all on public.shopping_lists, public.shopping_list_items from public, anon, authenticated;
grant select, insert on public.shopping_lists to authenticated;
grant update (updated_at) on public.shopping_lists to authenticated;
-- List items are transient (unlike inventory history), so removing and clearing are allowed.
grant select, insert, delete on public.shopping_list_items to authenticated;
grant update (name, ingredient_id, quantity_value, quantity_unit, unit_word, approximate,
  original_text, checked, checked_at, edited, sources, updated_at)
  on public.shopping_list_items to authenticated;

create policy shopping_lists_select on public.shopping_lists
  for select to authenticated using (private.is_household_member(household_id));
create policy shopping_lists_insert on public.shopping_lists
  for insert to authenticated with check (private.is_household_member(household_id));
create policy shopping_lists_update on public.shopping_lists
  for update to authenticated
  using (private.is_household_member(household_id))
  with check (private.is_household_member(household_id));

create policy shopping_list_items_select on public.shopping_list_items
  for select to authenticated using (private.is_household_member(household_id));
create policy shopping_list_items_insert on public.shopping_list_items
  for insert to authenticated
  with check (private.is_household_member(household_id) and created_by = private.current_profile_id());
create policy shopping_list_items_update on public.shopping_list_items
  for update to authenticated
  using (private.is_household_member(household_id))
  with check (private.is_household_member(household_id));
create policy shopping_list_items_delete on public.shopping_list_items
  for delete to authenticated using (private.is_household_member(household_id));

commit;
