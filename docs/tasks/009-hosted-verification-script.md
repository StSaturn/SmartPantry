# Task 009 hosted verification script

Written by the Independent QA Engineer (Gate 5 owner) for the Release Manager. It is the hosted
verification script, the signed-in browser script, the manual VoiceOver procedure, and the cleanup
plan required by Gate 5. Commit under test: product code at `ff88105` (reopened Implementation; section 7 step 6 and section 8 steps 6 and 8 updated for defect 7.6 and the two Low findings; earlier frozen at `0c4f41d`, where QA found and the Delivery Lead fixed QA-1, QA-2, QA-3, QA-5 after `5077712`; see the task file)
(`task-009-intake`); the head adds QA files and documentation only. Task:
`009-fullness-bands-and-reconciliation.md`. Model: `008-hosted-verification-script.md` and the
lessons recorded in the Task 008 closure sections.

> HISTORICAL as to this sentence: when this script was written migration `0008_package_size` had never been applied. It was applied once to hosted development on 2026-10-14 after the Portfolio PM approval (see `009-hosted-verification-record.md`); the preconditions below were followed.

Migration `0008_package_size` has NEVER been applied anywhere (at the time of writing). Nothing in this document contains a
credential, token, link, or session value, and none may be added. Do not print, log, screenshot, or
persist any value read from the environment secret store.

## 0. Rules that apply to every step

- Only the Release Manager runs this, and only after section 1 is satisfied. QA reviews the step log
  and may require reruns.
- THE HOSTED APPLICATION OF 0008 MUST NOT HAPPEN until the Portfolio PM has approved the exact
  migration lineage and the rollback evidence (section 1, item 2). No approval recorded means stop.
- Never use the founder's household, any real user or address, or the 12 curated recipes as test
  data. Read the curated recipes only.
- Every created thing carries one run label: `qa-009-<YYYYMMDD>-<6 random hex>` (RUN). It appears in
  item names, notes, recipe titles, and the auth user email local part. The email domain is the
  reserved test domain from `quality-strategy.md` (never a real mailbox).
- Keep the harness script outside the repository (session scratchpad) or delete it at the end. Do not
  commit it. It reads secrets only from the process environment and never echoes them, including in
  error messages. Wrap every connection error so no connection string is printed.
- Record every step in a step log: timestamp (UTC), step id, action in words, result (pass or fail),
  console errors, artifact name. Artifacts contain no personal data and no secrets.
- Lessons from Task 008 that are rules here:
  1. A refusing probe proves nothing without a positive control in the same session (G10, G11): every
     "refused" check below names the matching accepted control and runs both.
  2. Clock ordering (HV-1): every event timestamp check is repeated on the hosted service.
  3. `DATABASE_POOLER_URL` equalled the direct URL in the Task 008 rerun, so no pooler was tested. Section
     3 step 5 proves a genuine Session pooler (host class and port, by boolean only) before any pooler
     result counts.
  4. Observer-reported steps are not evidence (R5). The manual VoiceOver pass (section 9) is verified
     against the database BEFORE cleanup, with the counts captured at the start.
  5. A stale local server gave misleading browser results: restart the app server fresh before the
     browser phase and record its start time.
  6. Cleanup must return every count to the BEFORE record exactly.
- Abort rules are in section 13. Read them first.

## 1. Preconditions

All must be true before step 2. Check by presence only, never by printing values.

1. Independent QA is passed on this exact product commit, the approver (a separate Technical Lead
   session) is recorded, and the Release Manager's completeness check is recorded in
   `delivery/status.md`. All QA findings are fixed or accepted by the Technical Lead with a note.
2. The Portfolio PM has recorded the Class A approval for migration 0008 in the "Recorded approvals"
   table of `delivery/status.md`, naming: the commit SHA; the exact blobs
   `0008_package_size.sql` `e6ced601f079857ca49459b02a05290108f9e100` and `0008_package_size.down.sql`
   `924489d05d0e4b828e79fbc3099a33ee60c68b47`; the statement-by-statement summary (one `alter table`
   adding four nullable columns, one `grant update (...)` on exactly those four columns); the local
   rollback evidence (forward, down, forward, and injected failures with Task 008 cooks present: QA test
   `packages/database/test/qa-package-size.test.ts`); the catalog diff (four columns, one column grant);
   and the interpretation recorded in design A13 (the column grant must not be converted to a
   table-level grant). The delegation line is T009-D5 (additive, non-destructive, hosted development
   only). If the Portfolio PM rules anything else, it is Class B and the founder approval is recorded
   instead. No approval recorded: stop, do not apply.
3. Lineage re-check at apply time (from the repository, no database): the following must equal the
   values recorded in the task file. Any difference stops the run (A1).
   - `git hash-object` of each file `0001` to `0007` `.sql` and `.down.sql` (14 blobs), and of both 0008 files;
   - `git rev-parse <commit>:packages/api/src/cooking.ts` = `f210385f4f6057b0666d0eaf328524653646f068`;
   - `git rev-parse <commit>:packages/domain/src/cooking.ts` = `482ae644ca2672d178d254f168fb64c9b2494e83`;
   - `git diff main -- packages/database/migrations packages/api/src/cooking.ts packages/domain/src/cooking.ts` shows only
     the two new 0008 files.
4. CI for the commit is green; record run id and conclusion.
5. The environment secret store provides these variables (check each is set and non-empty, printing
   only "set" or "missing"): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`,
   `DATABASE_URL` (direct Postgres, server only), `DATABASE_POOLER_URL` (Session pooler, server only),
   `SUPABASE_SECRET_KEY` (server only, not the legacy `service_role` key). If any is missing, stop with one
   concise escalation. Do not look for values anywhere else.
6. The target is the hosted development project only; confirm by project name (not by printing the URL).
   No production environment exists; none may be touched.
7. Node 22 or newer and pnpm 10; repository at the commit under test with `pnpm install` done.
8. A Chrome window is available that the HARNESS opens (section 8), and, for section 9, a macOS machine
   with VoiceOver and a human observer present for the whole session.

## 2. Preflight state checks (read only)

Through `DATABASE_URL` with `set default_transaction_read_only = on`. Record every result.

1. Migrations 0001 to 0007 present: `to_regclass` is non-null for `public.pantry_items`,
   `public.inventory_events`, `public.recipes`, `public.shopping_items`, `public.cooking_records`,
   `public.cooking_deductions`; the two `private` functions `cooking_integrity()` and
   `cooking_deductions_guard()` exist; the three triggers `cooking_records_integrity`,
   `cooking_deductions_integrity`, `cooking_deductions_guard` exist with `tgenabled = 'O'`.
   If any is missing, stop (A2): the Task 008 migration is a prerequisite.
2. Migration 0008 is absent and not partly applied: `select count(*) from information_schema.columns where table_schema = 'public'
   and table_name = 'pantry_items' and column_name like 'package_size%'` is 0. Any other result: stop (A2).
3. `show server_version`; confirm Postgres 13 or newer (as for 0007).
4. Baseline counts (the BEFORE record, section 12): rows in `auth.users` (count only), `households`, `user_profiles`,
   `household_members`, `storage_locations`, `pantry_items`, `inventory_events`, `cooking_records`,
   `cooking_deductions`, `recipes` (split by visibility), `recipe_versions`, `recipe_ingredients`,
   `shopping_items`, `preference_profiles`; the curated recipe count (expect 12) and
   `md5(string_agg(id::text, ',' order by id))` of the curated version ids; and ONE md5 per table over the
   existing (pre-0008) columns of `pantry_items` and over all of `inventory_events`, `cooking_records`,
   `cooking_deductions`. These hashes are re-taken after the apply (section 3 step 4) to prove no existing row changed.
5. Snapshots of pre-existing objects, taken now and compared after the apply, exactly as QA's local
   test `packages/database/test/qa-package-size.test.ts` does: `information_schema.columns` for the `public`,
   `private`, and `auth` schemas; `pg_attribute.attacl` for every column of every `public` table; `relacl`,
   `relrowsecurity`, `relforcerowsecurity` of every `public` table; all of `pg_policy` (with expressions and roles);
   all `public` constraints (`pg_get_constraintdef`); all non-internal triggers (`pg_get_triggerdef`); every function
   in `private` and `public` (ACL, security definer flag, md5 of source); all `public` indexes.
6. Lock exposure: `alter table ... add column` (nullable, no default) takes a brief ACCESS EXCLUSIVE lock and no rewrite.
   Record `count(*)` of `pantry_items`; if above 1,000,000 stop and ask. Confirm no session is
   `idle in transaction` apart from this one.

## 3. Apply migration 0008 (one transaction)

Only after sections 1 and 2 pass.

1. Open one connection. Run the contents of `packages/database/migrations/0008_package_size.sql` exactly as committed
   (it contains its own `begin` and `commit`). Do not edit or split it. Record the timestamp and the result
   (success, or the error text without any connection string).
2. Any error or unexpected result: stop. No retry, no manual repair, no further verification (A3). Escalate to
   the Portfolio PM and the founder with the captured output.
3. Post-apply state (read only), all must hold:
   - exactly four new columns exist on `public.pantry_items`: `package_size_value numeric`, `package_size_unit text`,
     `package_size_display_unit text`, `package_size_text text`; all nullable, no default;
   - the snapshots of section 2 step 5 are identical except for exactly those four columns in `information_schema.columns`
     and exactly four new `attacl` entries (one per new column) each of the form `authenticated=w/<owner>`, with no `anon`
     and no PUBLIC entry; `relacl`, policies, constraints, triggers, functions, and indexes are identical;
   - the md5 per table over the pre-0008 columns (section 2 step 4) is IDENTICAL for `pantry_items`,
     `inventory_events`, `cooking_records`, `cooking_deductions`; row counts unchanged; all four new columns are null
     for every existing row (`count(*) filter (where package_size_value is not null or ...)` = 0);
   - effective rights: `has_column_privilege` UPDATE is true for `authenticated` and false for `anon` on each new
     column; SELECT on the new columns is false for `anon`.
4. Record the BEFORE and AFTER hashes side by side in the step log.
5. Pooler proof (no value printed): the host of `DATABASE_POOLER_URL` is a Supabase pooler host class and differs from the
   host of `DATABASE_URL`, and the connection reports the pooler (for example `select inet_server_port()` differs, or the
   application name/`pg_stat_activity` entry is from the pooler). Record only "Session pooler confirmed" or
   "NOT a pooler". If it is not a pooler, every pooler line in section 7 is NOT RUN and the gate cannot be
   closed without a Portfolio PM ruling.

Down migration: NOT run on hosted (rehearsed locally). Run `0008_package_size.down.sql` only under abort rule A4 with
Portfolio PM approval; it loses package sizes written after the apply and nothing else.

## 4. Hosted database checks (the migration and Task 008 regression)

Each as the role named, in a transaction that sets `set_config('role', '<role>', true)` and, for `authenticated`,
`request.jwt.claims` for the temporary identities of section 5. Each refusal runs next to its positive control
(lesson 1).

1. Column grants for `authenticated` on the four new columns: UPDATE yes; table-level INSERT/SELECT already granted
   (a row inserted with `package_size_*` set commits; positive control). `household_id`, `created_by`, `created_at`, `id`
   remain NOT updatable (update of each is permission denied; positive control: update of `package_size_text`).
2. Anonymous denial, role `anon`: `update ... set package_size_value`, `select package_size_value`, and an `insert`
   naming the new columns all fail permission denied (control: the same statements as T1 succeed).
3. Cross-household as T2 against T1's item: `update ... set package_size_*` affects 0 rows (control: T1's own update
   affects 1); `select package_size_value` returns 0 rows; an `insert` naming H1 as `household_id` is refused by row
   security.
4. Task 008 integrity still holds with 0008 applied (re-run of 008 script section 4 step 5 on the same tables): complete
   cook and complete undo commit (positive controls, also with a `package_size_*` update inside the same transaction);
   record with no deduction, deduction with a mismatched event, pantry not reduced, archived item, later or reused
   deduction, `created_txid` supplied, undo mark without correction, partial undo, wrong attribution are refused with
   the guard or integrity message (not an unrelated error); `delete`, `truncate`, `session_replication_role = replica`,
   `disable trigger`, `drop trigger` refused. Triggers `tgenabled = 'O'` after every probe.
5. The two `private` trigger functions are not executable by `authenticated` or `anon` (unchanged from the snapshot).
6. Direct SQL cannot validate package size (documented Low residual risk): record that a member can store a nonsense size
   for an own-household item with SQL, that the API refuses the same input, and that no other household is affected.

## 5. Q-TESTACCT: ephemeral test identities (in memory only)

Unchanged from the Task 008 script, section 5. Three identities: T1 (household H1), T2 (household H2), T3 (an auth user
with NO household, for the no-household checks). Only `auth.admin` calls, `hashed_token` from `generateLink`, `verifyOtp`
in an `@supabase/ssr` client whose cookie adapter captures in memory. Provision H1 and H2 through the real
`account.bootstrap`. If any step cannot be done with supported authentication without exposing a secret or changing
authentication behavior, stop with one Q-TESTACCT escalation (A6). At the end (section 12) delete data, then households,
then auth users.

## 6. Full workflow through the real API code

As T1 (H1), with H2 for cross-household cases, through `createCaller` over the hosted database. Record row counts of
`pantry_items`, `inventory_events`, `cooking_records`, `cooking_deductions` before and after each mutation. Names carry
RUN. After EVERY write below, fold the item's events with `replayInventoryEvents` and compare quantity, package size,
archived, and notes to the stored row (the "fold check"); any difference is a Critical finding.

1. Package size entry (AC1): create/update with "500 g", "1 l", "12 each", "1 kg", "2 lb", "5 oz" with and without the ounce kind
   [stored normalized g/ml/each with display unit and original text; "5 oz" without kind refused PACKAGE_SIZE_AMBIGUOUS_OUNCE];
   blank clears on update; rejected: "about 500 g", "a big bag", "1e3", "-1 g", "0 g", "500", "500 g g" [specific PACKAGE_SIZE_ tokens, counts unchanged].
2. Fullness to amount (AC2 to AC4): 1 kg size and band half gives exactly 500 g `estimated`; low 200; mostly_full 750; unopened 1000;
   empty gives a confirmed zero that stays active; no size gives no number (AC3); size change recomputes a derived amount only.
3. T009-D4 / A15 matrix on the hosted service (start states: exact amount, typed approximate amount, and a known-empty `0 g` amount, which also needs the acknowledgement; each cell: refused without acknowledgement with nothing written; applied with it; undo restores):
   start state in {exact "700 g", typed "about 700 g", fullness-derived, no amount} x path in {`pantry.update` fullness, `reconcile adjust` fullness,
   `reconcile adjust` text "running low"} with a 1 kg size. Derived and no-amount starts need no acknowledgement. Without a size the exact amount is kept
   (update) or PACKAGE_SIZE_REQUIRED (reconcile).
4. D7 pairings: every amount dimension (mass, volume, count, no unit) x size dimension, on create, size update, amount update, and reconcile adjust
   [mismatch refused PACKAGE_SIZE_UNIT_MISMATCH with counts unchanged; no unit accepts any size; a derived amount follows a new-dimension size].
5. Reconcile (AC9 to AC11): confirm (numeric amount and unit only; NOT_CONFIRMABLE otherwise), adjust (exact amount and band), mark empty (confirmed zero; unit-less
   item gets band empty confirmed), each exactly one `correct` event with before and after, row `updated_at` = event `occurred_at` = `created_at`
   (one instant), no-op writes no event, `pantry.undo` reverts while latest, fold check after each.
6. `empty` semantics: create with band empty or text "empty" and NO size, update to empty, reconcile empty/adjust empty, in all cases the same confirmed-zero
   result. NOTE: QA-1 is FIXED at `0c4f41d`: the create path with no size, with the empty band or the text "empty", must also be a confirmed known-empty (a failure here is a regression). Matching and shortfall treat a known empty item as zero (status missing / insufficient).
7. Stale and double press: reconcile twice with one token [second CONFLICT STALE, one event]; token from another item; edit between load and press.
8. Review list and views: `pantry.reviewList` ordering (needsReview first), `lastChangedAt` = latest event of any type including a cook; archived items
   absent. SNAPSHOT: md5 of every H1 `pantry_items` row and `inventory_events` row and event counts before and after `reviewList`, `list`, `events`, and a
   skipped row [identical].
9. Estimates in cooking (AC6, AC7): `cooking.preview` marks a fullness-derived ingredient uncertain; `cooking.confirm` with it [NOT_DEDUCTIBLE, counts unchanged];
   a mix of one confirmed and one estimated [NOT_DEDUCTIBLE, nothing written]; after the user confirms the estimate via reconcile it becomes deductible and the cook
   and `cooking.undo` work; reconcile after a cook makes the cook undo NOT_LATEST; a cook after a reconcile sees the new amount.
10. Task 008 regression on the hosted service: re-run 008 script section 6 steps 1 to 15 (preview, confirm, idempotency, undo, refusals, replay equals projection, clock
    check repeated 10 times) unchanged.
11. Cross-household denial for `pantry.reconcile`, `pantry.reviewList`, `pantry.update`/`create` with `packageSize` and `acknowledgeReplaceExact`: as T2 using H1's ids
    [NOT_FOUND identical to an unknown id, H1 data unchanged]; as T1 using H2's ids [NOT_FOUND]; `create` into H2's storage location [NOT_FOUND].
12. Signed-out, expired, no household (T3): every new or changed procedure [UNAUTHORIZED SIGNED_OUT; UNAUTHORIZED SESSION_EXPIRED; FORBIDDEN NO_HOUSEHOLD].
13. Boundary inputs: unicode digits, non-breaking space, 61-character text, whitespace-only, 0.0000001 g, "1/2 kg", "1 dozen", a 45-digit number. Record the outcome of each;
    the 45-digit case and any size over 30 significant digits must be REFUSED with `PACKAGE_SIZE_INVALID` (QA-2 fixed); the 30-digit boundary `123456789012345678901234567890 g` must be accepted and stored exactly.
14. Logs: capture harness stdout/stderr for the whole section and grep for item names, RUN-labelled titles, amounts, package sizes, and ids [zero hits in application logs].

## 7. Concurrency with real separate connections

Each case opens its own Postgres client (one connection each) wrapped in `withUserScope` for T1; a monitoring connection observes `pg_stat_activity.wait_event_type = 'Lock'`
(deterministic interleavings with `pg_sleep`, not wall-clock guesses). Run EVERY case through the direct connection AND the Session pooler (section 3 step 5 must have confirmed it is a
pooler). N = 20 per case per connection mode, on fresh items. Across all iterations: zero SQLSTATE `40P01`, no negative quantity, and the fold of every touched item's events equals the stored row.

1. Reconcile versus edit, order A: connection A holds the item lock (`select ... for update`, then sleeps); B calls `pantry.reconcile` (token read before); C calls `pantry.update` (notes or size) and queues behind. Release A.
   Expect the FIRST writer to win; the second applies on top (edit) or is refused STALE (reconcile with the old token); never a lost update; trail sorted by `occurred_at` with strictly increasing stamps; fold equals stored.
2. Reconcile versus edit, order B: the edit commits first and a reconcile that began earlier queues behind it with the old token [STALE, nothing written]; and the reverse order with a fresh token [reconcile applies].
3. Double press: two connections call `pantry.reconcile` with the SAME token while A holds the lock [exactly one succeeds, one STALE, exactly one new `correct` event, fold equals stored].
4. Reconcile versus cook: B calls `pantry.reconcile`, C calls `cooking.confirm` on the same item [serial order either way; no negative; cook undo NOT_LATEST after a later reconcile; fold equals stored].
5. Reconcile versus `cooking.undo` of an earlier cook [serial; undo refused NOT_LATEST if reconcile first].
6. Lock timeout (defect 7.6, fixed at `ff88105`; RERUN on the direct connection AND the confirmed Session pooler, at least 3 iterations per mode, on fresh items): A holds the item lock beyond 8 s (`select ... for update`, then `pg_sleep`). For EACH of `pantry.update`, `adjust`, `archive`, `restore` (archived item), `undo` (latest event), `reconcile` (confirm, empty, adjust), B calls it and queues behind A.
   Expect CONFLICT `BUSY` after about 5 s (measure the elapsed time: between 4.5 s and 6.5 s; NOT the 8.2 s wait seen in the first run), no new event, the item row and its md5 and `updated_at` unchanged, the event count unchanged. After A releases, the SAME request retried succeeds and writes exactly one event, and the fold equals the stored row.
   Also: `show lock_timeout` on B's connection after the BUSY and after a success is the session default (the setting is transaction-local and must not leak through the pooler); `pantry.create` is unaffected (no item lock, no BUSY); a lock released before 5 s is NOT reported as BUSY (A holds for 2 s: the request succeeds); a 40P01 deadlock, if ever seen, is NOT reported as BUSY (any occurrence is still a Critical failure of this section). Cook cases (Task 008) keep their own BUSY behavior unchanged.
7. `update` with `packageSize` versus `reconcile` on a derived item in both orders [fold equals stored in both].
8. Task 008 cases 7.1 to 7.7 of the 008 script re-run unchanged on both connection modes (the table is shared); 7.7a to 7.7d must be identical between direct and pooler (abort rule A4 pooler clause).

Pass: all iterations match, zero `40P01`, no negative quantity, no orphan record, fold equals stored everywhere.

## 8. Signed-in Chrome step list (hosted development, ephemeral identity)

The HARNESS opens the Chrome window (a window the observer is not driving), with the captured cookies for T1 (T2 only where stated), against a FRESHLY started app server (lesson 5). Record
each step with timestamp, result, console errors, the request/URL list for the page (only the app origin and the Supabase project host are allowed), and a screenshot containing only RUN-labelled data
(no personal data). Take the BEFORE counts of section 2 step 4 first.

1. Signed out: open `/pantry/review` [redirect to sign-in with a clear message]. Add cookies, reload [signed in, household bootstrapped].
2. Pantry page: the single "Review pantry" link is present; there is NO banner, badge, count, dialog, or reminder about reconciliation on any of the pages Pantry, Cook tonight, Recipes, Shopping, Preferences (AC8) [navigate each].
3. Pantry form: add items "Flour" 1 kg size with half full; "Rice" 700 g exact with a 1 kg size; "Beans" with "half a bag"; "Salt" "about 100 g"; a milk item "500 ml". Package size field and help text
   visible; "500 g" stores and is shown back; invalid values show the specific message and nothing is saved.
4. Replace notice: choose a fullness for Rice (exact 700 g, size known) [plain notice and a required tick; without the tick the call is refused with an explanation; with it the estimate 500 g appears labelled "Estimated from ..."].
5. Review page loading state: throttle Slow 3G and open `/pantry/review` [polite "Loading your pantry", no layout jump].
6. Review page content (known-empty wording, Low 1 fixed at `ff88105`: an item marked empty, with or without a size, reads "Empty" with no "(approximate)" on BOTH the Pantry page and the review page, while a plain fullness band such as "About half full" still reads "(approximate)" on both): a real list grouped by location headings; approximate/estimated/unknown items first; each row shows name, location, amount with uncertainty in words, "Last changed", package size; archived items absent; "Nothing changes until you press a button" visible; pantry unchanged (verify in a second tab and in the database).
7. Skip: press Skip on a row [row stays, "Skipped for now", nothing written: database hash of rows and events unchanged].
8. Confirm / Adjust / Mark empty each on a different row [announced politely; one `correct` event per press; Confirm absent for items without a number and unit]. Adjust with an invalid amount, a wrong-dimension amount, and a band over an exact amount without the tick [specific messages, nothing written].
   Adjust form after a result (Low 2 fixed at `ff88105`): after a SAVED Adjust the form closes, the typed amount, band, and tick are cleared, focus returns to the row, the announcement is made, and reopening Adjust starts empty; after each REFUSED Adjust (invalid, wrong dimension, band over an exact amount without the tick, STALE) the form stays open with exactly what was typed; a double press on Save writes once.
9. Keyboard only (no pointer): complete the whole review with Tab, Shift+Tab, Space, Enter [logical order, visible focus ring, no trap]. Record where focus lands after Confirm (QA-3).
10. Double click Confirm quickly [exactly one write; verify one new event in the database].
11. Stale: open the review in two tabs; confirm an item in tab 1; press Confirm on the same item in tab 2 [stale message with refresh, nothing written, list reloads].
12. Offline: set Chrome Offline, press Mark empty [error with retry wording, edits kept, controls re-enabled]; go online, press again [one write].
13. Expired session: delete the session cookies, press Confirm [session-expired message with sign-in link, typed text kept].
14. Permission denied: sign in as T2 and open the review page [only H2's items, never H1's]; with T3 (no household) [denied state, no list].
15. Empty state: a new household with no items [honest "Nothing to review"]; all-exact pantry [honest "Nothing needs review right now"].
16. Undo: from the pantry history undo a reconcile event [reverts while latest]; a cook after a reconcile; cook undo NOT_LATEST wording.
17. Axe in the browser (injected axe-core at a pinned version) on the pantry form with the replace notice, the review page (loaded, adjust form open, alert shown) [zero violations].
18. Console and network: no errors or warnings; no request to a host other than the app origin and the Supabase project host.
19. Database verification of this section, BEFORE cleanup: counts and the md5 snapshots against the expectations (events added = the number of confirmed writes; nothing for Skip or views); fold equals stored for each item.

## 9. Manual VoiceOver pass of the review page (AC18; human observer; database verified before cleanup)

Required at Hosted Verification. Not evidence unless the database check in step 9 passes (lesson 4, R5). Use a clean prepared household H3 whose rows are listed by RUN label, and capture the
`inventory_events`/`pantry_items`/`cooking_records` counts and row md5 BEFORE starting.

1. The harness opens Chrome (or Safari) on `/pantry/review` signed in as the prepared identity; the observer turns on VoiceOver (Cmd+F5) and works from the keyboard only. The harness records the start time.
2. Page structure: VO announces the heading "Review pantry" and the navigation landmark; the list is recognized as a list with the row count; each row is a list item whose name is the item name; each location heading is announced as a heading.
3. Row content: VO reads name, location, the amount with its uncertainty in words ("about", "Estimated from ...", "Add a package size to estimate an amount"), "Last changed", package size. The observer records the verbatim announcement of three rows.
4. Buttons: each button's name includes the item ("Confirm Flour", "Adjust Flour", "Mark empty Flour", "Skip Flour"); `aria-expanded` is announced on Adjust; `aria-pressed` on Skip.
5. Skip a row [announced "Skipped for now"; nothing written].
6. Adjust a row: open the form [fields announced with labels "New amount for ..." and "Or how full it is"]; enter "450 g"; save [status announced politely: "... is now ..."].
7. Confirm a row [status "Flour confirmed: ..." announced without moving focus away unexpectedly; record where focus lands].
8. Mark empty a row [status announced]. Force a stale error in a second window [the alert is announced immediately with the refresh action].
9. DATABASE VERIFICATION BEFORE CLEANUP (the observer does not leave until this passes): the harness reads, for H3, the new counts and shows exactly: Skip wrote nothing; Adjust, Confirm, and Mark empty each added exactly ONE `correct` event for the right item with the right before and after; the stored quantities equal the announced results; the fold of each touched item equals its stored row; `cooking_records` unchanged. If the observer reports a step that the database does not show, the step is NOT certified (as H4 steps 11 to 13 in Task 008) and the pass is repeated.
10. Record the browser, VoiceOver version, verbatim announcements, the database evidence, and the observer's name/role only (no personal data). If VoiceOver is not available, record "not run" as an open residual risk; do not mark it passed.

## 10. Evidence to record

CI run id and conclusion; lineage re-check (section 1 step 3); preflight; apply result; post-apply snapshot comparison with the four-column/one-grant diff and the per-table hashes; section 4 table
(expected vs actual); section 6 table (counts per step, fold checks); section 7 per-case table for BOTH connection modes (iterations, `40P01` count, outcomes); section 8 step log; section 9
verbatim announcements and database evidence; BEFORE and AFTER cleanup records. Evidence file name: `009-hosted-verification-record.md` (no secrets).

## 11. Failure handling

- A hosted check fails for a product reason: stop the section, keep the evidence, clean up (section 12), return to Implementation with a regression test required before retry.
- A verification gap (a check cannot be run as written): return to Independent QA.
- A failed or unexpected migration apply: abort rule A3.
- There are no expected failures: QA-1 and QA-2 are fixed at `0c4f41d`; any failure of section 6 step 6 or step 13 is a regression.

## 12. Cleanup with exact counts

1. BEFORE record = section 2 step 4. During the run list what each step created by RUN label.
2. Remove in this order through the privileged `DATABASE_URL` connection (never through the application role), selecting only the households created in this run by id:
   a. Delete the households created in this run (H1, H2, H3, and any empty-state household). The delete cascades to pantry items, inventory events, cooking records and deductions, recipes, versions,
      lists, and memberships. Delete households first (cooking records have no cascade from auth users or recipes). Confirm 0 rows remain for those households in both cooking tables.
   b. Delete remaining rows keyed only to the test profiles, if any, found by label query.
   c. Delete the auth users with `auth.admin.deleteUser` (T1, T2, T3, and the VoiceOver identity). If deletion fails because of a remaining foreign key, stop, report what remains, and do not force it.
3. AFTER record: repeat the BEFORE counts. They must equal the BEFORE counts exactly, and the md5 per table over the pre-existing columns must equal the section 2 hashes (the four new columns exist and are null
   for all remaining rows; the migration stays applied). Record the label query, each count before and after, and the curated checksum (unchanged, 12 curated recipes untouched).
4. Confirm no founder data, no real-user data, and no curated recipe was touched; the founder household row count and its items' md5 are identical.
5. Confirm the in-memory secrets and cookies are gone (process ended), the app server and Chrome processes started for this run are stopped, and no file in the repository or scratchpad contains a credential, link, or token (search by pattern, report only counts).
6. If cleanup does not return to the exact BEFORE counts, the task cannot close. Report what remains to the Portfolio PM and the founder.

## 13. Abort rules

- A1. Any precondition in section 1 is false, including a lineage difference or no recorded Portfolio PM approval of the exact 0008 lineage and rollback evidence: stop before touching anything.
- A2. Preflight finds migration 0008 partly or fully applied, migration 0007 missing, or any unexpected schema difference: stop; escalate; do not apply.
- A3. The migration apply fails or the post-apply state differs from section 3 step 3: stop. No retry, no repair, no further verification. Escalate to the Portfolio PM and the founder.
- A4. Any hosted check shows cross-household exposure, a forged cook or undo that commits in an ORDINARY transaction (R1 to R3 behaviors are documented and are not by themselves an abort), a Task 008 trigger that does not
  fire through the pooler, an anonymous read or write (including of the new columns), a negative quantity, a double deduction, a deadlock (`40P01`), an unconfirmed inventory change (any write by `reviewList`, view, or Skip),
  a fold that differs from the stored row, or a change to an existing row by the migration: stop immediately, preserve evidence, clean up, and escalate as a Critical defect. A rollback needs explicit Portfolio PM approval first.
- A5. A secret, token, action link, or session value appears in any output, log, or artifact: stop, delete that artifact, rotate the exposed secret through the owner, and escalate.
- A6. An ephemeral identity cannot be created with supported authentication without exposing secrets or changing authentication behavior: stop with one Q-TESTACCT escalation.
- A7. Cleanup counts or per-table hashes do not match: do not close; escalate with what remains.
- A8. The Session pooler cannot be proved to be a pooler (section 3 step 5): the pooler results are NOT RUN; the gate cannot be closed without a Portfolio PM ruling.
