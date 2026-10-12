-- Removes the seeded ingredients (pantry_items rows linking to them must be gone or unlinked first).
begin;
update public.pantry_items set ingredient_id = null where ingredient_id is not null;
delete from public.ingredients;
commit;
