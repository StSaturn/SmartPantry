-- Rollback for 0010_catalog.sql, in one transaction.
-- Reverses: the three catalog functions and the three catalog tables (and the cache and counter rows
-- written since; they are only a cache and counts). Touches nothing else.
begin;
drop function private.catalog_store(
  text, text, text, text, text, text, text, numeric, text, date, timestamptz, timestamptz
);
drop function private.catalog_trip(timestamptz);
drop function private.catalog_reserve(uuid, timestamptz, integer, integer);
drop table public.catalog_household_hours;
drop table public.catalog_budget_hours;
drop table public.catalog_products;
commit;
