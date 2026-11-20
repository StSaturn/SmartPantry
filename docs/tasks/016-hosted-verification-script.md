# Task 016 hosted verification script

Written by the Independent QA Engineer (Gate 5 owner) for the Release Manager. It is the hosted verification script, the signed-in browser script, and the cleanup plan required by Gate 5. Task: `016-permitted-recipe-import.md`. Code under test: the Gate 5 head recorded in `016-independent-qa-record.md`. Format follows `019-hosted-verification-script.md`; the Q-TESTACCT identity method (section 5 of `008-hosted-verification-script.md`) is reused unchanged and not repeated here.

**There is no migration in this task.** Nothing in this script applies, edits, or reverts any SQL. The first sections prove that the hosted schema is the unchanged post-0011 schema; every later section runs the real API code on temporary households.

Nothing in this document contains a credential, token, link, or session value, and none may be added. Do not print, log, screenshot, or persist any value read from the environment secret store.

Status: **Hosted, run 2026-11-20 at commit `421e3e3679442f477751b9486a5798b1d1556e13`: passed.** Record: `016-hosted-verification-record.md`. The run used the founder-verified Session pooler endpoint and a harness in the scratchpad; where the harness differed from this text (NOT NULL constraints compared through column nullability; the version table denies UPDATE outright) the record says so.

## 0. Rules for every step

- Only the Release Manager runs this. QA reviews the step log and may require reruns.
- Never use the founder's household, a real user, a real address, or the 12 curated recipes as write targets (they are read-only here). The workflow writes only synthetic fixtures into temporary households.
- Every created thing carries one run label `qa-016-<YYYYMMDD>-<6 random hex>` (RUN): in household names, recipe titles inside the fixtures, source titles, and the auth email local part (reserved test domain only, as in the Task 008 script).
- The pasted fixture is synthetic: invented titles, ingredients, and steps containing RUN, an invented author name, and an `https://example.com/` address. It contains no personal data and no copied third-party recipe text. No real recipe site content is ever pasted.
- The harness lives outside the repository (the session scratchpad), is never committed, reads secrets only from the process environment, never echoes them, and wraps every connection error so a connection string is never printed. It wraps `console.*` for the whole run and records, for each step, the number of console calls and whether any contains RUN or the fixture sentinel (it must not).
- Record every step: UTC timestamp, step id, action in words, pass or fail, console errors, artifact name. Artifacts contain no personal data, no secrets, and no pasted recipe text.
- Abort rules are in section 11. Read them first.

## 1. Preconditions

All must be true before section 2 (check presence only, never print values).

1. Gate 5 is passed on this exact commit with an independent approver recorded; QA findings F2 and F3 (Medium) have a recorded disposition; the QA-authored tests are reviewed; and the Release Manager's completeness check is recorded in `delivery/status.md`.
2. CI for the commit is green; record run id and conclusion.
3. The environment secret store provides `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `DATABASE_URL`, and `SUPABASE_SECRET_KEY` (test each for set or missing only). Any missing: stop and escalate once.
4. The target is the hosted development project only (confirm by project name, never by printing the URL). No production environment exists; none may be touched.
5. Node 22+, pnpm 10, repository at the commit under test with `pnpm install` done, Chrome available for section 9.
6. No approval for any migration is needed or requested. If any step below would require one, that is a stop (abort A2), not an approval request.

## 2. Preflight state checks (read only)

Through `DATABASE_URL` with `set default_transaction_read_only = on`. Record every result.

1. The migration set is unchanged: `ls packages/database/migrations` at the commit shows files `0001` to `0011` only, `git diff --name-only 8bfe1ca766663a47582a299dd3bc043541aa506d HEAD -- packages/database/migrations` is empty, and `git status` is clean. Any `0012` file: stop (abort A2).
2. Hosted state equals post-0011 and the recipe tables match the repository: `to_regclass` is non-null for `public.recipes`, `public.recipe_versions`, `public.recipe_ingredients`, `public.recipe_steps`, `public.recipe_equipment`, `public.shopping_add_requests`; `recipe_versions` has the columns `source_label` (limit 120) and `source_attribution` (limit 300) with the length checks the migrations define. Take the `snapshot` of columns, policies, grants, and constraints (the same queries as in `packages/database/test/shopping-add-requests.test.ts`) for `recipes`, `recipe_versions`, `recipe_ingredients`, `recipe_steps`, and `recipe_equipment`, and compare with the same snapshot taken from a local PGlite database built from the repository's migrations (`createTestDb`). Any difference: stop (abort A2).
3. BEFORE record (section 10): counts of `households`, `user_profiles`, `household_members`, `recipes` (by visibility), `recipe_versions`, `recipe_ingredients`, `recipe_steps`, `recipe_equipment`, `pantry_items`, `inventory_events`, `shopping_lists`, `shopping_list_items`, `shopping_add_requests`, `cooking_records`, `cooking_deductions`, `household_equipment`, `dietary_restrictions`, `food_dislikes`, `preference_profiles`, and `auth.users` (count only). These are the tables of `packages/api/test/support/snapshot-counts.ts` plus identity. Plus the curated recipe checksum `md5(string_agg(id::text, ',' order by id))` (expect 12 curated recipes) and the count of recipe versions whose `source_attribution` starts with `Imported.` (expect 0 unless earlier verification data remains: record it).
4. Policy check: `recipes`, `recipe_versions`, `recipe_ingredients`, `recipe_steps`, `recipe_equipment` have RLS on; `anon` has no grant on any of them; `authenticated` has only the grants the migrations define. Record, do not change.
5. Lock exposure: no DDL is run, so no lock risk; confirm `select count(*) from pg_stat_activity where state = 'idle in transaction'` is 0 apart from this session.

## 3. (No migration step)

Section 3 of the Task 019 script, "Apply migration", does not exist in this task. Nothing is applied. This section is kept so the section numbers match the Task 019 script.

## 4. Anonymous and cross-household denial at the database

Run each as the named role in a transaction that sets `role` and `request.jwt.claims` the way `withUserScope` does. Each must fail or return zero rows as stated. Record each result.

1. `anon`: `select` on `recipes`, `recipe_versions`, `recipe_ingredients`, and `recipe_steps` returns permission denied; `insert` is denied.
2. `authenticated` with T2's claims (Q-TESTACCT) after section 6 created H1's imported recipes: `select ... where id in (H1's imported recipe ids)` from `recipes` and `recipe_versions` returns zero rows; an `update recipe_versions set source_attribution = 'x' where recipe_id = <H1's id>` affects 0 rows; inserting a `recipes` row for H1's household id is refused by RLS.
3. `authenticated` with T1's claims: `select` returns only H1's and curated rows; an `update` or `delete` of a `recipe_versions` row is denied or affects 0 rows (versions are immutable by design; record exactly what the database does and compare with the local PGlite result).
4. Delete the rows created here by deleting the households in section 10; do not try to delete as `authenticated`.

## 5. Test identities

Create T1 and T2 exactly as in `008-hosted-verification-script.md` section 5 (ephemeral, in memory, admin-created, magic-link token hashed, cookies captured in memory only). Provision H1 and H2 through the real `account.bootstrap`. Create one extra ephemeral auth user with no household (X) for the no-household case. Use the real `@smartpantry/api` `createCaller` with the T1 or T2 `authUserId` as an active session. Do not pass `recipeImport` in the context for sections 6.1 to 6.9 so the production limiter defaults (10 previews and 5 saves per household per minute) and the real clock apply; spread the steps so no step exceeds a limit except where it is the point of the step, or call `resetImportLimiterForTests` only if the harness imports the module, never in the deployed app.

Fixture (build in the harness, never commit it): one Schema.org `Recipe` object with `name` `RUN soup`, `recipeYield` `4 servings`, `prepTime` `PT10M`, `cookTime` `PT20M`, `author` a Person named `RUN Author`, `url` `https://example.com/RUN`, three ingredient lines (`2 cups RUN stock`, `1 RUN onion`, `salt to taste`), two steps, and every ignored field (`description`, `image`, `video`, `aggregateRating`, `review`, `comment`, `nutrition`, `suitableForDiet`, `keywords`, `publisher`) each holding the sentinel `SENT-<RUN>-ignored`, plus one unknown key named `SENT-<RUN>-key` with the same sentinel as its value.

## 6. Full workflow through the real API (run as T1 in H1 unless stated; record table counts before and after each step)

Pacing: each household allows 10 previews and 5 saves per rolling minute, and refused calls count. Keep to at most 4 saves (accepted or refused) per household per minute: split the hostile inputs of step 9 across H1 and H2 and across minute boundaries, and run step 10 last in a fresh minute. Record timestamps.

1. Preview writes nothing. `recipes.importPreview` with the fixture and attestation `own`. Expect the draft (title, 4 servings, 10 and 20 minutes, three lines with `salt to taste` read as a name with an empty amount, two steps), the attribution `My recipe` / `Imported. Confirmed by the member as their own recipe.`, `notes.ignored` listing allow-listed names only, `notes.otherCount` equal to 1 (the unknown key), and neither sentinel anywhere in the serialized response. All counted tables unchanged. Repeat: identical response.
2. Confirm own. `importConfirm` with the same input. Expect `{ id, versionNumber: 1 }` and a delta of exactly `recipes +1`, `recipe_versions +1`, `recipe_ingredients +3`, `recipe_steps +2`, every other counted table unchanged. `recipes.get`: `visibility` private, `isPrototypeContent` false, `dietaryTags` empty, `description` null, `sourceLabel` `My recipe`, `sourceAttribution` starts with `Imported.`. SQL over `recipes`, `recipe_versions`, `recipe_ingredients`, `recipe_steps`, `recipe_equipment` for H1: neither sentinel appears.
3. Confirm with permission. `importConfirm` with attestation `permission`, source title `RUN Cookbook`, the author and address from the preview's draft, and the note `Written permission for testing`. Expect `sourceLabel` `RUN Cookbook` and `sourceAttribution` exactly `Imported. By RUN Author. Original: https://example.com/RUN. Permission: Written permission for testing.`. Delta as in 6.2.
4. Confirmation without a note or attestation. `importConfirm` with `permission` and a 5-character note, then with no attestation, then with servings 0 and a yield the data cannot give. Each is `BAD_REQUEST` with the fixed id (`NOTE_TOO_SHORT:permissionNote`, `ATTESTATION_REQUIRED`, `SERVINGS_REQUIRED:servings`), counts unchanged.
5. The attribution lock on update. For the recipe from 6.2: `recipes.update` with the same content but `sourceAttribution` null, then `sourceLabel` blank, then the marker removed (`Mine`), then lower case `imported.`: each `BAD_REQUEST` `ATTRIBUTION_REQUIRED`, the recipe still at version 1. A wording-only change (`Imported. Revised wording.`, label `My recipe`) succeeds as version 2 and version 1 still reads the original. A manual recipe created with `recipes.create` and no source is edited freely (lock does not apply). Record that a label of only an invisible character is currently accepted (QA finding F1) and must not be counted as a failure.
6. Copy carries the source. `recipes.copy` of the 6.3 recipe: `sourceLabel` and `sourceAttribution` equal the original, title ends `(copy)`, and an update of the copy that removes the attribution is `ATTRIBUTION_REQUIRED`.
7. Cross-household denial. As T2 in H2, on each of H1's imported recipe ids (6.2, 6.3, the copy): `get`, `get` with `versionNumber` 1, `versions`, `copy`, `archive`, and `update`. Each is `NOT_FOUND`; no response or error contains RUN or a sentinel; `recipes.list` with scopes `all` and `mine` in H2 contains none of H1's ids; H2's counts and H1's counts are unchanged by the attempts; H1's recipes are not archived and still at their versions.
8. Authorization and sessions. For `importPreview`, `importConfirm`, `recipes.get`, `recipes.copy`, and `recipes.update`: an anonymous session gives `UNAUTHORIZED` / `SIGNED_OUT`; an expired session gives `UNAUTHORIZED` / `SESSION_EXPIRED`; user X (auth identity, no household) gives `FORBIDDEN` / `NO_HOUSEHOLD`; the body is deliberately unparseable (`{`) to show denial happens before parsing; no table count changes.
9. Hostile and over-limit input. As T1, `importConfirm` and `importPreview` with each of: an HTML page, malformed JSON containing the sentinel, markup in the title, `javascript:` in an ingredient, a NUL character in a step, `"__proto__"` as a key, 11-level nesting, 102,401 bytes of text, 61 ingredients, a 1,001-character step, a `{i3}` step. Each is `BAD_REQUEST` with its fixed id (`NOT_DATA_PAGE`, `NOT_JSON`, `HYGIENE_MARKUP:title`, `HYGIENE_SCHEME:ingredient:1`, `HYGIENE_CONTROL:step:1`, `FORBIDDEN_KEY`, `TOO_DEEP`, `TOO_LARGE`, `TOO_MANY_INGREDIENTS:ingredient`, `STEP_TOO_LONG:step:1`, `STEP_REF_SYNTAX:step:1`), the response and the harness console capture contain no part of the input, and counts are unchanged. Keep the number of calls per household under the minute limits.
10. Rate limit. As T2 in H2 (fresh minute): ten `importPreview` calls succeed, the eleventh is `TOO_MANY_REQUESTS`; wait 61 seconds; a preview succeeds. Then five `importConfirm` calls succeed (five new H2 recipes) and the sixth is `TOO_MANY_REQUESTS` with counts unchanged by it. H1 is not throttled while H2 is. The harness console capture shows only the event names `preview_ok`, `preview_refused`, `save_ok`, `save_refused`, `rate_limited`. Note that this proves the code, in the harness process; the limiter on the deployed app is per instance (R-016-3) and is not proven here.
11. Duplicate Save. As T1, two identical `importConfirm` calls: two distinct recipes with the same title, each complete (R-016-4, expected behaviour, not a failure). Record both ids.
12. Recipe count limit is local evidence only (200 recipes would be created on hosted); do not run it here.

## 7. Two simultaneous Saves (separate connections)

PGlite cannot show true parallelism. Open two connections (max one each) from `DATABASE_URL`, each wrapped in `withUserScope` for T1, and call `importConfirm` for the same input at the same moment, N = 10 times (stay under the limit: use a fresh minute or a fresh household H3 for every five calls). Across all iterations: both calls succeed with distinct ids, exactly two recipes per iteration exist, the count of SQLSTATE `40P01` (deadlock) is zero, and `INTERNAL_SERVER_ERROR` / `IMPORT_FAILED` is zero. Any `IMPORT_FAILED` is a defect to record against Task 016 (abort A6).

## 8. Checks recorded after sections 6 and 7

- `select household_id, count(*) from recipes where visibility = 'private' group by 1` shows only the temporary households for the new rows; every new recipe's `created_by` is an ephemeral profile; `copied_from_recipe_id` is set only on the copy.
- Every new version's `source_attribution` starts with `Imported.` (apart from the manual control recipe) and none exceeds 300 characters; `source_label` is non-empty on all imported recipes.
- No sentinel appears in any table of the project (a full `row_to_json` scan restricted to the RUN households and, as a leak check, to `user_profiles`, `households`, and `household_members`).
- No row in any pre-existing table other than the RUN-labeled temporary data changed (compare against the BEFORE record after cleanup, section 10).
- Logs, step log, and artifacts contain no pasted recipe text, no fixture sentinel, no secrets.

## 9. Signed-in Chrome step list (hosted development, ephemeral identity)

Pass T1's captured cookies to Chrome (Playwright `addCookies` for the app origin). Do not type any credential. Use only the synthetic fixture, placed in the page by filling the text area (not by clipboard). Playwright trace, video, and screenshots stay off (the config test enforces this); record text observations only, because the pasted text must never be captured. Capture console and network for each step; the network log may record request names and counts but not bodies.

1. Navigation. Open the recipe library, find "Import a recipe" next to "New recipe", follow it to `/recipes/import`. Expected: the page explains that nothing is fetched and that the member is responsible for having the right to store the recipe; no URL field, no file control; Preview is `aria-disabled` and its reason is read from `aria-describedby`; no console errors.
2. Preview. Fill the text area with the fixture, choose "This is my own recipe", press Preview. Expected: a status "Reading the recipe..." then focus on the Preview heading; the fixed notice "Imported as written. Not checked for allergens, nutrition, or food safety."; the line "Only import a recipe you created or have permission to store."; the title, servings 4, minutes, three ingredient lines (the `salt to taste` line is not flagged because it has no number), two steps; the source line `My recipe` with the `Imported.` text; a "not imported" line naming only allow-listed categories and a count of other fields, and neither sentinel anywhere on the page (use the browser find).
3. Edit before saving. Change the title and servings; Save becomes unavailable with a reason after the pasted text changes (Preview again required). Enter an invalid servings value: the reason is attached and announced.
4. Save once. Press Save quickly twice (double click). Expected: exactly one `recipes.importConfirm` request in the network log; the button reads "Saving..." and is `aria-disabled`; the browser lands on the recipe's detail page; the page shows the `Source:` line with `My recipe` and `Imported.`; the detail page has no dietary tags. Navigate back to `/recipes/import`: the text area is empty (nothing was kept).
5. Permission path. Fill the fixture again, choose "I have permission to import and store this", leave the source title empty: Preview works but Save is unavailable with a stated reason; enter `RUN Cookbook` and the note `Written permission for testing`; author and address are prefilled from the data and editable; Preview, Save. The detail page shows `RUN Cookbook` and the exact attribution of 6.3.
6. Duplicate-title warning. Import the same fixture again and Preview: a non-blocking warning names a recipe with the same title in the member's own list; Save stays available. (Do not save a third copy unless the cleanup counts allow it; the cleanup deletes everything.)
7. The lock in the UI. On the saved recipe open Edit, clear the source note and save: the reason is shown next to the Source fields and no new version is created; restore the marker with changed wording after it and save: version 2 exists.
8. Refusals keep the text. In the text area enter, one at a time: an HTML page start (`<html>`), malformed JSON, the fixture with markup in one ingredient line. Expected: a plain-words alert with `role="alert"`, focus moves to the alert, the pasted text and the attestation choice are kept, a corrected paste previews. The wording names the field and position and never repeats the input.
9. Offline. With DevTools network set to Offline, press Preview with valid text. Expected: "Could not reach the server"-style alert, the text kept; set the network online and press Preview again: it works.
10. Expired session. Clear the app's auth cookies in the page and press Preview. Expected: the session-expired or sign-in guidance, text and choices kept in memory; restore the cookies and retry successfully.
11. Too many tries. Press Preview eleven times within one minute with valid text (keyboard Enter repeats). Expected: the eleventh shows the "Too many tries" wording and keeps the text; after a minute it works. (This exercises the deployed instance's own limiter; record the result without generalizing it to other instances.)
12. Keyboard and layout. Complete steps 2 and 4 using only the keyboard (Tab order: text area, attestation, source fields, Preview, then in the preview Save; Enter and Space on enabled controls once each; the disabled control is announced and not a focus trap). Visible focus on every control. Resize to 375 px wide: no horizontal page scroll, labels and errors readable. Record contrast and "no state relies on colour alone" as observations. A screen-reader session is **Not run** unless the Release Manager has one; never count it as passing.
13. Storage and URL. After the run, inspect `localStorage`, `sessionStorage`, IndexedDB, cookies, and the URL history for any recipe text or sentinel: none (only the existing auth cookies).
14. Console and network. No console errors on any step except the intentionally forced ones in 8 to 11 (record each); no request to any host other than the app's own origin from the import page (no fetch of the recipe's address, no image request).

## 10. Cleanup with exact counts

Delete in this order using the administrative connection (never as `authenticated`):

1. Compute the expected deletions from the step log: RUN households (H1, H2, and H3 if used), their recipes (imported, copied, manual control), versions, ingredient lines, steps, equipment rows, and the ephemeral `auth.users` (T1, T2, X). Nothing else.
2. Before deleting, count by RUN-labeled household id: recipes, versions, ingredients, steps, equipment rows, and `household_members`. Record as the DELETE-PLAN.
3. `delete from households where id in (H1, H2, H3)` (cascades to the household-scoped tables, including recipes and their versions, lines, and steps). If a foreign key blocks the cascade for any recipe table, stop and escalate (abort A4); do not improvise deletes. Then delete the `user_profiles` rows created for T1, T2, and H3's user if not cascaded, then `auth.admin.deleteUser` for T1, T2, and X.
4. Re-count every BEFORE-record table (section 2.3). Each equals its BEFORE value exactly; the count of imported-marker versions equals its BEFORE value; the curated checksum is unchanged and there are still 12 curated recipes. Any mismatch: stop, do not delete further, escalate (abort A4).
5. Delete the harness script from the scratchpad (or leave it only in the scratchpad), clear the in-memory cookies, and confirm no file in the repository changed (`git status` clean).

No migration was applied, so there is nothing to roll back or retain.

## 11. Abort rules

- A1: any secret or key value, pasted recipe text, or fixture sentinel appears in output, a log, a screenshot, or a network body: stop, scrub, escalate.
- A2: preflight finds a migration file beyond 0011, a schema difference from the repository, or anything that would need a migration: stop and escalate to the Portfolio PM and the founder; do not apply SQL.
- A3: reserved (the Task 019 abort for a failed migration apply; no apply exists in this task).
- A4: cleanup counts do not match the BEFORE record, or a cascade is blocked: stop and escalate.
- A5: any step touches a non-RUN household, a real user, the curated recipes as a write target, or a production-like resource: stop immediately.
- A6: any `INTERNAL_SERVER_ERROR`, `IMPORT_FAILED`, or `40P01` in sections 6 or 7, or any cross-household read that returns data: record it as a defect against Task 016 (Critical for a cross-household read), stop the run, and do not mark AC17 passed.
- A7: anything the Release Manager cannot run is recorded Not run, never passed.
- A8: the hosted app makes any outbound request for a pasted address or image, or the import page shows a URL field, file control, or clipboard read: stop and record a defect (it violates the founder's packet).

## 12. Evidence to record

The step log, the preflight snapshot comparison, the BEFORE, DELETE-PLAN, and AFTER counts, per-iteration counters for section 7, the per-step console-capture counts, and the Chrome step notes (text only). AC17 passes only when sections 2, 4, 6, 7, 8, 9, and 10 pass in full; any gap is recorded Not run.
