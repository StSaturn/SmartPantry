# Task 012 hosted verification record (Gate 6)

> Update (Closure audit, 2026-10-17): the "Not run" rows for the simulator, emulator and native builds and the R-012-24 "Medium" status below describe the state at this run. The free simulator/emulator verification ran afterwards (`012-device-verification-record.md`), the Technical Lead set R-012-24 to Low, and the correction pass `cbf5aee` followed. Real Google/Apple sign-in, H12 on real identities, the AC4 link case and the physical devices remain Not run. CI of the commit under test `d52e135`: run 38928529194, success.

Date: 2026-10-17 (UTC). Role: Release Manager (a fresh session that did not implement, QA, or approve Task 012).
Authority: the founder's explicit chat approval of Hosted Verification with all recommended options, relayed by
the Portfolio PM session. Scope: product commit `d52e135` only, the hosted DEVELOPMENT project only, ephemeral
rows labelled `qa-012-<date>-<random>`, exact verified cleanup. No product code, no migration, no hosted setting,
no account, term, enrollment or download was touched. Nothing was merged or closed.

**Result: every hosted check that could run passed (16/16 probe steps, 0 skipped, exit 0; signed-in browser run
steps 1 to 7 passed; cleanup counts identical to the baseline after both runs). Real Apple and Google sign-in,
H12 on real identities, and all simulator/emulator/device evidence are Not run (reasons below).**

No secret, token, link, email or key value appears in this record, in any file, or in any log kept from the run.

## Setup and tooling checks

| Item                         | Result                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Build under test             | A detached git worktree of `d52e135` outside the repository (removed afterwards); `pnpm install --frozen-lockfile` clean; `next build` clean with the hosted `NEXT_PUBLIC_*` values; `next start --port 3000 --hostname 127.0.0.1`. The server never received `SUPABASE_SECRET_KEY` (it does not use it).                                                                                                                                                                                                                                                                                                                                                 |
| Script and product identity  | `git diff --stat d52e135 task-012-qa -- apps/web/scripts/bearer-probe.mjs apps/web/lib apps/web/app` is empty: the script and product code on the QA branch are identical to the commit under test.                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Database connection          | `DATABASE_URL` (direct host, port 5432) did not resolve from this machine (DNS `ENOTFOUND`, the direct host is IPv6-only). `DATABASE_POOLER_URL` is the Supabase **Session** pooler on port **5432** (not transaction mode 6543), so that value was exported as `DATABASE_URL` for this shell only. The R7 transaction-mode case stays untested.                                                                                                                                                                                                                                                                                                          |
| QA-1 dry run (cleanup query) | Run first, on a throwaway in-process Postgres (PGlite plus `@electric-sql/pglite-socket` in a scratch directory, never the repository), through postgres.js 3.4.9 with `prepare:false`, with the repository migrations and the Supabase shim. The dry-run script asserted that the query text is byte-identical to the one in `bearer-probe.mjs`. Three users with a household and owner membership each were seeded; the query with a `uuid[]` of two ids deleted exactly those two households and their memberships; the third household and membership remained. **QA-1 closed: the query works, no tooling fix was needed, the script is unchanged.** |
| Anonymous sign-ins setting   | Checked only indirectly through H13 (below); no setting changed.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |

## Hosted baseline (read-only counts, taken before any write)

`auth.users` 1, `auth.identities` 1, `auth.sessions` 1, `public.user_profiles` 1, `public.households` 1,
`public.household_members` 1, `public.preference_profiles` 1, `public.storage_locations` 3, `public.pantry_items` 0,
`public.shopping_lists` 0, `public.shopping_list_items` 0, `public.inventory_events` 0, `public.recipes` 12,
`public.recipe_versions` 12, `public.household_equipment` 0, `public.dietary_restrictions` 0. No row labelled
`qa-012-` existed. (The one existing user, household and session belong to the project owner and were never touched.)

## Bearer probe H1 to H13 (`node apps/web/scripts/bearer-probe.mjs`, run label `qa-012-2026-10-17-8ed4e0`)

Started 06:23:20Z, ended 07:23:29Z, API base `http://localhost:3000`, `PROBE_SKIP_H6B` not set. Step log
(timestamps UTC; the log held no tokens, ids, emails or keys):

| Time                 | Step                                                | Result                                                                                                                                                                               |
| -------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 06:23:20             | H13 anonymous sign-ins disabled                     | PASS (sign-in refused; no user was created, so the baseline is unaffected)                                                                                                           |
| 06:23:21             | H1 baseline                                         | 16 table counts recorded by the probe                                                                                                                                                |
| 06:23:22             | H6b held token                                      | minted; lifetime `exp - iat` = **3600 s**; expiry 07:23:22Z                                                                                                                          |
| 06:23:24             | H2 bootstrap A, B, idempotent                       | PASS                                                                                                                                                                                 |
| 06:23:25 to :31      | H3 seed a, seed b, AC15a counts non-zero            | PASS, PASS, PASS                                                                                                                                                                     |
| 06:23:33 to :35      | H4 a reads only own data, b reads only own data     | PASS, PASS                                                                                                                                                                           |
| 06:23:35             | H5 no token and malformed token denied              | PASS (all 401, `SIGNED_OUT`)                                                                                                                                                         |
| 06:23:37             | H5 deleted user's token rejected at once (ADR 0004) | PASS (`read=401 bootstrap=401`, `SESSION_EXPIRED`, no household created)                                                                                                             |
| 06:23:38             | H7 no cross-household data                          | PASS                                                                                                                                                                                 |
| 06:23:39             | H8 unprovisioned user forbidden                     | PASS (403 `NO_HOUSEHOLD`, no data)                                                                                                                                                   |
| 06:23:39             | H10 no credentials still denied                     | PASS                                                                                                                                                                                 |
| 06:23:39             | H6a/H9 ended session's access token refused at once | PASS (`status=401`, `SESSION_EXPIRED`)                                                                                                                                               |
| 06:23:39             | H9 old refresh token refused                        | PASS                                                                                                                                                                                 |
| 06:23:39             | H9 offline variant                                  | observational only (covered by the Q5 adapter test; not a hosted check)                                                                                                              |
| 06:23:39             | H12 key names (email test identity)                 | `user_metadata`: `[email_verified]`; `identity_data`: `[email, email_verified, phone_verified, sub]`. Nothing beyond the email-provider set; no name, picture or other personal key. |
| 06:23:39 to 07:23:27 | H6b wait 3588 s                                     | no interruption                                                                                                                                                                      |
| 07:23:27             | H6b naturally expired token refused                 | **PASS** (401 `SESSION_EXPIRED` after natural expiry, never accepted)                                                                                                                |
| 07:23:29             | H11 cleanup counts equal H1                         | PASS                                                                                                                                                                                 |
| 07:23:29             | Summary                                             | **16/16 passed, 0 skipped, exit 0**                                                                                                                                                  |

Stop conditions checked: no ended-session or deleted-user token was accepted; no unexpected metadata or identity key;
no cleanup delta. The H12 line is for the email-provider test identity only; it does not substitute for H12 on real
Google and Apple identities (Not run).

## Signed-in browser run (web regression only; run label `qa-012-2026-10-17-fd42e3`)

Built-in browser pane against the loopback server. One ephemeral identity was created and signed in by a small
scratch helper (admin `createUser`, `generateLink` hashed token read only, `verifyOtp`, session cookies set by the
helper on a loopback redirect, household provisioned by the real bootstrap call). No link, token, cookie value or
email was printed, written or shown to the operator; the helper was deleted afterwards. Counts before the run
equalled the baseline.

| Script step                                  | Result                                                                                                                                                                                                                                                   |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pre-check: signed-out visit to `/pantry`     | Redirects to `/sign-in?reason=signed-out`, "Sign in to continue."                                                                                                                                                                                        |
| 1. Signed in, land on the app                | Landed on `/pantry`; console errors: none (the console reader returned no entries)                                                                                                                                                                       |
| Empty state (fresh identity)                 | "Your pantry is empty. Add your first item above.", three empty locations                                                                                                                                                                                |
| 2. Pantry add one labelled item              | Appears as `<label> flour 2 lb · 907.18 g`, "You entered: 2 lb", not linked to an ingredient                                                                                                                                                             |
| 3. Suggestions (Cook tonight)                | Renders "12 recipes found" with the existing equipment-filter and starter-recipe notes. Exclusion and equipment notes are not triggered for a fresh identity (no preferences set), so those two behaviours are covered by the probe's H3 AC15a step only |
| 3. Shopping: add manual item, check, uncheck | Added (To buy 1); checked (state true and "Bought/Checked" text); unchecked (state false)                                                                                                                                                                |
| 4. Reload                                    | Still signed in, same pantry item present, cookie path unchanged                                                                                                                                                                                         |
| 5. Sign out                                  | Redirects to `/sign-in?reason=signed-out-done`, "You are signed out.", session cookie gone                                                                                                                                                               |
| 5. Stale cookie                              | Restoring the cookie of the ended session and visiting `/pantry` redirects to `/sign-in?reason=expired`, "Your session expired. Sign in again to continue."                                                                                              |
| 6. Offline                                   | Simulated in the page by making `fetch` reject (the pane has no network-off switch), so this is page-level evidence, not a network-level one: the add action shows "Could not reach the server. Check your connection and try again." and adds nothing   |
| 6. Signed-out and expired                    | As in step 5                                                                                                                                                                                                                                             |
| 7. Record                                    | This table; no screenshots with personal data were kept                                                                                                                                                                                                  |

Console errors during the run: none.

## Cleanup and recount

Cleanup by run label, households first (exact `households.created_by` match through `user_profiles`), then the auth
user through the admin API: 1 labelled user, 1 household deleted, user delete ok. Counts during the browser run
(after sign-out): `auth.users` 2, `auth.identities` 2, `auth.sessions` 1, `user_profiles` 2, `households` 2,
`household_members` 2, `preference_profiles` 2, `storage_locations` 6, `pantry_items` 1, `shopping_lists` 1,
`shopping_list_items` 1, `inventory_events` 1, others unchanged.

| Point                                                   | Result                                                                                                   |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| After the probe (H11, and again before the browser run) | All 16 tables equal the baseline, including the H13 anonymous attempt (no user was created)              |
| After the browser run's cleanup                         | All 16 tables **identical to the baseline** (diff of the count lines is empty); no `qa-012-` row remains |

No unexplained delta. The loopback server, the helper and the scratch worktree were stopped and removed; the logs
were checked for JWT-like strings (none) and are removed with the scratch directory.

## Not run, with reason and the exact permission needed

| Item                                                                                                                                                                                              | Reason                                                                                                                                                                                                                            | Permission or action needed                                                                                                                                                                                                                            |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Real Google and Apple sign-in, AC4 web-email link case on a real inbox, H12 on real identities                                                                                                    | The hosted auth endpoint answers `provider=google` and `provider=apple` with "Unsupported provider: provider is not enabled". No provider console, credential, Apple enrollment or term exists, and creating them is founder-only | Founder: set up Google (T012-D6/D7) and Apple (enrollment) consoles and enable the providers; then sign in once per provider and run `PROBE_H12_USER_ID=<id> PROBE_H12_PROVIDER=google\|apple node apps/web/scripts/bearer-probe.mjs` (key names only) |
| iOS Simulator, Android emulator, native builds, `aapt2` and `plutil` dumps, internal installs, AC18 to AC21, AC23 built artifacts, AC26, AC27, AC30 installs, R-012-22 and R-012-24 device checks | `xcrun simctl list runtimes` shows no runtime; there is no Android SDK, `adb` or emulator. Installing them needs multi-GB downloads that were never authorized                                                                    | Founder: authorize (a) the iOS Simulator runtime and Xcode components download and (b) the Android SDK, emulator and system image download, then a device session                                                                                      |
| AC28 VoiceOver and TalkBack                                                                                                                                                                       | R8, accepted by the founder on 2026-10-16                                                                                                                                                                                         | None; stays "Not run, risk accepted", never a pass                                                                                                                                                                                                     |
| H9 offline variant, transaction-mode pooling (R7)                                                                                                                                                 | Observational only / outside the approved connection                                                                                                                                                                              | Optional, later                                                                                                                                                                                                                                        |

## Risks after this run

R-012-22 (refresh retry cooldown, Medium, open, Technical Lead to rule), R-012-24 (PKCE S256 with the crypto shim
unverified on a device, Medium, open) and R8 (accepted, never a pass) are **unchanged and open**: hosted probes
exercise the server bearer path only and close none of them.
