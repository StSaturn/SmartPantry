-- Rollback for 0007_cooking.sql, in one transaction.
-- Reverses: cooking_records and the inventory_events link column, index, and foreign key.
-- Data loss on rollback: all cooking records, and the link from events to a cook. The
-- consume and correct events written by cooks stay in the trail, so item history remains valid.
begin;
alter table public.inventory_events drop constraint inventory_events_cooking_household_fkey;
drop index if exists public.inventory_events_cooking_idx;
alter table public.inventory_events drop column cooking_record_id;
drop table public.cooking_records;
commit;
