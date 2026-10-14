-- Rollback for 0009_equipment.sql, in one transaction.
-- Reverses: the three equipment tables (and all equipment data written since). Touches nothing else.
-- Must run before the 0004 rollback (recipe_equipment references recipe_versions).
begin;
drop table public.recipe_equipment;
drop table public.household_equipment;
drop table public.equipment_types;
commit;
