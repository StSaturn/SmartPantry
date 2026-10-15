# Task 011 hosted verification record (Gate 6), PARTIAL (real-key evidence added)

Evidence for Gate 6 of Task 011, produced by the Release Manager seat on 2026-10-15. No credential, token, connection string, user id, or household id appears here. The harness lived in the session scratchpad outside the repository and is not committed. Hosted target: the DEVELOPMENT Supabase project only. Product commit under test: the migration files at `ba989eb` (unchanged since the first Implementation commit); later commits are documentation only. The Portfolio PM approved migration 0010 (Class A, hosted development only, T011-D4) on 2026-10-15; the approval is recorded in `delivery/status.md` ("Recorded approvals", commit `2611e6d`) BEFORE the apply.

**Status: the migration is applied and verified; the evidence that needs a throwaway signed-in identity is PENDING (see section 6).** PR #15 remains an unmerged draft.

## 1. Preflight (read-only, 17:23 UTC)

- Approved blobs re-checked: `0010_catalog.sql` git blob `44e5b8e9…` (SHA-256 `ad96cb08…`) and `0010_catalog.down.sql` `24ab9877…` (`c2f318cd…`): match the approval.
- Connection: the configured `DATABASE_URL` is the shared pooler on the transaction-mode port (6543). It was NOT used. The same pooler host on the session-mode port (5432) was used, proven by one backend process across statements (Session mode). This is a deviation from Task 010's direct connection, recorded here; the Session pooler is permitted by the design (section 10). R7 stands: transaction-mode pooling remained untested and unused by this verification. Local development configuration pointing at port 6543 is the L6 observation of the design review, confirmed.
- Server 17.11; 0 idle-in-transaction sessions. 0 catalog tables, functions, or policies present. Prerequisites present (`households`, `pantry_items`, `recipe_versions`, `equipment_types`; 7 `private` functions; the 4 package-size columns; 12 curated recipes). Roles `anon`, `authenticated`, `service_role` present; the connected role owns the `private` schema.
- Baseline (snapshot `d6d97e82637b`): 21 public tables with count and `md5` of every row; every catalog view (columns, column and table ACLs, row security, policies, constraints, indexes, triggers, functions); 1 auth user (the founder's).

## 2. Apply (once, 17:24:32 UTC)

A guard refused to run unless the file matched the approved blob and the catalog objects were absent. It ran the approved file once (its own `begin; ... commit;`) in 114 ms. Success. No retry, no repair, and the rollback was NOT run on hosted.

## 3. Post-apply schema and privileges (snapshot `d49c9b75db04`)

- Removed or altered in ANY catalog view: NONE. Added: 3 tables, 18 columns, 3 row-security flags, 1 policy (`catalog_products_select_signed_in`), 19 constraints (primary keys, checks, one foreign key to `households`), 3 indexes, 0 non-internal triggers, 3 functions; every addition belongs to a new table or a `private.catalog_*` function.
- All 21 pre-existing public tables: IDENTICAL count and row hash to the baseline. Auth users unchanged (1). New tables hold 0 rows.
- Table privileges (`has_table_privilege`): `authenticated` has SELECT only on `catalog_products` and nothing on either counter table; `anon` and `service_role` have nothing on any of the three; row security is on for all three.
- Own-connection facts (the design's STOP condition): for all three functions the connected role is the owner and can execute them; the ACL holds exactly one entry (the owner); `SECURITY DEFINER`; `search_path=""`; `anon`, `authenticated`, `service_role`, and PUBLIC cannot execute.

## 4. Behavior on the hosted database (30 checks, 30 passed)

Run in one transaction on the Session pooler that was always rolled back (throwaway identities were created only inside it, through the real `private.provision_account()` path; nothing was committed). Every refusal ran next to an accepted control in the same session.

- Reserve: household cap 3 gives ok, ok, ok, household_cap; global cap 4 shared by two households gives ok then global_cap with the refused household's slot given back; the next UTC hour opens a fresh bucket; a 429 trip refuses the rest of that hour and the next hour until one hour after the trip, then ok.
- Store: the UTC-hour truncation is exact under session time zones UTC, `Etc/GMT+5`, `Asia/Kolkata`, and `Pacific/Chatham` (H1); an upsert replaces found with not_found; a bad GTIN, a found row without a name, an expiry beyond 31 days, and an unknown household are refused with the designed codes.
- Bounds: the not_found purge removed exactly 50 of 120 expired rows in one call; the counter purge removed exactly 100 of 250 old rows in one call.
- Roles: as `authenticated` the catalog is readable (control) while INSERT, UPDATE, and DELETE are refused (42501); both counter tables are unreadable and unwritable (42501); none of the three functions can be executed (42501). As `anon`: catalog and counters refused, function refused (42501). As `service_role`: `catalog_store` refused (42501).
- End state after the rollback: a fresh snapshot is IDENTICAL to the post-apply snapshot in every catalog view, every table count and hash, and the auth user count. No cleanup was needed and no counts differ.

Harness defects found and fixed (recorded, not hidden): the first run failed only the four time-zone checks because the harness parsed zone-dependent timestamp text in JavaScript; the second run failed the same four because the harness reserved an hour before the breaker it had just tripped. Both runs were rolled back with an identical end state. Final: 30 passed, 0 failed.

## 5. Regression and security evidence

- Regression: no existing table, policy, grant, constraint, or row changed (section 3), so no prior hosted check needed a re-run; the local and CI suites pass (domain 427, database 159, API 506, web 246, 22 Playwright tests; CI runs 38745917250 and 38746599758 on PR #15).
- Secret exposure: none. No data.gov key exists or was requested; the harness read the connection string from the environment and never printed it; error output was redacted; this record holds no connection detail. The key-leak scan of the build output and served pages passes in CI (section 14 of the task file).

## 5b. Real-key FoodData Central evidence (2026-10-15, after the founder supplied the data.gov key)

The key was read from the gitignored `apps/web/.env.local` by a scratchpad script that scrubbed it from all output; it is not in this record, the repository, or any output. Redacted evidence only:

- The wire: the real key in the `X-Api-Key` header returned HTTP 200 with the response `x-ratelimit-limit` header at 3600 per hour (the API guide says 1,000; the observed header is higher, so the budget of 500 per hour remains conservative and unchanged); the same request without a key returned 403.
- The adapter against the real provider, 12 well-known GTINs, 1 refused locally by the check digit: 4 found, 7 not found, 0 failures. Found products carried the expected fields; package sizes seen were only the form `<number> ONZ` (for example "18 ONZ" and "5.2 ONZ", converted exactly to 510.29141625 g and 147.41752025 g); the other found products had no package size. No other package-weight format appeared in this small sample, so the AC13 closed grammar was not contradicted (and is not proven complete). The sample is not a coverage measurement.
- The real service code over a LOCAL database with the real adapter: a lookup found Cheerios; the same barcode typed with a space and a hyphen was a cache hit (`cached: true`); a miss was stored as not_found and its repeat was a cache hit; exactly 2 provider calls for 4 lookups; the DTO carried the provider label, citation, UTC-hour observed time, source modified date, and the three limitations, with no quantity field.
- DEFECT FOUND AND FIXED by this run: the all-zero barcode (valid by check digit) matched a provider record with a blank `gtinUpc` because a blank value padded to 14 zeros. The adapter now ignores a provider GTIN that is blank, non-numeric, not 8 to 14 digits, or all zeros; a test covers it. This run was repeated: the all-zero barcode is now not found. The fix is code (a Technical Lead and QA recheck is recommended before merge).
- Not done with the real key: lookups through the HOSTED database (they need the committed throwaway household, pending the `SUPABASE_SECRET_KEY`); lookups on the direct connection (no direct connection string is available here).
- Cleanup and secret scan: the `FDC_API_KEY` line was removed from `.env.local` and verified (0 lines left; the shell environment never held it). A scan for the key found it in 0 working-tree files (excluding `node_modules` and `.env.local`), 0 of the 125 commits across all refs, and 0 scratchpad outputs. The key must be revoked or rotated by the founder if it was ever pasted anywhere else.

## 6. PENDING (not done, with the reason)

All of these need a committed throwaway signed-in identity, which this environment cannot create: the existing admin credential used for Tasks 008 to 010 (`SUPABASE_SECRET_KEY`) is not present in this environment, and creating an auth user by direct SQL is not the supported test tooling (and would be creating an account).

1. The true-parallel counter probe (K connections against one cap; QA M1): needs a committed temporary household. The in-transaction checks above prove the conditional-update logic only (L-011-3 stands).
2. The real API code on the hosted database with an injected adapter (success, miss, failure, cache, budgets, authorization tokens, cross-household invisibility).
3. The signed-in Chrome pass (keyboard, focus ring, contrast, light and dark, mobile width).
4. Real lookups through the hosted database (the key was used locally, section 5b; the hosted path needs items 1 to 3's identity) and on the direct connection.
5. Hosted cleanup with per-key before and after counts (M9): nothing was committed by the evidence above, so the cleanup state is already identical to the baseline; the per-key method applies to items 1 to 4.

Exact remaining credential steps: (a) provide the existing hosted-development admin test credential (`SUPABASE_SECRET_KEY`) in the environment so items 1 to 3 can run on the supported tooling; (b) re-supply `FDC_API_KEY` only if item 4 is to be run on the hosted path.

## 7. Risks preserved

R1 to R7, `H-R1-3`, and L-010-1 are unchanged (R6: no VoiceOver, founder-accepted, none requested; R7: transaction-mode pooling untested and unused). L-011-1 to L-011-4 stand. Not verified here: browsers other than desktop Chrome; the `auth` and `storage` schema definitions beyond the user count.

Snapshot SHA-256 prefixes (preserved with the harness outside the repository): `pre10` `d6d97e82637b`, `post10` `d49c9b75db04`, `final10` `d49c9b75db04`.
