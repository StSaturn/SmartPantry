-- Task 009: package size on pantry items (fullness bands in calculations).
-- One transaction; see 0008_package_size.down.sql for rollback.
-- Strictly additive: four nullable columns on public.pantry_items and ONE new column-level
-- UPDATE grant for exactly those columns. No default, no NOT NULL, no CHECK, no backfill, no
-- index, no rewrite, and no change to any existing column, row, policy, grant, constraint,
-- trigger, or household boundary. Existing rows keep null (no package size).
-- Table-level INSERT is already granted (0002), so inserting the new columns needs nothing;
-- row-level policies are table-level and cover the new columns unchanged.
-- Values are validated by the API and domain, not by the database (own-household direct SQL could
-- store a nonsense size: recorded as a Low residual risk in the Task 009 design note).
begin;

alter table public.pantry_items
  add column package_size_value numeric,
  add column package_size_unit text,
  add column package_size_display_unit text,
  add column package_size_text text;

grant update (package_size_value, package_size_unit, package_size_display_unit, package_size_text)
  on public.pantry_items to authenticated;

commit;
