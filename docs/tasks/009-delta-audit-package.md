# Task 009: focused Portfolio PM delta audit package (reopened Implementation)

Request: audit the product-code delta since the lineage approved on 2026-10-13 (`0c4f41d`), and renew approval for Closure review. Migration `0008_package_size` is already applied to hosted development (once, 2026-10-14) and is NOT being reapplied or edited. Nothing in this document contains a credential, token, link, or session value.

## What changed since `0c4f41d` and why

Hosted Verification found blocking defect 7.6: pantry mutations set no lock timeout, so a request blocked behind a held row lock waited without limit (observed about 8.2 s, then applied, on both the direct connection and the Session pooler), although the design promised a retryable `BUSY` after about five seconds. The Portfolio PM classified it as blocking and reopened Implementation, with two Low UI fixes. The fix, product commit `ff88105`; repository head at the time of writing includes only tests and documents after it.

Product files changed (the only ones, versus `0c4f41d`; 43 insertions, 12 deletions):

| File                                    | Change                                                                                                                                                                                                                                                                                                        |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/api/src/pantry.ts`            | the shared `lockItem` sets `set local lock_timeout = '5s'` before the `for update` wait and maps a lock timeout (SQLSTATE 55P03) to `CONFLICT BUSY`; used by update, adjust, archive, restore, undo, reconcile; exports `lockItem` and `isLockTimeout` for tests; `create` takes no row lock and is unchanged |
| `packages/domain/src/pantry.ts`         | `describeStoredQuantity`: a confirmed empty reads "Empty" and is not approximate                                                                                                                                                                                                                              |
| `apps/web/components/pantry-review.tsx` | a successful adjustment closes the form and clears the typed amount, fullness, and tick; a refused save keeps what was typed; `run()` returns whether the write was saved                                                                                                                                     |

Unchanged and pinned: `packages/api/src/cooking.ts`, `packages/domain/src/cooking.ts`, every migration 0001 to 0008, `packages/database/src`, `apps/web/app`, `apps/web/lib`.

## Proof that both migration blobs are unchanged

| Object                           | Approved value                                  | Value at the audited head |
| -------------------------------- | ----------------------------------------------- | ------------------------- |
| `0008_package_size.sql`          | blob `e6ced601f079857ca49459b02a05290108f9e100` | identical                 |
| `0008_package_size.down.sql`     | blob `924489d05d0e4b828e79fbc3099a33ee60c68b47` | identical                 |
| `packages/database/migrations/`  | tree `d0b640109f5e978ed168bedce6aaa6d14917d81a` | identical                 |
| `packages/database/src`          | tree `2a30286c496ff8575b6e84e2f2dc77677e441129` | identical                 |
| `apps/web/app`                   | tree `550649b9fcbf09a21bd8be12e2704a03f4a72dbf` | identical                 |
| `apps/web/lib`                   | tree `e598cb79b9b4873e1a1d0c48a714e71270ff99e0` | identical                 |
| `packages/api/src/cooking.ts`    | blob `f210385f4f6057b0666d0eaf328524653646f068` | identical                 |
| `packages/domain/src/cooking.ts` | blob `482ae644ca2672d178d254f168fb64c9b2494e83` | identical                 |

New trees for the changed paths (the new lineage): `packages/api/src` `3c6bcf1b75b5dc3c5456c04d8ec9be0afa7a45f1`, `packages/domain/src` `a214c172fa1c4e624eb8d3b9b24580e3c882478b`, `apps/web/components` `16d9342a795686d82b12ec25d62383bb6bf9d72a`. Re-check with `git rev-parse <commit>:<path>`.

## Independent review of the change

- Technical Lead (separate session): Approve, no required changes. Coverage complete: all six covered mutations go through `lockItem`; `create`, `lockItemRead`, `shopping`, `recipes`, `suggestions`, and `preferences` take no pantry row lock. One Low note: the five second setting stays active for the rest of the transaction after the first lock, so a later lock wait in the same transaction (very unlikely) would surface as a raw timeout, still rolling back safely.
- Independent QA verification (separate session, wrote none of the fix): no Critical, High, Medium, or Low finding (three Info notes). It added 42 tests of its own (19 lock-timeout, 15 closed-form, 8 known-empty) and ran nine mutants, each killed and restored.
- Gate 5 approver (a third session): Approve with changes; the QA-authored tests count as evidence; the doc record and one test strengthening (the original error must propagate for non-lock errors, now made) were the only changes.

## Test results

Local gates at head: `pnpm check` pass; tests domain 386, database 110, API 398, web 174 (forced, no cache); `pnpm build` pass; Playwright 19 of 19. Regression tests for the defect: ten tests in `packages/api/test/lock-timeout.test.ts` plus nineteen independent QA tests; two mutants of `lockItem` (remove the setting; remove the mapping) are killed. PGlite has one connection, so the real five second wait is proven only by the hosted run below.

## Hosted rerun evidence (final run, product code `ff88105`, serial)

Record: `009-hosted-verification-record.md`. Every stage passed with zero failures: Task 009 database checks and API workflow (37), concurrency on the direct connection (11 checks, 20 of 20 per case) and on a confirmed Session pooler (11 checks, 20 of 20 per case), the Task 008 regression sections 4 and 6 (95) and section 7 on both connection modes (16 each; reconciled by a self-evidencing rerun after the audit found the first final-run `7.7e` rows stale, see the hosted record), and a fresh-server browser pass (26). Lock timeout on the real service: every covered mutation (reconcile, update, adjust, archive, undo, restore) blocked behind a held row lock returned `CONFLICT BUSY` after about 5.5 s on average, wrote nothing, left the row unchanged, and succeeded on retry (18 of 18 on each mode). Zero `40P01`, no negative quantity, every fold equal to the stored row.

## Cleanup record

After the run: counts of all 14 tables equal the post-apply baseline; per-table row hashes equal the pre-apply hashes; the eight catalog snapshots equal the post-apply snapshots; 12 curated recipes unchanged (checksum `3eac2750...`); the founder household untouched; no secrets in outputs. Disclosed residue: a crashed earlier pooler run (session limit) left two ephemeral test users; they were removed by id after the final run (details in the hosted record).

## Residual risks and gaps for the audit

- Manual VoiceOver: NOT RUN, founder-accepted missing manual accessibility evidence (2026-10-14), not a pass.
- Low, accepted for hosted development: unvalidated package-size values through direct own-household SQL.
- R1 to R5, R4 ordering hardening before beta, and `H-R1-3` remain as recorded in `delivery/status.md`.

## What the Portfolio PM is asked to record

1. Audit of the three changed product files and renewal of the approval lineage at the new trees above (migration blobs unchanged).
2. Confirmation that the hosted rerun evidence closes defect 7.6.
3. Acceptance of the remaining residual risks, and permission for Closure review. Task 009 is NOT Done and PR 4 is NOT merged.
