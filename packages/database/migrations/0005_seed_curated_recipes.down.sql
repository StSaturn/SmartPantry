-- Removes the curated prototype recipes (versions, ingredient lines, and steps cascade).
begin;
update public.recipes set current_version_id = null where visibility = 'curated';
delete from public.recipes where visibility = 'curated';
commit;
