-- Task 011: barcode catalog cache, provider budget counters, and the narrow server-side writer.
-- One transaction; see 0010_catalog.down.sql for rollback.
-- Strictly additive: THREE NEW tables and THREE NEW functions in the private schema. No change to any
-- existing table, column, row, policy, grant, constraint, trigger, or function, no UPDATE or backfill of
-- existing data, and no CHECK on an existing table (the CHECKs below belong to the new tables). The only
-- coupling to an existing object is one foreign key FROM catalog_household_hours TO public.households
-- (which adds that table's internal referential-integrity triggers; nothing about households changes).
-- No new role, no extension.
-- The catalog is product data only: no household, user, session, or raw provider payload column.
-- Writers: the three functions below, and nothing else. No API role has INSERT, UPDATE, or DELETE on any
-- of the three tables, and NO role is granted EXECUTE on the functions: only their owner (the server's
-- existing privileged connection) can call them. Any EXECUTE grant to an API role later is a new
-- decision, not a fix: a function cannot verify that a product is true.
begin;

create table public.catalog_products (
  gtin14 text primary key check (gtin14 ~ '^[0-9]{14}$'),
  status text not null check (status in ('found', 'not_found')),
  -- A pattern, not a list, so a second adapter needs no schema change.
  provider text not null check (provider ~ '^[a-z0-9_]{1,32}$'),
  source_id text check (source_id is null or char_length(source_id) between 1 and 40),
  name text check (name is null or (char_length(name) between 1 and 120 and name !~ '[[:cntrl:]]')),
  brand text check (brand is null or (char_length(brand) between 1 and 120 and brand !~ '[[:cntrl:]]')),
  -- The provider's own package-size text, trimmed.
  package_text text check (
    package_text is null or (char_length(package_text) between 1 and 60 and package_text !~ '[[:cntrl:]]')
  ),
  -- Set only when the domain conversion is exact.
  package_value numeric check (package_value is null or package_value > 0),
  package_unit text check (package_unit is null or package_unit in ('g', 'ml')),
  source_modified_on date,
  -- Truncated to the UTC hour by private.catalog_store, so exact lookup times are not readable.
  observed_at timestamptz not null,
  expires_at timestamptz not null,
  check (expires_at > observed_at),
  check ((package_value is null) = (package_unit is null)),
  check (package_value is null or package_text is not null),
  check (
    (status = 'found' and source_id is not null and name is not null)
    or (
      status = 'not_found'
      and source_id is null and name is null and brand is null and package_text is null
      and package_value is null and package_unit is null and source_modified_on is null
    )
  )
);

-- The global provider budget: one row per UTC hour. Counts only; no barcode, no user.
create table public.catalog_budget_hours (
  hour_start timestamptz primary key,
  lookups integer not null default 0 check (lookups >= 0),
  tripped_until timestamptz
);

-- The per-household cap. Counts only; no barcode, no user.
create table public.catalog_household_hours (
  household_id uuid not null references public.households (id) on delete cascade,
  hour_start timestamptz not null,
  lookups integer not null default 0 check (lookups >= 0),
  primary key (household_id, hour_start)
);

alter table public.catalog_products enable row level security;
alter table public.catalog_budget_hours enable row level security;
alter table public.catalog_household_hours enable row level security;

revoke all on public.catalog_products, public.catalog_budget_hours, public.catalog_household_hours
  from public, anon, authenticated;
-- Shared reference data: read-only for every signed-in user, same shape as public.ingredients.
-- The counter tables have no grant and no policy for any API role.
grant select on public.catalog_products to authenticated;

create policy catalog_products_select_signed_in on public.catalog_products
  for select to authenticated using (true);

-- Reserves one provider call against the household cap and the global hourly budget, atomically.
-- Returns ok, tripped, household_cap, or global_cap. The conditional upsert is the atomic
-- increment-and-check: row locks serialize concurrent callers and a count never passes its cap.
create function private.catalog_reserve(
  p_household uuid,
  p_now timestamptz,
  p_household_cap integer,
  p_global_cap integer
) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hour timestamptz;
  v_rows integer;
begin
  if p_household is null or p_now is null or p_household_cap is null or p_global_cap is null then
    raise exception 'catalog_reserve: null argument' using errcode = '22023';
  end if;
  if p_household_cap not between 1 and 10000 or p_global_cap not between 1 and 10000 then
    raise exception 'catalog_reserve: cap out of range' using errcode = '22023';
  end if;
  if not exists (select 1 from public.households h where h.id = p_household) then
    raise exception 'catalog_reserve: unknown household' using errcode = '22023';
  end if;
  v_hour := date_trunc('hour', p_now, 'UTC');

  -- Counter rows older than 48 hours are dropped (new tables only; at most 100 rows each per call).
  delete from public.catalog_household_hours
    where ctid in (
      select c.ctid from public.catalog_household_hours c
      where c.hour_start < v_hour - interval '48 hours' limit 100
    );
  delete from public.catalog_budget_hours
    where ctid in (
      select c.ctid from public.catalog_budget_hours c
      where c.hour_start < v_hour - interval '48 hours' limit 100
    );

  if exists (select 1 from public.catalog_budget_hours b where b.tripped_until > p_now) then
    return 'tripped';
  end if;

  insert into public.catalog_household_hours as h (household_id, hour_start, lookups)
    values (p_household, v_hour, 1)
    on conflict (household_id, hour_start)
    do update set lookups = h.lookups + 1 where h.lookups < p_household_cap;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    return 'household_cap';
  end if;

  insert into public.catalog_budget_hours as b (hour_start, lookups)
    values (v_hour, 1)
    on conflict (hour_start)
    do update set lookups = b.lookups + 1 where b.lookups < p_global_cap;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    -- The global budget is spent: give back the household slot taken above.
    update public.catalog_household_hours h set lookups = h.lookups - 1
      where h.household_id = p_household and h.hour_start = v_hour;
    return 'global_cap';
  end if;

  return 'ok';
end;
$$;

-- Records that the provider answered 429: refuse further lookups for one hour (the provider's own block).
create function private.catalog_trip(p_now timestamptz) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hour timestamptz;
begin
  if p_now is null then
    raise exception 'catalog_trip: null argument' using errcode = '22023';
  end if;
  v_hour := date_trunc('hour', p_now, 'UTC');
  insert into public.catalog_budget_hours as b (hour_start, lookups, tripped_until)
    values (v_hour, 0, p_now + interval '1 hour')
    on conflict (hour_start)
    do update set tripped_until = greatest(b.tripped_until, excluded.tripped_until);
end;
$$;

-- Stores one normalized provider answer (found or not found). Last write wins. Timestamps are truncated
-- to the UTC hour. Table constraints validate every column; this adds the argument rules they cannot.
create function private.catalog_store(
  p_gtin14 text,
  p_status text,
  p_provider text,
  p_source_id text,
  p_name text,
  p_brand text,
  p_package_text text,
  p_package_value numeric,
  p_package_unit text,
  p_source_modified_on date,
  p_observed_at timestamptz,
  p_expires_at timestamptz
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_observed timestamptz;
  v_expires timestamptz;
begin
  if p_gtin14 is null or p_status is null or p_provider is null
     or p_observed_at is null or p_expires_at is null then
    raise exception 'catalog_store: null argument' using errcode = '22023';
  end if;
  if p_expires_at <= p_observed_at or p_expires_at > p_observed_at + interval '31 days' then
    raise exception 'catalog_store: expiry out of range' using errcode = '22023';
  end if;
  v_observed := date_trunc('hour', p_observed_at, 'UTC');
  v_expires := date_trunc('hour', p_expires_at, 'UTC');
  if v_expires <= v_observed then
    raise exception 'catalog_store: expiry out of range' using errcode = '22023';
  end if;

  insert into public.catalog_products as c (
    gtin14, status, provider, source_id, name, brand, package_text, package_value, package_unit,
    source_modified_on, observed_at, expires_at
  ) values (
    p_gtin14, p_status, p_provider, p_source_id, p_name, p_brand, p_package_text, p_package_value,
    p_package_unit, p_source_modified_on, v_observed, v_expires
  )
  on conflict (gtin14) do update set
    status = excluded.status,
    provider = excluded.provider,
    source_id = excluded.source_id,
    name = excluded.name,
    brand = excluded.brand,
    package_text = excluded.package_text,
    package_value = excluded.package_value,
    package_unit = excluded.package_unit,
    source_modified_on = excluded.source_modified_on,
    observed_at = excluded.observed_at,
    expires_at = excluded.expires_at;

  -- Not-found rows expired more than 7 days ago are dropped, so enumerating valid check digits cannot
  -- grow the table without bound (new table only; at most 50 rows per call).
  delete from public.catalog_products
    where ctid in (
      select c.ctid from public.catalog_products c
      where c.status = 'not_found' and c.expires_at < v_observed - interval '7 days' limit 50
    );
end;
$$;

-- No grant to anyone: only the owner (the server's existing privileged connection) can execute these.
revoke all on function private.catalog_reserve(uuid, timestamptz, integer, integer)
  from public, anon, authenticated, service_role;
revoke all on function private.catalog_trip(timestamptz)
  from public, anon, authenticated, service_role;
revoke all on function private.catalog_store(
  text, text, text, text, text, text, text, numeric, text, date, timestamptz, timestamptz
) from public, anon, authenticated, service_role;

commit;
