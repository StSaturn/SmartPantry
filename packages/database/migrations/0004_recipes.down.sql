-- Rollback for 0004_recipes.sql, in one transaction.
-- Reverses: the four recipe tables (and all recipe data), and the two recipe
-- access helper functions. Hardened default privileges are intentionally kept.
begin;
drop table public.recipe_steps;
drop table public.recipe_ingredients;
alter table public.recipes drop constraint recipes_current_version_fkey;
drop table public.recipe_versions;
drop table public.recipes;
drop function private.can_write_recipe(uuid);
drop function private.can_read_recipe(uuid);
commit;
