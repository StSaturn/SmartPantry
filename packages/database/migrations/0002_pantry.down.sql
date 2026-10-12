-- Rollback for 0002_pantry.sql, in one transaction.
-- Reverses: pantry_items, the ingredients table, the added inventory_events
-- columns/constraints (event rows that reference pantry items are deleted first,
-- because their link cannot survive), and the storage_locations composite key.
begin;
delete from public.inventory_events where pantry_item_id is not null;
alter table public.inventory_events drop constraint inventory_events_item_household_fkey;
alter table public.inventory_events drop constraint inventory_events_event_type_check;
delete from public.inventory_events where event_type = 'restore';
alter table public.inventory_events
  add constraint inventory_events_event_type_check check (
    event_type in ('add', 'adjust', 'consume', 'move', 'expire', 'archive', 'correct'));
drop index if exists public.inventory_events_item_idx;
alter table public.inventory_events
  drop column reverts_event_id,
  drop column payload,
  drop column pantry_item_id;
drop table public.pantry_items;
alter table public.storage_locations drop constraint storage_locations_id_household_key;
drop table public.ingredients;
commit;
