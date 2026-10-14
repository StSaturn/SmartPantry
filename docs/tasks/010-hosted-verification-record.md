# Task 010 hosted verification record (Gate 6)

Evidence for Gate 6 of Task 010, produced by the Release Manager seat on 2026-10-14. No credential, token, link, session value, user id, household id, or connection string appears here. The harness lived outside the repository and is not committed. Hosted target: the DEVELOPMENT Supabase project only (no production environment exists). Product commit under test: `fdc95af` (branch `task-010-intake`; later commits are documentation only: verified `git diff fdc95af..HEAD` touches no non-docs file). The Portfolio PM approved migration 0009 (Class A, hosted-development only) on 2026-10-14; the approval is recorded in `delivery/status.md` ("Recorded approvals") and was recorded BEFORE the apply.

## 1. Preflight (read-only, 2026-10-14 15:51 UTC)

- Approved blobs re-checked from the working tree: `0009_equipment.sql` git blob `3e5dfc36…` and SHA-256 `05ddc3cf…`, `0009_equipment.down.sql` `3b31979e…` and `e7c3a11a…`: all four match the approval. Working tree clean; the migrations diff against `main` is exactly the two new files.
- Server 17.11; 0 idle-in-transaction sessions. `equipment_types`, `household_equipment`, `recipe_equipment` absent; 0 objects with "equipment" in their name (tables, functions, policies).
- Prerequisites present: `households`, `recipe_versions`, `pantry_items`, `cooking_records`; the four `private` helper functions; 4 package-size columns (0008 applied); all 12 curated version targets (`c0ffee01-…-000000000001` to `…12`) present, checksum `3eac2750…` as in Tasks 008 and 009.
- Baseline recorded: 18 public tables with counts and `md5` of every row; 1 auth user (the founder's); 430 columns, 48 column ACLs, 18 relation ACLs, 40 policies, 136 constraints, 11 triggers, 8 functions, 48 indexes.

## 2. Apply (one time, direct connection, 15:52:04 UTC)

`apply10.mjs` refused to run unless the file matched both approved hashes, `DATABASE_URL` was not a pooler, and the new objects were absent. It ran the approved file once (its own `begin; ... commit;`) in about 0.35 s. Result: success. No retry, no repair, and the rollback was NOT run on hosted.

## 3. Post-checks (15:52 UTC)

- Removed or altered in ANY catalog view (columns, column ACLs, relation ACLs, policies, constraints, triggers, functions, indexes): NONE.
- Added: 3 tables; 14 columns; 3 column ACL entries (`household_equipment` update on `state`, `preferred`, `updated_at` for `authenticated`); 3 relation ACLs; 7 policies; 13 constraints (primary keys, checks, 4 foreign keys: two into existing tables, `households` and `recipe_versions`); 3 primary-key indexes; 0 triggers; 0 functions. Row security on exactly the three new tables.
- Row hashes and counts of all 18 pre-existing tables: IDENTICAL to the baseline. auth users unchanged (1).
- Seeds: 24 `equipment_types` (rows equal the domain constants, checked again in the phase below), 32 `recipe_equipment` (12 tagged versions, all `curated_unreviewed`, 0 other sources), 0 `household_equipment`.
- Grants (from `has_table_privilege`): `authenticated`: `equipment_types` SELECT only; `household_equipment` SELECT, INSERT, DELETE and column-level UPDATE on exactly `state`, `preferred`, `updated_at`; `recipe_equipment` SELECT and INSERT only (no UPDATE, no DELETE). `anon`: no privilege of any kind on any of the three. Matches the approval package sections 4 and 5.

## 4. Phase A: API, row security, suggestions, recipes (57 checks each)

Run serially on the direct connection and then on the confirmed Session pooler, each with ephemeral test identities (reserved test domain, run label `qa-010-<date>-<hex>`), each ending in cleanup. Every refusal ran next to an accepted control in the same session.

- Connection proof: the Session pooler run reports a client address different from the direct control connection's, session state kept, and the same backend across statements (Session mode). Transaction-mode pooling was NOT tested or used (R7 stands).
- E (equipment API): anonymous, expired, and no-household callers get `SIGNED_OUT`, `SESSION_EXPIRED`, `NO_HOUSEHOLD` on all three procedures and a refused anonymous set wrote nothing; `equipment.types` equals the domain catalog and the seeded rows; a fresh household stores no row; Have, Have and preferred, Don't have, Not sure (deletes the row); preferred without Have, unknown type, bad state, and an oversized id refused with stable codes carrying no equipment name; setting the same value changes no row and not `updated_at` on the hosted clock, while a real change moves it; two households set the same type differently and see only their own; 12 parallel sets and 8 parallel sets of one type succeed with exactly one row (last write wins).
- R (database, as `authenticated` with real row security): own rows readable and insertable; insert for another household refused; update and delete of another household's row affect 0 rows and leave it unchanged; household and type columns cannot be moved; the preferred check refuses `unavailable` plus preferred (as `authenticated` and as owner); equipment types readable but insert, update, and delete refused; the `anon` role is refused on all three tables.
- S (suggestions on real data, same pantry in two households): no records gives 12 curated recipes, nothing hidden, every curated recipe flagged unreviewed; AC17 on real data: records that never block give the same items, scores, order, counts, and exclusion fields as no records (only the four new fields differ); Oven = Don't have hides exactly the three oven recipes with the missing type, leaves the order and scores of the other nine unchanged, and the closed list still returns the count; lacking optional equipment hides nothing and produces "works without" notes; a recipe hidden by both filters is counted under each and `hidden` and `hiddenCount` stay exclusions-only; a recipe the time limit drops is in neither count; `explain` shows the blocked verdict and the other household's is unaffected.
- R (recipes): a curated recipe lists its tags in catalog order with source `curated_unreviewed`; a copy carries them as source `user` and is offered without the unreviewed flag; an edit without equipment creates version 2 with the requirements and version 1 keeps its own; identical re-save creates no version; a requirements-only edit creates version 3 (required wins on a duplicate) with versions 1 and 2 unchanged; the equipment-blocked own recipe is hidden; an explicit empty list clears in version 4; create with an unknown type or 21 types is refused with stable codes and saves nothing; a curated recipe cannot be edited; another household gets NOT_FOUND for get, explain, and update; the 32 curated tag rows are unchanged.
- Q (`recipe_equipment`): a 'user' requirement for the caller's own version is accepted (control); forged `curated_unreviewed` provenance, a write to a curated version, and a write to another household's version are refused; no update and no delete of any requirement; everyone reads the 32 curated rows and private rows only their household; the 24 types and 32 tags have unchanged fingerprints.
- Cleanup: households deleted (0 pantry, 0 event, 0 cooking rows left), AFTER counts equal BEFORE for every counted table.

Harness defect found and fixed (recorded, not hidden): the first direct run failed E13 only (56 of its 57 checks passed); E13 expected the earlier value of `toaster`, which E12 deliberately overwrote with 8 parallel writes. The check was corrected to exclude that one type and the whole phase was rerun. The first run's cleanup returned exact counts. Final: direct 57 passed, 0 failed; Session pooler 57 passed, 0 failed.

## 5. Phase B: signed-in Chrome pass, fresh production server (29 checks)

A fresh production build served on port 3101, a headed Chrome window opened by the harness with a legitimately captured session (cookies in memory only), keyboard events only for the equipment interactions, `axe-core` with ALL rules including color-contrast, and database verification BEFORE cleanup.

- Preferences: Tab reaches the Oven group's checked radio; the focus ring is real (`:focus-visible` matches, solid 3px outline); ArrowUp changes Not sure to Don't have, announces "Oven saved as Don't have." in a `role=status` region, and keyboard focus STAYS on the changed radio (the Task 010 review defect is fixed on the real browser); two arrow presses in a row each save with focus kept; Tab then reaches the enabled Preferred checkbox and Space saves Have and preferred; a Not sure type's Preferred checkbox is disabled; after a reload the saved answers show; the database rows match each action.
- "What can I cook tonight?": "Show: 3 recipes hidden by your equipment" with the 9 other recipes listed; the toggle is reachable by Tab with a visible ring, Enter opens the inline list and keeps focus (`aria-expanded` true), each hidden recipe names the missing Oven; the disclaimer and the "not yet reviewed" note are shown and nothing says founder-reviewed; recipes carry equipment labels.
- Recipe detail (opened by keyboard from the hidden list): the Equipment section shows Oven required with the household's answer in words (Don't have), the unreviewed note, and the disclaimer.
- Recipe form: Tab reaches the collapsed "Equipment (optional)" summary with a ring, Enter opens it, typing R on the focused Oven select makes it Required, keyboard submit saves; the database holds exactly one requirement (oven, required, source user); the new recipe's detail shows no unreviewed note.
- axe-core with color-contrast ENABLED in real Chrome: 0 violations on Preferences, the cook page, the recipe detail, and the recipe form (36 to 38 rules passed per page, contrast evaluated). This closes the AC20 items that jsdom could not show (visible focus ring, contrast, real keyboard behavior).
- No console errors and no failed or 4xx/5xx requests; the 36 browser-cancelled Next.js link prefetches (`net::ERR_ABORTED` on `_rsc` URLs, cancelled when the page navigates) are counted separately and are not failures. The 32 curated tag rows and 24 types are unchanged after the whole pass.

Harness defects found and fixed (recorded): the first run failed F3 (on macOS, ArrowDown on a closed native select opens its list instead of changing it, so typeahead is used) and stopped at an ambiguous label lookup ("Step 1" also matches "Remove step 1"); the second run failed F8 only because the harness had stripped the query string and counted browser-cancelled prefetches as failures (now classified explicitly, anything else including any 4xx/5xx still fails). Each defective run's cleanup returned exact counts. Final: 29 passed, 0 failed.

## 5b. Phase C: dark mode, mobile width, and anonymous denial with exact error codes (added after the QA review of this evidence)

- Anonymous role: an insert into `recipe_equipment` for a curated version and a select on `equipment_types` are refused with SQLSTATE `42501` (permission denied); an authenticated insert for the same curated version is refused by row security (`42501`); nothing was written (still 32 curated tag rows, no user row on a curated version).
- axe-core with ALL rules including color-contrast, in real Chrome, on Preferences, the cook page (hidden list open), the recipe detail, and the recipe form (equipment area open), in three configurations: dark scheme at 1100 px, light at 390 px (mobile emulation), and dark at 390 px: 0 violations in all 12 combinations; no horizontal page scroll; color-contrast checked on 43 to 129 nodes per page. One contrast node on the recipe detail page is reported by axe as "incomplete" (axe could not decide) in every configuration; it is not a violation and was not manually inspected.
- No console errors and no failed or 4xx/5xx requests (92 browser-cancelled `_rsc` prefetches counted separately); curated tag and type fingerprints unchanged; cleanup exact. The first attempt stopped on a harness tooling quirk (a helper name injected into the in-page script) and was rerun with the script passed as plain text; its cleanup was exact.
- Session mode was re-proven for this task: `poolproof` output saved (`out/poolproof10.txt`): client address differs from the direct connection, session state kept, same backend across statements, same data. Transaction-mode pooling remained untested and unused (R7).
- SHA-256 prefixes of the preserved snapshot files (kept outside the repository with the harness): `pre10-before` `c249aea6…`, `pre10-after` `061b316d…`, `pre10-final` `021c66f7…`, `post10` `c5563cb2…`, `apply10` `4817913f…`.

## 6. End state

After all runs a final snapshot equals the baseline: all 18 pre-existing tables identical in count and row hash; every catalog view identical to the post-apply state (and nothing removed relative to the baseline); `equipment_types` 24, `household_equipment` 0, `recipe_equipment` 32 with the same fingerprints as after the apply; curated versions 12 with checksum `3eac2750…`; the only auth user is the founder's and its household is untouched (0 items, 0 events); no test residue (the orphan check lists no test user and no test-owned household). The port was freed and the untracked `.next-hosted` build directory deleted.

## 6b. Independent QA review of this evidence (2026-10-14): Pass with changes

No Critical or High finding. Dispositions: (1) Medium, Session mode not re-proven for this task: fixed (section 5b). (2) Medium, contrast checked in one theme and viewport: fixed (section 5b; the "incomplete" count is now reported). (3) Low, anonymous curated insert not exercised and prefetch pathnames not listed: anonymous insert now exercised with the exact code; the ignored prefetches are only `net::ERR_ABORTED` on `_rsc` URLs and carry no HTTP status. (4) Low, `refused()` does not assert a code: the new anonymous and curated-insert checks assert `42501`; the earlier phases pair every refusal with an accepted control. The direct-connection guard in the apply is a host-name check plus the recorded `directConnection: true`. (5) Low, S2 is self-referential and `aria-live` is not set explicitly: the AC17 oracle on hosted data is S3 (never-blocking records versus no records, deep-equal apart from the four new fields); the live region is a `role=status` element (implicit polite). (6) Low, AC17 was NOT compared with pre-migration Task 009 output on hosted data (no pre-migration capture exists); the comparison against the Task 009 output is the local golden-fixture test.

Unverified, stated plainly: browsers other than desktop Chrome; offline, expired-session, and error states in a real browser (covered by component tests and the signed-out e2e); `auth` and `storage` schema object definitions (only `auth` columns and the user count were snapshotted); the single undecided contrast node above.

## 7. Not done, by instruction or unavailable

- No VoiceOver pass (R6, founder-accepted; none requested). Transaction-mode pooling not tested or used (R7). The founder's D6 review of the curated recipes and their equipment tags remains OPEN; the UI and this record call the tags project-authored and unreviewed.
- No rollback was run on hosted.

## Appendix: step results of the final runs (id, result, what the step checks)

Generated from the preserved step logs (kept outside the repository with the harness); only the step description and result are reproduced, never the per-step detail. The counts in sections 4, 5, and 5b include the two cleanup checks (`C.a`, `C.d`) of each run.

### Phase A, direct connection: 57 pass, 0 fail, 2 info

- `0` info: connection under test: DATABASE_URL; client address same as the direct control connection's: true
- `1` pass: ephemeral identities A and B (households) and N (no household) created
- `E1` pass: control: a signed-in caller reads the 24 types
- `E2.types` pass: signed-out SIGNED_OUT, expired SESSION_EXPIRED, no household NO_HOUSEHOLD
- `E2.list` pass: signed-out SIGNED_OUT, expired SESSION_EXPIRED, no household NO_HOUSEHOLD
- `E2.set` pass: signed-out SIGNED_OUT, expired SESSION_EXPIRED, no household NO_HOUSEHOLD
- `E2.d` pass: the refused anonymous set wrote nothing
- `E3` pass: equipment.types equals the domain catalog (id, name, group, order)
- `E3b` pass: the seeded type rows equal the domain constants exactly
- `E4` pass: a fresh household has every type Not sure and stores no row
- `E5` pass: Have, then Have and preferred, are stored
- `E6` pass: Don't have clears the preferred mark
- `E7` pass: preferred without Have, an unknown type, a bad state, and an oversized id are refused with stable codes and no equipment name in the message
- `E7b` pass: the refused calls changed nothing (oven still Don't have, 1 row)
- `E8` pass: setting the value it already has changes no row and not updated_at (hosted clock); a real change moves updated_at
- `E9` pass: Not sure deletes the row (0 rows)
- `E10` pass: two households set the same type differently and each sees only its own
- `E10b` pass: B clearing its answer leaves A's untouched
- `R1` pass: control: A reads only its own household_equipment rows via row security
- `R2` pass: control: A inserts for its own household
- `R3` pass: A cannot insert for B's household
- `R4` pass: A's update and delete of B's row affect 0 rows, and B's row is unchanged
- `R5` pass: A cannot move its row to another household or type (column grants)
- `R6` pass: preferred with Don't have is refused by the database check (as authenticated and as owner)
- `R7` pass: control: authenticated reads 24 types; insert, update, delete of types are refused
- `R8` pass: the anonymous role is refused on all three tables
- `E11` pass: 12 parallel sets for 12 types all succeed
- `E12` pass: 8 parallel sets of one type: no error, exactly one row (last write wins)
- `E13` pass: list reflects the 11 types set above that E12 did not overwrite (toaster is the E12 type)
- `S1` pass: a household with no equipment records: 12 curated recipes, nothing hidden for equipment, every curated recipe labelled project-tagged and unreviewed
- `S2` pass: two households with the same pantry and no records get identical lists (apart from nothing)
- `S3` pass: AC17 on real data: records that never block give the SAME items, scores, order, counts, and hidden fields as no records (only the four new fields differ)
- `S4` pass: Oven = Don't have hides exactly the oven recipes, lists them with the missing type, and leaves the order and scores of the rest unchanged
- `S5` pass: without includeHidden the list stays closed but the count is returned
- `S6` pass: optional equipment the household lacks (both blenders) hides nothing; the soup stays with 'works without' notes
- `S7` pass: a recipe hidden by both filters is counted under each; hidden/hiddenCount stay exclusions-only
- `S8` pass: recipes the time limit already dropped are in neither hidden count
- `S9` pass: explain returns the blocked verdict with the unreviewed flag
- `S9b` pass: the other household's explain for the same recipe is not affected by A's answers
- `R9` pass: a curated recipe lists its requirements (catalog order, source curated_unreviewed) and keeps its tools note
- `R10` pass: copying copies the requirements as the household's own data (source user, no curated provenance)
- `R11` pass: the copy is offered without the unreviewed flag
- `R12` pass: an edit without equipment creates version 2 carrying the requirements; version 1 keeps its own
- `R13` pass: re-saving identical content creates no version
- `R14` pass: a requirements-only edit creates version 3 (required wins on a duplicate); versions 1 and 2 are unchanged
- `R15` pass: with Oven = Don't have, the household's own recipe that requires an oven is hidden by equipment
- `R16` pass: an explicit empty list clears requirements in a new version (version 4)
- `R17` pass: create with an unknown type or 21 types is refused with a stable code and saves nothing
- `R18` pass: create with equipment records the requirements as source user
- `R19` pass: a curated recipe cannot be edited (CURATED_READ_ONLY); another household gets NOT_FOUND for get, explain, and update; the 32 curated tag rows are unchanged
- `R20` pass: B never sees A's recipe or its requirements in suggestions or hidden lists
- `Q1` pass: control: A inserts a 'user' requirement for its own version
- `Q2` pass: forged curated provenance, a write to a curated version, and a write to another household's version are all refused
- `Q3` pass: no update and no delete of any requirement (own or curated), as authenticated
- `Q4` pass: everyone reads the 32 curated rows; private rows are visible only to their household
- `Q5` pass: the 24 type rows and the 32 curated tag rows are unchanged by this phase (counts and fingerprints equal the pre-phase record)
- `C` info: cleanup start
- `C.a` pass: households deleted; rows left for run households (records,deductions,items,events)
- `C.d` pass: AFTER counts equal BEFORE

### Phase A, Session pooler (identical steps; step 0 differs): 57 pass, 0 fail, 2 info

- `0` info: connection under test: DATABASE_POOLER_URL; client address same as the direct control connection's: false

### Phase B, signed-in Chrome: 29 pass, 0 fail, 3 info

- `B0` info: fresh app server (production build, directory .next-hosted) started; harness time 2026-10-14T16:01:43.333Z
- `K1` pass: keyboard only: Tab reaches the Oven group's checked radio (Not sure) after 12 Tab presses
- `K2` pass: visible focus ring on the focused radio (focus-visible matches; outline drawn)
- `K3` pass: ArrowUp changes Not sure to Don't have, announces it in the polite status, and keyboard focus STAYS on the changed radio
- `K3b` pass: the status region is a role=status live region (polite)
- `K4` pass: database verification (before cleanup): Oven = unavailable, not preferred
- `K5` pass: two arrow presses in a row each save and focus stays on the Stovetop radio (now Have)
- `K6` pass: Tab from the radio group reaches the enabled Preferred checkbox for Stovetop
- `K7` pass: database verification: Stovetop = have and preferred
- `K8` pass: the Preferred checkbox of a Not sure type is disabled
- `K9` pass: after a reload the saved answers are shown (Oven Don't have, Stovetop Have and preferred)
- `K10` pass: axe-core in real Chrome with ALL rules including color-contrast: no violations
- `K11` pass: the equipment section makes no safety, allergen, or founder-review claim outside the disclaimer, and shows the disclaimer
- `C1` pass: the page says "Show: 3 recipes hidden by your equipment" for the 3 oven recipes, and the visible list excludes them
- `C2` pass: keyboard: Tab reaches the hidden-by-equipment toggle (9 presses) with a visible focus ring
- `C3` pass: Enter opens the list inline, the toggle keeps focus (aria-expanded true), and every hidden recipe names the missing Oven
- `C4` pass: the page shows the disclaimer and the unreviewed-tags note, never claims the tags were founder-reviewed, and labels recipes (e.g. 'works without' or 'needs')
- `C5` pass: axe-core in real Chrome with ALL rules including color-contrast: no violations
- `D1` pass: Enter on "Baked Apple Oatmeal" opens the recipe; its Equipment section lists the Oven as required with the household's answer in words (Don't have), the unreviewed note, and the disclaimer
- `D2` pass: axe-core in real Chrome with ALL rules including color-contrast: no violations
- `F1` pass: keyboard: Tab reaches the collapsed "Equipment (optional)" summary (12 presses) with a visible focus ring
- `F2` pass: Enter opens the equipment area
- `F3` pass: typing R on the focused Oven select (labelled 'Oven for this recipe') changes Not needed to Required
- `F4` pass: axe-core in real Chrome with ALL rules including color-contrast: no violations
- `F5` pass: submitting by keyboard saved the recipe; database verification: one requirement, oven required, source user
- `F6` pass: the new recipe's detail shows Oven required with the household's answer and NO unreviewed note (user data)
- `F7` pass: the 32 curated tag rows and the 24 types are unchanged (counts and fingerprints)
- `F8` pass: no console errors, no 4xx/5xx responses, and no failed requests during the whole signed-in pass (browser-cancelled Next.js link prefetches, net::ERR_ABORTED on _rsc URLs, are counted separately)
- `F9` info: the browser's API requests as seen by the harness (names only)
- `C` info: cleanup start
- `C.a` pass: households deleted; rows left for run households (records,deductions,items,events)
- `C.d` pass: AFTER counts equal BEFORE

### Phase C, dark, mobile, anonymous denial: 18 pass, 0 fail, 1 info

- `A1` pass: anonymous role: insert into recipe_equipment for a curated version and select on equipment_types are refused with SQLSTATE 42501 (permission denied); an authenticated insert for the same curated version is refu
- `A1b` pass: the refused inserts wrote nothing (still 32 curated tag rows, 0 user rows on curated versions)
- `X.dark-desktop.preferences` pass: dark-desktop (dark scheme, 1100px wide): axe all rules incl. color-contrast: no violations; no horizontal page scroll
- `X.dark-desktop.cook` pass: dark-desktop (dark scheme, 1100px wide): axe all rules incl. color-contrast: no violations; no horizontal page scroll
- `X.dark-desktop.recipe-detail` pass: dark-desktop (dark scheme, 1100px wide): axe all rules incl. color-contrast: no violations; no horizontal page scroll
- `X.dark-desktop.recipe-form` pass: dark-desktop (dark scheme, 1100px wide): axe all rules incl. color-contrast: no violations; no horizontal page scroll
- `X.light-mobile.preferences` pass: light-mobile (light scheme, 390px wide): axe all rules incl. color-contrast: no violations; no horizontal page scroll
- `X.light-mobile.cook` pass: light-mobile (light scheme, 390px wide): axe all rules incl. color-contrast: no violations; no horizontal page scroll
- `X.light-mobile.recipe-detail` pass: light-mobile (light scheme, 390px wide): axe all rules incl. color-contrast: no violations; no horizontal page scroll
- `X.light-mobile.recipe-form` pass: light-mobile (light scheme, 390px wide): axe all rules incl. color-contrast: no violations; no horizontal page scroll
- `X.dark-mobile.preferences` pass: dark-mobile (dark scheme, 390px wide): axe all rules incl. color-contrast: no violations; no horizontal page scroll
- `X.dark-mobile.cook` pass: dark-mobile (dark scheme, 390px wide): axe all rules incl. color-contrast: no violations; no horizontal page scroll
- `X.dark-mobile.recipe-detail` pass: dark-mobile (dark scheme, 390px wide): axe all rules incl. color-contrast: no violations; no horizontal page scroll
- `X.dark-mobile.recipe-form` pass: dark-mobile (dark scheme, 390px wide): axe all rules incl. color-contrast: no violations; no horizontal page scroll
- `X.err` pass: no console errors, no 4xx/5xx or failed requests across the three configurations (browser-cancelled _rsc prefetches counted separately)
- `X.tags` pass: the 32 curated tag rows and 24 types are unchanged
- `C` info: cleanup start
- `C.a` pass: households deleted; rows left for run households (records,deductions,items,events)
- `C.d` pass: AFTER counts equal BEFORE
