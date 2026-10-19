# Task 010: migration 0009 approval package (for the Portfolio PM)

Status: HISTORICAL as to this sentence: this package was prepared and independently reviewed, then APPROVED by the Portfolio PM (Class A, hosted-development only, 2026-10-14) and the migration was APPLIED once to hosted development on 2026-10-14 (15:52 UTC); see `010-hosted-verification-record.md`. It originally requested a Class A, hosted-development-only approval under T010-D4. It does not request production, release, a backfill, or any Class B change.

## 1. What is requested, and what is not

- Requested: approval to apply `packages/database/migrations/0009_equipment.sql` once to the hosted DEVELOPMENT Supabase project, by the Release Manager, in one transaction, after the preflight in section 7 passes, and to run the Task 010 hosted verification afterwards.
- Not requested: production or release; any `UPDATE`, `CHECK` on an existing table, destructive statement, backfill, or change to an existing policy, grant, constraint, trigger, function, or row (all Class B under T010-D4). None is present (section 3).
- Dependency order: 0009 depends on 0001 to 0008 being applied (it references `households`, `recipe_versions`, and the helper functions `private.is_household_member`, `private.can_read_recipe`, `private.can_write_recipe`, and it tags the 12 curated versions created by 0005).

## 2. Exact lineage (content hashes)

Product branch `task-010-intake`. Hashes are of file CONTENT, so they do not change when later commits touch other files. The apply must use exactly these blobs.

| File                                                 | git blob (SHA-1)                           | SHA-256                                                            |
| ---------------------------------------------------- | ------------------------------------------ | ------------------------------------------------------------------ |
| `0009_equipment.sql`                                 | `3e5dfc3671709ac5e43b632516612d9582803991` | `05ddc3cf34be6827ec87754b4ce64892e7c27d7adf4bd7f72eb52efdef774132` |
| `0009_equipment.down.sql`                            | `3b31979e8d1edfc39e83f5e1db6a3d5ad2590ad0` | `e7c3a11a012f5c8f44e7c2eac2e5775ccf204af44a80df3bafea3dbfba6a053b` |
| `0008_package_size.sql` (already applied; unchanged) | `e6ced601f079857ca49459b02a05290108f9e100` | `5fd031f888d0b6d360b3a7efcff0e73e11d433e47d80026e9916f2ece52d262a` |
| `0008_package_size.down.sql` (unchanged)             | `924489d05d0e4b828e79fbc3099a33ee60c68b47` | `7f6bed125e0300ad921b16d2a9b9a3f91da9218f6d35f000129de8003c625b38` |

- `git diff --stat main..HEAD -- packages/database/migrations` shows exactly two new files (`0009_equipment.sql`, `0009_equipment.down.sql`, 150 added lines) and no change to `0001` to `0008`. The migrations tree on `main` is `d0b640109f5e978ed168bedce6aaa6d14917d81a`; on the branch it differs only by the two new files (tree `c34be2ad486674558e4e10da8a63322df976f144` at product commit `589433b`).
- Final product commit after the code review and Gate 5 QA changes: `fdc95af` (CI run 38591763050 passed, draft PR #7). The migration blobs above were re-hashed at this commit and are unchanged; `git diff 21ac876..HEAD -- packages/database` is empty. Forced tests at this commit: domain 413, database 127, API 445 (1 skipped capture helper), web 212; `pnpm check`, `pnpm build`, and e2e (20) pass.

## 3. Statement-by-statement analysis of `0009_equipment.sql`

| #   | Statement                                                                                            | Effect                                                                                                                                                                                      | Touches existing objects?                                                                       |
| --- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| 1   | `begin;`                                                                                             | One transaction for everything below                                                                                                                                                        | no                                                                                              |
| 2   | `create table public.equipment_types (...)`                                                          | New shared reference table; `check` on its own `group_key` and `name`                                                                                                                       | no                                                                                              |
| 3   | `create table public.household_equipment (...)`                                                      | New; FK `household_id` to `households(id) on delete cascade`, FK to `equipment_types(id)`, `check (state in ...)`, `check (not preferred or state = 'have')`, primary key (household, type) | reads `households` only through a new FK (no change to it)                                      |
| 4   | `create table public.recipe_equipment (...)`                                                         | New; FK `version_id` to `recipe_versions(id) on delete cascade`, FK to `equipment_types(id)`, `check` on `requirement` and `source`, primary key (version, type)                            | references `recipe_versions` only through a new FK (no change to it)                            |
| 5   | three `alter table ... enable row level security`                                                    | Row security on the three NEW tables only                                                                                                                                                   | no                                                                                              |
| 6   | `revoke all on <3 new tables> from public, anon, authenticated`                                      | Removes default privileges on the NEW tables                                                                                                                                                | no                                                                                              |
| 7   | `grant select on equipment_types to authenticated`                                                   | Read-only reference data                                                                                                                                                                    | no                                                                                              |
| 8   | `grant select, insert, delete on household_equipment`; `grant update (state, preferred, updated_at)` | Household answers; column-level update                                                                                                                                                      | no                                                                                              |
| 9   | `grant select, insert on recipe_equipment to authenticated`                                          | Insert-only; NO update, NO delete                                                                                                                                                           | no                                                                                              |
| 10  | `create policy equipment_types_select_signed_in`                                                     | `using (true)` for `authenticated` (same shape as `ingredients`)                                                                                                                            | no                                                                                              |
| 11  | four `create policy household_equipment_*`                                                           | Member-scoped by `private.is_household_member(household_id)`                                                                                                                                | calls an existing function (unchanged)                                                          |
| 12  | `create policy recipe_equipment_select` / `_insert`                                                  | Select through `private.can_read_recipe(...)`; insert through `private.can_write_recipe(...)` AND `source = 'user'`                                                                         | calls existing functions (unchanged)                                                            |
| 13  | `insert into equipment_types` (24 rows)                                                              | New data in a new table                                                                                                                                                                     | no                                                                                              |
| 14  | `insert into recipe_equipment` (32 rows)                                                             | New data in a new table: project-authored, UNREVIEWED tags for the 12 curated versions (`source = 'curated_unreviewed'`); the version rows are not touched                                  | references existing version ids (must exist, else the transaction fails and nothing is applied) |
| 15  | `commit;`                                                                                            |                                                                                                                                                                                             |                                                                                                 |

Class B check (all absent, enforced by `packages/database/test/equipment.test.ts`, "only creates the three new tables..."): no `UPDATE` or `DELETE` statement, no `DROP`, no `TRUNCATE`, no `ALTER` of anything but the three new tables' row security, no trigger, no function, no `CHECK` on an existing table, no default-privilege change, no change to any existing policy, grant, or constraint, no backfill. The seed inserts are new data in new tables, not a backfill.

## 4. Local evidence (generated from a scratch PGlite database; the full catalog comparison is repeatable by the tests named in section 6)

Pre-0009 state = migrations 0001 to 0008. Applying 0009 produced:

- Removed or altered in ANY catalog view (tables, columns, table and column privileges, row security flags, policies, constraints, indexes, triggers, functions in `public` and `private`): NONE.
- Row hashes (`md5` of every row, ordered) of all 18 pre-existing public tables, including the 12 curated recipes with their ingredient lines and steps: IDENTICAL before and after.
- Added objects: 3 tables; 14 columns (all on the three tables); 3 primary-key indexes; 27 constraint entries (this count includes the NOT NULL entries the catalog lists), all on the three tables (the two foreign keys into existing tables are `household_equipment -> households` and `recipe_equipment -> recipe_versions`); 7 policies; row security enabled on exactly the three tables; no trigger; no function.
- Grants to `authenticated`: `equipment_types` SELECT; `household_equipment` SELECT, INSERT, DELETE and column-level UPDATE on `state`, `preferred`, `updated_at`; `recipe_equipment` SELECT, INSERT. NONE to `anon` or `PUBLIC`. (The `postgres` owner rows in the catalog are the table owner's implicit privileges, as for every table.)
- Seed counts: 24 `equipment_types`, 32 `recipe_equipment`, 0 rows with a source other than `curated_unreviewed`.
- Rollback: `0009_equipment.down.sql` then up then down again: the catalog snapshot after each down is IDENTICAL to the 0001 to 0008 snapshot, and all pre-existing row hashes are identical. Mid-migration failure injection (a failing statement before `commit`) leaves no new object. A missing curated version makes the migration fail loudly with nothing applied.

## 5. Grant and policy comparison with the existing patterns

| New table             | Pattern it copies                                                                | Same                                                                                                        | Different, and why                                                                                                                        |
| --------------------- | -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `equipment_types`     | `ingredients` (shared reference data, 0002)                                      | RLS on; `revoke all`; `grant select to authenticated`; policy `using (true)`                                | none                                                                                                                                      |
| `recipe_equipment`    | `recipe_ingredients` (version-bound, insert-only, 0004)                          | select via `private.can_read_recipe(...)`; insert via `private.can_write_recipe(...)`; no update, no delete | the insert policy also requires `source = 'user'`, so the API role cannot write curated provenance (ingredient lines have no such column) |
| `household_equipment` | `dietary_restrictions` / `shopping_list_items` (household-scoped, 0002 and 0006) | member-scoped by `private.is_household_member(household_id)`; column-level update grant                     | update grant covers `state`, `preferred`, `updated_at` only, so the household and type columns cannot be moved                            |

No existing policy, grant, or function is modified. The anonymous role has no privilege on any of the three tables (tested, including `equipment.types` through the API).

## 6. Local test results (forced past the Turborepo cache; final figures at `fdc95af`)

- `pnpm check`: lint, typecheck, and format pass.
- `pnpm turbo run test --force`: domain 413, database 127, API 445 (1 skipped capture helper), web 212: all pass (final counts at `fdc95af`; the earlier 444 and 206 were at `589433b`, before the review fixes added tests).
- `pnpm build`: passes. `pnpm --filter @smartpantry/web e2e`: 20 passed.
- Migration tests: `packages/database/test/equipment.test.ts` (17 tests: additive scan, catalog diff, row hashes, round trip twice, failure injection, missing-curated-version failure, seed equals domain constants, grant matrix, anonymous denial, cross-household RLS, requirement insert rules, insert-only, cascade).
- Mutation sanity: six deliberate breakages (unknown treated as blocked, filter ignored, equipment check skipped for exclusion hits, copy keeping curated provenance, an extra UPDATE grant on `recipe_equipment`, always-write upsert) were each caught by a failing test and reverted.

## 7. Hosted application plan (executed 2026-10-14 after the approval; results in `010-hosted-verification-record.md`)

1. Preflight (read-only): confirm 0001 to 0008 applied, the three new tables and any `equipment` objects absent, the 12 curated versions present, and record snapshots (catalog views and row hashes of every pre-existing table) with SHA-256 of each.
2. Apply `0009_equipment.sql` once, in one transaction, by the direct connection. On any unexpected result: stop, no retry, no repair, report. No `0009_equipment.down.sql` on hosted unless the PM directs a rollback.
3. Post-checks: 3 tables, 24 and 32 rows, grant matrix from `information_schema`, policies, anonymous denial including a `recipe_equipment` insert for a curated version, cross-household denial, pre-existing snapshots and row hashes identical.
4. Task 010 hosted verification (Gate 6): the filter on real data through the direct and a confirmed Session pooler, the signed-in Chrome pass (including keyboard-only and focus visibility), the equivalence of suggestions for a household with no equipment records, and exact cleanup counts proving the 32 curated tag rows are untouched. R7 (transaction-mode pooling untested) still blocks any deployment using it. No VoiceOver run is requested (R6).

## 8. Residual risks tied to this migration

- Low: the database does not limit a recipe version to 20 requirements or stop a household member from adding a requirement row to an OLDER version of their own recipe by direct SQL; the API validates every supported path (same insert-only pattern as `recipe_ingredients`; recorded under `H-R1-3`).
- Low: curated tags are project-authored and unreviewed content; the D6 founder review gate is NOT satisfied and the UI says so.
- Unchanged and carried: R1 to R7.

## 9. Decision requested

Approve or withhold hosted-development application of exactly the blobs in section 2, Class A, under T010-D4. Record the decision in `delivery/status.md` ("Recorded approvals") before the Release Manager applies.
