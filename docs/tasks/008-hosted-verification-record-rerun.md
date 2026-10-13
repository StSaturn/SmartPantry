# Task 008 hosted verification record, rerun after the HV-1 fix

Rerun of Gate 6 on 2026-10-13 after the Portfolio PM decision. Earlier record: `008-hosted-verification-record.md` (first run, Gate 6 failed). Commit under test: implementation `f6f1067` (pantry event timestamps and icon), on branch `claude/relaxed-bell-igb0db`, pull request 2 (draft).

No credential, token, link, session value, user id, household id, or connection string appears here. The harness was kept outside the repository. Migration 0007 was NOT reapplied or modified (blob `273b7b75` unchanged; preflight and post-run snapshots of every pre-existing object are identical to the original BEFORE snapshot). No founder data and no curated recipe was touched.

## Gate 6 verdict: PASSED with one accepted residual risk (H4 steps 11 to 13 uncertified; updated after the user's acceptance)

Acceptance: ACCEPTED as a residual risk by the user on 2026-10-13 ("I accept the risk"): H4 steps 11 to 13 (confirm, change-and-undo link, undo) have no database-verified screen-reader evidence. This is an acceptance of the risk, not a pass: the steps remain uncertified. Compensating evidence, which is not a screen-reader pass: the automated hosted Chrome pass (8.8 to 8.15, axe zero violations) and the API tests cover the same behaviour. Steps 1 to 10 are the observer's report. The remainder of this section describes the state before the acceptance and is kept for history.

### Verdict before the acceptance (HISTORICAL)

Current state, after the dedicated rerun of steps 11 to 13 (last section of this record): HV-1, HV-2, sections 4 to 8 and the pooler comparison pass; H4 steps 1 to 10 are reported as passed by the observer; H4 steps 11 to 13 are NOT certified, because the hosted database showed no cooking record after the observer's action in two separately prepared sessions. Everything below this paragraph that says H4 was complete or accepted is HISTORICAL and superseded by the last section.

(The earlier text of this section, kept for history: conditional because 7.7e and H4 were outstanding. Both are now closed by the sections at the end of this record.)

### Earlier conditional verdict (SUPERSEDED by the pooler and H4 sections at the end of this record)

HV-1, HV-2, sections 4, 6, 7 (direct connection) and the browser pass pass. Gate 6 is not complete: the session-pooler comparison required by the Portfolio PM (7.7e) was not run, and the manual screen reader pass (H4) was not run. Task 008 does NOT qualify as Done until a real session-pooler connection string is supplied and cases 7.7a, 7.7b and 7.7d are rerun through it and compared, and the Portfolio PM rules on H4.

## Result in one paragraph

HV-1 is resolved on the hosted database: undo versus pantry edit in both queue orders, and confirm versus pantry edit in both queue orders, give the serial result, the expected event order, and a full fold of the event trail equal to the stored quantity, 20 of 20 each, with zero deadlocks. HV-2 is resolved (icon served; the browser console shows zero unexpected errors, the cross-household 404 is recorded as an explicitly expected denial). The rest of sections 4 to 8 pass again, and cleanup returned to the exact BEFORE counts. **One required check could not be run: the session-pooler comparison (7.7e).** `DATABASE_POOLER_URL` is present in `.env.local` but is identical to `DATABASE_URL` (direct connection, port 5432, no pooler host). Evidence: a one-off shape check run by the Release Manager printed only `set; port 5432; poolerHost false; tenantUser false; sameAsDirect true` (not a harness step, no raw log file; values never displayed). It is not a pooler, so the direct-versus-pooler comparison was not possible at that time. [Superseded: the pooler comparison was completed later, see the pooler section. The manual screen reader pass was attempted; steps 11 to 13 are NOT certified, see the last section.]

## Fix evidence (local)

- `packages/api/src/pantry.ts`: every pantry event (`create`, `update`, `adjust`, `archive`, `restore`, `pantry.undo`) now has an explicit `occurred_at` and `created_at`, equal to the item row's `updated_at`, taken once after the item lock. Cook events were already so.
- Regression tests `packages/api/test/event-ordering.test.ts` (6): no sleeps; the application clock is faked and a helper advances it right after the transaction begins to stand in for a lock wait. Against the old code 4 of the 6 fail; with the fix all pass. Stamps for every pantry procedure; undo-first and edit-first; cook-first and edit-first; item-level undo; each asserts stored quantity, event type order, and a full `replayInventoryEvents` fold.
- Local gates at `f6f1067`: `pnpm check` pass; tests domain 324, database 96, API 229, web 113 (forced, no cache); `pnpm build` pass; Playwright 18 of 18 (one new test: icon served, no failed requests or console errors on the sign-in page).
- Independent Technical Lead review (a separate session that did not write the change): Approve, no required changes. Non-blocking follow-ups: a consistent final `id` tiebreak in the `pantry.undo` and `pantry.events` orderings (same-millisecond ties between two events of one item are possible in principle; a per-item sequence would be the real fix); correct the test-header wording about PGlite's clock.
- Approved lineage after the change: `packages/database/migrations` tree `7e56c744...`, `0007_cooking.sql` blob `273b7b75...`, `0007_cooking.down.sql` blob `ebe0a5cc...`, `packages/domain/src`, `packages/database/src`, `apps/web/lib`, `apps/web/components` all identical to the audited hashes. Changed: `packages/api/src` (one file) and `apps/web/app` (new `icon.svg`), plus tests.

## Gaps and notes (not hidden)

- G1 [SUPERSEDED: closed by the Session pooler comparison below]. Pooled connection comparison was not run at the time of this first rerun.
- G2 [SUPERSEDED, partly open]. Manual screen reader: not run at the time. Now: steps 1 to 10 reported passed by the observer; steps 11 to 13 not certified (last section).
- G3. No pantry history list in the web app (browser step 16); the refusal is checked at API level.
- G4. Weak refusing-control probes from the first QA review are now strengthened: 4.5e and 4.5g tightened; composite foreign key on `(pantry_item_id, household_id)` shown as the refusing control (4.6b); unique index on `consume_event_id` (4.6c) and on `revert_event_id` (4.6d) shown as the refusing controls. The `(cooking_record_id, household_id)` foreign key is checked in the catalog only: the insert guard validates the same pair first, so it cannot be reached on its own.
- G5. Step 11 is now a real fold over the API-created items (7 folded; the 9 raw-SQL items from section 4 have no `add` event and are skipped by design).
- G6. Case 7.8a first failed on a harness error (waited for 3 lock waiters when only 2 exist, so the cook hit its own 5 s lock timeout and correctly returned BUSY); the harness was fixed and 7.8 rerun alone, both directions 20 of 20. Both runs are included below.
- G9. No waiter-observed counts were recorded for 7.3a/b and 7.8a/b (7.1, 7.2, 7.4 do record them). The outcomes still differ by queue order (event order and NOT_LATEST versus success), so passing both orders shows each order occurred. The 7.3 and 7.8b results in `phaseB-full.json` come from the harness version before one wait-count edit in case 8; 7.8 was rerun with the edited version.
- G10. In 8.21, errors during the forced offline and expired-session steps are accepted wholesale (`expectNoise`); only the cross-household 404 is an explicit named exception. In 6.15, the server log contains only startup lines (the `6 lines` figure is a split-count artifact); it shows nothing sensitive was logged, not that request logging was exercised.
- G7. Same-millisecond ties between events of one item are not tested and remain the Technical Lead follow-up above.
- G8. As before, project identity was established by elimination; the first-run gaps G5, G6, G11 of the earlier record still apply to the script wording.
- Run labels: phase A `qa-008-20261013-20f48d`, phase B `qa-008-20261013-0d8bae`, phase B case 8 rerun `qa-008-20261013-088bda`, phase C `qa-008-20261013-34ac38`.

## BEFORE and AFTER

The BEFORE record is the original preflight (`auth.users` 1, `households` 1, `user_profiles` 1, `household_members` 1, `storage_locations` 3, `pantry_items` 0, `inventory_events` 0, `cooking_records` and `cooking_deductions` absent then, 0 now, `recipe_versions` 12, `recipe_ingredients` 110, shopping tables 0, `preference_profiles` 1, curated recipes 12 with version checksum `3eac2750...`). After every phase and after the whole rerun the counts equal it exactly (both cooking tables 0). Each phase compared its own BEFORE and AFTER (steps `C.d` below), and a final independent snapshot equals the post-apply snapshot with `n` idle transactions 0 and the catalog snapshots of all pre-existing objects identical to the PRE-EXISTING part of the original snapshot (compared with the new 0007 objects excluded; the full snapshots differ only by the 0007 objects, and `final2.json` equals the post-apply snapshot). Secret and token patterns: 0 hits in scratch outputs and the repository (the Playwright placeholder host is the only `postgres://` text and is pre-existing). The production build output was deleted and no server process remained.

## Phase A: sections 4 and 6 (run qa-008-20261013-20f48d)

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
| 4.6 | pass | catalog: composite foreign keys (cooking_record_id, household_id) and (pantry_item_id, household_id) exist on cooking_deductions |  |
| 4.6b | pass | composite FK (pantry_item_id, household_id) is the refusing control: deduction naming another household's pantry item | 23503 insert or update on table "cooking_deductions" violates foreign key constraint "cooking_deductions_pantry_item |
| 4.6c | pass | unique index on consume_event_id is the refusing control: one consume event for two deductions in the cooking transaction | 23505 duplicate key value violates unique constraint "cooking_deductions_consume_event_id_key" |
| 4.6d | pass | unique index on revert_event_id is the refusing control: one correction linked to two deductions | 23505 duplicate key value violates unique constraint "cooking_deductions_revert_event_id_key" |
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
| 11 | pass | replay equals projection: full fold of every cooked item's event trail equals the stored quantity | 7 API-created items folded (9 raw-SQL items from section 4 have no add event and are skipped), fold mismatches 0, events newer than the row 0;  |
| 12 | pass | cross-household denial: all NOT_FOUND, identical to unknown ids, nothing changed | preview:NOT_FOUND get:NOT_FOUND undo:NOT_FOUND confirm:NOT_FOUND T1 uses H2 version:NOT_FOUND |
| 13 | pass | signed-out, expired, and no-household callers refused on all 4 cooking procedures |  |
| 14 | pass | clock check x10: undo after an immediate edit is always refused NOT_LATEST | 0 findings |
| 6.end | info | database counts after section 6 (cooking_records, deductions, events, items) | {"cr":26,"cd":31,"ev":74,"pi":39,"tot":"31497.3137275"} |
| C | info | cleanup start | qa-008-20261013-20f48d |
| C.a | pass | households deleted; rows left for run households (records,deductions,items,events) | [0,0,0,0] |
| C.d | pass | AFTER counts equal BEFORE |  |

## Phase B: section 7 (run qa-008-20261013-0d8bae, N=20)

| Step | Result | What | Detail |
| --- | --- | --- | --- |
| 7.0 | info | concurrency setup, N=20 iterations per case |  |
| 7.1 | pass | same-key race: exactly one record, one consume event, quantity reduced once, one replayed (waiters observed in 20/20) | 20/20 ok  |
| 7.2 | pass | undo vs undo: exactly one changed:true, one changed:false, one correct event, exact restore (waiters observed 20/20) | 20/20  |
| 7.3a | pass | undo vs pantry edit, undo-first: stored state, event order (add,consume,correct,adjust) and full trail fold all equal the serial result | 20/20  |
| 7.3b | pass | undo vs pantry edit, edit-first: stored state, event order (add,consume,adjust; undo refused NOT_LATEST) and full trail fold all equal the serial result | 20/20  |
| 7.8a | fail | confirm vs pantry edit, cook-first: stored state, event order and full trail fold equal the serial result | 0/20 0:BUSY/edit ok/4000/add,adjust 1:BUSY/edit ok/4000/add,adjust 2:BUSY/edit ok/4000/add,adjust |
| 7.8b | pass | confirm vs pantry edit, edit-first: stored state, event order and full trail fold equal the serial result | 20/20  |
| 7.4 | pass | rolled-back first request frees the key: B takes over (waiters observed 20/20) | 20/20  |
| 7.5 | pass | lock timeout to BUSY after ~5 s then success on retry (confirm 20/20, undo 20/20); mean wait 5658 ms |  |
| 7.6 | pass | opposed item order: both complete, no deadlock, quantities equal the serial result | 20/20  |
| 7.7a | pass | forged cook in an ordinary transaction: commit refused, zero rows remain | 20/20  |
| 7.7b | pass | SET CONSTRAINTS ALL IMMEDIATE then re-edit commits (documented R1): 20/20; left behind: pantry quantity edited to a value other than the restored one, undo mark kept, no row in H2. Immediate check BEFORE an empty record refuses at insert: 20/20 |  |
| 7.7c | pass | post-commit direct edit (R2): API undo refused NOT_LATEST 20/20; raw-SQL undo that restores the pantry itself commits (documented) 20/20 |  |
| 7.7d | pass | deferred check under contention: committed 20, BUSY 0, integrity errors 0 |  |
| 7.7e | info | pooler comparison NOT run: DATABASE_POOLER_URL is set but is identical to DATABASE_URL (direct connection, port 5432, no pooler host); no distinct session-pooler string exists, so cases a, b and d ran through the direct connection only | open gap, see report |
| 7.end | pass | replay equals projection for touched items (mismatches excluding intentional 7.7b/c edits: 0); orphan records: 0; 40P01 total: 0; negative quantities: 0 |  |
| C | info | cleanup start | qa-008-20261013-0d8bae |
| C.a | pass | households deleted; rows left for run households (records,deductions,items,events) | [0,0,0,0] |
| C.d | pass | AFTER counts equal BEFORE |  |

## Phase B, case 8 rerun (run qa-008-20261013-088bda, N=20)

| Step | Result | What | Detail |
| --- | --- | --- | --- |
| 7.0 | info | concurrency setup, N=20 iterations per case |  |
| 7.8a | pass | confirm vs pantry edit, cook-first: stored state, event order and full trail fold equal the serial result | 20/20  |
| 7.8b | pass | confirm vs pantry edit, edit-first: stored state, event order and full trail fold equal the serial result | 20/20  |
| C | info | cleanup start | qa-008-20261013-088bda |
| C.a | pass | households deleted; rows left for run households (records,deductions,items,events) | [0,0,0,0] |
| C.d | pass | AFTER counts equal BEFORE |  |

## Phase C: fresh browser pass and log hygiene (run qa-008-20261013-34ac38)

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
| 8.8 | pass | keyboard only (Tab, Space, typing, Enter): cook completes end to end; focus ring visible on every stop | cooks +1, rice 2600, focus visible true; enter true; stops 16: INPUT:text: > BUTTON:button:Refresh pantry che > INPUT:checkbox:Deduct qa-008-2026 > INPUT:text: > INPUT:checkbox:Deduct qa-008-2026 > INPUT:text: > INPUT:checkbox:Deduct qa-008-2026 > INPUT:text: > INPUT:checkbox:Deduct qa-008-2026 > IN |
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
| 8.21 | pass | console: 0 unexpected errors/warnings (1 explicitly expected cross-household denial 404s, 3 during forced offline/expired steps); requests to hosts other than the app and the Supabase project: 0 |  404s: 8.19 /api/trpc/cooking.get |
| 8.22 | info | [This browser-pass row stays as written; the manual VoiceOver attempts are in the H4 sections] screen reader (VoiceOver/NVDA): NOT RUN, no assistive technology can be driven from this session. Recorded as an open residual risk, not passed |  |
| 6.15 | pass | application server log: hits for run label, item/recipe names, or amounts (expect 0) | 6 lines, run label hits 0, uuid hits 0 |
| C | info | cleanup start | qa-008-20261013-34ac38 |
| C.a | pass | households deleted; rows left for run households (records,deductions,items,events) | [0,0,0,0] |
| C.d | pass | AFTER counts equal BEFORE |  |

## Session-pooler comparison (7.7e), run after the Portfolio PM supplied the pooler URI

- The supplied `DATABASE_POOLER_URL` value was a genuine Session pooler address (pooler host, tenant-style user, port 5432) but its password field still held the template placeholder, so the pooler rejected the first attempt (authentication failure, nothing written). The placeholder was replaced in process memory from the database password in `DATABASE_URL` (same role, same project); nothing was displayed or saved. The Portfolio PM confirmed this was acceptable.
- The same cases (7.7a forged cook, 7.7b `SET CONSTRAINTS` documented bypass R1, 7.7c post-commit edit R2, 7.7d deferred check under contention) ran with N=20 through each connection. Step 7.7e.0 shows the connection kind (session state and backend kept across statements; same data as the monitor). Results are identical; zero `40P01`; both runs cleaned up to exact BEFORE counts.
- Notes: the monitor connection, identity setup, and cleanup always use `DATABASE_URL`; only the test connections of the cases use the variable under test. Step 7.7e.0 shows session-mode behaviour but does NOT by itself prove the endpoint is a pooler (the direct connection behaves the same); that the second run used a pooler rests on the shape of the supplied value (pooler host name, tenant-style user name, port 5432), which the logs do not show. A host-kind boolean in 7.7e.0 would make this self-evidencing in a later run. The direct log below still contains a stale informational row `7.7e ... pooler comparison NOT run`: the direct run was made with the harness text before it was edited (the behaviour is unchanged); the pooler log has the corrected row.
- Direct (run qa-008-20261013-69239e):

| Step | Result | What | Detail |
| --- | --- | --- | --- |
| 7.0 | info | concurrency setup, N=20 iterations per case |  |
| 7.7e.0 | pass | connection variable DATABASE_URL: session state kept across statements true, same backend across statements true, sees same data as the monitor true | visible backends 1 |
| 7.7a | pass | forged cook in an ordinary transaction: commit refused, zero rows remain | 20/20  |
| 7.7b | pass | SET CONSTRAINTS ALL IMMEDIATE then re-edit commits (documented R1): 20/20; left behind: pantry quantity edited to a value other than the restored one, undo mark kept, no row in H2. Immediate check BEFORE an empty record refuses at insert: 20/20 |  |
| 7.7c | pass | post-commit direct edit (R2): API undo refused NOT_LATEST 20/20; raw-SQL undo that restores the pantry itself commits (documented) 20/20 |  |
| 7.7d | pass | deferred check under contention: committed 20, BUSY 0, integrity errors 0 |  |
| 7.7e | info | pooler comparison NOT run: DATABASE_POOLER_URL is set but is identical to DATABASE_URL (direct connection, port 5432, no pooler host); no distinct session-pooler string exists, so cases a, b and d ran through the direct connection only | open gap, see report |
| C | info | cleanup start | qa-008-20261013-69239e |
| C.a | pass | households deleted; rows left for run households (records,deductions,items,events) | [0,0,0,0] |
| C.d | pass | AFTER counts equal BEFORE |  |

- Session pooler (run qa-008-20261013-97cc8f):

| Step | Result | What | Detail |
| --- | --- | --- | --- |
| 7.0 | info | concurrency setup, N=20 iterations per case |  |
| 7.7e.0 | pass | connection variable DATABASE_POOLER_URL: session state kept across statements true, same backend across statements true, sees same data as the monitor true | visible backends 1 |
| 7.7a | pass | forged cook in an ordinary transaction: commit refused, zero rows remain | 20/20  |
| 7.7b | pass | SET CONSTRAINTS ALL IMMEDIATE then re-edit commits (documented R1): 20/20; left behind: pantry quantity edited to a value other than the restored one, undo mark kept, no row in H2. Immediate check BEFORE an empty record refuses at insert: 20/20 |  |
| 7.7c | pass | post-commit direct edit (R2): API undo refused NOT_LATEST 20/20; raw-SQL undo that restores the pantry itself commits (documented) 20/20 |  |
| 7.7d | pass | deferred check under contention: committed 20, BUSY 0, integrity errors 0 |  |
| 7.7e | info | cases 7.7a, 7.7b, 7.7c and 7.7d completed through DATABASE_POOLER_URL |  |
| C | info | cleanup start | qa-008-20261013-97cc8f |
| C.a | pass | households deleted; rows left for run households (records,deductions,items,events) | [0,0,0,0] |
| C.d | pass | AFTER counts equal BEFORE |  |

- Not tested: the transaction-mode pooler (port 6543). Only the Session pooler was required and supplied.

## H4: manual VoiceOver pass (HISTORICAL first attempt; steps 11 to 13 superseded by the last section)

Checklist: `008-h4-voiceover-checklist.md`. Prepared session: headed Chrome on the review page of a temporary run-labelled household (run qa-008-20261013-2ad200) from a local production build against the development project. Result as reported by the human observer through the Portfolio PM on 2026-10-13: macOS 27.0.1 (build 26A434), Google Chrome 155.0.8059.40, VoiceOver 10; **all 13 steps Pass**, no blocking failure, nothing confusing, unlabelled, duplicated, or unexpected was reported. This is a manual observation by a person; it is not an axe or accessibility-tree result and is not counted as one.

Status: H4 is accepted by Portfolio PM ruling on the observer's report, with the provenance of steps 11 to 13 unconfirmed (steps 1 to 10 do not depend on database state). Per-step spoken text was not captured in the table; only the observer's summary was relayed.

Open observation (recorded, not hidden): the harness counted 0 cooking records in the temporary household when the session ended, although steps 11 to 13 (confirm, follow the change link, undo) include a cook and its undo, which would leave one record. Possible explanations are that the observer ran those steps in a different household or window than the prepared one, or that those steps did not reach the database. The observation cannot be resolved from the evidence available; the Portfolio PM should confirm the observer used the prepared page. All temporary data was deleted with the household either way.

| Step | Result | What | Detail |
| --- | --- | --- | --- |
| H4.0 | info | manual VoiceOver session prepared: headed Chrome on the review page with run-labelled data (rice, milk, eggs deductible; flour short; butter approximate; salt no amount) | qa-008-20261013-2ad200 |
| H4.1 | info | manual session ended; cooks made by the observer (informational) | 0 |
| C | info | cleanup start | qa-008-20261013-2ad200 |
| C.a | pass | households deleted; rows left for run households (records,deductions,items,events) | [0,0,0,0] |
| C.d | pass | AFTER counts equal BEFORE |  |

Final cleanup: after the VoiceOver session the full counts again equal the BEFORE record (cooking tables 0, 12 curated recipes and checksum `3eac2750...` unchanged, no idle transactions, catalog snapshots of all pre-existing objects identical to the post-apply snapshot); the build output was deleted; no server process remained; secret and token patterns: 0 hits in scratch outputs and the repository.

## H4 steps 11 to 13: dedicated isolated rerun (current, supersedes the first attempt for these steps)

Purpose: obtain database-verified evidence for confirm, the change link, and undo, because the first attempt left 0 cooking records. Setup: a new temporary identity, household, pantry data and review page (run qa-008-20261013-c2fc0b), headed Chrome on a local production build, no cleanup until the observer finished. Step H4b.0 confirmed 0 cooking records and 0 deductions before the human action.

Result: after the observer reported steps 11 to 13 finished and "passed all verify", the verification found **0 cooking records** (H4b.2 failed), so the record, undo mark, deductions, correction events and restored quantities could not be checked: there was nothing to check. The same happened in the first attempt. **H4 steps 11 to 13 are therefore NOT certified.** The observer's verbal "pass" is recorded as an observer statement only; it is not corroborated by the hosted database, and nothing in the evidence shows why. Possible causes that the evidence cannot separate: the observer worked in a different browser window, profile, or machine than the prepared Chrome window; the action did not reach this database; or a failure that left no trace (the production server logs no requests, so its log shows only startup lines).

| Step | Result | What | Detail |
| --- | --- | --- | --- |
| H4b.0 | pass | before the human action: zero cooking records and zero deductions in the prepared household | 0/0 |
| H4b.1 | info | session prepared on the review page (headed Chrome); waiting for the observer to do steps 11 to 13 | qa-008-20261013-c2fc0b |
| H4b.2 | fail | exactly one cooking record exists | 0 |
| C | info | cleanup start | qa-008-20261013-c2fc0b |
| C.a | pass | households deleted; rows left for run households (records,deductions,items,events) | [0,0,0,0] |
| C.d | pass | AFTER counts equal BEFORE |  |

Cleanup after the rerun: households deleted (0 rows left), counts equal the BEFORE record, catalog snapshots of pre-existing objects identical, 12 curated recipes and checksum `3eac2750...` unchanged, no idle transactions, no server process, build output deleted, 0 secret or token pattern hits in scratch outputs and the repository.

What would close H4: the observer repeats steps 11 to 13 in the Chrome window opened by the harness (the window is controlled by the harness; the prepared page is the one that counts), and the database verification (H4b.2 to H4b.5) passes before cleanup. Alternatively the Portfolio PM accepts steps 11 to 13 as a residual risk; the cook, link and undo behaviour is also covered by the automated hosted Chrome pass (steps 8.8 to 8.14 and 8.15) and the API tests, but that is not a screen-reader pass and is not counted as one.

QA review of this rerun (separate session) found no sign of a harness artifact: the verification queries the run's own household through the owner connection, after the human wait and before cleanup, and the same connection saw 0 records before and after. Limitation: the harness did not capture the page URL, network requests, or a screenshot at the end, so it cannot explain the absence. For any further attempt the harness should capture requests to `/api/trpc/cooking.*`, the final page URL, and a screenshot, and the observer should confirm they are working in the harness-opened Chrome window.

## Acceptance of the H4 steps 11 to 13 risk

ACCEPTED as a residual risk by the user on 2026-10-13 ("I accept the risk"): H4 steps 11 to 13 (confirm, change-and-undo link, undo) have no database-verified screen-reader evidence. This is an acceptance of the risk, not a pass: the steps remain uncertified. Compensating evidence, which is not a screen-reader pass: the automated hosted Chrome pass (8.8 to 8.15, axe zero violations) and the API tests cover the same behaviour. Steps 1 to 10 are the observer's report. Closing it later would take a database-verified repeat (harness-opened Chrome window, request/URL/screenshot capture, verification before cleanup).
