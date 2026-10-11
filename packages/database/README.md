# Database package

Schema, SQL migrations, and RLS policies for Smart Pantry (PostgreSQL on Supabase).

- `migrations/NNNN_name.sql` is authoritative, with a paired `.down.sql`.
- `src/schema.ts` mirrors it for typed Drizzle queries. `numeric` columns are strings.
- `src/session.ts`: `withUserScope` runs a transaction as role `authenticated`
  with the user's JWT claims so RLS applies; `provisionAccount` is the
  idempotent first-sign-in call.
- `src/testing`: PGlite-based test database with a minimal Supabase shim
  (`auth.users`, `auth.uid()`, API roles) and fake `example.test` users.

## Conventions

- Every household-owned table has `household_id` and RLS keyed on
  `private.is_household_member(household_id)`.
- New tables get no grants by default (default privileges are revoked in
  migration 0001). Add explicit grants and policies in the migration that
  creates the table.
- Email addresses live only in `auth.users`; profiles do not copy them.

## Applying migrations

Apply `migrations/0001_identity.sql` to the Supabase project (SQL editor, or
`supabase db push` after `supabase link`). Roll back with the `.down.sql` file.
