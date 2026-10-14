# Task 009 hosted verification record

Evidence for Gate 6 (Hosted Verification) of Task 009, produced by the Release Manager seat on 2026-10-14, following `009-hosted-verification-script.md`. No credential, token, link, session value, user id, household id, or connection string appears here. The harness lived outside the repository and is not committed.

Two runs are recorded: the FIRST run (product code `0c4f41d`) that found defect 7.6, and the FINAL run (product code `ff88105`, repository head `c9581f8` plus a test-only change) that passes. The final run is the evidence for closure; the first run is history. Project identity: the only Supabase project, the development project that holds migrations 0001 to 0007 (identified as in the Task 008 record).

## Result

**Gate 6 passes on the final product code, subject to one founder-accepted gap (manual VoiceOver, R6). The Portfolio PM focused delta audit (2026-10-14) is APPROVED with documentation corrections, which are made; the final Portfolio PM Closure audit is still to come.**
- Migration `0008_package_size` was applied ONCE to hosted development (2026-10-14, one transaction, success) and never reapplied or edited. The post-apply state is exactly the approved diff.
- The first run found blocking defect 7.6 (pantry mutations had no lock timeout). It was fixed (`ff88105`), independently reviewed and verified, and the final run proves on real separate connections, on the direct connection AND on a confirmed Session pooler, that every covered pantry mutation returns `CONFLICT BUSY` after about five seconds, writes nothing, leaves the row unchanged, and succeeds on retry.
- The manual VoiceOver pass was NOT RUN. Founder-accepted missing manual accessibility evidence (2026-10-14), recorded as an acceptance of risk, not a pass. Automated keyboard, axe, labeling, focus, and alert evidence stands.
- Cleanup: counts equal the post-apply baseline, per-table row hashes equal the pre-apply ones, every catalog snapshot is identical, the 12 curated recipes and their checksum are unchanged, no founder data touched. One disclosed residue event (below).

## Preflight and apply (migration 0008)

- Postgres 17.11; no session idle in transaction; migrations 0001 to 0007 present (`pantry_items`, `inventory_events`, `recipes`, `shopping_list_items`, `cooking_records`, `cooking_deductions`; the two `private` functions and the three Task 008 triggers enabled); no `package_size%` column (0008 absent).
- BEFORE: counts `auth.users` 1, `households` 1, `user_profiles` 1, `household_members` 1, `storage_locations` 3, `pantry_items` 0, `inventory_events` 0, `cooking_records` 0, `cooking_deductions` 0, `recipe_versions` 12, `recipe_ingredients` 110, shopping tables 0, `preference_profiles` 1; curated recipes 12 with version checksum `3eac2750...`; per-table row hashes of the four tables (all empty); catalog snapshots of columns (426), column ACLs (44), table ACLs and row security (18), policies (40), constraints (136), triggers (11), functions (8), indexes (48).
- Lineage re-check at apply time: `0008_package_size.sql` blob `e6ced601f079857ca49459b02a05290108f9e100`, `.down.sql` blob `924489d05d0e4b828e79fbc3099a33ee60c68b47`, migrations tree `d0b640109f5e978ed168bedce6aaa6d14917d81a`, the domain, API, database, and web trees and `cooking.ts` files equal the pins; CI green on the documentation head (run 38497781120).
- Apply: `0008_package_size.sql` exactly as committed, one connection, one transaction: **success** at 2026-10-14T01:55:20.900Z. No retry, no repair. The down migration was never run on hosted.
- Post-apply: exactly four new columns on `public.pantry_items` (`package_size_value numeric`, `package_size_unit text`, `package_size_display_unit text`, `package_size_text text`), all nullable, no default; exactly four new column ACL entries of the form `authenticated=w/postgres` and none for `anon` or PUBLIC; column UPDATE true for `authenticated` and false for `anon` on each, SELECT false for `anon`; table ACLs, row security, policies, constraints, triggers, functions, and indexes identical (zero added or removed); counts equal; per-table row hashes equal; no existing row carries a package size; Task 008 triggers and functions unchanged and enabled.
- Pooler proof (booleans only, nothing printed): the pooler address has the Supabase pooler host class, differs from the direct host, uses the Session-mode port, and carries a tenant-style user; the pooled backend's client address differs from the direct one, it sees the same data, keeps session state across statements, and keeps one backend across statements: **Session pooler confirmed**. (The supplied pooler string held the template placeholder in its password field; the placeholder was filled in process memory from the database password of the same role, never displayed or saved, as the Portfolio PM confirmed was acceptable.)

## First run, defect 7.6 (product code `0c4f41d`; history)

All sections passed (9A 38 checks, browser pass, concurrency 20 of 20 per case on both connection modes, zero `40P01`, every fold equal to the stored row) EXCEPT:
- **Defect 7.6 (blocking):** BUSY 0/3; still waiting after 8 s and then applied 3/3; waits 8236,8211,8223 ms [direct] Direct connection. Session pooler: BUSY 0/3; still waiting after 8 s and then applied 3/3; waits 8230,8306,8225 ms [session pooler]
- Low 1: a known-empty item without a unit read "Empty (approximate)". Low 2: after a successful Adjust the form stayed open with the old text.
- Harness issues fixed during the run (not product defects): fold comparison by JSON key order; timestamps returned as text; a leftover server holding the port (twice); the add-form reset race; a synchronization weakness in case 7.4b (lock waiters counted across concurrent runs; the final run is serial); the Task 008 section 4 and 6 checks assert global counts and must run alone.

## Final run (product code `ff88105`; serial, direct and Session pooler)

Pass counts (the Task 008 section 7 counts are those of the reconciled reruns, see below): 9A 37; 9B direct 11; 9B pooler 11; Task 008 regression sections 4 and 6 95; Task 008 section 7 (reconciled reruns) direct 16, pooler 16; browser 26. **Zero failures in every stage.** The Session pooler allows 15 simultaneous sessions (`EMAXCONNSESSION` beyond that): the Task 008 lock-timeout case therefore runs in batches of 3 on the pooler.

### Sections 4 and 6: database checks and API workflow (run 9A)

| Step | Result | What | Detail |
| --- | --- | --- | --- |
| 5 | pass | ephemeral identities T1, T2 (households) and T3 (no household) created |  |
| 4.1a | pass | positive control: authenticated insert naming the package_size columns commits |  |
| 4.1b | pass | positive control: authenticated update of the new columns changes 1 row |  |
| 4.1c | pass | update of household_id still refused (permission denied), next to the control above | permission denied for table pantry_items |
| 4.1c | pass | update of created_by still refused (permission denied), next to the control above | permission denied for table pantry_items |
| 4.1c | pass | update of created_at still refused (permission denied), next to the control above | permission denied for table pantry_items |
| 4.1c | pass | update of id still refused (permission denied), next to the control above | permission denied for table pantry_items |
| 4.2 | pass | anon refused: update pantry_items naming the new columns | permission denied for table pantry_items |
| 4.2 | pass | anon refused: select package_size_value naming the new columns | permission denied for table pantry_items |
| 4.2 | pass | anon refused: insert into naming the new columns | permission denied for table pantry_items |
| 4.3a | pass | T2 update of T1's package size affects 0 rows (control: T1's own update affected 1 above) |  |
| 4.3b | pass | T2 select of T1's package size returns 0 rows |  |
| 4.3c | pass | T2 insert naming H1 refused by row security |  |
| 4.4a | pass | positive control: a complete cook with a package-size write in the same transaction commits | undefined |
| 4.4b | pass | a forged cook (record with no deduction) is still refused with 0008 applied |  |
| 4.4c | pass | the three Task 008 triggers are enabled |  |
| 4.6 | pass | documented Low residual risk: direct SQL stores a nonsense size on an own-household item; the API refuses the same input; T2's data untouched | API: PACKAGE_SIZE_INVALID |
| 6.1a | pass | package size spellings stored normalized with display unit and original text; bare oz needs the kind; blank clears |  |
| 6.1b | pass | invalid sizes refused with specific tokens, nothing written |  |
| 6.2 | pass | bands over a 1 kg size: half 500, low 200, mostly_full 750, unopened 1000 (estimated); empty is a confirmed zero and stays active; no size gives no number then the estimate once a size is set | after size change from known-empty: 0 |
| 6.3 | pass | T009-D4 / A15 matrix: 15 cells (5 starts x 3 paths): refused without acknowledgement where required with nothing written, applied with it, undo restores |  |
| 6.3b | pass | without a size an exact amount is kept by update (no event) and reconcile refuses PACKAGE_SIZE_REQUIRED |  |
| 6.4 | pass | D7 pairings (12): mismatched dimension refused PACKAGE_SIZE_UNIT_MISMATCH on size update and create; a unit-less amount accepts any size; mass is never converted to volume |  |
| 6.5 | pass | confirm/adjust/empty each write one correct event; row updated_at = occurred_at = created_at; no-op writes no event; confirm refused without number; unit-less empty is a confirmed band; undo reverts | {"c1":true,"t":"correct","oc":true,"ou":true,"noop":null,"nu":"NOT_CONFIRMABLE","adj":"450","emp":"0","em2":["empty","confirmed"]} |
| 6.6 | pass | an item created with the empty band or the text 'empty' (no size), updated to empty, or reconciled empty is the same confirmed zero; matching treats it as none, never 'might have some' | confirmed |
| 7 | pass | stale and double press: the repeated token is STALE with nothing written; another item's token is STALE; an edit between load and press makes the old token STALE |  |
| 8 | pass | reviewList, list, events (and Skip, which is client-only) write nothing: md5 of every H1 item row and event row and the event count are identical before and after |  |
| 8b | pass | reviewList: archived items absent, needsReview items before exact ones, lastChangedAt present, the other household absent | 67 rows |
| 8c | pass | needsReview rows are all listed before any exact row |  |
| 9a | pass | cooking.preview marks the fullness-derived ingredient uncertain; cooking.confirm with it (alone or mixed with a confirmed one) is NOT_DEDUCTIBLE and writes nothing |  |
| 9b | pass | after the user confirms the estimate it becomes deductible; the cook and cooking.undo work |  |
| 9c | pass | reconcile after a cook makes that cook's undo NOT_LATEST; a cook after a reconcile sees the new amount (1.4 kg - 500 g = 900 g) |  |
| 11 | pass | cross-household denial: T2 using H1's ids is NOT_FOUND identical to an unknown id for reconcile and update; T1 using H2's id and create into H2's location NOT_FOUND; reviewList shows only the caller's household; H1 data unchanged | NOT_FOUND/NOT_FOUND |
| 12 | pass | signed-out, expired, and no-household callers refused for reconcile, reviewList, update, and create with the exact tokens |  |
| 13 | pass | boundary inputs recorded; 45 and 31 significant digits refused PACKAGE_SIZE_INVALID; 30 digits accepted and stored exactly; 1/2 kg and 1 dozen accepted as exact | unicode digits:PACKAGE_SIZE_INVALID ; nbsp:ok ; 61 chars:[   {     "origin": "string",     "code": "too_big",     "maximum": 60,     "inclusive": true,     "path": [       "packageSize"     ],     "message": "Use 60 characters or  |
| 15 | pass | clock check x10: a reconcile with the pre-edit token is always STALE and event stamps strictly increase | 0 findings  |
| 6.end | info | H1 counts at the end of section 6 | {"h":"<hash>","e":"<hash>","n":166} |
| C | info | cleanup start | qa-009-20261014-d20665 |
| C.a | pass | households deleted; rows left for run households (records,deductions,items,events) | [0,0,0,0] |
| C.d | info | AFTER==BEFORE not asserted per phase (concurrent runs); the global equality is asserted at the end of the whole run |  |

### Section 7, direct connection (N=20 per case; 7.6: 3 iterations for each of 6 mutations)

| Step | Result | What | Detail |
| --- | --- | --- | --- |
| 7.0 | info | connection mode DATABASE_URL: session state kept true; N=20 per case |  |
| 7.1 | pass | reconcile (token read before) queued first, then an edit queued behind it: first writer wins, second applies on top, never a lost update; stamps increase; fold equals stored [direct] | 20/20  |
| 7.2a | pass | an edit queued first, then a reconcile with the OLD token: STALE, nothing written by it; fold equals stored [direct] | 20/20  |
| 7.2b | pass | the reverse order with a fresh token: the reconcile applies on top of the edit [direct] | 20/20  |
| 7.3 | pass | double press: two reconciles with the SAME token queue behind a lock: exactly one succeeds, one is STALE, exactly one new correct event; fold equals stored [direct] | 20/20  |
| 7.4a | pass | reconcile queued first, then a cook of the same item: serial; the cook sees the reconciled amount; fold equals stored; no negative [direct] | 20/20  |
| 7.4b | pass | a cook queued first, then a reconcile with the old token: the reconcile is STALE; the cook applied; fold equals stored [direct] | 20/20  |
| 7.5 | pass | reconcile versus cooking.undo of an earlier cook: serial; an undo behind a reconcile is NOT_LATEST; a reconcile with the old token behind an undo is STALE; fold equals stored [direct] | 20/20  |
| 7.7 | pass | update with a package size versus a reconcile on a fullness-derived item, both orders: fold equals stored in both [direct] | 20/20  |
| 7.6 | pass | lock timeout: every covered pantry mutation (reconcile, update, adjust, archive, undo, restore) blocked behind a held row lock returns CONFLICT BUSY after about five seconds (mean 5501 ms), writes nothing and leaves the row unchanged, and the same request succeeds after the lock is released [direct] | 18/18  |
| 7.end | pass | 40P01 total 0; negative quantities 0; fold/ordering mismatches 0 |  |
| C | info | cleanup start | qa-009-20261014-86c053 |
| C.a | pass | households deleted; rows left for run households (records,deductions,items,events) | [0,0,0,0] |
| C.d | info | AFTER==BEFORE not asserted per phase (concurrent runs); the global equality is asserted at the end of the whole run |  |

### Section 7, Session pooler

| Step | Result | What | Detail |
| --- | --- | --- | --- |
| 7.0 | info | connection mode DATABASE_POOLER_URL: session state kept true; N=20 per case |  |
| 7.1 | pass | reconcile (token read before) queued first, then an edit queued behind it: first writer wins, second applies on top, never a lost update; stamps increase; fold equals stored [session pooler] | 20/20  |
| 7.2a | pass | an edit queued first, then a reconcile with the OLD token: STALE, nothing written by it; fold equals stored [session pooler] | 20/20  |
| 7.2b | pass | the reverse order with a fresh token: the reconcile applies on top of the edit [session pooler] | 20/20  |
| 7.3 | pass | double press: two reconciles with the SAME token queue behind a lock: exactly one succeeds, one is STALE, exactly one new correct event; fold equals stored [session pooler] | 20/20  |
| 7.4a | pass | reconcile queued first, then a cook of the same item: serial; the cook sees the reconciled amount; fold equals stored; no negative [session pooler] | 20/20  |
| 7.4b | pass | a cook queued first, then a reconcile with the old token: the reconcile is STALE; the cook applied; fold equals stored [session pooler] | 20/20  |
| 7.5 | pass | reconcile versus cooking.undo of an earlier cook: serial; an undo behind a reconcile is NOT_LATEST; a reconcile with the old token behind an undo is STALE; fold equals stored [session pooler] | 20/20  |
| 7.7 | pass | update with a package size versus a reconcile on a fullness-derived item, both orders: fold equals stored in both [session pooler] | 20/20  |
| 7.6 | pass | lock timeout: every covered pantry mutation (reconcile, update, adjust, archive, undo, restore) blocked behind a held row lock returns CONFLICT BUSY after about five seconds (mean 5527 ms), writes nothing and leaves the row unchanged, and the same request succeeds after the lock is released [session pooler] | 18/18  |
| 7.end | pass | 40P01 total 0; negative quantities 0; fold/ordering mismatches 0 |  |
| C | info | cleanup start | qa-009-20261014-d71739 |
| C.a | pass | households deleted; rows left for run households (records,deductions,items,events) | [0,0,0,0] |
| C.d | info | AFTER==BEFORE not asserted per phase (concurrent runs); the global equality is asserted at the end of the whole run |  |

### Section 8: signed-in Chrome pass, fresh server (harness-opened window)

| Step | Result | What | Detail |
| --- | --- | --- | --- |
| 8.0 | info | fresh app server started 2026-10-14T03:43:43.226Z (log opened with truncation; startup lines only expected) |  |
| 5 | pass | ephemeral session cookies obtained for T1, T2, T3 (no household) and T4 via supported magic-link verification (in memory only) |  |
| 8.1 | pass | signed out: /pantry/review redirects to sign-in with a clear message | /sign-in?reason=signed-out |
| 8.1b | pass | with the session cookies: signed in |  |
| 8.3a | pass | pantry form: the package-size field and its help are visible; half full with a 1 kg size stores 500 g estimated and shows 'Estimated from About half full' and 'Package size: 1 kg' |  |
| 8.3b | pass | the other items stored as typed (rice 700 g exact with size, beans number-less, salt about 100 g, milk 500 ml) | {"rice":{"v":"700","c":"confirmed","f":"unknown","pt":"1 kg","a":false},"beans":{"v":null,"c":"estimated","f":"half","pt":null,"a":false},"salt":{"v":"100","c":"estimated","f":"unknown","pt":null,"a":false},"milk":{"v":"500","c":" |
| 8.3c | pass | an invalid package size shows the specific message, keeps the typed text, and saves nothing | A package size must be exact, so leave out words like “about”. |
| 8.4 | pass | replace notice: choosing a fullness over an exact amount shows the plain notice before saving; saving replaces 700 g with the 500 g estimate labelled 'Estimated from ...' | Saving will replace the exact amount with an estimate from t |
| 8.2 | pass | the single 'Review pantry' link is on the pantry page only; no banner, badge, count, dialog, or reminder about reconciliation on Pantry, Cook tonight, Recipes, Shopping, Preferences |  |
| 8.5 | pass | Slow 3G: polite 'Loading your pantry' status shown, then the review page |  |
| 8.6 | pass | review content: a real list grouped by location headings, 'Nothing changes until you press a button', uncertainty in words, 'Last changed', package size; approximate items before exact ones; reading the page changed nothing | rows 5, headings Pantry |
| 8.7 | pass | Skip: the row stays with 'Skipped for now' and nothing is written (item and event hashes unchanged) |  |
| 8.8 | pass | Confirm / Adjust / Mark empty each write exactly one correct event and are announced; invalid text, a wrong-dimension amount, and a band over an exact amount without the tick give specific messages and write nothing; Confirm is absent for an item without a number | {"confirmOk":true,"adjOk":true,"emptyOk":true,"refusedOk":true,"ackRefused":true,"noConfirmBeans":true,"refusals":["Enter an amount such as 450 g or 2 cups.","The package size and the amount must both be weight, both volume, or bo |
| 8.8c | info | observation: how a marked-empty item without a unit reads on the review row | RUN Beans in Pantry Empty Empty Last changed Oct 13, 2026. Adjust qa-009-20261014-e9428e Beans Mark empty qa-009-2026101 |
| 8.8b | pass | fold of each touched item equals its stored row (Salt, Flour, Beans) |  |
| 8.9 | pass | keyboard only (Tab, Enter): a Confirm is pressed on the right row with a visible focus ring at every stop; exactly one event is written; focus returns to that row (QA-3 fix) | stops 10, focus after 0.3 s BODY:none, after 1.8 s LI:RUN Kbd |
| 8.10 | pass | double click on Confirm writes exactly one event | events +1 |
| 8.11 | pass | two tabs: confirming in tab 1 writes once; confirming the same item in tab 2 shows the stale message and writes nothing | This item changed since you loaded it, so nothing was saved. |
| 8.12 | pass | offline: Mark empty shows 'Could not reach the server' with a retry, nothing written, controls re-enabled; online, one press writes once | Could not reach the server. Check your connection  |
| 8.13 | pass | expired session: a signed-out/expired message with a sign-in link, the typed text kept, nothing written | alert 'You are signed out. Sign in to continue.', kept '123 g' |
| 8.14 | pass | T2 sees only H2's items (never H1's); T3 (no household) gets a denied state with no list | ry You do not have access to this household. Sign out and sign in again; if this keeps happening, yo |
| 8.15 | pass | empty states: an empty household says 'Nothing to review'; an all-exact pantry says 'Nothing needs review right now' |  |
| 8.16 | pass | pantry.undo reverts the item's latest reconcile event while it is latest (the web app has no pantry history list, so this is API-level) | no UI entry point |
| 8.17 | pass | axe (wcag2a/aa, 2.1 a/aa): pantry form with the replace notice 0, review page with the adjust form open 0, review page with an alert shown 0 violations |  |
| 8.18 | pass | console: 0 unexpected errors/warnings (8 expected during the forced offline/expired steps and the cross-household/no-household denials); requests to hosts other than the app and the Supabase project: 0 |  |
| 8.19 | pass | database verification before cleanup: every touched item folds to its stored row; H1 events by type ["add=10","adjust=1","correct=8"] |  |
| 6.14 | pass | application server log (fresh server): no run label, item names, recipe titles, or identifiers | 5 startup lines only (production server logs no requests) |
| C | info | cleanup start | qa-009-20261014-e9428e |
| C.a | pass | households deleted; rows left for run households (records,deductions,items,events) | [0,0,0,0] |
| C.d | info | AFTER==BEFORE not asserted per phase (concurrent runs); the global equality is asserted at the end of the whole run |  |

### Task 008 regression on the hosted service with 0008 applied

Sections 4 and 6 (run alone):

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
| 6.end | info | database counts after section 6 (cooking_records, deductions, events, items) | {"cr":174,"cd":179,"ev":484,"pi":184,"tot":"344197.3137275"} |
| C | info | cleanup start | qa-009-20261014-6e6fae |
| C.a | pass | households deleted; rows left for run households (records,deductions,items,events) | [0,0,0,0] |
| C.d | info | AFTER==BEFORE not asserted per phase (concurrent runs); the global equality is asserted at the end of the whole run |  |

Section 7 (Task 008 cases 7.1 to 7.8 and 7.7a to 7.7d), reconciled 2026-10-14 after the Portfolio PM delta audit.

**Correction.** The first final-run logs of this section (`final-008B-direct`, `final-008B-pooler`, run 03:28 to 03:43) carried a stale hard-coded `7.7e` row reading "pooler comparison NOT run ... no distinct session-pooler string exists", and their rows did not record which connection they used, so the raw logs did NOT by themselves substantiate Session-pooler execution (only the launch settings did). That row was a leftover of the Task 008 rerun, written before a real pooler string existed; it was wrong for this run. The conclusion was not rewritten from launch settings. Instead the harness was fixed (step 7.0 now probes and records the connection under test: session state kept, same backend across statements, same data, and whether the client address equals the direct monitor's; step 7.7e now states the mode that actually ran) and the section was rerun on the same final product code, serially, direct first and then the Session pooler (batches of 3 because of the pooler's 15-session limit). The reruns below REPLACE the first final-run rows for this section. Both reruns pass with zero failures, zero `40P01`, and no negative quantity.

What the raw rerun logs substantiate:
- Direct run (13:19 to 13:34): 7.0 reports "connection under test: direct (DATABASE_URL) ... client address same as the direct monitor's: true".
- Session pooler run (13:34 to 13:51): 7.0 reports "connection under test: session pooler (DATABASE_POOLER_URL); session state kept true, same backend across statements true, same data as the monitor true; client address same as the direct monitor's: **false**", which is the pooler signature (the pooled backend is reached from the pooler's address, not from the harness machine's).
- Cases 7.7a, 7.7b, 7.7c, and 7.7d have identical outcomes on both connections (20 of 20 each; the documented R1 and R2 behaviors reproduced the same way; the deferred check under contention committed 20 of 20 with zero integrity errors), and every other step has the same result on both. Abort rule A4's pooler clause (a Task 008 trigger that does not fire through the pooler) is therefore verified.
- After both reruns the database is again at baseline: counts equal the post-apply counts, per-table row hashes equal the pre-apply hashes, catalog snapshots identical, no idle transactions, no server process.

Direct connection (rerun):

| Step | Result | What | Detail |
| --- | --- | --- | --- |
| 7.0 | pass | concurrency setup, N=20 iterations per case; connection under test: direct (DATABASE_URL); session state kept true, same backend across statements true, same data as the monitor true; client address same as the direct monitor's: true |  |
| 7.1 | pass | same-key race: exactly one record, one consume event, quantity reduced once, one replayed (waiters observed in 20/20) | 20/20 ok  |
| 7.2 | pass | undo vs undo: exactly one changed:true, one changed:false, one correct event, exact restore (waiters observed 20/20) | 20/20  |
| 7.3a | pass | undo vs pantry edit, undo-first: stored state, event order (add,consume,correct,adjust) and full trail fold all equal the serial result | 20/20  |
| 7.3b | pass | undo vs pantry edit, edit-first: stored state, event order (add,consume,adjust; undo refused NOT_LATEST) and full trail fold all equal the serial result | 20/20  |
| 7.8a | pass | confirm vs pantry edit, cook-first: stored state, event order and full trail fold equal the serial result | 20/20  |
| 7.8b | pass | confirm vs pantry edit, edit-first: stored state, event order and full trail fold equal the serial result | 20/20  |
| 7.4 | pass | rolled-back first request frees the key: B takes over (waiters observed 20/20) | 20/20  |
| 7.5 | pass | lock timeout to BUSY after ~5 s then success on retry (confirm 20/20, undo 20/20); mean wait 5818 ms |  |
| 7.6 | pass | opposed item order: both complete, no deadlock, quantities equal the serial result | 20/20  |
| 7.7a | pass | forged cook in an ordinary transaction: commit refused, zero rows remain | 20/20  |
| 7.7b | pass | SET CONSTRAINTS ALL IMMEDIATE then re-edit commits (documented R1): 20/20; left behind: pantry quantity edited to a value other than the restored one, undo mark kept, no row in H2. Immediate check BEFORE an empty record refuses at insert: 20/20 |  |
| 7.7c | pass | post-commit direct edit (R2): API undo refused NOT_LATEST 20/20; raw-SQL undo that restores the pantry itself commits (documented) 20/20 |  |
| 7.7d | pass | deferred check under contention: committed 20, BUSY 0, integrity errors 0 |  |
| 7.7e | info | cases 7.7a, 7.7b, 7.7c and 7.7d completed through the direct connection (see step 7.0 for the self-check of this connection); the direct and Session-pooler outcomes are compared across the two runs |  |
| 7.end | pass | replay equals projection for touched items (mismatches excluding intentional 7.7b/c edits: 0); orphan records: 0; 40P01 total: 0; negative quantities: 0 |  |
| C | info | cleanup start | qa-009-20261014-f0e990 |
| C.a | pass | households deleted; rows left for run households (records,deductions,items,events) | [0,0,0,0] |
| C.d | info | AFTER==BEFORE not asserted per phase (concurrent runs); the global equality is asserted at the end of the whole run |  |

Session pooler (rerun, batches of 3):

| Step | Result | What | Detail |
| --- | --- | --- | --- |
| 7.0 | pass | concurrency setup, N=20 iterations per case; connection under test: session pooler (DATABASE_POOLER_URL); session state kept true, same backend across statements true, same data as the monitor true; client address same as the direct monitor's: false |  |
| 7.1 | pass | same-key race: exactly one record, one consume event, quantity reduced once, one replayed (waiters observed in 20/20) | 20/20 ok  |
| 7.2 | pass | undo vs undo: exactly one changed:true, one changed:false, one correct event, exact restore (waiters observed 20/20) | 20/20  |
| 7.3a | pass | undo vs pantry edit, undo-first: stored state, event order (add,consume,correct,adjust) and full trail fold all equal the serial result | 20/20  |
| 7.3b | pass | undo vs pantry edit, edit-first: stored state, event order (add,consume,adjust; undo refused NOT_LATEST) and full trail fold all equal the serial result | 20/20  |
| 7.8a | pass | confirm vs pantry edit, cook-first: stored state, event order and full trail fold equal the serial result | 20/20  |
| 7.8b | pass | confirm vs pantry edit, edit-first: stored state, event order and full trail fold equal the serial result | 20/20  |
| 7.4 | pass | rolled-back first request frees the key: B takes over (waiters observed 20/20) | 20/20  |
| 7.5 | pass | lock timeout to BUSY after ~5 s then success on retry (confirm 20/20, undo 20/20); mean wait 5802 ms |  |
| 7.6 | pass | opposed item order: both complete, no deadlock, quantities equal the serial result | 20/20  |
| 7.7a | pass | forged cook in an ordinary transaction: commit refused, zero rows remain | 20/20  |
| 7.7b | pass | SET CONSTRAINTS ALL IMMEDIATE then re-edit commits (documented R1): 20/20; left behind: pantry quantity edited to a value other than the restored one, undo mark kept, no row in H2. Immediate check BEFORE an empty record refuses at insert: 20/20 |  |
| 7.7c | pass | post-commit direct edit (R2): API undo refused NOT_LATEST 20/20; raw-SQL undo that restores the pantry itself commits (documented) 20/20 |  |
| 7.7d | pass | deferred check under contention: committed 20, BUSY 0, integrity errors 0 |  |
| 7.7e | info | cases 7.7a, 7.7b, 7.7c and 7.7d completed through the session pooler connection (see step 7.0 for the self-check of this connection); the direct and Session-pooler outcomes are compared across the two runs |  |
| 7.end | pass | replay equals projection for touched items (mismatches excluding intentional 7.7b/c edits: 0); orphan records: 0; 40P01 total: 0; negative quantities: 0 |  |
| C | info | cleanup start | qa-009-20261014-27b3cf |
| C.a | pass | households deleted; rows left for run households (records,deductions,items,events) | [0,0,0,0] |
| C.d | info | AFTER==BEFORE not asserted per phase (concurrent runs); the global equality is asserted at the end of the whole run |  |

## Manual VoiceOver (AC18): NOT RUN, founder-accepted

A session was prepared (harness-opened window, checklist `009-voiceover-checklist.md`, database checks fixed in advance) and the founder then explicitly accepted the risk of not running the manual pass and asked not to be asked again. The session was closed and its data deleted (0 rows left for its households). The database checks for the observer's actions correctly showed no actions. This is recorded as **founder-accepted missing manual accessibility evidence, not a pass**; the acceptance covers VoiceOver only and does not cover defect 7.6.

## Cleanup and residue (exact counts)

- Each phase deleted its own households and ephemeral users (households first, then profiles, then auth users); every stage reports 0 rows left for its households.
- **Disclosed residue:** an earlier concurrent Task 008 regression run on the Session pooler crashed (`EMAXCONNSESSION`, an uncaught exception) before its own cleanup and left two ephemeral test users with their households (145 items, 410 events, 148 cooking records). They were identified strictly by the reserved test domain and run-label pattern (and their households by test ownership), and deleted by id in the harness order after the final run. The founder's user, household, and the 12 curated recipes were not among them.
- After that deletion: counts of all 14 tables equal the post-apply baseline (`auth.users` 1, `households` 1, `pantry_items` 0, `inventory_events` 0, `cooking_records` 0, `cooking_deductions` 0, curated recipes 12 with checksum `3eac2750...`); the per-table row hashes equal the pre-apply hashes; the eight catalog snapshots equal the post-apply snapshots; no session idle in transaction; the production build output was deleted and no server process remains; scans for JWT-, secret-key-, and connection-string-shaped text found 0 hits in the scratch outputs and the repository.

## Findings and open items

- Defect 7.6: fixed and verified on the hosted service on both connection modes. Closed.
- Low 1 and Low 2: fixed; browser pass confirms the form closes and the known-empty wording.
- Info (QA): a known-empty review row prints "Empty" twice (amount and hint). Left alone.
- Low (Technical Lead): the five second lock timeout stays active for the rest of the transaction after the first lock; a later lock wait would surface as a raw timeout instead of BUSY. Very unlikely; the transaction rolls back safely.
- Delta audit: the focused Portfolio PM delta audit of the three changed product files (`packages/api/src/pantry.ts`, `packages/domain/src/pantry.ts`, `apps/web/components/pantry-review.tsx`) was APPROVED with documentation corrections on 2026-10-14, renewing the product lineage at `ff88105`. Still open for Closure: the final Portfolio PM Closure audit. Carried: the Low residual risk of unvalidated package sizes via direct own-household SQL (accepted by the Portfolio PM for hosted development); R4 and `H-R1-3` as before; the transaction-mode pooler (port 6543) was not tested, only the Session pooler.
