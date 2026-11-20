# Task 016 hosted verification record (Gate 6)

Release Manager: the Delivery Lead session in the Release Manager role. Reviewer: the Independent QA role (see the approval note at the end). Script: `016-hosted-verification-script.md`. Date: 2026-11-20. Authority: the founder's confirmation of 2026-11-19 that Q-TESTACCT (ephemeral non-personal identity, temporary households, exact cleanup counts, no migration) applies, and the founder's 2026-11-20 instruction giving the verified non-secret endpoints of the hosted development project (`smartpantry-dev`, active, region us-east-2, Session pooler on port 5432) and authorizing the Session pooler URL to be built in memory from the password already in `DATABASE_URL`.

**Result: PASS.** Section 2, 4, 5, 6, 7, 8, and 10 passed in full (phase A, 21 steps) and the signed-in Chrome list of section 9 passed (phase B, 14 steps), both at the final commit `421e3e3679442f477751b9486a5798b1d1556e13` (`main` after PR #95), with exact cleanup. No migration was applied. AC17 passes for the parts below; the items listed under Not run stay Not run.

## Environment and method

- Hosted target: the hosted development project only. The Session pooler URL was built in memory (never printed, logged, or written) from the host the founder verified and the password already in `DATABASE_URL`; the first connection succeeded, so the password is valid.
- Harness: written in the session scratchpad, outside the repository, never committed; it reads secrets only from the process environment, scrubs every error (secrets, the database URL, the project host name), deletes only RUN-labelled data, and wraps `console.*` to prove no RUN label or sentinel is printed.
- Phase A runs the real `@smartpantry/api` `createCaller` over the hosted database for ephemeral identities T1, T2, and X (created through the auth admin API, confirmed e-mail, reserved test domain, no password). Phase B serves a fresh production build of the web app locally against the hosted backend (public values and the pooler URL passed to the server process in memory) and drives Chrome with one more ephemeral identity whose session cookies were captured in memory (a verified magic-link token hash); Playwright trace, video, and screenshots were never enabled; only text observations were recorded.
- Harness corrections made during the runs (none changes product code): the local test database lists NOT NULL constraints as constraints (a newer Postgres), so the schema comparison covers them through column nullability; the version table grants no UPDATE to the signed-in role, so "denied" (not "0 rows") is the observed and stronger result in 4.2 and 4.3; the browser identity needed its household provisioned the way the sign-in callback does; a stale build with placeholder public values was removed so the app is always built fresh; the allowed console errors include the intentionally forced refusal of step 9.7.
- The first Chrome run found a product defect (F-016-4): after Preview, focus stayed on the Preview button (a zero-delay timer could fire before React rendered the preview). Fixed in PR #95 (`421e3e3`), independently reviewed (APPROVE), with two regression tests; phases A and B were then rerun at that commit, and the results below are from those reruns. Earlier attempts (a DNS failure on 2026-11-19, a harness gap, a stale build) wrote nothing hosted that remained and each ended with counts equal to the BEFORE record.

## BEFORE, DELETE-PLAN, AFTER (exact)

BEFORE (phase A and phase B, identical): `{"recipes":12,"recipe_versions":12,"recipe_ingredients":110,"recipe_steps":58,"recipe_equipment":32,"pantry_items":0,"inventory_events":0,"shopping_lists":0,"shopping_list_items":0,"shopping_add_requests":0,"cooking_records":0,"cooking_deductions":0,"household_equipment":0,"dietary_restrictions":0,"food_dislikes":0,"preference_profiles":1,"storage_locations":3,"households":1,"user_profiles":1,"household_members":1,"recipes.private":0,"recipes.curated":12,"auth.users":1,"curated.checksum":"5be43335a661a447b0e29b0a0d3f3ecd","versions.marker":0}`

The hosted project already held one real household, one user, and the 12 curated recipes; none was touched.

- Phase A DELETE-PLAN: 31 recipes, 33 recipe versions, 2 household members, 2 preference profiles, 6 storage locations (2 temporary households, 3 ephemeral users). AFTER versus BEFORE: no difference in any counted table, the curated checksum, or the count of marker versions.
- Phase B DELETE-PLAN: 1 temporary household, 3 recipes (1 ephemeral user). AFTER versus BEFORE: no difference.
- Auth users: 3 + 1 ephemeral users created and removed through the admin API; `auth.users` equals BEFORE.

## Phase A step log (final run, commit `421e3e3`)

```text
2026-11-20T14:20:13.862Z RUN qa-016-20261120-5f62a2 started (secrets: names only checked; none printed)
2026-11-20T14:20:13.863Z PASS 2.1 migration set unchanged (0001..0011 only) | console calls 0 | 22 files, none beyond 0011
2026-11-20T14:20:15.544Z PASS 2.2 recipe tables match the repository (hosted vs local PGlite) | console calls 0 | columns, policies, grants (anon/authenticated/PUBLIC), constraints, RLS flags identical
2026-11-20T14:20:16.497Z PASS 2.3 BEFORE record | console calls 0 | {"recipes":12,"recipe_versions":12,"recipe_ingredients":110,"recipe_steps":58,"recipe_equipment":32,"pantry_items":0,"inventory_events":0,"shopping_lists":0,"shopping_list_items":0,"shopping_add_requests":0,"cooking_records":0,"cooking_deductions":0,"household_equipment":0,"dietary_restrictions":0,"food_dislikes":0,"preference_profiles":1,"storage_locations":3,"households":1,"user_profiles":1,"household_members":1,"recipes.private":0,"recipes.curated":12,"auth.users":1,"curated.checksum":"5be43335a661a447b0e29b0a0d3f3ecd","versions.marker":0}
2026-11-20T14:20:16.604Z PASS 2.4 policy and grant posture and idle transactions | console calls 0 | RLS on for 5 tables, anon grants 0, idle-in-transaction 0
2026-11-20T14:20:18.148Z PASS 5.1 create ephemeral identities T1, T2, X and provision H1, H2 | console calls 0 | 3 users, 2 households
2026-11-20T14:20:20.388Z PASS 6.1 preview writes nothing, is repeatable, shows only allow-listed notes | console calls 2 | ok
2026-11-20T14:20:23.868Z PASS 6.2 confirm own | console calls 1 | ok
2026-11-20T14:20:25.374Z PASS 6.3 confirm with permission | console calls 1 | ok
2026-11-20T14:20:27.723Z PASS 6.4 confirm refusals leave counts unchanged | console calls 3
2026-11-20T14:20:35.023Z PASS 6.5 attribution lock on update; wording change; manual control | console calls 0 | invisible-only label acceptance (QA F1) not exercised here, recorded as known
2026-11-20T14:20:38.425Z PASS 6.6 copy carries the source and stays locked | console calls 0
2026-11-20T14:20:48.390Z PASS 6.7 cross-household denial for every procedure on H1's imported recipes | console calls 0
2026-11-20T14:20:51.249Z PASS 6.8 authorization and sessions, body deliberately unparseable | console calls 0
2026-11-20T14:20:57.855Z PASS 6.9 hostile and over-limit input (limiter reset between inputs, harness only) | console calls 22 | 11 inputs x 2 procedures
2026-11-20T14:22:08.086Z PASS 6.10 rate limit in the harness process (production defaults) | console calls 19 | events seen: preview_ok,save_ok,save_refused,preview_refused,rate_limited
2026-11-20T14:22:11.243Z PASS 6.11 duplicate save creates two complete recipes | console calls 2
2026-11-20T14:22:11.938Z PASS 4.1 anon role is denied | console calls 0
2026-11-20T14:22:12.500Z PASS 4.2 T2 sees nothing of H1 and cannot change it | console calls 0 | T2 select 0 rows; update denied (permission denied for table recipe_versions); insert into H1 refused
2026-11-20T14:22:13.040Z PASS 4.3 T1 sees own and curated only; versions are immutable | console calls 0 | update denied: Failed query: update public.recipe_versions set title='x' wh; delete denied: Failed query: delete from public.recipe_versions where recip
2026-11-20T14:22:22.788Z PASS 7 10 simultaneous save pairs on two connections | console calls 20 | 10 pairs, 20 recipes, 0 deadlocks, 0 IMPORT_FAILED
2026-11-20T14:22:22.892Z PASS 8 post-run checks | console calls 0 | private recipes per temp household [{"h":"569a25d9-498c-4199-bbaf-4b037f8df8fa","n":26},{"h":"fdf5aa5f-e84c-4769-9e3c-7fc48c2aab6f","n":5}]; imported-marker versions 31; sentinel rows 0
2026-11-20T14:22:22.893Z RESULT all 21 steps passed
2026-11-20T14:22:22.894Z CLEANUP start
2026-11-20T14:22:23.048Z DELETE-PLAN {"recipes":{"n":31},"household_members":{"n":2},"preference_profiles":{"n":2},"storage_locations":{"n":6},"versions":{"n":33}}
2026-11-20T14:22:24.830Z AFTER vs BEFORE differences: none (all counts, curated checksum, marker versions equal)
```

## Phase B step log (final run, commit `421e3e3`)

```text
2026-11-20T14:24:58.124Z PHASE B RUN qa-016-20261120-27c39a started
2026-11-20T14:24:59.578Z BEFORE {"recipes":12,"recipe_versions":12,"recipe_ingredients":110,"recipe_steps":58,"recipe_equipment":32,"pantry_items":0,"inventory_events":0,"shopping_lists":0,"shopping_list_items":0,"shopping_add_requests":0,"cooking_records":0,"cooking_deductions":0,"household_equipment":0,"dietary_restrictions":0,"food_dislikes":0,"preference_profiles":1,"storage_locations":3,"households":1,"user_profiles":1,"household_members":1,"recipes.private":0,"recipes.curated":12,"auth.users":1,"curated.checksum":"5be43335a661a447b0e29b0a0d3f3ecd","versions.marker":0}
2026-11-20T14:25:05.330Z next build stopped on first attempt (known advisory check); retrying once
2026-11-20T14:25:08.910Z local app server up against the hosted development backend (pooler URL in memory only)
2026-11-20T14:25:10.674Z PASS chrome 9.1 navigation to the import page
2026-11-20T14:25:11.545Z PASS chrome 9.2 preview
2026-11-20T14:25:11.565Z PASS chrome 9.3 edits and stale-preview rule
2026-11-20T14:25:15.055Z PASS chrome 9.4 save once with a double click, then nothing is kept
2026-11-20T14:25:18.752Z PASS chrome 9.5 permission path
2026-11-20T14:25:19.828Z PASS chrome 9.6 duplicate-title warning
2026-11-20T14:25:24.139Z PASS chrome 9.7 the lock in the UI
2026-11-20T14:25:27.766Z PASS chrome 9.8 refusals keep the text
2026-11-20T14:25:27.838Z PASS chrome 9.9 offline
2026-11-20T14:25:27.938Z PASS chrome 9.10 expired session
2026-11-20T14:25:29.964Z PASS chrome 9.12 keyboard only, focus, and 375 px layout | Tab presses 2, controls with a visible focus outline 2; no horizontal scroll at 375 px; contrast, colour-only cues and screen reader: observed by eye not run, recorded Not run
2026-11-20T14:25:29.972Z PASS chrome 9.13 no storage, cookie, or URL residue | localStorage 0, sessionStorage 0, indexedDB 0
2026-11-20T14:26:37.632Z PASS chrome 9.11 too many tries (last: it exhausts the limiter)
2026-11-20T14:26:37.633Z PASS chrome 9.14 console and network | console errors only in forced steps (8); request hosts: 1 (app origin only); no request to the recipe address; no image request
2026-11-20T14:26:37.694Z RESULT all 14 chrome steps passed
2026-11-20T14:26:37.694Z CLEANUP start
2026-11-20T14:26:37.757Z DELETE-PLAN households 1, recipes 3
2026-11-20T14:26:38.799Z AFTER vs BEFORE differences: none (all counts, curated checksum, marker versions equal)
```

The step 9.14 line in an earlier phase B run flagged one console error (a 400 in step 9.7): that is the intentionally forced refusal of clearing the source note (the expected `ATTRIBUTION_REQUIRED`); the harness allow-list of forced steps was corrected and the run repeated in full.

## Findings

- F-016-4 (Medium, accessibility, AC15): described above; fixed, reviewed, regression tested, and verified by steps 9.2 and 9.8 in a real browser.
- No cross-household read, no `INTERNAL_SERVER_ERROR`, no `IMPORT_FAILED`, no deadlock (`40P01`), no sentinel in the six recipe, identity, household, and member tables scanned, and no browser request to the recipe's address (abort rules A1, A5, A6, A8 never triggered). The phase B 9.14 log line says "no image request"; the harness checked only that no request left the app origin (it did not record resource types), so read that line as "no browser request outside the app origin".

## Preconditions evidenced at record time, and harness limits

Preconditions: HEAD was `421e3e3679442f477751b9486a5798b1d1556e13`; `git diff --name-only 8bfe1ca766663a47582a299dd3bc043541aa506d HEAD -- packages/database/migrations` is empty and the directory holds 22 files (0001 to 0011); `git status` showed only this change set. CI for that commit: `main` run 44752448953, success. Gate 5 passed (PR #92, approver recorded). These checks were run when this record was written, on the same commit; the harness itself checked the migration file count and the schema comparison, and did not set a read-only session for the read-only preflight steps (it issued only selects).

Harness limits (what the logs do and do not show):
- 4.2: the update by the other household was denied with "permission denied for table recipe_versions" (recorded); the refused insert into the first household was refused but the reason (policy or grant) was not recorded. 4.3: the signed-in update and delete of a version were refused; the log keeps only the start of the statement, so the cause (a missing grant) is inferred from 4.2, not separately recorded.
- 6.8: the unparseable body is the text `{` passed to the real API callers in the harness process; no HTTP request body was parsed in phase A. The deployed route was exercised in phase B and by the Playwright signed-out spec (anonymous 401).
- Section 8: the checks run were the attribution length and marker, the label, and the sentinel scan over `recipe_versions`, `recipe_ingredients`, `recipe_steps`, `user_profiles`, `households`, and `household_members`; the `created_by` and `copied_from_recipe_id` expectations were not asserted.
- The in-process limiter was reset by the harness between steps 6.1, 6.9, 6.11, and 7 (only 6.9 says so in its log line); the allowed console event names include `failed`; phase B ran 9.11 last (after 9.12 and 9.13) because it exhausts the limiter; 9.11 did not test recovery after a minute (step 6.10 did, in the harness process).
- 9.12 measured a computed outline on the controls reached by two Tab presses (not every control), did not exercise a disabled control being announced, and did not measure label and error legibility at 375 px; 9.13 checked `document.cookie` and the current URL only; 9.14 allowed any console error in the forced steps 9.7 to 9.11, not only the expected 400; 9.2, 9.4, and 9.5 did not re-check the "Reading the recipe" status text, the title, minutes, and line content, the "Saving" text, the empty dietary tags, or the reason text for Save in 9.5 (only `aria-disabled`).
- Phase B is a local production build over the hosted backend, not a deployed instance; its "request hosts" check sees browser requests only, not server-side calls, and its limiter is the local server's.

## Not run (never counted as passing)

- A screen-reader session, a contrast check, and a "no state relies on colour alone" review; the keyboard path was run, but visible focus was measured on two controls only, a disabled control being announced was not exercised, and legibility at 375 px was not exercised (only the absence of horizontal scrolling).
- The deployed application's own instance limits: the hosted run proves the code's limiter in the harness process and in one local server process (step 9.11); a multi-instance deployment is not proven (R-016-3).
- The recipe count limit (200) is local evidence only.
- The mobile screen, real devices, and a production environment (none exists).
- `pnpm audit --prod`, and the legal review of the attestation wording (a public-launch gate).

## Approval

Reviewed by an independent QA session (a fresh session that neither ran the harness nor implemented the task), which compared the record with the raw logs and read the harness code: APPROVE WITH CHANGES, no High. Its changes are applied above as wording corrections (no rerun was needed): the "no image request" claim is withdrawn, the missing precondition evidence is added, the weaker assertions and harness limits are listed, and the Not run list is widened. With those, Gate 6 is recorded as passed for the parts the logs show; the deployed-instance and manual accessibility items stay Not run.
