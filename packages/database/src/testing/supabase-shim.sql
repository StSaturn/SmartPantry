-- Minimal stand-in for the parts of Supabase the migration depends on, so the
-- real migration and RLS can be tested on plain PostgreSQL (PGlite).
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
grant usage on schema public to anon, authenticated, service_role;
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'sub', '')::uuid
$$;
grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
-- Supabase's default privileges: public tables are auto-granted to API roles.
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
