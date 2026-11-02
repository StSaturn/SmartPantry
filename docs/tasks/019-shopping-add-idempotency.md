# Task 019: Shopping-list add idempotency

- Status: Done 2026-11-02 (Gate 7 Closure: `019-closure-package.md`); Gate 6 Hosted Verification PASSED 2026-11-02 (migration 0011 applied on hosted development; sections 2 to 10 passed); Gates 1 to 5 PASSED (Gate 1 Intake passed, merged PR #57 `d962c38`; Gate 2 Specification PASSED, merged PR #58; Gate 3 Design PASSED once merged, 2026-10-26)
- Owner: Delivery Lead (Intake)
- Related decision/docs: `delivery/phase-2-plan.md` (Task 019), `tasks/007-shortfall-and-shopping-list.md` (follow-up 2), `tasks/008-confirmed-cooking-deductions.md` (T008-A3, AC13, section 5: the reusable pattern), `delivery/quality-strategy.md` ("Required boundary tests" item 5, "Known gaps"), `architecture/security-privacy.md`

This is the one authoritative Task 019 file. It holds the Intake record (Gate 1) and each later gate adds its own section below it. Where a later section differs from an earlier one, the later one binds.

## Intake record (Gate 1, 2026-10-25)

- Outcome (one sentence): repeating a confirmed `shopping.addFromRecipe` request (a double click, a retry after a lost response, a replayed request) never adds or merges the same amounts into the household's shopping list twice.
- Roadmap item: Phase 2 plan Task 019, the Task 007 follow-up (no idempotency key on "add to shopping list"); quality strategy boundary test 5 ("a repeated request is idempotent").
- Authority: the founder's standing authority of 2026-10-25 to run Task 019 from Gate 1 forward, plus the standing direction of 2026-10-18 (routine gates without approval requests). It does not authorize release, PR #31 changes, accounts, credentials, providers, or terms.
- Predecessor check: Task 014 is durably Done. `origin/main` is `da60afae1617d73c392b373ebc51cb8bc8139910`, the recorded tip, with `main` CI run 40250022455 success. Tasks 007 and 008 are Done; Task 008's pattern is the reference.
- Repository note: `PROJECT_INSTRUCTIONS.md` and `PROJECT_PM.md` were named in the start request but do not exist in the repository at this head. Repository task, status, and ADR records are authoritative, as the request says; `status.md` and `phase-2-plan.md` are the synchronized surfaces.

### Scope

In: the `shopping.addFromRecipe` procedure, its input contract, the web client that calls it (`apps/web/components/shortfall-review.tsx`), the storage the idempotency needs, tests at every layer the change touches, and the records.

Design decides required versus optional key; the default is required, since web is the only caller and an optional key leaves an unprotected path.

Out: every other shopping procedure (`addManual`, `updateItem`, `setChecked`, `removeItem`, `clearChecked`), the deduction endpoint (Task 008, unchanged), mobile (it calls only `shopping.get`), key expiry or cleanup jobs, offline queued writes, moving bought items into the pantry (Task 017), and Tasks 015, 016, and 018.

### Classification

| Question | Answer | Basis |
| --- | --- | --- |
| Schema-spanning | LIKELY, decided at Design/Architecture | A repeat after the list has changed (an item removed, merged, or checked off) can only be recognised by a durable per-household record of the key. List rows cannot carry it without corrupting merge semantics. Design confirms or finds a no-migration alternative; if a migration is needed it takes the schema-spanning slot and migration number 0011; if Design finds a no-migration route the task runs in the non-schema slot instead |
| API contract owner | Task 019, claimed at Design | The input change is certain (a key field); only the storage is undecided. Web is the only caller; mobile does not call it |
| Migration class | Class A expected | One new table, additive, no existing table, policy, grant, or constraint touched; tested rollback. Development apply is delegated only if the Specification says so |
| External provider | NO | No retailer, store, price, or SDK |
| Founder triggers (`team-charter.md`) | None at Intake | No new personal data (the record holds a key, a hash, and two counts, no list contents), no cost, no provider, no household-boundary change |
| Safety | Charter safety trigger not present | Shopping-list rows are not pantry inventory. Explicit confirmation is unchanged: nothing is added without the user's confirm; a repeat only ever adds nothing |
| Hosted Verification | Required if the migration exists (rule 6) | Class A hosted apply and the hosted run are the Release Manager's; any step needing credentials this session does not hold is reported, never invented |
| Work-in-progress slot | Schema-spanning slot (limit 1), claimed at Design if the migration is confirmed | Free. No other task is active. Tasks 015, 016, 018 are not started |

### Dependencies

| Dependency | State | Effect |
| --- | --- | --- |
| Task 007 `shopping.*` procedures and tests | Done | Behavior to preserve: household authorization, anonymous and expired-session denial, exact decimal quantity merge (`mergeQuantities`), list limit, explicit positions |
| Task 008 idempotency pattern (`unique (household_id, idempotency_key)`, canonical request fingerprint, replay returns the original result, same key with a different payload is `CONFLICT`, rolled-back first attempt frees the key) | Done | Reused. Differences to decide at Design: the shopping list already serializes writers with a row lock, which can order the replay check |
| Task 012 and 013 mobile | Done | No mobile call path to `addFromRecipe`; the mobile allowed-API surface must stay unchanged |
| Next.js advisory (project risk F9) | Open | Not part of this task. It is triaged as its own item before any hosted exposure; recorded in the status Blockers |

### Success measures

1. A repeated identical confirmed request changes nothing and returns the original `{ added, merged }`.
2. The same key with a different payload is rejected and changes nothing.
3. Two truly concurrent requests with the same key apply exactly once.
4. A failed first attempt leaves nothing and the key usable.
5. Web double submit and retry-after-error send one key per confirmation and the user is not told an item was added twice. A replay returns the original `{ added, merged }`, optionally with `replayed: true` as in Task 008.
6. Authorization, anonymous and expired-session denial, privacy in logs, and exact decimals are as before.

### Intake verdict (Delivery Lead)

Bounded: one procedure, one client, at most one additive migration. Serves the approved roadmap. Classified. Fits the work-in-progress limit. Gate 1 Technical Lead review (independent session, 2026-10-25): APPROVE WITH CHANGES, seven findings (five low, one medium, one info), none blocking. All applied in one correction pass in this file; Gate 1 PASSED.

## Specification (Gate 2, 2026-10-25)

Binding where it differs from the Intake record. Docs only: no code, schema, or migration file is created at this gate.

### Behavior

`shopping.addFromRecipe` takes a client-generated `idempotencyKey` (UUID) with the existing `{ recipeId, servings, positions }`. A key is scoped to the household. The first request with a key applies the confirmed lines and durably records the key, a fingerprint of the request, and the result counts. A later request with the same key and the same request returns the recorded `{ added, merged }` with `replayed: true` and writes nothing. The same key with a different request is rejected and writes nothing. Order inside the one transaction: (1) validate input; (2) read the key record for (household, key): a different fingerprint is `CONFLICT` `KEY_REUSED`, a match returns the recorded counts with `replayed: true`; (3) only if there is no record, run `previewFor` and the `NOT_OFFERED` and list-limit checks; (4) lock the list row; (5) claim the key with insert on conflict do nothing, and if the claim finds a conflict, re-read and replay (Task 008 pattern, `cooking.ts` confirm); (6) apply the lines and write the counts. The replay path never calls `previewFor` and never touches `shopping_lists` or `shopping_list_items`, including `shopping_lists.updated_at`. Lock order is the list row first, then the key claim: concurrent same-key requests serialize on the list lock and the loser re-reads the record after the winner commits and replays. Lock-timeout and busy errors map to the existing retryable error, never `INTERNAL_SERVER_ERROR` (as `cooking.ts` does with `setLockTimeout` and `busy`). The shopping list is never read to decide whether a repeat happened: a repeat is recognised by the record alone, so it holds after items are merged, edited, checked, removed, or cleared.

### Acceptance criteria

- AC1 (replay). Given a confirmed add with key K, when the identical request with K is sent again, then the list rows and quantities are byte-for-byte unchanged, the response carries the original `added` and `merged` with `replayed: true`, and the first response carries `replayed: false`.
- AC2 (replay after the list changed). Given a confirmed add with key K, when the user then removes, checks, edits, or clears the added items and K is sent again with the same request, then nothing is re-added and the original counts are returned.
- AC3 (key reuse). Given key K used for one request, when K is sent with a different recipe, servings value, or set of positions, then the call fails with `CONFLICT` and the message `KEY_REUSED`, and nothing is written. The order of positions and duplicate positions do not make a request different.
- AC4 (new key). Given an identical request with a new key, then it is a new confirmation and merges again as it does today (intended; the web client creates a new key only for a new confirmation, AC12).
- AC5 (concurrency). Given two requests with the same key and request sent at the same time (true parallel connections), then exactly one applies, the other returns the original result with `replayed: true`, neither returns an internal error, and exactly one record exists. Two requests with different keys on one household sent in parallel both apply, with no deadlock.
- AC6 (failure frees the key). Given a first request that fails (`NOT_OFFERED`, `LIST_LIMIT_REACHED`, recipe not found or not readable, any validation failure), then zero key records and zero list changes remain, and the same key sent again with a valid request succeeds and applies once.
- AC7 (household scope). Given the same key used in two households, then each applies independently and neither sees the other's record; a household member cannot replay, read, or collide with another household's key.
- AC8 (key required). Given a request with no key, or a non-UUID key, then it fails validation with `BAD_REQUEST` and writes nothing. Unknown extra fields are ignored, as on every other procedure (amended at Gate 5, finding F7: the original wording "any extra field" contradicted the repository's schema convention and no other procedure rejects extras). All existing validation of recipe, servings, and positions is unchanged.
- AC9 (authorization). Given an anonymous caller, an expired session, an unprovisioned user, or a member of another household requesting a recipe private to a different household, then the call is denied exactly as for every other shopping procedure, with no data returned and no key record written. The boundary suite lists `shopping.addFromRecipe` with a key.
- AC10 (confirmation preserved). `shopping.preview` stays read-only and needs no key. `addFromRecipe` still adds only the lines the caller names by position that the server's own recomputation offers. A replay never recomputes or mutates anything and succeeds even when the pantry no longer offers the lines.
- AC11 (exact quantities). Given the Task 007 merge cases (including decimal amounts such as 0.1 plus 0.2 and unit conversions), then the stored quantities after one add are identical to before this task, and a replay leaves them unchanged. No floating-point arithmetic is introduced.
- AC12 (web: key lifecycle). Given the shortfall review page, then: one key is created per confirmation attempt; activating the add control twice quickly sends one request (the control is disabled while saving) and any duplicate that is sent uses the same key; after an error or a lost response, retrying the same selection and servings reuses the same key; changing the servings or the selection creates a new key; after a success the control stays disabled, and a fresh review load creates a new key. The selection and servings are kept on any failure. A key used after a definitive rejection (for example `NOT_OFFERED`) may be reused, because failures free the key. Test: the component test stubs the mutation with a never-resolving promise, fires two activations and asserts one call; then rejects and retries and asserts the same key; then toggles a position and asserts a different key.
- AC13 (web: states and accessibility). Given a replayed response, then the status message is the same polite `role="status"` text as for the original (no claim that items were added twice, no new alarming message); a `KEY_REUSED` or other error shows the existing accessible error message with no raw code; the control is reachable and operable by keyboard; the component test runs axe with no violations in the states it covers (idle, saving, success, replayed, error). Offline and unknown errors keep the existing retry behavior. Component tests cover offline (rejected fetch, Try again, selection kept, same key reused) and expired session (sign-in path, selection kept).
- AC14 (privacy). The key record holds only the key, a SHA-256 fingerprint, two counts, the creator, and times. No list contents, names, amounts, recipe titles, or key values appear in logs, errors, or analytics; a test or log review covers the new path.
- AC15 (database; a migration is required because list rows cannot carry the key, Intake). The new table has a unique `(household_id, idempotency_key)`, a household-scoped foreign key, row-level security, and explicit grants: `select` and `insert` for `authenticated` only, no update, no delete; `anon` and `public` have none. A member sees only their household's rows. An insert for another household, with another member as creator, or with a malformed fingerprint or negative counts is refused. Deleting a household removes its records. Forward migration on a database at 0010 is additive (every existing object unchanged), one transaction, with a tested down migration that returns the prior schema.
- AC16 (regression and contracts). All Task 007 and Task 008 tests pass unchanged except for adding the now-required key at their `addFromRecipe` call sites (`shopping.test.ts`, the `boundary.test.ts` entries, `shopping-ui.test.tsx`). The mobile allowed-API surface and tests are unchanged. Deduction behavior is untouched. `pnpm check`, `pnpm test`, `pnpm build`, and the Playwright command pass.
- AC17 (hosted, Gate 6). Against hosted development on isolated temporary households: the migration state matches the post-apply expectation; a double add with one key changes the list once; the same key with a different payload is rejected; cross-household and anonymous denial hold on the new table; a true parallel same-key race applies once; cleanup counts are exact. Anything the Release Manager cannot run is recorded Not run, never passed.

### Empty, loading, error, offline, and permission states

Unchanged in meaning: nothing selected keeps the control disabled; loading shows the existing "Checking your pantry" status; offline and unknown errors offer "Try again" with the selection kept; permission and expired-session errors use the existing messages and sign-in path; `KEY_REUSED` is shown through the same accessible error component as a generic could-not-save message (a correctly built client never triggers it).

### Out of scope (restated)

Other shopping procedures, mobile writes or queues, key expiry, the deduction endpoint, Task 017, and any new product behavior.

### Data and API impact

`shopping.addFromRecipe` input adds required `idempotencyKey: uuid`; output adds `replayed: boolean` (additive). One new table `shopping_add_requests` in migration 0011 (Design finalizes only the table name and columns). No change to existing tables, policies, or grants. Web calls the procedure with a key. Mobile does not call it.

### Privacy and safety

Decided as ordinary: no new personal data and no data leaves the household. Confirmation behavior is unchanged and a repeat can only add less, never more. Residual risk: key records are never expired in Phase 2 (small, unbounded growth, as for Task 008).

### Decisions (T019-D*)

| ID | Decision | Default and approval |
| --- | --- | --- |
| T019-D1 | The key is required, not optional | Required. An optional key leaves any caller that omits it unprotected, which would not meet "never". Only the web client calls the procedure; mobile does not. Ordinary contract change for the Technical Lead; recorded here |
| T019-D2 | Replay response shape | Same `{ added, merged }` plus `replayed: boolean`; no error on replay |
| T019-D3 | Request fingerprint | SHA-256 over canonical `recipeId`, `servings` as sent (it is required in the input, so there is no omitted-versus-base ambiguity), and the sorted unique `positions`; the server recomputes lines itself, so nothing else is needed |
| T019-D4 | Key retention | Not expired in Phase 2; records go with the household. Accepted residual risk |
| T019-D5 | Replay after the list changed | Returns the recorded counts and writes nothing (AC2) |
| T019-D6 | Migration approval | Development migration approval delegated to the Portfolio PM for additive, non-destructive migrations. Class A expected; anything else is Class B and a founder stop |
| T019-D7 | Web key persistence | The key lives in a `useRef`, not in storage, and is regenerated whenever the preview, servings, or selected set changes. A full page reload after a lost response starts a new confirmation and may add again. Accepted residual risk, not persisted (persisting would add storage and cross-tab rules for a rare case) |

No founder-only decision is open: no scope, privacy, cost, provider, or household-boundary change.

### Test plan

Unit/domain: none needed unless the fingerprint canonicalizer is placed in `packages/domain` at Design (rules stay out of clients). Database: AC15 in `packages/database/test`. API integration (local Postgres): AC1 to AC11 including a true-parallel race, fresh-database rollback of the first attempt, cross-household, anonymous, expired session, and boundary-suite entry. Component: AC12 and AC13 in `apps/web/test/shopping-ui.test.tsx` with axe. End to end: the existing signed-out and shopping Playwright paths still pass; a signed-in browser run is hosted-only (Gate 6). Regression: Task 007 and 008 suites.

### Migration delegation line

Development migration approval delegated to the Portfolio PM for additive, non-destructive migrations (Class A only).

## Design/Architecture (Gate 3, 2026-10-25)

Binding where it differs from earlier sections. Docs only: no code or migration file is created at this gate.

### Decisions at this gate

- A migration IS needed (confirmed). The only alternative, recording keys inside `shopping_list_items.sources`, loses the record when an item is removed, cleared, or fully merged away, so AC2 cannot hold. Rejected.
- Classification: schema-spanning, Class A (one new table; no existing object changed). Migration number **0011 reserved**; single API contract owner **Task 019**; the schema-spanning slot (limit 1) is claimed. Locks are recorded in `status.md` in the same change.
- No ADR: this reuses the Task 008 pattern and decides nothing durable beyond it. No founder trigger.
- Refinement of the Specification's step order (observable behavior identical): the list row lock serializes every addFromRecipe in a household, so the key is not "claimed" before the work. Under the lock the key is re-read, the lines are applied, and the record is inserted once at the end with the final counts. The unique index is a backstop that cannot fire for a correct caller. This avoids any update grant on the new table.

### Data model: migration 0011 `0011_shopping_add_requests`

One transaction, strictly additive.

```text
public.shopping_add_requests
  id                  uuid primary key default gen_random_uuid()
  household_id        uuid not null references public.households (id) on delete cascade
  idempotency_key     uuid not null
  request_fingerprint text not null check (request_fingerprint ~ '^[0-9a-f]{64}$')
  added               integer not null check (added between 0 and 60)
  merged              integer not null check (merged between 0 and 60)
  created_by          uuid not null references public.user_profiles (id)
  created_at          timestamptz not null default now()
  unique (household_id, idempotency_key)
  check (added + merged <= 60)
```

Row-level security enabled. `revoke all` from `public`, `anon`, `authenticated`, then `grant select, insert` to `authenticated` only (no update, no delete: a record is history, and it goes with its household). Policies: select for `private.is_household_member(household_id)`; insert with check `is_household_member(household_id) and created_by = private.current_profile_id()`. Drizzle mirror `shoppingAddRequests` in `packages/database/src/schema.ts` (header comment updated to 0011). Rollback `0011_shopping_add_requests.down.sql`: `drop table public.shopping_add_requests` in one transaction; documented data loss: replay protection for past keys is lost, shopping lists are untouched.

### API (contract owner: Task 019)

`addFromRecipeInput` gains `idempotencyKey: idSchema` (the same UUID schema `cooking.confirm` uses); `servings` stays required. Output becomes `{ added, merged, replayed }`. In `packages/domain` one pure function `canonicalShoppingAddInput(recipeId, servings, positions)`: `recipeId|servings|sorted unique positions joined by commas`; the API hashes it with SHA-256 (`busy` is already exported from `cooking.ts`; this change also exports `sha256` and `setLockTimeout` from it, with no behavior change there). Flow inside the existing householdProcedure transaction, wrapped in `busy`, with `set local lock_timeout = '5s'`:

1. Input validated by zod (key, recipe, servings, positions).
2. Read the record for (household, key). Different fingerprint: `CONFLICT` `KEY_REUSED`. Same: return `{ added, merged, replayed: true }`, writing nothing and never calling `previewFor`.
3. No record: `previewFor`, `NOT_OFFERED`, as today.
4. `lockedList` (row lock). Lock order is the list row only; no other lock is taken, so there is no deadlock with different keys.
5. Re-read the record under the lock (a same-key request that waited here replays the winner's result).
6. Apply lines as today (list limit check, merges, inserts); insert the record with `added` and `merged`; update `shopping_lists.updated_at` as today. A failure anywhere rolls the whole transaction back, so the key is free.

A unique-index hit at step 6 (SQLSTATE 23505) is unreachable for a correct caller under the list lock; it surfaces as an internal error and has no test.

Authorization: unchanged `householdProcedure`; the new table is reachable only through the caller's household (RLS). Anonymous, expired, and unprovisioned callers are rejected before the procedure body, as for all procedures. Errors use existing codes; `KEY_REUSED` and `BUSY` are the only new message codes (`BUSY` already exists in `cooking.ts`); the web error mapping is in the Web client section.

### Web client

`shortfall-review.tsx` holds `attempt = useRef<{ signature, key } | null>`. On confirm: signature = recipe, servings, sorted positions; if it differs from the stored signature, a new `crypto.randomUUID()` key is stored. The preview `load()` resets the ref. The key is sent with the mutation; retry after error reuses it; success keeps the control disabled (existing `added` state); replayed responses render the same polite status text. No storage (T019-D7). A `const inFlight = useRef(false)` guard in `confirm()` ignores a second activation while a request is pending, in addition to the disabled control. After a success, a changed selection yields a new key (a new confirmation). Error mapping in `apps/web/lib/trpc-client.ts`: `KEY_REUSED` maps to `{ kind: "validation", message: "Could not save this. Reload the review and try again." }`; `toScreenError` gains an optional second argument `area`, and the shopping review passes `"shopping"`, which maps `BUSY` to a new `busy-list` kind rendered by `ErrorMessage` as "Another change is in progress. Wait a moment and try again." The existing cooking `busy` copy ("nothing was deducted") is unchanged. `BUSY` and `KEY_REUSED` keep the selection and the key, as in Task 008. Component tests cover both codes.

### Mobile

No change. `AllowedApi` exposes `shopping.get` only; the existing allowed-API tests are the regression evidence.

### Failure modes and handling

| Failure | Handling |
| --- | --- |
| Lost response, user retries | Same key, same request: replay, no double add |
| Double click | Control disabled while saving; a duplicate request with the same key replays |
| Same key, other payload | `CONFLICT KEY_REUSED`, nothing written; unreachable from the web client |
| Lock timeout | `CONFLICT BUSY`, retryable, key not consumed |
| First attempt fails | Transaction rolls back; key free |
| Page reload after a lost response | New key; may add again (T019-D7, accepted) |
| Key growth | Unbounded but tiny (a row per confirmed add), removed with the household; accepted residual risk |

### Test seams and evidence (for QA testability)

| AC | Layer and seam |
| --- | --- |
| AC6 | Plus a test that forces the final record insert to fail after the item writes and asserts zero item changes and zero records (a rollback after writes, not only early rejections) |
| AC1, AC2, AC3, AC4, AC6, AC10, AC11 | `packages/api/test/shopping.test.ts` (PGlite): counts via `itemCounts`, list text via `describeShoppingQuantity`, replay after remove/check/edit/clear, replay after the pantry stops offering the lines, writes-nothing assertions by table counts and `shopping_lists.updated_at` |
| AC5 | Locally: sequential same-key replay, different-key independence, a deterministic seam test that makes the key record appear between step 2 and the lock (so the step 5 re-read replays), and the `BUSY` mapping through an injected 55P03 as in `lock-timeout.test.ts`. PGlite has one connection, so the true-parallel race is Hosted-only evidence (AC17), recorded Not run if unavailable |
| AC7, AC9 | `boundary.test.ts` entry with a key, plus two-household and anonymous/expired/unprovisioned cases |
| AC8, AC14 | Validation cases; a log-capture assertion that neither contents nor keys are logged |
| AC15 | `packages/database/test/shopping-add-requests.test.ts`: forward on a 0010 database, additive-only snapshot (as `catalog.test.ts`), RLS, grants, anon denial, a 64-character non-hex fingerprint refused, cascade, down migration; `rls.test.ts` anon list gains the table |
| Domain | Unit tests for `canonicalShoppingAddInput` (order and duplicate independence) in `packages/domain` |
| AC12, AC13 | `apps/web/test/shopping-ui.test.tsx` with a never-resolving mutation stub, reject/retry, toggle, offline, expired session, replay status, axe |
| AC16 | Full suites; the mobile tests unchanged |
| AC17 | Hosted script written by QA at Gate 5 |

Migration delegation unchanged (T019-D6). The implementation is expected well under 500 changed lines excluding tests; at 500 the slice stops for review.

### Ready check

No open founder trigger. Design satisfies AC1 to AC17.

## Implementation (Gate 4, 2026-10-26)

Branch `claude/task-019-impl`. Implementation commit and the review-correction commit are in the Delivery record gate log.

### What changed

| Area | Files |
| --- | --- |
| Migration 0011 (forward and down) | `packages/database/migrations/0011_shopping_add_requests.sql`, `.down.sql` |
| Drizzle mirror | `packages/database/src/schema.ts` (`shoppingAddRequests`) |
| Domain | `packages/domain/src/shopping.ts`, `index.ts` (`canonicalShoppingAddInput`) |
| API | `packages/api/src/shopping.ts` (replay, lock, record), `validation.ts` (`idempotencyKey`), `cooking.ts` (exports `sha256`, `setLockTimeout` only) |
| Web | `apps/web/components/shortfall-review.tsx` (key ref, in-flight guard), `lib/trpc-client.ts` (`KEY_REUSED`, `area`), `components/error-message.tsx` (`busy-list`) |
| Tests | `packages/api/test/shopping-idempotency.test.ts` (new, 16), `packages/database/test/shopping-add-requests.test.ts` (new), `rls.test.ts` (anon list), `shopping.test.ts` and `boundary.test.ts` (call sites gain a key; four exact-shape assertions gain `replayed: false`), `apps/web/test/shopping-ui.test.tsx` (key lifecycle, error states, axe), `packages/domain/test/shopping.test.ts` |

Production size by the Task 013 rule (added lines, excluding docs and test files): 234 added lines, under the 500-line stop. Mobile files: none changed. No dependency or native change.

### Checks at the implementation head (local)

`pnpm check` pass; `pnpm test`: domain 544, database 166, api 524 passed and 1 skipped (the existing golden-capture skip), web 341, mobile 580, all pass; `pnpm build` pass; `pnpm --filter @smartpantry/web e2e` 23 passed. The first e2e attempt right after `pnpm build` failed to start its web server (the Next.js security-advisory check, project risk F9, per QA finding F1; initially mis-recorded here as a port collision) and the immediate rerun passed 23 of 23.

### Draft traceability (AC to evidence, local)

| AC | Evidence |
| --- | --- |
| AC1, AC2, AC10, AC11 | `shopping-idempotency.test.ts` "replay": returns original counts and changes nothing; holds after remove, check, clear; succeeds when the pantry no longer offers the lines; keeps exact decimals |
| AC3, AC4 | "key reuse and new keys"; "treats position order and duplicates as the same request"; domain `canonicalShoppingAddInput` tests |
| AC5 | Seam test "replays from the re-read under the list lock"; "BUSY on a lock timeout"; different keys apply independently. True-parallel same-key and different-key races: hosted only (AC17), Not run until Gate 6 |
| AC6 | "failure frees the key": NOT_OFFERED; forced failure of the final record insert rolls back item writes and `updated_at` |
| AC7, AC9 | "household scope and authorization"; boundary suite entry with a key; anonymous and expired denial writes no record |
| AC8, AC14 | "input and privacy": key required, UUID, no record written; column list; log capture contains no key or list text |
| AC12, AC13 | `shopping-ui.test.tsx` "idempotency key lifecycle": one request for two activations, same key on retry, new key on selection or servings change, replay status, KEY_REUSED, BUSY, expired session, axe on error state |
| AC15 | `shopping-add-requests.test.ts` (file shape, additive snapshot diff with down and up twice, RLS, grants, constraints, cascade) and `rls.test.ts` anon denial |
| AC16 | Full suites above; mobile untouched |
| AC17 | Gate 6 (Not run yet) |

### Assumptions

The list row lock serializes same-household `addFromRecipe` calls (verified in `lockedList`); default READ COMMITTED isolation applies (no override in the code). `crypto.randomUUID` is available on the hosted HTTPS origin and on localhost.

### Review findings and dispositions (Technical Lead code review by an independent session: APPROVE WITH CHANGES)

| ID | Severity | Finding | Disposition |
| --- | --- | --- | --- |
| G4-1 | Low-medium | `inFlight` and saving could stick if `crypto.randomUUID()` threw outside the `try` | Fixed: key creation moved inside the `try`, reset in `finally` |
| G4-2 | Low | The "different keys" test cannot prove concurrency on one PGlite connection | Fixed: renamed, comment points to AC17 |
| G4-3 | Low | The seam test relies on a before-insert trigger firing | Fixed: comment states it fires on any insert attempt, including DO NOTHING |
| G4-4 | Low | Gate 4 evidence missing from the task file | Fixed: this section |

## Independent QA (Gate 5, 2026-10-26)

Full record: `019-independent-qa-record.md` (fresh checks, 26 QA-authored probes, findings F1 to F7, AC1 to AC17 matrix). Hosted script: `019-hosted-verification-script.md`.

- Result: PASSED. No Critical, High, or Medium finding open. F7 (Medium, AC8 extra-field wording) closed by a recorded amendment accepted as ordinary by the approver; F1 and F2 (Low) fixed; F3 to F6 Info accepted.
- Owner: Independent QA Engineer session. Approver: a separate Technical Lead / second-reviewer session that neither implemented nor authored the QA evidence: APPROVE WITH CHANGES, applied. QA-authored tests (`qa-shopping-idempotency.test.ts`, 21 tests; `qa-shopping-add-requests.test.ts`, 5 tests) reviewed and accepted as evidence.
- Not run (never passes): AC5 true-parallel race and AC17 hosted checks; mutation testing (F6); real signed-in browser and device runs.
- Release Manager completeness check (matrix covers every criterion, findings have dispositions, approver and commit SHA recorded, QA-authored tests reviewed, scripts and cleanup plan exist): recorded in `delivery/status.md`.

## Delivery record

- Gate: 5 Independent QA PASSED (PR #61 merged `d35a15e99d2fb656bebdb154e155bc6c630e478d`); Gate 6 Hosted Verification (2026-11-02), PARTIAL and BLOCKED: Portfolio PM Class A approval for 0011 is recorded in Recorded approvals. Preflight (read only, section 2) PASSED: hosted state was post-0010, 0011 absent, no idle transactions; the four hosted variables are set (presence and URL shape only; no value was printed). Migration 0011 was APPLIED once to hosted development at 2026-11-02T16:22:29Z in one transaction, exactly the approved blobs, no error. Post-apply delta (section 3) PASSED: the new table, 8 columns, RLS on, 0 rows, 8 constraints, 2 policies with the specified expressions, `authenticated` holds exactly SELECT and INSERT, and the snapshot diff of every pre-existing table, column, privilege, policy, constraint, index, trigger, and function shows 0 removed and 0 added outside the new table; every BEFORE count and the curated checksum (12 recipes) are unchanged. Sections 4 to 10 are NOT RUN: the ephemeral test identities (Q-TESTACCT) need the Auth admin API, and the hosted Auth API rejects the provided `SUPABASE_SECRET_KEY` (HTTP 401 on `/auth/v1/admin/users`, with the publishable key accepted at `/auth/v1/settings`). No test data was created and no cleanup was needed (counts verified equal to BEFORE). Auth was not bypassed. Also found: `NEXT_PUBLIC_SUPABASE_URL` holds a value ending in `/rest/v1/`, which is not the project URL shape the app expects (`apps/web/lib/env.ts`, `proxy.ts`); the harness used the origin only. AC5 true-parallel and AC17 remain Not run (they pass only when sections 2 to 10 pass in full). Migration 0011 stays applied (intended end state; rollback only on a Portfolio PM instruction). Needed to finish: a valid `SUPABASE_SECRET_KEY` for hosted development and a corrected `NEXT_PUBLIC_SUPABASE_URL`. Earlier blockers (no credentials, no recorded approval) are cleared. Task status: In progress, Blocked at Gate 6. Gate 4 PASSED: PR #60 head `738c498d30f3f4b4b2bb8f079a1f0575112ab690`, run 40304975789 (attempt 1 cancelled by the 15-minute job limit during `playwright install --with-deps chromium`, after `pnpm check`, `pnpm test`, `pnpm build` passed; rerun of the failed job on the same head: success), merged `c89b55e55cfd308887c5502bc3a7e4eaf942500c`. Gate 3: PR #59 head `47ef232b63381e1a2975c92b80722ae5cc50d8b8` run 40303681374 success, merged `941aabe`. Gate 3 PASSED with changes applied ( QA testability review APPROVE WITH CHANGES, 1 medium 4 low 1 info, one correction pass). Gate 2 PASSED, PR #58 head `5a869a161bdf367b5dc35ddab7684c123342c726` run 40263339794 success, merged `3869ce7`; go recorded by the Delivery Lead 2026-10-26 under the founder's standing authority. Gate 1 PASSED, PR #57 head `e6623672b3d9c27dd8261221f940e9820ec7bb80` run 40262498038 success, merged `d962c38` Gate 6 UPDATE (2026-11-02, refreshed session): the environment was refreshed; all four variables set, URL a bare https origin, and the hosted Auth admin status check returned 200 (no value printed). Sections 4 to 10 were then RUN and PASSED against hosted development with no failures: section 4 role denial (anon denied; authenticated sees only own household, cross-household and forged `created_by` refused, constraint and duplicate refusals, update/delete/truncate denied, grants exactly SELECT and INSERT; run `qa-019-20261102-6525f1`); sections 5 and 6 API workflow (6.1 to 6.9 plus the curated shortfall path); section 7 true-parallel cases 7.1 to 7.5 at 20 of 20 iterations each, with 0 SQLSTATE 40P01 and 0 INTERNAL_SERVER_ERROR; section 8 checks; section 9 signed-in Chrome steps 9.1 to 9.7 (run `qa-019-20261102-3cc2ea`: one request on double click, same key reused on offline retry and applied once, different key on selection or servings change, Enter and Space, signed-out guidance with selection kept; console errors limited to the intentional offline and 401 failures); section 10 cleanup: DELETE-PLAN API run items 6, lists 2, add requests 187, recipes 3, versions 3, members 2; Chrome run items 7, lists 1, add requests 5; after each run every BEFORE-record count and the curated checksum equal their BEFORE values and `shopping_add_requests` is 0. Harness-only issues, all outside the repository: two Chrome attempts failed on harness assertions or server start and were cleaned to BEFORE counts; one harness crash left an ephemeral RUN-labeled identity that was deleted by label before the next run. Migration 0011 stays applied (empty table). AC17 hosted evidence complete; the manual screen-reader check was not run. Gate 6 PASSED; Gate 7 Closure next. No release, production, or PR #31 change.
- Roles held: Delivery Lead: this session. Technical Lead (Gate 1 approver): independent review subagent session. Other seats are assigned at their gates.
- Locks: migration 0011 RESERVED (Task 019, from Design until Closure); API contract owner Task 019; schema-spanning slot claimed
- Migration class and delegation: Class A; development migration approval delegated to the Portfolio PM for additive, non-destructive migrations (T019-D6); approval recorded in `status.md` before any hosted apply
- Decisions: T019-D1 to D7 proposed (ordinary; no founder-only item)
- Gate log: Gate 2 Specification, 2026-10-25, owner Delivery Lead (Product/UX seat), approver Technical Lead (independent subagent): APPROVE WITH CHANGES (3 medium, 3 low), applied in one pass; Gate 1 Intake, 2026-10-25, owner Delivery Lead, approver Technical Lead, PASS WITH CHANGES applied
- Traceability: AC1 to AC17 defined; evidence mapping is added at Implementation and QA
- Findings: none
- Hosted verification, browser record, and cleanup: done 2026-11-02 (sections 2 to 10 and the Chrome step passed; counts equal BEFORE; see the Delivery record)
- Portfolio PM audit: not yet
- CI: base `main` run 40250022455 success at `da60afae1617d73c392b373ebc51cb8bc8139910`
- Follow-ups and residual risks: the Task 007 gap (no idempotency key on add-to-list) is marked resolved only when this task closes; Next.js advisory F9 (open, outside this task); key growth is unbounded but small if a table is added (to be recorded at Design)
