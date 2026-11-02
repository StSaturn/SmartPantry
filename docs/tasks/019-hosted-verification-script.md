# Task 019 hosted verification script

Written by the Independent QA Engineer (Gate 5 owner) for the Release Manager. It is the hosted verification script, the signed-in browser script, and the cleanup plan required by Gate 5. Task: `019-shopping-add-idempotency.md`. Code under test: the Gate 5 head recorded in `019-independent-qa-record.md`. Format follows `008-hosted-verification-script.md`; the Q-TESTACCT identity method (section 5 of that script) is reused unchanged and not repeated here.

Nothing in this document contains a credential, token, link, or session value, and none may be added. Do not print, log, screenshot, or persist any value read from the environment secret store.

Status: **Hosted, partially run (2026-11-02).** Sections 1 to 3 executed and passed (0011 applied once); sections 4 to 10 are Not run (the hosted Auth API rejects the provided `SUPABASE_SECRET_KEY`, so Q-TESTACCT identities cannot be created). Details in `019-shopping-add-idempotency.md`, Delivery record.

## 0. Rules for every step

- Only the Release Manager runs this. QA reviews the step log and may require reruns.
- Never use the founder's household, a real user, a real address, or the curated recipes as test data (read the curated recipes only; the workflow uses private recipes owned by the temp households where it needs its own lines, and one curated recipe read-only for the shortfall path).
- Every created thing carries one run label `qa-019-<YYYYMMDD>-<6 random hex>` (RUN): in household names, private recipe titles, and the auth email local part (reserved test domain only, as in the Task 008 script).
- The harness lives outside the repository (the session scratchpad), is never committed, reads secrets only from the process environment, never echoes them, and wraps every connection error so a connection string is never printed.
- Record every step: UTC timestamp, step id, action in words, pass or fail, console errors, artifact name. Artifacts contain no personal data and no secrets. Idempotency key values may be recorded only as the first 8 characters.
- Abort rules are in section 11. Read them first.

## 1. Preconditions

All must be true before section 2 (check presence only, never print values).

1. Gate 5 is passed on this exact commit with an independent approver recorded, finding F7 (extra-field `BAD_REQUEST`) resolved or accepted in writing, and the Release Manager's completeness check recorded in `delivery/status.md`.
2. The Portfolio PM has recorded the Class A approval for migration 0011 in "Recorded approvals" of `delivery/status.md` (commit SHA, statement summary, rollback, follow-up checks). Delegation: T019-D6. The migration is one new table, no change to existing objects. If the Portfolio PM rules anything not clearly Class A, it is Class B and the founder approval must be recorded instead. The Technical Lead review of the 0011 SQL and Gate 5 PASS on this SHA are also recorded in `delivery/status.md` (the four Class A conditions of `phase-gates.md`). **No recorded approval: stop, do not apply.** The Release Manager alone applies.
3. CI for the commit is green; record run id and conclusion.
4. The environment secret store provides `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `DATABASE_URL`, and `SUPABASE_SECRET_KEY` (test each for set or missing only). Any missing: stop and escalate once.
5. The target is the hosted development project only (confirm by project name, never by printing the URL). No production environment exists; none may be touched.
6. Node 22+, pnpm 10, repository at the commit under test with `pnpm install` done, Chrome available for section 9.

## 2. Preflight state checks (read only)

Through `DATABASE_URL` with `set default_transaction_read_only = on`. Record every result.

1. Hosted state equals post-0010: migrations 0001 to 0010 objects exist (spot checks: `to_regclass('public.shopping_list_items')`, `to_regclass('public.cooking_records')`, and the Task 018 0010 object named in `packages/database/migrations/0010_*.sql` are non-null).
2. Migration 0011 is not applied and not partly applied: `to_regclass('public.shopping_add_requests')` is null; no policy named `shopping_add_requests_select` or `shopping_add_requests_insert` exists (`pg_policy`); no `pg_class` row with that relname. Any present: stop (abort A2).
3. BEFORE record (section 10): counts of `households`, `user_profiles`, `household_members`, `shopping_lists`, `shopping_list_items`, `recipes` (by visibility), `recipe_versions`, `pantry_items`, and `auth.users` (count only). Plus the curated recipe checksum `md5(string_agg(id::text, ',' order by id))` (expect 12 recipes).
4. Snapshot of every pre-existing table's columns, policies, grants, and constraints (the same queries as in `packages/database/test/shopping-add-requests.test.ts` `snapshot`) for the post-apply diff.
5. Lock exposure: 0011 creates a table with foreign keys to `households` and `user_profiles` (brief share row exclusive lock on each). Confirm `select count(*) from pg_stat_activity where state = 'idle in transaction'` is 0 apart from this session.

## 3. Apply migration 0011 (Release Manager only, one transaction)

Only after sections 1 and 2 pass and the Portfolio PM approval is recorded.

1. Open one connection. Run `packages/database/migrations/0011_shopping_add_requests.sql` exactly as committed (it contains its own `begin` and `commit`). Do not edit or split it.
2. Capture the result (success or error text without a connection string) and the timestamp.
3. Any error or unexpected result: stop, do not retry or repair by hand, escalate to the Portfolio PM and the founder (abort A3). The rollback file is `0011_shopping_add_requests.down.sql` (drops only the new table); it may be run only on the Portfolio PM's instruction.
4. Post-apply delta checks (read only). All must hold:
   - `shopping_add_requests` exists with exactly the columns `id, household_id, idempotency_key, request_fingerprint, added, merged, created_by, created_at`; RLS is on (`relrowsecurity`); row count 0.
   - Constraints: primary key, unique `(household_id, idempotency_key)`, fingerprint regex check, `added` and `merged` between 0 and 60, `added + merged <= 60`, foreign key to `households` on delete cascade, foreign key to `user_profiles`.
   - Exactly two policies: `shopping_add_requests_select` (select, `private.is_household_member(household_id)`) and `shopping_add_requests_insert` (insert, with check member and `created_by = private.current_profile_id()`).
   - Grants: `authenticated` has exactly `SELECT` and `INSERT`; `anon` and `public` have none; no `UPDATE`, `DELETE`, or `TRUNCATE` for any app role.
   - The snapshot diff from 2.4 shows zero changes to every pre-existing object, and all BEFORE counts are unchanged.

## 4. Anonymous and cross-household denial on the new table

Run each as the named role in a transaction that sets `role` and `request.jwt.claims` the way `withUserScope` does. Each must fail or return zero rows as stated. Record each result.

1. `anon`: `select` returns permission denied; `insert` is denied.
2. `authenticated` with T1's claims (Q-TESTACCT, Task 008 script section 5): `select` returns only H1 rows; insert for H1 with `created_by` = T1's profile succeeds; the same insert with H2's household id is refused (RLS); with T2's profile as `created_by` is refused; a malformed fingerprint (64 non-hex characters, 63 characters) and `added = -1`, `added = 61`, `added = 30` with `merged = 31` are refused; a duplicate `(household, key)` is refused.
3. `update`, `delete`, and `truncate` as `authenticated` are denied.
4. T2 (household H2) cannot see any H1 record (`select` count 0 where the key is one of T1's).
5. Delete the rows created here by deleting the household in section 10 (records cascade); do not try to delete as `authenticated`.

## 5. Test identities

Create T1 and T2 exactly as in `008-hosted-verification-script.md` section 5 (ephemeral, in memory, admin-created, magic-link token hashed, cookies captured in memory only). Provision H1 and H2 through the real `account.bootstrap`. Create one private recipe per household through the real `recipes.create`, titled `RUN private H1` and `RUN private H2`, each with three lines of distinct unique ingredient names containing RUN (so nothing merges with the curated catalog) and quantities `0.1 g`, `0.2 g`, `1 cup`. Use the real `@smartpantry/api` `createCaller` with the T1 or T2 `authUserId` as an active session. Use one curated recipe (read only) for the shortfall path in section 9.

## 6. Full workflow through the real API (run as T1 in H1; use fresh keys per step, generated with `crypto.randomUUID()`)

Record the list rows and the `shopping_add_requests` count before and after each step.

1. Double add, one key. `addFromRecipe` with key K1 for `RUN private H1`, servings 4, all three positions. Expect `replayed:false`, counts `{added:3, merged:0}` (the two gram lines have different names). Send the identical request again. Expect `replayed:true`, same counts, list rows byte-identical (names, `quantity_value`, `sources`, `updated_at`), `shopping_lists.updated_at` unchanged, exactly one record for K1.
2. Replay after the list changed. Check one item, edit one, remove one, then `clearChecked`; resend K1. Expect `replayed:true`, original counts, no row re-added. Remove every remaining item (list empty) and resend K1: still `replayed:true`, list stays empty.
3. Different payload, same key. With K1 send servings 6, then positions `[1]`, then another recipe. Each: `CONFLICT` with message `KEY_REUSED`, no list change, record count unchanged. Position order and duplicates (`[3,2,1,1]`) with K1 and the original request: `replayed:true`.
4. New key, same request. Send the identical original request with K2. Expect `replayed:false` and a new confirmation (items added again, no replay). Then merge case: with a third key K3 add the same request once more; expect `merged` counts as the merge rules give, quantities exact (`0.1 g` twice is `0.2`, never `0.20000000000000001`; with the `0.2 g` line the total for the matching name is exact). Resend K3: `replayed:true`, quantities unchanged.
5. Failures free the key. With key K4: send positions that are not offered (position 59). Expect `BAD_REQUEST` `NOT_OFFERED`, zero records for K4, list unchanged. Fill H1's list to 499 items via real `addManual` (the harness may batch; every item carries RUN), then send three new lines with K4: expect `LIST_LIMIT_REACHED`, zero K4 records, list unchanged. Remove the filler and resend K4 with a valid request: expect `replayed:false`, one record.
6. Household scope. With the same key K5 send the same-shaped request as T2 in H2 (`RUN private H2`): both apply independently, records exist for both households with different household ids. T2 requests H1's private recipe with K5: expect `NOT_FOUND`, no record in H2, no replay of H1's counts, no message revealing H1 data.
7. Authorization. An anonymous caller and an expired session each get `UNAUTHORIZED` with no record. A user with an auth identity and no household gets `FORBIDDEN` (`NO_HOUSEHOLD`). Create the no-household user as an extra ephemeral auth user and delete it in section 10.
8. Preview is read-only. Run `shopping.preview` twice (with and without servings); the counts of `shopping_lists`, `shopping_list_items`, and `shopping_add_requests` do not change and no key is required.
9. Rollback leaves nothing (hosted-safe form). Send an add whose positions mix one offered and one not-offered position. Expect `BAD_REQUEST` `NOT_OFFERED`, zero records, zero item changes, and an unchanged list `updated_at`. Do not install triggers or functions on the hosted project; the forced-failure-after-writes rollback is local evidence only (`shopping-idempotency.test.ts` and the QA partial-write probe).

## 7. True-parallel concurrency (separate connections)

PGlite cannot show these (AC5, F4). Each case opens its own connection (max one each) from `DATABASE_URL`, each wrapped in `withUserScope` for T1, plus a monitoring connection that is not part of the test. Use deterministic interleavings: connection A takes the list row lock (`select ... from shopping_lists where household_id = H1 for update`) and sleeps; B and C are then started and the monitor confirms both blocked (`pg_stat_activity.wait_event_type = 'Lock'`) before A is released. Repeat each case N = 20 times on fresh keys and a freshly emptied list. Across all iterations the count of SQLSTATE `40P01` (deadlock) must be zero and `INTERNAL_SERVER_ERROR` zero.

1. Same key, same request, B and C blocked behind A. After release expect exactly one `replayed:false` and one `replayed:true`, equal counts, exactly one record for the key, items added once (row count equals one add).
2. Two different keys, same household, B and C. Expect both `replayed:false`, two records, items equal to two adds (merging as the merge rules define), no deadlock.
3. Same key and a different payload racing (B original, C servings 6). Expect one winner; the loser gets `CONFLICT` `KEY_REUSED` if it ran second with the other payload (or replay if it is the same payload); exactly one record; no partial writes.
4. Lock timeout. A holds the list row lock for 8 seconds (`pg_sleep(8)` inside a transaction). B calls `addFromRecipe`. Expect `CONFLICT` `BUSY` after about 5 seconds, no record, no item change, and a retry after A releases with the same key applies once.
5. Cross-household parallel. T1 and T2 send the same key at once to their own households: both apply, two records, no cross-effect.

## 8. Checks recorded after sections 6 and 7

- `select household_id, count(*) from shopping_add_requests group by 1` shows only the temp households, and every record's `created_by` is an ephemeral profile.
- No row in any pre-existing table other than the RUN-labeled temp data changed (compare against the BEFORE record after cleanup, section 10).
- Logs, step log, and artifacts contain no key values beyond 8 characters, no list contents, and no secrets.

## 9. Signed-in Chrome step list (hosted development, ephemeral identity)

Pass T1's captured cookies to Chrome (Playwright `addCookies` for the app origin). Do not type any credential. Use the curated recipe read-only for the shortfall (the household pantry is empty, so lines are offered). Capture console and network for each step.

1. Open the recipe's shortfall review page. The heading shows, the offered lines are listed and selected, the add button names the selected count. Expected: no console errors.
2. Double click: double click the add button quickly. Expected: exactly one `shopping.addFromRecipe` request in the network log (the control is disabled while saving), one polite status "Added N items.", the control stays disabled. Open the shopping list: the items exist once with the expected amounts.
3. Replay: reload the review page, make no change, and confirm again (a fresh load creates a new key per T019-D7). Expected: a new confirmation merges into the existing lines (this is the intended AC4 behavior), the status text is the normal one, and no error appears. Record the amounts before and after.
4. Retry after a lost response: in DevTools set the network to Offline, select a different line, click add. Expected: the accessible error "could not reach the server", the selection is kept, the button re-enabled. Set the network back online and click the button again (same selection and servings). Expected: one request, the same `idempotencyKey` as the failed one (visible in the request payload; record the first 8 characters only), the add applies once. List shows it once.
5. Selection or servings change: toggle one line, observe the next request carries a different key; change servings, same.
6. Keyboard: Tab to the add control, press Enter and Space on the enabled control once each across two states; the disabled control is skipped or announced as disabled. No focus trap.
7. Expired session: clear the app's auth cookies in the page and click add. Expected: the existing sign-in guidance message, selection kept, no raw error code shown.
8. Record screenshots only if they contain no personal data and no secrets; otherwise record text observations.

## 10. Cleanup with exact counts

Delete in this order using the administrative connection (never as `authenticated`, which has no delete grant on the new table):

1. Compute the expected deletions from the step log: RUN households (H1, H2, extra no-household auth user has no household), their `shopping_list_items`, `shopping_lists`, `shopping_add_requests` (cascade from the household), private recipes and versions (cascade), pantry rows, inventory events, and the ephemeral `auth.users`.
2. Before deleting, count by RUN-labeled household id: items, lists, add requests, recipes, versions. Record as the DELETE-PLAN.
3. `delete from households where id in (H1, H2)` (cascades to the household-scoped tables, including `shopping_add_requests`). Then `delete from user_profiles` rows created for T1 and T2 if not cascaded, then `auth.admin.deleteUser` for T1, T2, and the extra user.
4. Re-count every BEFORE-record table (section 2.3). Each equals its BEFORE value exactly; `shopping_add_requests` equals 0; curated checksum unchanged. Any mismatch: stop, do not delete further, escalate (abort A4).
5. Delete the harness script from the scratchpad (or leave it only in the scratchpad), and confirm no file in the repository changed (`git status` clean).

If migration 0011 stays applied after verification, that is the intended end state (the table is empty). Dropping it is a rollback and requires the Portfolio PM's instruction.

## 11. Abort rules

- A1: any secret or key value appears in output, a log, or a screenshot: stop, scrub, escalate.
- A2: preflight finds 0011 present or partly present, or hosted state is not post-0010: stop.
- A3: the apply returns any error or an unexpected result: stop, do not retry or repair.
- A4: cleanup counts do not match the BEFORE record: stop and escalate.
- A5: any step touches a non-RUN household, a real user, or a production-like resource: stop immediately.
- A6: any `INTERNAL_SERVER_ERROR` or `40P01` in section 7: record the failure as a defect against Task 019, stop the run, and do not mark AC5 or AC17 passed.
- A7: anything the Release Manager cannot run is recorded Not run, never passed.

## 12. Evidence to record

The step log, the preflight and post-apply snapshots (diffs), the BEFORE, DELETE-PLAN, and AFTER counts, per-iteration counters for section 7, and the Chrome step notes. AC17 passes only when sections 2 to 10 pass in full; any gap is recorded Not run.
