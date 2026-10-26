-- Task 019: idempotency for adding recipe lines to the shopping list.
-- One transaction; see 0011_shopping_add_requests.down.sql for rollback.
-- Strictly additive: one new table with its policies and grants. No existing table, column,
-- policy, grant, or constraint is changed. A record holds the client's key, a hash of the request,
-- and the two result counts, never list contents. It is history: no update, no delete, and it goes
-- with its household.
begin;

create table public.shopping_add_requests (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  idempotency_key uuid not null,
  -- SHA-256 hex of the canonical request (recipe, servings, sorted unique positions).
  request_fingerprint text not null check (request_fingerprint ~ '^[0-9a-f]{64}$'),
  added integer not null check (added between 0 and 60),
  merged integer not null check (merged between 0 and 60),
  created_by uuid not null references public.user_profiles (id),
  created_at timestamptz not null default now(),
  unique (household_id, idempotency_key),
  check (added + merged <= 60)
);

alter table public.shopping_add_requests enable row level security;
revoke all on public.shopping_add_requests from public, anon, authenticated;
grant select, insert on public.shopping_add_requests to authenticated;

create policy shopping_add_requests_select on public.shopping_add_requests
  for select to authenticated using (private.is_household_member(household_id));
create policy shopping_add_requests_insert on public.shopping_add_requests
  for insert to authenticated
  with check (
    private.is_household_member(household_id)
    and created_by = private.current_profile_id()
  );

commit;
