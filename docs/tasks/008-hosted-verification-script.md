# Task 008 hosted verification script

Written by the Independent QA Engineer (gate owner) for the Release Manager. It is
the hosted verification script, the signed-in browser script, and the cleanup plan
required by Gate 5. Commit under test: the head commit recorded in the task file (tested head `17cb3db`; later commits are documentation only)
"Independent QA" section (product code frozen at `429f651`; the head adds QA files only). The
migration was REWRITTEN at the design reopening and has never been applied anywhere. Task: `008-confirmed-cooking-deductions.md`.

Nothing in this document contains a credential, token, link, or session value, and
none may be added. Do not print, log, screenshot, or persist any value read from
the environment secret store.

## 0. Rules that apply to every step

- Only the Release Manager runs this. QA reviews the step log and may require reruns.
- Never use the founder's household, any real user, any real address, or the 12
  curated recipes as test data. Read the curated recipes only.
- Every created thing carries one run label: `qa-008-<YYYYMMDD>-<6 random hex>`
  (call it RUN). It appears in names, notes, recipe titles, and the auth user email
  local part. The email domain is the reserved test domain (`example.test` or the
  domain named in `quality-strategy.md`; never a real mailbox).
- Keep the harness script outside the repository (the session scratchpad) or
  delete it at the end. Do not commit it. It reads secrets only from the process
  environment and never echoes them, including in error messages. Wrap every
  connection error so the connection string is not printed.
- Record every step in a step log: timestamp (UTC), step id, command or action in
  words, result (pass or fail), console errors, and artifact name. Artifacts must
  contain no personal data and no secrets.
- Abort rules are in section 12. Read them first.

## 1. Preconditions

All must be true before step 2. Check by presence only, never by printing values.

1. Independent QA is passed on this exact commit, the approver is recorded, and
   the Release Manager's completeness check is recorded in `delivery/status.md`.
2. The Portfolio PM has recorded the Class A approval for migration 0007 in the
   "Recorded approvals" table of `delivery/status.md` (commit SHA, statement by
   statement summary, rollback, follow-up checks). Delegation line is in T008-D3.
   If the Portfolio PM ruled the composite foreign key not clearly Class A, the
   migration is Class B and the founder approval must be recorded instead. No
   approval recorded means stop; do not apply.
3. CI for the commit is green; record the run id and conclusion.
4. The environment secret store provides these four variables (check each is set
   and non-empty with a test that prints only "set" or "missing"):
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `DATABASE_URL` (direct Postgres connection string, server only)
   - `SUPABASE_SECRET_KEY` (server only, for the administrative calls; not the
     legacy `service_role` key)
   If any is missing, stop and present one concise escalation. Do not look for the
   values anywhere else.
5. The target is the hosted development project only. Confirm by project name
   (not by printing the URL) that it is development. No production environment
   exists; none may be touched.
6. Node 22 or newer and pnpm 10 are installed; the repository is at the commit
   under test with `pnpm install` done.
7. Chrome is available for the browser step.

## 2. Preflight state checks (read only)

Run through the `DATABASE_URL` connection with a read-only session
(`set default_transaction_read_only = on`). Record every result.

1. Migrations 0001 to 0006 are present. There is no migration tracking table, so
   check the catalog:
   - `select to_regclass('public.pantry_items'), to_regclass('public.recipes'),
      to_regclass('public.shopping_items')` are all non-null (or the 0006 table
     names as listed in `packages/database/migrations/0006_shopping.sql`).
2. Migration 0007 is not applied and not partly applied. ALL of these must hold:
   - `select to_regclass('public.cooking_records')` and
     `select to_regclass('public.cooking_deductions')` are both null.
   - `select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'private' and p.proname in ('cooking_integrity',
     'cooking_deductions_guard')` is 0.
   - `select count(*) from information_schema.columns where table_name =
     'inventory_events' and column_name = 'cooking_record_id'` is 0 (the redesigned
     migration never adds this column; if it exists, an old draft was applied: stop).
   - No trigger named `cooking_records_integrity`, `cooking_deductions_integrity`, or
     `cooking_deductions_guard` exists (`pg_trigger`).
   If any one is present, the state is partly or fully applied: stop (abort rule A2).
   Also record, read only: `show server_version`; `select 'x'::xid8` and
   `select pg_current_xact_id()` succeed (they need Postgres 13 or newer; if they
   fail, stop: the migration uses `xid8`); and the `private` schema function ACL
   snapshot used in section 4 step 7.
3. Baseline counts, recorded as the BEFORE record (section 11): rows in
   `households`, `user_profiles`, `household_members`, `pantry_items`,
   `inventory_events`, `recipes` (split by visibility), `recipe_versions`,
   `shopping_items`, and `auth.users` (count only). Also record the count of
   curated recipes (expect 12) and a checksum of the curated recipe version ids
   (`md5(string_agg(id::text, ',' order by id))`) to prove they are untouched.
4. Lock exposure: the rewritten migration adds only new tables, functions, and
   triggers; it takes no lock on existing tables except what creating foreign keys
   to `inventory_events`, `pantry_items`, `households`, `recipe_versions`, and
   `user_profiles` needs (a brief share row exclusive lock on each referenced
   table). Record `count(*)` of `inventory_events` and `pantry_items`; if either is
   unexpectedly large (more than 1,000,000), stop and ask before applying.
5. Confirm no other session is mid-transaction on `inventory_events`
   (`select count(*) from pg_stat_activity where state = 'idle in transaction'`
   is 0 for this database apart from this session).

## 3. Apply migration 0007 (one transaction)

Only after sections 1 and 2 pass.

1. Open one connection. Run the contents of
   `packages/database/migrations/0007_cooking.sql` exactly as committed (it
   contains its own `begin` and `commit`). Do not edit the file. Do not split it.
2. Capture the command result (success or the error text, with no connection
   string). Record the timestamp.
3. If the apply returns any error, or the result is unexpected in any way: stop.
   Do not retry, repair by hand, or continue verification. Capture the output and
   escalate to the Portfolio PM and the founder (abort rule A3).
4. Post-apply state checks (read only):
   - Both tables exist; RLS is on for both (`relrowsecurity = true`).
   - There is still NO `cooking_record_id` column on `inventory_events`, and no
     change to any existing table, column, policy, grant, or constraint
     (compare `information_schema` and `pg_policy` snapshots from preflight for
     every pre-existing table: identical).
   - Two functions exist in `private`: `cooking_integrity()` and
     `cooking_deductions_guard()`, both `returns trigger`, not security definer,
     with a fixed `search_path`.
   - Three triggers exist and are enabled (`tgenabled = 'O'`):
     `cooking_deductions_guard` (before insert, row, on `cooking_deductions`),
     `cooking_records_integrity` and `cooking_deductions_integrity` (constraint
     triggers, `tgdeferrable = true`, `tginitdeferred = true`, after insert or
     update, row).
   - `cooking_records.created_txid` is `xid8 not null` with default
     `pg_current_xact_id()`.
   - Row counts in all tables from the BEFORE record are unchanged, and both new
     tables have 0 rows.

## 4. Hosted database checks (new objects)

Run each as the role named, through a transaction that sets
`set_config('role', '<role>', true)` and, for `authenticated`, `request.jwt.claims`
for the temporary identity created in section 5 (so run section 5 steps 1 to 3
first, or use a second throwaway identity). Expected results are in brackets.

1. Policies (`select polrelid::regclass, polname, polcmd from pg_policy`): on
   `cooking_records` exactly three (select, insert, update); on `cooking_deductions`
   exactly three (select, insert, update) [r, a, w each]. No delete policy on either.
2. Privileges for `authenticated` [`cooking_records`: table-level select only;
   insert only on the columns id, household_id, recipe_version_id, servings,
   cooked_at, created_by, idempotency_key, request_fingerprint, undone_at, undone_by
   (NOT `created_txid`); update only on `undone_at` and `undone_by`.
   `cooking_deductions`: table-level select and insert; update only on
   `revert_event_id`. No delete, truncate, references, or trigger on either; check
   through `information_schema.column_privileges` and `has_table_privilege`].
3. No privilege for `anon` and none for `PUBLIC` on either table or any of their
   columns [zero rows in `aclexplode(relacl)` and `aclexplode(attacl)` for
   grantee 0 or anon].
4. Anonymous denial, as role `anon`: `select`, `insert`, `update`, `delete` on
   `cooking_records` and on `cooking_deductions` all fail with permission denied.
5. As `authenticated` for identity T1 (household H1), plain SQL in ordinary
   transactions (no `SET CONSTRAINTS`). Each refusal must name the guard or the
   integrity check, not an unrelated error:
   - a complete cook (record, pantry update, consume event, deduction) [commits];
     then a complete undo (correct event, pantry restored, revert link, mark)
     [commits];
   - a record with no deduction [refused: at least one deduction];
   - a deduction whose event is missing, of another type, for another item, or
     disagrees on unit or amounts [refused: does not match its pantry events];
   - a cook whose pantry was not reduced to the event's after value [refused];
   - an archived item [refused];
   - a deduction added to an existing cook in a later transaction, also through a
     savepoint or upsert [refused: transaction that creates the cooking record];
   - a reused consume or revert event, or a deduction created already reverted
     [refused: unique or guard];
   - `created_txid` supplied in an insert, or updated [permission denied];
   - marking a cook undone with no correction, with the pantry not restored, with
     a wrong or foreign revert event, partially (two items, one reverted), or
     attributed to another profile [refused];
   - clearing, replacing, or re-marking a completed undo [zero rows or refused];
   - `delete` or `truncate` on either table, `update` of any other column
     [permission denied];
   - `set local session_replication_role = replica`, `alter table ... disable
     trigger`, `drop trigger`, `drop function`, `create or replace function
     private.cooking_integrity()` [all refused].
   Use a second throwaway identity T2 (household H2) for cross-household cases: T2
   sees zero of H1's records and deductions; T2 cannot update them (zero rows); a
   cook or deduction naming H2 resources from H1 is refused by RLS or the composite
   foreign keys.
6. Composite foreign keys on `cooking_deductions`: a deduction whose
   `(cooking_record_id, household_id)` or `(pantry_item_id, household_id)` mixes
   households is refused; an event of another household is not readable and fails
   the integrity check.
7. Trigger functions are not executable by `authenticated` or `anon`:
   `has_function_privilege(role, 'private.cooking_integrity()', 'execute')` and the
   same for `private.cooking_deductions_guard()` are false for both roles [false],
   and calling either directly fails. Compare `pg_proc` ACLs of every other
   `private` function to the pre-apply snapshot [unchanged]. Take the snapshot in
   section 2.
8. Rollback rehearsal is not run on hosted. The down migration was tested
   locally (see task file). Do not run `0007_cooking.down.sql` unless abort rule
   A4 is triggered and the Portfolio PM approves.

## 5. Q-TESTACCT: ephemeral test identity (in memory only)

Follows the Design note section 1. All in one script process; nothing is written
to disk, logs, screenshots, or the repository.

1. Create the admin client with `SUPABASE_SECRET_KEY` and
   `NEXT_PUBLIC_SUPABASE_URL`. Never log either.
2. `auth.admin.createUser` with a unique email `RUN-t1@<reserved test domain>`,
   confirmed email, no password. Repeat for `RUN-t2@...` (identity T2, used for
   cross-household checks). Record only the user ids' existence, not their values,
   in the step log (short hashes of ids are acceptable; do not record full ids if
   the log is shared).
3. For T1: `auth.admin.generateLink({ type: "magiclink", email })`. Read only
   `hashed_token` from the result. Discard `action_link` unread (never assign it
   to a variable that is logged).
4. Create an `@supabase/ssr` server client whose cookie adapter captures `setAll`
   in memory. Call `auth.verifyOtp({ token_hash, type: "magiclink" })`. The
   captured cookies are the session. Keep them in memory only.
5. For API-level checks, the harness builds `createCaller` with the real
   `@smartpantry/api` and the `DATABASE_URL` Drizzle client, passing the T1
   `authUserId` as an active session (this is exactly what the web layer does
   after it validates the cookie). For the browser step, pass the captured cookies
   to Chrome (Playwright `addCookies` for the app origin).
6. Provision each household through the real `account.bootstrap` call. Record the
   household ids only in memory, and the label in names.
7. At the end (section 11) delete data, then households, then the auth users with
   `auth.admin.deleteUser`.

If any of steps 1 to 5 cannot be done with supported authentication without
exposing a secret or changing authentication behavior, stop and present one
concise Q-TESTACCT escalation. Do not add a route, flag, or bypass.

## 6. Full workflow through the real API code

Run as T1 (household H1), with H2 prepared for cross-household cases. Use
`createCaller` over the hosted database. Record before and after row counts for
`cooking_records`, `cooking_deductions`, `inventory_events`, and `pantry_items` around each mutation.
Titles and item names carry RUN.

Setup: create pantry items (rice 3 kg linked `white-rice`; milk 1 l linked `milk`;
eggs 6 each linked `eggs`; butter "about 200 g" linked `butter`; a second rice
item with an earlier expiry). Create a private recipe with lines for rice, milk,
eggs, butter, one text line ("salt, to taste"), and one extra rice line (so two
lines allocate to one ingredient). Create a second private recipe in H2 with its
own pantry item.

Checks (each: expected result, counts):

1. `cooking.preview` writes nothing [counts unchanged]. Pre-selection: rice,
   milk, eggs pre-selected; butter uncertain; salt none; short line not
   pre-selected. Allocation order follows earliest expiry.
2. Metric and US display: preview in both measurement systems; stored values
   identical.
3. `cooking.confirm` with the proposal [one record, one `consume` event per
   affected item and one `cooking_deductions` row per item matching its event and the
   pantry; quantities exact; the merged event
   for the item that two lines allocate to is one event].
4. Crafted overdraw (three lines at 1 cup against 2 cups, distinct positions)
   [rejected EXCEEDS_QUANTITY; counts unchanged].
5. Edited amounts: above held, zero, negative, wrong unit, text [each rejected
   with the specific token; counts unchanged].
6. Approximate, unknown, estimated, name-only, archived item in a confirm
   [rejected; counts unchanged].
7. Idempotency: same key and payload [replayed true, same record id, quantities
   unchanged]; same key and different payload [KEY_REUSED]; new key [new cook];
   same key in H2 [no collision]; same key after undo [original record, undone
   true, no deduction]; a first request that fails with EXCEEDS_QUANTITY then the
   same key with a valid payload [zero records after the failure, success after].
8. `cooking.get` [deductions with before and after; canUndo true].
9. `cooking.undo` [one `correct` event per item with `reverts_event_id` set and
   each deduction's `revert_event_id` set to it; exact prior quantities, including
   original text];
   second undo [changed false, counts unchanged]; item-level `pantry.undo` on the
   consume event and on the correct event [both USE_COOK_UNDO].
10. Undo refusals: edit an affected item, then undo [NOT_LATEST, nothing
    changes]; archive an affected item, then undo [ARCHIVED or NOT_LATEST per
    ordering, nothing changes]; cook the same item twice and undo the earlier
    cook [NOT_LATEST].
11. Replay equals projection: for each affected item, fold its events and compare
    to the stored quantity [equal].
12. Cross-household denial: as T2, `cooking.preview`, `confirm` (with H1's version
    and item), `get`, `undo` using H1's ids [NOT_FOUND each, identical to unknown
    ids; H1 data unchanged]. As T1 using H2's ids [NOT_FOUND].
13. Signed-out and expired: call every `cooking.*` procedure with a signed-out
    session and an expired session [UNAUTHORIZED, SIGNED_OUT and SESSION_EXPIRED].
    A user with no household [FORBIDDEN, NO_HOUSEHOLD].
14. Clock check (known limit): create the cook, then immediately edit an affected
    item's notes through `pantry.update` and attempt undo [refused NOT_LATEST,
    nothing changes]. This proves the application clock and the database clock
    order the events correctly on the hosted service. Repeat 10 times; any case
    where undo is allowed after the edit is a finding.
15. Logs: capture the harness stdout and stderr for the whole section and grep for
    pantry names, recipe titles, amounts, and ids; none may appear in any
    application log output [zero hits].

## 7. Concurrency with real separate connections

PGlite cannot show these. Use separate connections: each case opens its own
Postgres client (max one connection each) from `DATABASE_URL`, each wrapped in
`withUserScope` for T1. Open a monitoring connection that is not part of the test.
Use deterministic interleavings with `pg_sleep` and observation of
`pg_stat_activity.wait_event_type = 'Lock'` (or `pg_locks` with `granted = false`),
not wall-clock guesses. Repeat every case N = 20 iterations on fresh items. Across
all iterations the count of SQLSTATE `40P01` (deadlock) errors must be zero, and
no case may leave a negative quantity.

Cases (record counts per iteration):

1. Same-key race. Connection A opens a transaction and locks the target item
   (`select ... for update`) then sleeps. Connections B and C each call
   `cooking.confirm` with the same key and payload. Show B and C blocked
   (monitor), release A. Expect exactly one `cooking_records` row, exactly one
   `consume` event per affected item, quantity reduced once, one response with
   `replayed: false` and the other `replayed: true` with the same record id, and
   no error to either caller.
2. Undo versus undo. After a cook, two connections call `cooking.undo` for it at
   once with A holding an item lock to force overlap. Expect exactly one
   `changed: true`, one `changed: false`, one set of `correct` events, exact
   restored quantities.
3. Undo versus pantry edit. Connection A calls `pantry.update` (amount change) on
   an affected item and holds its transaction open; B calls `cooking.undo`.
   Release A. Expect either (undo first, then edit applies to the restored item)
   or (edit first, then undo refused NOT_LATEST), never a partial restore, never
   a lost update. Verify the final quantity equals the result of one of those two
   serial orders and the trail replays to it.
4. Rolled-back first request frees the key. Connection A calls `confirm` with a
   payload that will fail after the key is claimed (EXCEEDS_QUANTITY, achieved by
   lowering the item first) while B calls `confirm` with the same key and a valid
   payload and blocks on the unique index. When A rolls back, B must take over the
   key and succeed. Expect one record, one deduction, and no leftover record from A.
5. Lock timeout to BUSY. Connection A holds a lock on a target item beyond 5 seconds
   (`pg_sleep(8)` inside a transaction). B calls `cooking.confirm` for that item.
   Expect B to fail with CONFLICT `BUSY` after about 5 seconds, no record, no
   event, quantity unchanged; then retry B with the same key after A commits and
   expect success. Repeat for `cooking.undo` (BUSY, then success on retry).
6. Opposed item order. Two cooks with different keys touching the same two items
   in opposite named order, started together. The code sorts item ids, so expect
   both to complete (or one to wait), zero deadlocks, and quantities equal to the
   serial result.

7. AC23 with real separate connections (the redesign). Using real separate
   connections as T1, repeat for N = 20 and record every outcome:
   a. Forged cook, ordinary transaction: connection A writes a record, a consume
      event, a deduction, and a pantry change that does NOT match, then commits
      [commit refused; zero rows remain].
   b. `SET CONSTRAINTS` (R1): connection A writes a complete undo, runs
      `set constraints all immediate`, then edits the pantry again, then commits
      [documented bypass: the commit succeeds; record exactly what was left behind
      and confirm the household boundary and the other household are untouched].
      Also: `set constraints all immediate` BEFORE inserting a record with no
      deduction [refused at the insert].
   c. Post-commit edits (R2): after a cook commits, connection B edits the pantry
      row directly, then connection A attempts the normal `cooking.undo` [refused
      NOT_LATEST by the API; a raw SQL undo that restores the pantry itself
      commits, as documented].
   d. Deferred trigger under contention: connection A holds the item lock; B runs
      the normal `cooking.confirm`; release A. Expect B to commit (the commit-time
      check reads the item rows after the locks) or to fail with BUSY, never with
      an integrity error, and zero `40P01`.
   e. Pooler behavior: run cases a, b, and d once through the direct connection
      string and once through the pooled connection string if one exists (record
      only the mode, session or transaction, not the string). Deferred constraint
      triggers and `SET CONSTRAINTS` are per transaction, so results must be
      identical. If the pooler changes the outcome (for example the check does not
      fire, or `set constraints` is dropped), stop and escalate (abort rule A4).

Pass: all iterations of all cases match, zero `40P01`, no negative quantities, no
orphan record, replay equals projection for every item touched.

## 8. Signed-in Chrome step list (hosted development, ephemeral identity)

Run with the captured cookies for T1 (never T2 except where stated). Use Chrome
(not headless-only emulation) against the hosted development app origin. Record
each step with timestamp, result, console errors, and a screenshot that contains
only RUN-labelled fake data (no personal data).

1. Open the app root while signed out [redirect to sign-in with a clear message].
   Add the cookies, reload [signed in, household bootstrapped].
2. Pantry: add the rice, milk, eggs, butter ("about 200 g"), and an item with no
   exact amount. Add the private recipe with the same lines (use the recipe form).
3. Recipe detail: find the "I cooked this" link; activate it with the keyboard
   (Tab to it, Enter) [review page opens at the recipe servings].
4. Loading state: throttle the network (Slow 3G) and reload [a polite "Checking
   your pantry" status, no layout jump].
5. Review page content: grouped list is a real list; each deductible line has a
   labelled checkbox and an editable amount; pre-selected, less than needed, and
   cannot deduct are conveyed by words, not color alone; the sentence "Nothing is
   deducted until you confirm" is visible; the pantry is unchanged (check the
   pantry page in a second tab).
6. Change servings to 6 [proposals recompute; 1/3 cup becomes 1/2 cup where
   applicable]; enter an invalid servings value [announced error, no request].
7. Edit an amount upward beyond what is held, to 0, to text, and to another
   dimension [each shows a specific message and blocks confirm]. Edit to a valid
   amount [accepted].
8. Keyboard only: complete the whole review with Tab, Shift+Tab, Space on
   checkboxes, typing in amounts, Enter on the confirm button [works end to end;
   focus order is logical; visible focus ring].
9. Offline failure: set Chrome network to Offline, press confirm [error with retry
   wording, selection and edits kept, confirm control re-enabled]. Go online and
   retry [one cook is applied; verify exactly one record in the database].
10. Double click confirm quickly on a fresh page [exactly one cook].
11. Success: the success message is announced and links to "See what changed and
    undo". Open it [list of exactly what changed with before and after in the
    user's measurement system].
12. Switch the measurement preference to metric and reload the confirmation page
    [amounts in metric; stored values unchanged].
13. Pantry page [quantities reduced exactly; item deducted to zero shows empty,
    not archived].
14. Undo: press "Undo this cook" [announced; pantry restored exactly; page shows
    undone wording]. Press undo again or reload [harmless, message shown].
15. Undo refusal: cook again, edit an affected item in the pantry, return to the
    confirmation page [undo disabled or refused with an explanation; nothing
    changes].
16. Item-level undo on the pantry history for a cook event [blocked with the
    pointer to the cook undo].
17. Empty state: open the review page for a recipe whose ingredients are not in
    the pantry [honest "nothing can be deducted" state, no confirm button].
18. Expired session: delete the session cookies in devtools and press confirm on
    the review page [session-expired message with a sign-in link; edits kept].
19. Permission denied: with T2 signed in, open H1's `/cooking/<id>` URL [not found
    state with no data; never H1's content]. (Use H1's ids only inside the
    harness, never print them.)
20. Axe in the browser on the review page, the confirmation page, and an error
    state (use the axe extension or an injected axe-core from a pinned version)
    [zero violations].
21. Console: no errors or warnings from the app on any step; no request to a
    host other than the app origin and the Supabase project host.
22. Screen reader (manual, if available): VoiceOver or NVDA on the review page
    [labels read, list recognized, status announced]. If not available, record
    "not run" as an open residual risk; do not mark it passed.

## 9. Evidence to record

- CI run id and conclusion for the commit.
- Preflight results, apply result, post-apply results.
- Section 4 table with expected and actual.
- Section 6 table with counts per step.
- Section 7 per-case table with iteration count, `40P01` count, and outcomes.
- Section 8 step log with timestamps, results, console errors.
- BEFORE and AFTER cleanup record (section 11).

## 10. Failure handling

- A hosted check fails for a product reason: stop the section, keep the evidence,
  clean up (section 11), and return to Implementation with a regression test
  required before retry.
- A verification gap (a check cannot be run as written): return to Independent QA.
- A failed or unexpected migration apply: abort rule A3.

## 11. Cleanup with exact counts

1. BEFORE record (taken in section 2 step 3): counts of `auth.users`,
   `households`, `user_profiles`, `household_members`, `storage_locations`,
   `pantry_items`, `inventory_events`, `cooking_records`, `cooking_deductions`, `recipes` by visibility, `recipe_versions`,
   `recipe_ingredients`, `shopping_items`, `preference_profiles`, and the curated
   recipe checksum. After the apply, both `cooking_records` and `cooking_deductions` are expected to be 0.
2. During the run, list what each step creates by RUN label (names carry RUN).
3. Remove in this order, in one pass per household, through the privileged
   `DATABASE_URL` connection (never through the application role), selecting only
   the households created in this run by id:
   a. Delete the two households (H1 and H2). The delete cascades to
      `cooking_records`, `cooking_deductions`, `inventory_events`, items, recipes,
      versions, lists, and memberships. Delete households first:
      `cooking_records.created_by` and `recipe_version_id` have no cascade, so
      deleting auth users or recipes piecemeal first can fail. After the delete,
      confirm 0 rows remain in both cooking tables for the run's households and
      that no row of either table belongs to any other household.
   b. Delete remaining rows keyed only to the test profiles, if any, found by
      label query.
   c. Delete the auth users with `auth.admin.deleteUser`. If deletion fails
      because of a remaining foreign key, stop, report what remains, and do not
      force it.
4. AFTER record: repeat the BEFORE counts. They must equal the BEFORE counts
   exactly; `cooking_records` and `cooking_deductions` must both be 0 (the migration
   and its two tables stay applied). Record the label query used, each count before and after, and the
   curated checksum (unchanged, 12 curated recipes untouched).
5. Confirm no founder data, no real-user data, and no curated recipe was touched.
6. Confirm the in-memory secrets and cookies are gone (process ended) and no file
   in the repository or scratchpad contains a credential, link, or token (search
   by pattern, report only counts).
7. If cleanup does not return to the exact BEFORE counts, the task cannot close.
   Report what remains to the Portfolio PM and the founder.

## 12. Abort rules

- A1. Any precondition in section 1 is false: stop before touching anything.
- A2. Preflight finds migration 0007 partly or fully applied, or any unexpected
  schema difference: stop; escalate; do not apply.
- A3. The migration apply fails or the post-apply state differs from section 3
  step 4: stop. No retry, no manual repair, no further verification. Capture the
  output (with no connection string) and escalate to the Portfolio PM and the
  founder.
- A4. Any hosted check shows cross-household data exposure, a forged cook or undo
  that commits in an ORDINARY transaction (R1 to R3 behaviors are documented and are
  not by themselves an abort), a trigger that does not fire through the pooler, an anonymous read or
  write, a negative quantity, a double deduction, or a deadlock (`40P01`): stop
  immediately, preserve evidence, clean up the test data, and escalate as a Critical
  defect. A rollback of the migration needs explicit Portfolio PM approval first.
- A5. A secret, token, action link, or session value appears in any output, log,
  or artifact: stop, delete that artifact, rotate the exposed secret through the
  owner, and escalate.
- A6. The ephemeral identity cannot be created with supported authentication
  without exposing secrets or changing authentication behavior: stop and present
  one concise Q-TESTACCT escalation.
- A7. Cleanup counts do not match: do not close; escalate with what remains.
