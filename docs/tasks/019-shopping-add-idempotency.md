# Task 019: Shopping-list add idempotency

- Status: Draft (Gate 1 Intake passed, merged PR #57 `d962c38`; Gate 2 Specification PASSED once merged, 2026-10-25)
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
- AC8 (key required). Given a request with no key, a non-UUID key, or any extra or malformed field, then it fails validation with `BAD_REQUEST` and writes nothing. All existing validation of recipe, servings, and positions is unchanged.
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

## Delivery record

- Gate: 2 Specification PASSED with changes applied (Ready; Design not yet authorized by a recorded go). Gate 1 PASSED, PR #57 head `e6623672b3d9c27dd8261221f940e9820ec7bb80` run 40262498038 success, merged `d962c38`
- Roles held: Delivery Lead: this session. Technical Lead (Gate 1 approver): independent review subagent session. Other seats are assigned at their gates.
- Locks: migration none yet (0011 free, decided at Design); API contract owner none yet
- Migration class and delegation: expected Class A; delegation line is set at Specification
- Decisions: T019-D1 to D7 proposed (ordinary; no founder-only item)
- Gate log: Gate 2 Specification, 2026-10-25, owner Delivery Lead (Product/UX seat), approver Technical Lead (independent subagent): APPROVE WITH CHANGES (3 medium, 3 low), applied in one pass; Gate 1 Intake, 2026-10-25, owner Delivery Lead, approver Technical Lead, PASS WITH CHANGES applied
- Traceability: AC1 to AC17 defined; evidence mapping is added at Implementation and QA
- Findings: none
- Hosted verification, browser record, and cleanup: not yet
- Portfolio PM audit: not yet
- CI: base `main` run 40250022455 success at `da60afae1617d73c392b373ebc51cb8bc8139910`
- Follow-ups and residual risks: the Task 007 gap (no idempotency key on add-to-list) is marked resolved only when this task closes; Next.js advisory F9 (open, outside this task); key growth is unbounded but small if a table is added (to be recorded at Design)
