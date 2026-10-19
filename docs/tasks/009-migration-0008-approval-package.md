# Task 009: migration 0008 approval package for the Portfolio PM

> HISTORICAL: this was the request to the Portfolio PM before the hosted apply. The Portfolio PM APPROVED it on 2026-10-13 (recorded in `delivery/status.md`), the migration was applied ONCE to hosted development on 2026-10-14 and not reapplied, and the product lineage was later renewed by the delta audit (`009-delta-audit-package.md`). The text below is kept as written.

Request: approve or refuse migration `0008_package_size` as Class A for the HOSTED DEVELOPMENT project only, under the founder's delegation T009-D5 (2026-10-13). Nothing is applied to any hosted database until this approval is recorded in the "Recorded approvals" table of `../delivery/status.md`. The Release Manager does not apply, and does not run `0008_package_size.down.sql` on hosted, without it.

## Exact lineage (approval is void if any of these change)

Commit under review: product code `0c4f41dcd91c98d5c440acc2326e48a0b7c8c3b1` on branch `task-009-intake` (head after documentation: see `git log`; later commits are documentation only). Gate 5 (Independent QA, with a separate approver) passed at this product code. CI is recorded in the task file.

| Item                                                                 | Git object at `0c4f41d`                         |
| -------------------------------------------------------------------- | ----------------------------------------------- |
| `packages/database/migrations/0008_package_size.sql`                 | blob `e6ced601f079857ca49459b02a05290108f9e100` |
| `packages/database/migrations/0008_package_size.down.sql`            | blob `924489d05d0e4b828e79fbc3099a33ee60c68b47` |
| `packages/database/migrations/`                                      | tree `d0b640109f5e978ed168bedce6aaa6d14917d81a` |
| `packages/database/migrations/0007_cooking.sql` (unchanged, applied) | blob `273b7b7547d42d9d815d4293d8ee57a1472ecd9b` |
| `packages/api/src/cooking.ts` (unchanged)                            | blob `f210385f4f6057b0666d0eaf328524653646f068` |
| `packages/domain/src/cooking.ts` (unchanged)                         | blob `482ae644ca2672d178d254f168fb64c9b2494e83` |
| `packages/domain/src`                                                | tree `b4260759f7c83edb8df3cd7758af7eedabcac7a8` |
| `packages/api/src`                                                   | tree `23ee064c08d0b8219dae6abb429d16e1b3cb6b2d` |
| `packages/database/src`                                              | tree `2a30286c496ff8575b6e84e2f2dc77677e441129` |
| `apps/web/app`                                                       | tree `550649b9fcbf09a21bd8be12e2704a03f4a72dbf` |
| `apps/web/components`                                                | tree `7b2596b4dcad1a42c296b6bf1e4e970686c61da9` |
| `apps/web/lib`                                                       | tree `e598cb79b9b4873e1a1d0c48a714e71270ff99e0` |

`git diff --name-only main 0c4f41d -- packages/database/migrations` lists exactly the two 0008 files. Migrations 0001 to 0007 (all 14 files) are byte-identical to `main`.

Check before applying: for each path, `git rev-parse <candidate>:<path>` equals the value above. Documentation-only commits and an ordinary merge commit do not void the approval while those hashes stay identical.

## The migration, statement by statement

`0008_package_size.sql` is one transaction (`begin; ... commit;`) with exactly two statements between them:

1. `alter table public.pantry_items add column package_size_value numeric, add column package_size_unit text, add column package_size_display_unit text, add column package_size_text text;` Four nullable columns, no default, no `NOT NULL`, no `CHECK`, no index, no backfill. Postgres 17.11 (the hosted version recorded for Task 008) adds nullable columns without rewriting the table; the table is empty on hosted development apart from founder-free test data (0 pantry items recorded at the last baseline).
2. `grant update (package_size_value, package_size_unit, package_size_display_unit, package_size_text) on public.pantry_items to authenticated;` One column-level grant, for the four new columns only.

Nothing else: no `drop`, `delete`, `update`, `truncate`, `revoke`, `create policy`, `create trigger`, `create index`, `create function`, or `create table`. Existing policies are table-level and cover the new columns unchanged. Table-level `INSERT` was granted in 0002, so inserting the new columns needs no new grant.

## Check against the T009-D5 limits

| Founder limit                                               | Result                                                                                                                |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Additive and non-destructive only                           | Yes: four new nullable columns and one grant; no drop or rewrite                                                      |
| Hosted development only; no production migration or release | Yes: no production environment exists; none is touched                                                                |
| No backfill                                                 | Yes: existing rows keep null; a test hashes every pre-0008 column before and after                                    |
| No change to existing policies                              | Yes: policy snapshot (`pg_policy`) identical before and after                                                         |
| No change to existing grants                                | Yes by the catalog diff (see the interpretation below)                                                                |
| No change to existing constraints                           | Yes: constraint snapshot identical; the migration adds no `CHECK`, so the design's split trigger is not fired         |
| No change to household boundaries                           | Yes: row-level security unchanged; a cross-household update of the new columns updates zero rows; anonymous is denied |

Interpretation for the Portfolio PM to record (design amendment A13): the one new column-level `UPDATE` grant covers only the four new columns, is not a change to any existing grant (every pre-existing column privilege and table privilege is identical before and after), and does not change who can read or write existing data. It is a new grant for new objects, which the Class A definition in `phase-gates.md` allows. It must not be turned into a table-level grant. If the Portfolio PM reads "changes to existing grants" more widely than this, the migration is Class B and stops for the founder.

Residual (own household only, like R2): the database does not constrain package-size values, so a member writing SQL directly could store a nonsense size for their own items. Every supported write path validates in the API and domain. Recorded as a Low residual risk; column `CHECK`s are a later, separately approved hardening.

## Rollback evidence (local; the down migration is not run on hosted)

`0008_package_size.down.sql` drops the four columns in one transaction (their column grants go with them). It loses only package sizes written after 0008 was applied. Tested locally, all passing at `0c4f41d` (implementer's `package-size.test.ts` and QA-authored `qa-package-size.test.ts`, 14 tests):

- strict additive scan of the SQL text (one alter, four added columns, one grant, none of the forbidden statements);
- catalog and row diff on a database holding Task 008 cooks: exactly four new columns (all nullable, no default) and exactly the four new column privileges for `authenticated`; none for `anon` or `PUBLIC`; table privileges, policies, constraints, triggers, and `private` function ACLs identical; existing rows byte-identical and the new columns null;
- down then up again with package sizes and cooks present: cooks and old columns survive; events unchanged;
- applying twice, or rolling back twice, fails without changing anything;
- injected failure at three different points of the up and of the down leaves nothing behind;
- authorization on the new columns: own-household update works; another household updates zero rows; anonymous is denied; a non-granted column is still not updatable;
- the Task 008 integrity triggers still hold with 0008 applied: a complete cook and undo commit; forged cooks and forged undos are refused (positive and negative controls).

Hosted rollback, if an apply misbehaves, is NOT run unless the Portfolio PM approves first (abort rule A4 of the hosted script).

## Hosted plan, in order (from `009-hosted-verification-script.md`)

Preflight read-only: migrations 0001 to 0007 present, 0008 absent (no `package_size_*` column), Postgres version, no idle transactions, BEFORE counts and catalog snapshots, 12 curated recipes checksum. Then apply the file exactly as committed, once, in one transaction; post-apply snapshot compare (four columns, four column privileges, everything else identical); then the isolated-household checks, concurrency on the direct and a PROVEN Session pooler connection, the signed-in Chrome pass, the manual VoiceOver pass with the database verification before cleanup, and exact cleanup. Any unexpected apply result stops with no retry and no manual repair.

## What the Portfolio PM is asked to record

1. Approval (or refusal) of `0008_package_size` as Class A for hosted development, naming the blobs above, in the "Recorded approvals" table.
2. The A13 grant interpretation above.
3. Acceptance of the Low residual risk about unvalidated direct-SQL package sizes.
4. Confirmation that a genuine Session pooler connection string must be supplied before the concurrency section runs (the Task 008 value was a direct connection with a template placeholder filled in memory; the script requires proof of a pooler host first).
