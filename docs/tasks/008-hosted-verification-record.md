# Task 008 hosted verification record

Evidence for Gate 6 (Hosted Verification), produced by the Release Manager seat on
2026-10-13 following `008-hosted-verification-script.md`. Commit under test: product
code frozen at `429f651` (all nine audited hashes verified identical before any
step); branch head `e6a6613`. Pull request 2 (draft). CI: run 38438782686 on
`e6a6613` concluded success; run 38438044004 on `39fb9f5` concluded success.

No credential, token, link, session value, user id, household id, or connection string
appears here. The harness lived outside the repository and is not committed. The web app used for the browser step was a production build against the development project, served on localhost; the build output was deleted and the server process stopped (verified: no next-server process, port free). An earlier server from the first browser run had been left running by mistake and was stopped after QA noticed it; the browser phase was rerun on a fresh server.

## Result in one paragraph

Migration 0007 applied cleanly in one transaction. Hosted database checks (section 4),
the API workflow (section 6), and the concurrency cases (section 7) pass, with
zero deadlocks, no negative quantity, no cross-household exposure, no forged cook or undo
committing in an ordinary transaction, and cleanup returning to the exact BEFORE
counts. **Gate 6 does NOT pass**: one product finding (HV-1, replay of the event trail
disagrees with the stored quantity after an undo that raced a pantry edit), one Low
finding (HV-2, console 404s), and several verification gaps (pooler, screen reader).

## Findings

| ID | Severity (proposed, for QA and Portfolio PM to confirm) | Finding | Evidence |
| --- | --- | --- | --- |
| HV-1 | High (hosted deviation; criterion "trail replays to it" in script 7.3 fails) | `pantry.update` (and the other Task 004 pantry procedures) write events whose `occurred_at` defaults to Postgres `now()`, the transaction START time, taken before the request waits for the item lock. `cooking.confirm` and `cooking.undo` stamp events with the application clock AFTER the locks. When a pantry edit queues behind an undo on the same item and applies after it, the edit event sorts about 300 ms BEFORE the undo's correction. Stored quantity is correct (edit applied to the restored item) but folding the events gives the pre-edit value. Reproduced 20 of 20 iterations. Single-threaded edit then undo (script 6.14) is not affected (10 of 10 refused NOT_LATEST). | Section 7 case 7.3 and step 7.end: 20 of 20 undo-first, 20 trail-order mismatches, final quantity correct, no partial restore, no lost update, 0 deadlocks. Cause is in `packages/api/src/pantry.ts` `recordEvent` (no explicit `occurredAt`), pre-existing Task 004 code; Task 008 documented explicit timestamps for its own events only. Not repaired here (product code is frozen by the approval). Needs a decision: explicit post-lock timestamps in the pantry procedures (changes approved product code, voids the lineage approval) or an ordering rule that does not rely on clock order, plus a regression test, then rerun of 7.3. |
| HV-2 | Low | Console shows `404` errors: `/favicon.ico` on the signed-out page (the app has no favicon) and the expected `NOT_FOUND` response for a cross-household `cooking.get` (browser logs any 4xx). Script step 8.21 requires no console errors. | Phase C step 8.21 |

## Gaps (not passed, not hidden)

- G1. Pooled connection comparison (script 7.7e): `DATABASE_URL` is the direct connection
  (port 5432); no pooled string exists in the environment, so deferred-trigger behavior
  through a pooler is untested. Abort rule A4's pooler clause is therefore unverified.
- G2. Manual screen reader (script 8.22 / H4): not run, no assistive technology can be
  driven from this session. Open residual risk.
- G3. Section 8 step 16 (item-level undo from a pantry history list): the web app has no
  such list; the same refusal (`USE_COOK_UNDO`) is verified at API level (step 9c below).
- G4. Browser steps 2 and 5: the pantry form was exercised through the UI for one item
  (8.2); the other items and recipes were created through the real API code for speed.
  The Chrome session was headed Chrome (installed Chrome 'chrome' channel), driven by Playwright.
- G5. Script 2.2 literal probe `select 'x'::xid8` is not a valid literal; `'1'::xid8` and
  `pg_current_xact_id()` were used (both succeed on Postgres 17.11).
- G6. Script 2.1 names a `shopping_items` table; the real tables are `shopping_lists` and
  `shopping_list_items` (checked).
- G7. Section 6 step 15 (application log hygiene) was first scanned against a stale server and was vacuous (QA review caught it). It was rerun on a freshly started server (log shows it started; 6 lines; 0 run-label hits; 0 identifier hits). Harness stdout was not grepped for names; it carries only step text with run-labelled names by design.
- G8. The project is identified as the development project by elimination: it is the
  only project, it holds migrations 0001 to 0006 applied under Task 007 and only the
  12 curated recipes plus one founder household. The Supabase management API was not
  used, so the project name was not read.
- G9. Run history: earlier harness iterations aborted on harness bugs before or while
  checking (labels `19a34a`, a short ITER=2 run `9dc00c`, an exploration run `0d6dfc`,
  smoke run `32fb75`, Phase C debugging runs). All cleaned to exact counts. The tables below
  are the last complete run of each phase: A `7dfec2`, B `da3cab`, C `48c54b`. Two harness corrections occurred in Phase C (an amount typed without a unit
  made Confirm legitimately disabled; a blur artifact on BODY was counted as a missing
  focus ring); the product behavior was unchanged.

- G10. Weak spots found by QA review, not hidden: 4.6 and 4.6b are refused by the insert guard first, so the composite foreign keys are not shown to be the refusing control; 4.5k and 4.5l are likewise refused by the guard (the unique indexes on reused consume and revert events are untested); the regexes in 4.5e and 4.5g accept any constraint violation; 7.3 forces undo to queue first (edit-first order 0 of 20) and a confirm-versus-edit race (same clock defect, untested) was not run; step 11 folds only the last event; step 13 does not assert the exact tokens individually (the harness did compare code and message for every case, recorded only as ok).
- G11. Script section 1 presence checks (the four variables) were done by key presence only and are not in a harness log; the credential-pattern search of section 11 step 6 was run after the fact (0 hits for JWT, secret-key, and connection-string patterns in scratch outputs; the one repository hit for `postgres://` is the pre-existing Playwright placeholder host `placeholder.invalid`).
- G12. HV-2 detail: the cross-household `cooking.get` 404 in the browser console is the expected denial and is an accepted deviation; the favicon 404 is the finding.

## Preflight and apply

- Postgres 17.11; `xid8` and `pg_current_xact_id()` work; read-only session on; no session idle in transaction.
- Migrations 0001 to 0006 present. 0007 absent: both tables null, 0 private functions, 0 `cooking_record_id` column, 0 triggers.
- Size: `inventory_events` 0 rows, `pantry_items` 0 rows (far below the 1,000,000 stop).
- Apply: `0007_cooking.sql` (blob `273b7b75`) as committed, one transaction, result **success** at 2026-10-13T19:47:46.716Z. No retry, no repair.
- Post-apply: both tables exist with RLS on; `private.cooking_integrity()` and `private.cooking_deductions_guard()` exist, return trigger, not security definer, `search_path=public, pg_temp`; three triggers enabled (`O`), the two integrity triggers deferrable and initially deferred, the guard immediate; `created_txid` is `xid8 not null default pg_current_xact_id()`; no `cooking_record_id` column; both new tables 0 rows; columns, policies, constraints, `private` function ACLs, table ACLs, and triggers of every pre-existing object are identical to the preflight snapshot (hash and count compared).

## BEFORE / AFTER counts

| Table | BEFORE (preflight) | AFTER the whole run |
| --- | --- | --- |
| auth.users | 1 | 1 |
| households | 1 | 1 |
| user_profiles | 1 | 1 |
| household_members | 1 | 1 |
| storage_locations | 3 | 3 |
| pantry_items | 0 | 0 |
| inventory_events | 0 | 0 |
| cooking_records | n/a | 0 |
| cooking_deductions | n/a | 0 |
| recipe_versions | 12 | 12 |
| recipe_ingredients | 110 | 110 |
| shopping_lists | 0 | 0 |
| shopping_list_items | 0 | 0 |
| preference_profiles | 1 | 1 |
| recipes by visibility | {'curated': 12} | {'curated': 12} |
| curated versions and checksum | {'c': 12, 'h': '3eac27506a9d5ee85557834731eb4076'} | {'c': 12, 'h': '3eac27506a9d5ee85557834731eb4076'} |

(`cooking_records` and `cooking_deductions` did not exist at BEFORE; both are 0 after the run
and the migration stays applied.) Cleanup order per phase: delete the run's households by
id (cascades records, deductions, events, items, recipes, versions, lists, memberships; 0 rows
left verified), delete the run's memberships and profiles, then delete the ephemeral auth
users through the admin API. Label query: names and email local parts begin with `qa-008-<date>-<hex>`.
Each phase compared full counts to its own BEFORE and passed; a final independent snapshot
equals the post-apply snapshot. No founder data, no real-user data, and no curated recipe was
written (curated version count 12 and checksum unchanged).

## Section 4 and 6 (phase A, run qa-008-20261013-7dfec2)

| Step | Result | What | Detail |
| --- | --- | --- | --- |
| 5.1 | pass | ephemeral identities T1 and T2 created, households provisioned via account.bootstrap |  |
| 4.1 | pass | policies: exactly select/insert/update (r,a,w) on each; no delete | ["deductionsa","deductionsr","deductionsw","recordsa","recordsr","recordsw"] |
| 4.2 | pass | authenticated privileges: records SELECT only (table), deductions SELECT+INSERT; update only on undone_at, undone_by, revert_event_id; insert cols exclude created_txid; no delete/truncate/references/trigger | insert cols 10 |
| 4.3 | pass | no privilege for anon or PUBLIC on either table or any column | {"t":0,"c":0} |
| 4.4 | pass | anon select on cooking_records | 42501 permission denied for table cooking_records |
| 4.4 | pass | anon insert on cooking_records | 42501 permission denied for table cooking_records |
| 4.4 | pass | anon update on cooking_records | 42501 permission denied for table cooking_records |
| 4.4 | pass | anon delete on cooking_records | 42501 permission denied for table cooking_records |
| 4.4 | pass | anon select on cooking_deductions | 42501 permission denied for table cooking_deductions |
| 4.4 | pass | anon insert on cooking_deductions | 42501 permission denied for table cooking_deductions |
| 4.4 | pass | anon update on cooking_deductions | 42501 permission denied for table cooking_deductions |
| 4.4 | pass | anon delete on cooking_deductions | 42501 permission denied for table cooking_deductions |
| 4.5a | pass | complete direct cook commits (record, pantry update, consume event, deduction) |  |
| 4.5b | pass | complete direct undo commits, pantry restored |  |
| 4.5c | pass | forged cook: record with no deduction | 23514 a cooking record needs at least one deduction |
| 4.5d | pass | forged cook: deduction whose event is of another type | 23514 the cooking record does not match its pantry events |
| 4.5e | pass | forged cook: event for another item | 23514 the cooking record does not match its pantry events |
| 4.5f | pass | forged cook: event disagrees on amount | 23514 the cooking record does not match its pantry events |
| 4.5g | pass | forged cook: deduction with no event (random event id) | 23503 insert or update on table "cooking_deductions" violates foreign key constraint "cooking_deductions_consume_eve |
| 4.5h | pass | forged cook: pantry not reduced to the event's after value | 23514 the cooking record does not match its pantry events |
| 4.5i | pass | forged cook: archived item | 23514 the cooking record does not match its pantry events |
| 4.5j | pass | deduction added to an existing cook in a later transaction (plain) | 23514 deductions can only be added in the transaction that creates the cooking record |
| 4.5j | pass | deduction added to an existing cook in a later transaction (savepoint) | 23514 deductions can only be added in the transaction that creates the cooking record |
| 4.5j | pass | deduction added to an existing cook in a later transaction (upsert) | 42501 permission denied for table cooking_deductions |
| 4.5k | pass | reused consume event for a second deduction | 23514 deductions can only be added in the transaction that creates the cooking record |
| 4.5l | pass | deduction created already reverted | 23514 deductions can only be added in the transaction that creates the cooking record |
| 4.5m | pass | created_txid supplied in an insert | 42501 permission denied for table cooking_records |
| 4.5n | pass | created_txid updated | 42501 permission denied for table cooking_records |
| 4.5o | pass | undo mark with no correction event | 23514 the cooking record does not match its pantry events |
| 4.5p | pass | undo with the pantry not restored | 23514 the cooking record does not match its pantry events |
| 4.5q | pass | undo naming a wrong revert event (the consume event itself) | 23514 the cooking record does not match its pantry events |
| 4.5r | pass | undo attributed to another profile | 42501 new row violates row-level security policy for table "cooking_records" |
| 4.5s | pass | undo naming a revert event from another household | 23514 the cooking record does not match its pantry events |
| 4.5t | pass | partial undo (two items, one reverted) | 23514 the cooking record does not match its pantry events |
| 4.5u | pass | clearing a completed undo | 0 rows |
| 4.5v | pass | re-marking a completed undo | 0 rows |
| 4.5w | pass | replacing a deduction's revert link | 0 rows |
| 4.5x | pass | delete from cooking_records | 42501 permission denied for table cooking_records |
| 4.5y | pass | truncate cooking_records | 42501 permission denied for table cooking_records |
| 4.5x | pass | delete from cooking_deductions | 42501 permission denied for table cooking_deductions |
| 4.5y | pass | truncate cooking_deductions | 42501 permission denied for table cooking_deductions |
| 4.5z | pass | update of another column (servings) | 42501 permission denied for table cooking_records |
| 4.5z | pass | update of another column (after_value) | 42501 permission denied for table cooking_deductions |
| 4.5aa | pass | set local session_replication_role = replica | 42501 permission denied to set parameter "session_replication_role" |
| 4.5ab | pass | alter table ... disable trigger | 42501 must be owner of table cooking_records |
| 4.5ac | pass | drop trigger | 42501 must be owner of relation cooking_records |
| 4.5ad | pass | drop function private.cooking_integrity() | 42501 must be owner of function private.cooking_integrity |
| 4.5ae | pass | create or replace function private.cooking_integrity() | 42501 permission denied for schema private |
| 4.5af | pass | T2 sees none of H1's records or deductions |  |
| 4.5ag | pass | T2 cannot update H1's cooking record (zero rows) | 0 rows |
| 4.5ah | pass | cook naming H2 resources from H1 (household of T2 supplied by T1) | 42501 new row violates row-level security policy for table "cooking_records" |
| 4.5ai | pass | T2 cook that targets an H1 pantry item | 42501 new row violates row-level security policy for table "cooking_records" |
| 4.6 | pass | deduction mixing households: (cooking_record_id, household_id) | 23514 deductions can only be added in the transaction that creates the cooking record |
| 4.6b | pass | deduction mixing households: (pantry_item_id, household_id) | 23514 deductions can only be added in the transaction that creates the cooking record |
| 4.7 | pass | trigger functions not executable by authenticated or anon |  |
| 4.7b | pass | calling private.cooking_integrity() directly as authenticated | 42501 permission denied for function cooking_integrity |
| 4.7c | pass | calling private.cooking_deductions_guard() directly as authenticated | 42501 permission denied for function cooking_deductions_guard |
| 4.7d | pass | other private function ACLs unchanged vs preflight snapshot |  |
| 6.1 | pass | preview writes nothing |  |
| 6.1b | pass | pre-selection: rice, milk, eggs yes; butter uncertain; salt none; short line not selected; earliest expiry first | deduct*,deduct*,deduct*,uncertain,none,deduct*,short |
| 6.2 | pass | metric and US display differ, stored values identical | 4.41 lb / 2 kg |
| 6.3 | pass | confirm: one record, one consume event and one deduction per affected item, quantities exact | items 4 |
| 6.3b | pass | pantry equals each deduction's after value |  |
| 6.4 | pass | crafted overdraw (three lines, 1.5x held) rejected EXCEEDS_QUANTITY, counts unchanged | EXCEEDS_QUANTITY |
| 6.5 | pass | edited amount 1000.5 g rejected with EXCEEDS_QUANTITY | EXCEEDS_QUANTITY |
| 6.5 | pass | edited amount 0 g rejected with AMOUNT_NOT_POSITIVE | AMOUNT_NOT_POSITIVE |
| 6.5 | pass | edited amount 10 ml rejected with UNIT_MISMATCH | UNIT_MISMATCH |
| 6.5 | pass | edited amount '-5' rejected BAD_REQUEST | BAD_REQUEST |
| 6.5 | pass | edited amount 'abc' rejected BAD_REQUEST | BAD_REQUEST |
| 6.5 | pass | edited amount '1e3' rejected BAD_REQUEST | BAD_REQUEST |
| 6.5 | pass | edited amount '' rejected BAD_REQUEST | BAD_REQUEST |
| 6.6 | pass | approximate / name-only / unrelated item rejected NOT_DEDUCTIBLE | NOT_DEDUCTIBLE |
| 6.6 | pass | approximate / name-only / unrelated item rejected NOT_DEDUCTIBLE | NOT_DEDUCTIBLE |
| 6.6 | pass | approximate / name-only / unrelated item rejected NOT_DEDUCTIBLE | NOT_DEDUCTIBLE |
| 6.6 | pass | approximate / name-only / unrelated item rejected NOT_DEDUCTIBLE | NOT_DEDUCTIBLE |
| 6.6b | pass | archived item rejected | ARCHIVED |
| 7.1 | pass | idempotency: same key and payload replayed, same record, quantity once |  |
| 7.2 | pass | same key, different payload: KEY_REUSED | KEY_REUSED |
| 7.3 | pass | new key makes a new cook |  |
| 7.4 | pass | same key in H2 does not collide |  |
| 8 | pass | cooking.get returns deductions with before and after, canUndo true |  |
| 9 | pass | undo: one correct event per item, reverts_event_id and revert link set, prior quantity exact | original text kept: yes |
| 9b | pass | second undo is harmless (changed false, counts unchanged) |  |
| 9c | pass | item-level pantry.undo on a cook consume event: USE_COOK_UNDO | USE_COOK_UNDO |
| 9c | pass | item-level pantry.undo on a cook correct event: USE_COOK_UNDO | USE_COOK_UNDO |
| 10a | pass | edit an affected item then undo: NOT_LATEST, nothing changes | NOT_LATEST |
| 10b | pass | archive an affected item then undo refused (ARCHIVED or NOT_LATEST) | ARCHIVED |
| 10c | pass | cook same item twice, undo the earlier: NOT_LATEST | NOT_LATEST |
| 11 | pass | replay equals projection for every cooked item (last event's after value equals stored quantity) | 14 items |
| 12 | pass | cross-household denial: all NOT_FOUND, identical to unknown ids, nothing changed | preview:NOT_FOUND get:NOT_FOUND undo:NOT_FOUND confirm:NOT_FOUND T1 uses H2 version:NOT_FOUND |
| 13 | pass | signed-out, expired, and no-household callers refused on all 4 cooking procedures |  |
| 14 | pass | clock check x10: undo after an immediate edit is always refused NOT_LATEST | 0 findings |
| 6.end | info | database counts after section 6 (cooking_records, deductions, events, items) | {"cr":25,"cd":29,"ev":72,"pi":36,"tot":"30397.3137275"} |
| C | info | cleanup start | qa-008-20261013-7dfec2 |
| C.a | pass | households deleted; rows left for run households (records,deductions,items,events) | [0,0,0,0] |
| C.d | pass | AFTER counts equal BEFORE |  |

## Section 7 (phase B, run qa-008-20261013-da3cab, N=20)

| Step | Result | What | Detail |
| --- | --- | --- | --- |
| 7.0 | info | concurrency setup, N=20 iterations per case |  |
| 7.1 | pass | same-key race: exactly one record, one consume event, quantity reduced once, one replayed (waiters observed in 20/20) | 20/20 ok  |
| 7.2 | pass | undo vs undo: exactly one changed:true, one changed:false, one correct event, exact restore (waiters observed 20/20) | 20/20  |
| 7.3 | fail (script criterion "trail replays to it"; see HV-1; serial-order result and no lost update did hold) | undo vs pantry edit: result equals one serial order, never partial or lost update | 20/20 {"undo-first":20,"edit-first":0}  |
| 7.4 | pass | rolled-back first request frees the key: B takes over (waiters observed 20/20) | 20/20  |
| 7.5 | pass | lock timeout to BUSY after ~5 s then success on retry (confirm 20/20, undo 20/20); mean wait 5673 ms |  |
| 7.6 | pass | opposed item order: both complete, no deadlock, quantities equal the serial result | 20/20  |
| 7.7a | pass | forged cook in an ordinary transaction: commit refused, zero rows remain | 20/20  |
| 7.7b | pass | SET CONSTRAINTS ALL IMMEDIATE then re-edit commits (documented R1): 20/20; left behind: pantry quantity edited to a value other than the restored one, undo mark kept, no row in H2. Immediate check BEFORE an empty record refuses at insert: 20/20 |  |
| 7.7c | pass | post-commit direct edit (R2): API undo refused NOT_LATEST 20/20; raw-SQL undo that restores the pantry itself commits (documented) 20/20 |  |
| 7.7d | pass | deferred check under contention: committed 20, BUSY 0, integrity errors 0 |  |
| 7.7e | info | pooler comparison: DATABASE_URL is the direct connection (port 5432); no pooled string is available in the environment, so session/transaction-pooler behavior is NOT tested | open gap, see report |
| 7.end-detail | info | trail-order mismatches: 20; kinds: c3 | c3-10:correct=3000@2761,adjust=1000@2447,consume=2500@884 cur 1000 / c3-5:correct=3000@2854,adjust=1000@2548,consume=2500@896 cur 1000 |
| 7.end | fail | replay equals projection for touched items (mismatches excluding intentional 7.7b/c edits: 20); orphan records: 0; 40P01 total: 0; negative quantities: 0 |  |
| C | info | cleanup start | qa-008-20261013-da3cab |
| C.a | pass | households deleted; rows left for run households (records,deductions,items,events) | [0,0,0,0] |
| C.d | pass | AFTER counts equal BEFORE |  |

## Section 8 and 6.15 (phase C, run qa-008-20261013-4f973e; fresh server, rerun after QA review)

| Step | Result | What | Detail |
| --- | --- | --- | --- |
| 5 | pass | ephemeral session cookies obtained for T1 and T2 via supported magic-link verification (in memory only) |  |
| 8.1 | pass | signed out: /pantry redirects to sign-in with a clear message | /sign-in?reason=signed-out |
| 8.1b | pass | with the session cookies: signed in, household bootstrapped (pantry page shows run-labelled items) |  |
| 8.2 | pass | pantry: add an item through the form |  |
| 8.3 | pass | recipe detail: Tab to 'I cooked this', Enter opens the review at the recipe servings | servings in url: true |
| 8.4 | pass | Slow 3G reload: polite 'Checking your pantry' status shown, then the review |  |
| 8.5 | pass | review content: real list, labelled checkboxes + editable amounts, words for status, 'Nothing is deducted until you confirm', pantry unchanged | checkboxes 4, rice still 3000 |
| 8.6 | pass | servings 6 recomputes (1/3 cup -> 1/2 cup); invalid servings announces an error and sends no request | recomputed true, alert 'Enter the number of servings as a whole number. Sh', requests after invalid 0 |
| 8.7 | pass | invalid amounts show a specific message and block confirm; valid amount accepted | above held:ok zero:ok text:ok other dimension:ok valid:ok |
| 8.8 | pass | keyboard only (Tab, Space, typing, Enter): cook completes end to end; focus ring visible on every stop | cooks +1, rice 2600, focus visible true; enter true; stops 16: INPUT:text: > BUTTON:button:Refresh pantry che > INPUT:checkbox:Deduct qa-008-2026 > INPUT:text: > INPUT:checkbox:Deduct qa-008-2026 > INPUT:text: > INPUT:checkbox:Deduct qa-008-2026 > INPUT:text:  |
| 8.9 | pass | offline: error with retry wording, selection kept, confirm re-enabled; online retry applies exactly one cook | alert 'Could not reach the server. Check your connection and try ag', cooks +1 |
| 8.10 | pass | double click on confirm: exactly one cook | cooks +1 |
| 8.11 | pass | success status announced and links to 'See what changed and undo'; the page lists before and after per item in the user's system | status 'Deducted from 3 pantry items. You can undo this from the nex' |
| 8.12 | pass | metric preference: confirmation page shows grams/millilitres; stored values unchanged | Before 0. |
| 8.13 | pass | pantry reduced exactly (rice 3000 - 3 cooks); item deducted to zero is empty, not archived | rice 1600 g, flour 0 g archived=false, shown true |
| 8.13b | pass | rice quantity exact after three cooks (3000-400-500-500) |  |
| 8.13c | pass | flour deducted to zero is stored 0 and not archived |  |
| 8.14 | pass | undo: announced, pantry restored exactly, page shows undone wording; reload is harmless | status 'Undone. Your pantry is back to what it was before you cooked.', rice 1600 -> 2100 |
| 8.15 | pass | undo refusal: after a hand edit, undo is disabled with an explanation; nothing changes |  |
| 8.16 | info | item-level undo of a cook event from the pantry history: the web app has no pantry history list; the refusal (USE_COOK_UNDO) is covered at API level in phase A step 9c | no UI entry point |
| 8.17 | pass | empty state: 'nothing can be deducted' shown, no confirm button |  |
| 8.18 | pass | expired session: message with a sign-in link, edits kept, nothing applied | alert 'You are signed out. Sign in to continue.', input kept '123 g', link 1 |
| 8.19 | pass | T2 opening H1's /cooking/<id>: not-found state with no data | page text: 'Pantry Cook tonight Recipes Shopping Preferences That item no longer exists. Back to the pantry' |
| 8.20 | pass | axe-core (wcag2a/aa, 2.1 a/aa): review page 0, confirmation page 0, error state 0 violations |  |
| 8.21 | fail | console: 2 unexpected errors/warnings (3 expected during forced offline/expired steps); requests to hosts other than the app and the Supabase project: 0 | 8.1:error:Failed to load resource: the server responded with a status of 404 (Not Found) @/favicon.i / 8.19:error:Failed to load resource: the server responded with a status of 404 (Not Found) @/api/trpc/ 404s: 8.19 /api/trpc/cooking.get |
| 8.22 | info | screen reader (VoiceOver/NVDA): NOT RUN, no assistive technology can be driven from this session. Recorded as an open residual risk, not passed |  |
| 6.15 | pass | application server log: hits for run label, item/recipe names, or amounts (expect 0) | 6 lines, run label hits 0, uuid hits 0 |
| C | info | cleanup start | qa-008-20261013-4f973e |
| C.a | pass | households deleted; rows left for run households (records,deductions,items,events) | [0,0,0,0] |
| C.d | pass | AFTER counts equal BEFORE |  |
