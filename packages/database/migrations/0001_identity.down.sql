-- Rollback for 0001_identity.sql, in one transaction.
--
-- Reverses: all tables created by the migration (and with them their indexes,
-- policies, grants, and data), the three private functions, and the `private`
-- schema.
--
-- Deliberately does NOT reverse: the hardened default privileges (no implicit
-- grants on new tables/sequences/functions, no PUBLIC execute on new
-- functions). Restoring them would re-open implicit exposure; a database that
-- had this migration applied keeps the safer defaults. Re-applying the forward
-- migration after a rollback is safe (the revokes are idempotent).
begin;
drop table if exists public.inventory_events;
drop table if exists public.storage_locations;
drop table if exists public.food_dislikes;
drop table if exists public.dietary_restrictions;
drop table if exists public.preference_profiles;
drop table if exists public.household_members;
drop table if exists public.households;
drop table if exists public.user_profiles;
drop function if exists private.provision_account();
drop function if exists private.is_household_member(uuid);
drop function if exists private.current_profile_id();
drop schema if exists private;
commit;
