# Task 008: Confirmed post-cooking pantry deductions

- Status: Done (2026-10-13). Merged as `f870a5a` (pull request 2); CI green on the merge commit (run 38483085151); Portfolio PM final audit approved. Accepted residual risks R1 to R5 (see `delivery/status.md`); `H-R1-3` hardening stays outside this task.
- Owner:
- Related decision/docs: `product/roadmap.md` (Phase 2, P0), `product/mvp.md` (automatic deduction without confirmation is excluded), `product/user-stories.md` US-2.1, `architecture/data-model.md` (InventoryEvent, PantryAllocation, invariants), `architecture/security-privacy.md` (high-risk confirmations: decrementing multiple pantry quantities), `delivery/phase-2-plan.md` (Task 008), `delivery/phase-gates.md`, `delivery/quality-strategy.md`, Tasks 004, 006, 007

## User outcome

After cooking a recipe, the user reviews exactly which pantry amounts would be used up, edits or skips any of them, and approves; nothing in the pantry changes until they do, repeating an approval never deducts twice, and the whole cook can be undone.

## In scope

- Pure domain logic in `packages/domain`: given a recipe version at a chosen serving count and the household's active pantry items, propose a deduction per recipe line, reusing the Task 002 conversion and scaling and the Task 006 line matching and analysis. Exact decimals; never below zero; same dimension only (mass, volume, count); no mass-to-volume conversion (D7).
- Allocation when several active pantry items match one line: earliest expiry first, then oldest created, then item id, items with no expiry last. Exact decimals throughout: when an amount does not divide evenly, the last item in order takes the remainder so the parts sum exactly to the line amount. When the pantry total is short, items are drained to zero in the same order and the proposal totals the amount held.
- Read-only `cooking.preview`: returns the proposal (per line: proposed item amounts, status, reason). Writes nothing.
- `cooking.confirm`: applies the user's confirmed selection (with any edited amounts) in one transaction, writes one cooking record and one `consume` inventory event per affected item (linked to the cooking record), and requires an idempotency key.
- `cooking.get` (one cooking record with its deductions, used only by the post-confirm confirmation and undo screen) and `cooking.undo` (whole-cook undo).
- Web: an "I cooked this" action on the recipe detail and suggestion views opens a review page at the chosen servings: grouped list, per-line checkbox and editable amount, summary of what will change, a single confirm action, success message with an Undo link, and empty, loading, error, offline-failure, and permission-denied states.
- The domain event model gains the `consume` type (allowed by the database check constraint in migration 0002; the domain `InventoryEventType` does not yet include it) so replay equals the projection. A cook writes exactly one `consume` event per affected item, merging every line that allocates to that item.

## Out of scope

- Shopping-list idempotency (`shopping.addFromRecipe`). It is Task 019 and must not be changed here.
- Fullness bands, package size, or deriving amounts from "half a bag" (Task 009). Approximate or unknown pantry amounts cannot be deducted in this task.
- Any unprompted, automatic, or background deduction; AI; substitutions; moving bought items into the pantry (backlog Task 017); mobile or offline queueing; leftovers, nutrition, cooking timers; editing a cooking record after it is saved; a cooking-history browser beyond what undo needs.
- Fractional servings (D13: whole numbers 1 to 100).

## Decisions (approved by the founder 2026-10-13: all recommended defaults)

Task-scoped IDs per `delivery/phase-gates.md`.

- **T008-D1 Pre-selection policy and edit ceiling.** Already decided, not a founder decision: grouped, explicit confirmation is mandatory (`architecture/security-privacy.md`, high-risk confirmations). Decided here by the founder: what is pre-selected and how far an edit may go. Recommended: one grouped review per cook with a single explicit confirm; lines with a confirmed, comparable pantry amount are proposed at the scaled recipe amount and pre-selected; lines where the pantry holds less than needed are proposed at the amount held (never below zero), labeled, and not pre-selected; approximate, unknown, or incomparable lines and text lines get no proposal and are not selectable; every amount is editable downward or upward but never above what the pantry holds, never zero or negative, and only in the item's own dimension.
- **T008-D2 Cooking record data and retention (privacy).** This task stores a new kind of personal data: which recipe was cooked, when, at what servings, and which amounts were used. Recommended: store a minimal cooking record (recipe, recipe version, servings, time, deducted amounts per item), private to the household, removed when the household is deleted (cascading foreign key, tested), never logged or sent to analytics or any provider, and shown only to the household on the post-confirm confirmation and undo screen (no history browser). Account export and deletion workflows are not built yet (`architecture/security-privacy.md` says to provide them); cooking records must be included when they are built, and this is added to the follow-ups. Approval boundary (founder, 2026-10-13): this approval covers only the documented minimal household-private cooking record and its retention through household deletion. It does not authorize analytics, third-party sharing, production migration, or any broader cooking-history feature.
- **T008-D3 Standard development migration delegation line (required by `delivery/phase-gates.md`).** Expected migration 0007 is additive and so expected to be Class A. Approved line, recorded verbatim: "development migration approval delegated to the Portfolio PM for additive, non-destructive migrations". The Class A rules and Class B exclusions in the migration approval policy apply regardless.

## Documented defaults (ordinary reversible choices, recorded as assumptions)

- T008-A1. Deducting to zero leaves the item at quantity 0 (shown as empty); it is not archived automatically. Archiving stays a separate user action.
- T008-A2. Whole-cook undo is all or nothing. It is allowed only while every affected item's most recent event (ordered by occurred time, then creation time, then id) is this cook's `consume` event and the item is not archived and its current stored quantity equals that consume event's after value; otherwise it is refused with an explanation, nothing partially undone. Undo writes one `correct` event per affected item with `reverts_event_id` set to that cook's `consume` event, restoring the exact pre-cook normalized quantity (not the display text or original text). A second undo is a harmless no-op with a message.
- T008-A3. The idempotency key is a client-generated UUID created when the review page opens and reused for retries. Scope is the household; the same key with the same payload returns the original result; the same key with a different payload is rejected. The request fingerprint is a hash over the canonical request: recipe version, servings, and the final per-item totals (item id, total amount) sorted by item id after merging per-line allocations (T008-A13), with no free text. A unique violation from a concurrent duplicate returns the original result, not an error. A repeat of a confirmed request after the cook was undone still returns the original result and never re-deducts. Keys live with the cooking record and are not expired in Phase 2, which means unbounded but small growth, recorded as a residual risk.
- T008-A4. `cooking.confirm` locks every selected item row (per-item `for update`, in ascending item id order, the same order undo uses to avoid deadlock) and revalidates against current quantities after locking, not against the preview. If a selected line no longer fits (quantity changed, item archived), the whole confirm is rejected with a "refresh and review again" message. An item moved to another location is still deductible.
- T008-A5. The cook time is the server time of the confirming transaction (its start). Event timestamps that decide undo ordering are separate and are taken after the item locks are held (design note 5).
- T008-A6. Task 006's assumptions carry over: a range line deducts the high end by default and is editable; an assumed count is treated as a confirmed count.
- T008-A7. Pantry display of deducted amounts uses the user's measurement preference; storage stays normalized.
- T008-A8. Procedure names and table shapes below are proposals for the Technical Lead to settle at Design/Architecture.
- T008-A9. Item-level `pantry.undo` on an event that a cooking deduction references (as its consume event or its revert event) is blocked with a message pointing to the cook undo, so one path owns reversal.
- T008-A10. Pantry items matched to a line by name only (Task 006 `name_match_only`, uncertain) are listed but not selectable; items with quantity 0 yield no proposal.
- T008-A11. Expected Class A (restated 2026-10-13 after the Portfolio PM integrity audit). The migration is strictly additive: new tables, new private trigger functions, and triggers, policies, and grants that exist only on those new tables. It does not alter any existing table (including `inventory_events`), column, policy, grant, constraint, or index. Class A also requires: no table rewrite or backfill; no new `NOT NULL` requirement on an existing table; no household-boundary change; no destructive operation in the forward path; and a tested rollback. "No changed constraint" means no removal and no behavioral modification of a pre-existing constraint. The down migration drops the new tables and functions and keeps the `consume` and `correct` events (history stays valid); the cook-to-event link is lost on rollback and that is documented in the migration. If the final design violates any of these conditions, it is classified Class B, work stops, and the founder approves before any hosted apply.
- T008-A14. Previews and confirmations are allowed for archived private recipes, because versions are immutable and the cook only reads the recipe; the review page is reached from the recipe.
- T008-A13. Aggregate-allocation invariant. When several recipe lines allocate to the same pantry item, the server merges (sums) all allocations per item before any validation. The combined deduction per item must be greater than zero, in the item's own dimension, and never exceed that item's current quantity read under the row lock. A client must not be able to overdraw an item by submitting several individually valid line allocations. The canonical request fingerprint and the single resulting `consume` event use the final per-item totals (sorted by item id), not the per-line submissions.
- T008-A12. Deviation note: the Phase 2 plan allows an edited number on an uncertain line; this task is stricter (uncertain lines are not selectable) because fullness math belongs to Task 009. Plan wording stays valid.

## Acceptance criteria

- AC1. Given a linked pantry item with 3 cups and a recipe line scaled to 2 cups, when previewing, then the line is proposed at exactly 2 cups, pre-selected, with a readable reason, and the pantry is unchanged.
- AC2. Given any preview, then no pantry, cooking, or event row is created or changed (proven by row counts before and after).
- AC3. Given a 4-serving recipe with 1/3 cup of an ingredient, when previewed at 6 servings, then the proposal is exactly 1/2 cup; changing servings recomputes every proposal from exact scaled amounts.
- AC4. Given a pantry item stored in ml and a recipe line in cups, when previewed and confirmed, then the deduction is exact in normalized units and displays in the user's measurement system; given mass versus volume with no density, then the line is uncertain and not deductible.
- AC5. Given a pantry holding less than the line needs, when previewed, then the proposal is the amount held, labeled as less than needed, not pre-selected, and never produces a negative quantity.
- AC6. Given an approximate ("half a bag"), unknown, or incomparable pantry amount, when previewed, then no numeric proposal is invented, the line is not selectable, and a confirm request that includes it is rejected by the API.
- AC7. Given several active items matching one line, when previewed, then the amount is allocated earliest expiry first (then oldest created, then item id, no expiry last), the allocated amounts sum exactly to the line amount (the last item takes any remainder, for example thirds), and each item receives its own deduction; given the pantry total is short, then items drain to zero in that order and the total equals the amount held.
- AC8. Given text lines ("to taste"), archived pantry items, items with quantity 0, or items matched by name only, when previewed, then no deduction is proposed for them, and name-only matches are listed as not selectable.
- AC8a. Given a range line ("2-3 cloves") that the pantry covers at the low end but not the high end, when previewed, then the proposal is the amount held, labeled as less than the high end needs, and not pre-selected; given a count line ("2 eggs") and a pantry in dozens, then the conversion is exact.
- AC9. Given the user does not confirm (closes the page, cancels, or the request fails), then nothing is saved.
- AC10. Given a confirmed selection, when confirmed, then all selected deductions and the cooking record are written in one transaction; if any part fails, none is applied.
- AC11. Given an edited amount, when confirmed, then the edited value is used; an amount above what the pantry holds, zero or negative, non-numeric, or in a different dimension is rejected with a specific message and nothing is applied.
- AC12. Given a confirmed cook, then each affected item has exactly one `consume` event (all lines allocating to that item merged) with before and after values linked to the cooking record, and replaying an item's events reproduces its stored state (the Task 004 invariant, now including `consume`).
- AC13. Given the same idempotency key and the same payload sent twice (including concurrently), then the deduction is applied exactly once and the second response returns the original record; given the same key with a different payload, then it is rejected and nothing is applied; given a new key, then it is a new cook (intended; the UI disables the control while saving); given the same key from a different household, then there is no collision; given a repeat after the cook was undone, then the original result is returned and nothing is deducted again; given two truly concurrent requests with the same key, then exactly one applies and the loser returns the original result, not an error; given a first request that fails and rolls back (for example `EXCEEDS_QUANTITY`), then zero cooking records remain and the same key sent again with a valid payload succeeds.
- AC14. Given the pantry changed after the preview so a selected line no longer fits, or a selected item was archived, when confirmed, then the request is rejected with a refresh message and nothing is applied; given a recipe version the household cannot read, then it is denied.
- AC15. Given a completed cook whose affected items have had no later changes, when the user undoes it, then every item returns to its exact prior normalized quantity, with one `correct` event per affected item whose `reverts_event_id` is that cook's `consume` event; given any affected item changed or was archived afterward, then undo is refused with an explanation and nothing changes; a repeated undo changes nothing further; item-level `pantry.undo` on any event that carries a cooking record link (the cook's `consume` events and the `correct` events written by the cook undo) is blocked with a pointer to the cook undo, and a cook is never undone twice by combining both paths.
- AC15a. Given concurrent undo and undo, or undo and a pantry edit of an affected item, then the per-item row locks (ascending item id) serialize them with no deadlock and no partial result.
- AC16. Given another household's recipe version, pantry item, or cooking record id, when requested by any `cooking.*` procedure, then access is denied with no data; given a signed-out caller, an expired session, or a user with no household, then each is rejected with the specified behavior; direct database queries as the `anon` role and as another household are denied under RLS; composite household foreign keys reject cross-household references (reuses the Task 003 boundary suite for every new procedure and table).
- AC17. Given an empty result (nothing deductible), a slow request, a failed request, lost connectivity while confirming, or a permission-denied response, then the UI shows the matching empty, loading, error-with-retry, or denied state, keeps the user's selection and edited amounts, disables the confirm control while saving, and announces success and failure politely.
- AC18. Accessibility: every control is labeled; the review is a real list; status (pre-selected, less than needed, cannot deduct) is conveyed by text, not color alone; keyboard-only operation works end to end; axe finds no violations.
- AC19. Logs and analytics contain no pantry contents, recipe contents, or cooking records, proven by a logger spy over `console` and the server logger on the new paths; the new code makes no network call, proven by a stubbed `fetch` and a socket spy that fail the test if used; deleting a household cascades its cooking rows (tested).
- AC20. The shopping list is untouched: `shopping.addFromRecipe` and all Task 007 tests pass unchanged, and no shopping idempotency behavior is added or claimed.
- AC23. Given direct authenticated-role database access (raw SQL with only the caller's own JWT, no application code) in an ordinary transaction (one that does not use `SET CONSTRAINTS` to force the commit-time check early; see the residual risks in "Design reopened"), then: a cooking record with no deductions cannot commit; a deduction whose consume event is missing, of another type, or disagrees on item, unit, or amounts cannot commit; a cook whose pantry quantity was not reduced to the event's after value cannot commit; deductions cannot be added to an existing cook in a later transaction, reused across cooks, or created already reverted; a cook cannot be marked undone without a matching `correct` event for every deduction, the revert links, and every pantry quantity restored; a partial undo cannot commit; the undone mark cannot be cleared, replaced, re-marked, or attributed to another user; another household cannot read or change a cook; while a complete cook and a complete undo written the same way commit, and the normal `cooking.confirm`, replay, and `cooking.undo` still work atomically.
- AC21. The migration is reversible: forward and down are each one transaction, tested locally; new tables have row-level security, explicit grants (nothing to `anon` or `PUBLIC`), and household-scoped foreign keys; a mid-migration failure leaves nothing behind (proven by running the migration SQL with a deliberately failing statement appended inside the transaction and asserting the schema is unchanged).
- AC22. Given several lines that each allocate an individually valid amount to the same pantry item but whose combined total exceeds that item's current quantity (for example three 1-cup lines against 2 cups, submitted by a crafted client), when confirmed, then the whole request is rejected, nothing is applied, and no quantity goes negative; given combined totals within the quantity, then exactly one `consume` event is written with the summed total, and two requests that split the same per-item totals differently across lines produce the same fingerprint.

## Data and API impact

Proposed for Design/Architecture to confirm. One migration (expected number 0007, reserved at Design; not created at this gate): a cooking record table carrying `household_id`, recipe and recipe-version references, servings, cooked time, creator, idempotency key and request fingerprint with a uniqueness rule per household, and an undone marker; a nullable link from `inventory_events` to the cooking record (or an equivalent deductions table). The `consume` event type already exists in the database constraint. Domain additions: `cooking` module (proposal, allocation, edit validation) and `consume` in the event model. Procedures: `cooking.preview`, `cooking.confirm`, `cooking.get`, `cooking.undo`, all authorized per Task 003. Expected classification: schema-spanning, Class A. Single contract owner and migration number are recorded in `delivery/status.md` at Design/Architecture. Clients do not reimplement any rule.

## Privacy and safety

Reads and writes private household data (pantry, recipes cooked). The cooking record is new personal data (T008-D2). The change is an inventory mutation affecting several quantities, so explicit grouped confirmation is mandatory (security baseline), AI is not involved, and no allergen or safety claim is made. No data leaves the household and no provider is called.

## Test plan

- Unit (domain): proposal for each status (enough, short, approximate, unknown, cross-dimension, count, range, text line, archived), allocation order and exact sums, unit conversion, scaling, edit validation, `consume` replay, never negative, property test that proposals never exceed what is held.
- Integration (database and API, local Postgres): preview writes nothing; confirm atomicity; edited amounts; stale-quantity rejection; idempotent repeat and concurrent confirm; same key different payload; undo, refused undo, repeated undo; event trail equals replayed state; cross-household denial for every procedure; anonymous and expired-session denial; RLS, grants, and composite keys; migration forward, rollback, and mid-failure; Task 007 shopping tests unchanged.
- Component and end-to-end: review page states, selection and edit, keyboard path, announcements, axe, input kept on failure, signed-out Playwright checks.
- Hosted (Release Manager): preflight, approved migration, RLS and grants, anonymous denial, full workflow through the real API code on an isolated temporary household, cross-household denial, signed-in Chrome pass with an ephemeral test identity (Q-TESTACCT), exact cleanup counts.
- Design/Architecture gate item: confirm the ephemeral test identity is feasible with supported Supabase administrative tooling without exposing secrets or changing production authentication; if not, stop and present one concise Q-TESTACCT escalation.

## Delivery record

> HISTORICAL snapshot written at the Specification gate. The "not started" and "Awaiting Portfolio PM approval" lines below are superseded; the current state is in the Status line, `delivery/status.md`, and the last sections of this file.

- Gate: Awaiting Portfolio PM approval before Hosted Verification (Specification passed; Design/Architecture, Implementation, and Independent QA reopened by the 2026-10-13 Portfolio PM audit and passed again at `17cb3db`). Hosted Verification is not open
- Roles held: Delivery Lead and Product/UX Designer (author session); Technical Lead seat for Specification review (independent reviewer subagent); Independent QA, Release Manager, engineers: not yet assigned
- Locks (migration number, API contract owner): none yet; reserved at Design/Architecture
- Migration class and delegation: expected Class A (T008-A11). Delegation line, verbatim: "development migration approval delegated to the Portfolio PM for additive, non-destructive migrations" (approved, T008-D3)
- Decisions: T008-D1, T008-D2, T008-D3 approved by the founder 2026-10-13 with the recommended defaults (T008-D2 boundary: minimal household-private cooking record only; no analytics, third-party sharing, production migration, or broader history feature); T008-A1 to T008-A13 documented defaults
- Gate log: Intake 2026-10-13 (Delivery Lead; Technical Lead seat: reviewer subagent; schema-spanning: yes; external provider: no; founder triggers: privacy, inventory mutation); Specification drafted 2026-10-13; Specification review 2026-10-13 by an independent reviewer subagent (Technical Lead and QA-testability seat, not the author): Pass with changes, all changes made; founder approved T008-D1 to T008-D3 (recommended defaults) 2026-10-13; Portfolio PM corrections (T008-A11 clarified, T008-A13 and AC22 added) incorporated; Specification gate PASSED, task Ready, go recorded 2026-10-13. Design/Architecture: Q-TESTACCT feasibility check done first (feasible; credentials are a Hosted Verification precondition); migration 0007 reserved; contract owner named; independent QA testability review Pass with changes, all resolved; gate PASSED 2026-10-13. The two Portfolio PM additions get a testability check at the Design/Architecture QA review
- Traceability (AC -> evidence): not started
- Findings: see "Specification review" below
- Follow-ups added: cooking records must be included in account export and deletion when those workflows are built
- Hosted verification, browser record, and cleanup: not started
- Portfolio PM audit: not started
- CI: n/a (docs only at this gate)
- Follow-ups and residual risks: Task 019 (shopping idempotency) remains open; no manual screen-reader session yet

## Design reopened: database-enforced cook integrity (2026-10-13)

Trigger: the Portfolio PM audit withheld approval of migration 0007. An authenticated household member could write `cooking_records` and `inventory_events` directly, so a cook could exist without valid deduction events, or be marked undone without restoring any quantity (QA-2, previously accepted as Low). QA-2 is reclassified from an accepted Low residual risk to a Medium data-integrity finding, and it is resolved by this correction.

Options considered:

- A. Keep the `inventory_events.cooking_record_id` link and add a constraint trigger on `inventory_events`. Rejected: a trigger on an existing table is not clearly Class A and the link column still lets a later direct insert attach a forged event to an existing cook.
- B. Move confirm and undo into SECURITY DEFINER functions and revoke direct writes. Rejected: it duplicates the quantity rules from `packages/domain` in SQL, and the pantry and event tables must stay writable by the existing procedures.
- C (chosen). Keep the API as the only author of cooks, and make the database refuse to commit any inconsistent cook, using deferred constraint triggers on two new tables, with a guard so deductions can only be added in the transaction that creates their cook. No privileged function, no weakened RLS, nothing on existing tables.

Decision (Technical Lead seat): option C.

- `inventory_events.cooking_record_id` and its foreign key and index are removed from the design. A new `cooking_deductions` table, one row per cook and item, is the only link between a cook and its events (`consume_event_id`, `revert_event_id`, `before_value`, `after_value`, `unit`), with composite foreign keys that keep the household boundary.
- Deferred constraint triggers (`private.cooking_integrity`, invoker rights, fire at commit on insert or update of either new table) verify against the live rows: a cook has at least one deduction; every deduction matches its `consume` event (type, household, item, before and after quantity, unit), the item's unit, and the item's current quantity equals the after value and the item is not archived; an undone cook has every deduction reverted by a matching `correct` event (type, household, item, `reverts_event_id`, after quantity equal to the before value) and every item's quantity restored. A cook that fails cannot commit.
- A `before insert` guard (`private.cooking_deductions_guard`) allows a deduction only in the transaction that created its cook (`cooking_records.created_txid = pg_current_xact_id()`), and never already reverted. This stops adding or forging deductions on an existing cook later.
- RLS: deductions can be updated only to set `revert_event_id` once (using `revert_event_id is null`, check `is not null`); a cook can be marked undone once, by the caller (existing policy). Neither can be cleared, replaced, or re-marked. No delete grant on either table.
- Cascades: the new foreign keys cascade with the household so deleting a household removes cooks and deductions.
- The application writes the same rows in the same transaction (`cooking.confirm` inserts the consume event then its deduction; `cooking.undo` inserts the correct event, links it, and marks the cook), so normal use is unchanged. `pantry.undo` blocks any event a deduction references.

Class A: unchanged. The migration adds two tables and two private functions; every trigger, policy, and grant is on a new table; nothing existing is altered (see T008-A11). Trigger functions are not granted to any role (triggers run without an EXECUTE check), and the existing test that enumerates `private` functions now lists them explicitly as never executable by `authenticated` or `anon`.

Known boundary and residual risks (Technical Lead review of 2026-10-13 reproduced each; each is pinned by a test so a change is noticed):

- R1. The commit-time check reads the pantry and event trail as they stand when it runs. A caller who forces it early with `SET CONSTRAINTS ... IMMEDIATE` can re-edit the pantry after the check and commit a cook (or an undo) whose pantry state does not match. Closing this needs a deferred trigger on `pantry_items`, an existing table, which T008-A11 forbids and which would make the migration Class B.
- R2. After a cook commits, a member can still edit their own household's pantry rows and insert ordinary events directly. This is the Task 004 architecture and is unchanged. The cook rows and their events cannot be changed, deleted, or relinked (no update or delete grants), and a raw-SQL undo does not enforce that the consume was the item's latest event.
- R3. Events are caller-written. A cook proves consistency with events the caller wrote, so two cooks can claim the same transition with fabricated events, and a cook can claim an earlier ordinary consume event. The event payload's own unit is not cross-checked beyond the stored unit.

Closing R1 to R3 completely means either Class B triggers on `pantry_items` and `inventory_events`, or routing all pantry mutation through database functions (a material architecture change). Neither is proposed in this task. The Portfolio PM decides whether the narrowed guarantee is acceptable; the Technical Lead recommends accepting it, because fabricated events (R3) remain possible under either trigger option.

Sections 2, 4, 5, and 6 of the Design note below are updated to this design; the earlier review tables are kept as history.

## Design note (Design/Architecture gate)

Owner: Technical Lead seat (author session). Written 2026-10-13. Everything here is subject to the QA testability review recorded below.

### 1. Q-TESTACCT feasibility check (done first)

Question: can the Release Manager sign in to hosted development without the founder's mailbox, without an auth bypass, and without persisting secrets?

Findings, from the code and the installed client libraries (no hosted call was made, because this session has no Supabase credentials; see "Precondition"):

- The app authenticates only through `@supabase/ssr` cookies named `sb-*`, read by `apps/web/proxy.ts` and `apps/web/lib/auth/server.ts`. Its only login route is the PKCE magic-link callback `/auth/callback?code=...`. No app change is needed or allowed.
- `@supabase/supabase-js` 2.117.3 (`@supabase/auth-js` 2.117.3) ships the supported administrative calls `auth.admin.createUser`, `auth.admin.generateLink({ type: "magiclink" })` (returns `hashed_token`), `auth.verifyOtp({ token_hash, type })`, and `auth.admin.deleteUser`.
- Supported procedure (in memory only, in one verification script): create a uniquely labeled user on the reserved test domain; generate a magic link and read only `hashed_token` (the `action_link` is discarded unread); call `verifyOtp` on an `@supabase/ssr` server client whose cookie adapter captures `setAll` in memory; hand those cookies to the Chrome context (Playwright `addCookies`) for the app origin; drive the normal app, which provisions the household through its own `account.bootstrap`; at the end delete the labeled data and `auth.admin.deleteUser`. Nothing is written to disk, logs, screenshots, or the repository. No route, flag, or code path in the app changes, so production authentication behavior is unchanged.
- Verdict: feasible with supported development authentication. The Task 008 gate does not need a Q-TESTACCT escalation.

Precondition (not a design blocker, a provisioning fact): this session's environment contains no Supabase variables (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `DATABASE_URL`, and a server-only Supabase secret key for the admin calls). They must exist in the environment's secret store when the Hosted Verification gate starts. `.env.example` says not to use the legacy `service_role` key; the admin script will read a new server-only variable named `SUPABASE_SECRET_KEY` (to be added to `.env.example` as a placeholder). If the credentials are still absent at that gate, the work stops there and presents one concise escalation. All local gates are unaffected.

### 2. Migration 0007 (reserved; recorded in `delivery/status.md`; rewritten 2026-10-13, never applied anywhere)

File pair: `packages/database/migrations/0007_cooking.sql` and `0007_cooking.down.sql`. Each is one transaction.

Up (all new objects):
- `public.cooking_records`: `id`, `household_id` (cascade), `recipe_version_id` (the recipe is derived from the version), `servings` 1 to 100, `cooked_at`, `created_by`, `idempotency_key`, `request_fingerprint` (64 characters), `created_txid xid8 not null default pg_current_xact_id()`, `undone_at`, `undone_by`, `unique (household_id, idempotency_key)`, `unique (id, household_id)`, `check ((undone_at is null) = (undone_by is null))`.
- `public.cooking_deductions`: `id`, `household_id`, `cooking_record_id`, `pantry_item_id`, `consume_event_id` (unique, references `inventory_events(id)`, cascade), `revert_event_id` (unique, nullable, set null), `unit` in g, ml, each, `before_value > 0`, `after_value >= 0`, `after_value < before_value`, `unique (cooking_record_id, pantry_item_id)`, composite foreign keys `(cooking_record_id, household_id)` to `cooking_records` (cascade) and `(pantry_item_id, household_id)` to `pantry_items` (cascade).
- `private.cooking_deductions_guard()` (before insert on deductions) and `private.cooking_integrity()` (deferred constraint triggers after insert or update on both tables), as described in "Design reopened". Neither is granted to any role.
- RLS on both tables; `revoke all ... from public, anon, authenticated`; `grant select` on both; `grant insert` on `cooking_deductions`; `grant insert` on every `cooking_records` column except `created_txid`, which only the database sets; `grant update (undone_at, undone_by)` on `cooking_records` and `grant update (revert_event_id)` on `cooking_deductions`; no delete. Policies: select for household members; insert for household members (records also require `created_by = private.current_profile_id()`, `undone_at is null`, and a readable recipe version through a subquery that runs under the caller's row-level security); update of a record only while not undone, and only to an undone state attributed to the caller; update of a deduction only while `revert_event_id is null`, and only to a non-null value.
- No existing table, column, policy, grant, constraint, or index is changed. `inventory_events` is untouched.

Down: drop `cooking_deductions`, `cooking_records` (their triggers go with them), and the two private functions. The `consume` and `correct` events that cooks wrote stay in the trail (history remains valid); the link from a cook to its events is lost. This rollback data loss is documented in the migration header.

Other files touched: `packages/database/src/schema.ts` (`cookingRecords`, `cookingDeductions`; the Drizzle schema is hand-maintained), `packages/database/test/rls.test.ts` (the private-function enumeration now lists the two trigger functions as never executable by `authenticated` or `anon`), and the new `packages/database/test/cooking.test.ts`.

Class A check against T008-A11: new tables and functions only; every trigger, policy, and grant is on a new table; no rewrite or backfill; no new `NOT NULL` on an existing table; no change to any existing policy, grant, or constraint; no household-boundary change; no destructive operation in the forward path; rollback tested locally (with cooks present, and a mid-failure run). Classified Class A. The Portfolio PM's audit and approval, recorded in `status.md` before any hosted apply, is the final ruling.

### 3. Domain (`packages/domain/src/cooking.ts`, pure, exact decimals)

- `InventoryEventType` gains `"consume"` in `pantry.ts`; `applyInventoryEvent` and replay already fold any non-`add` change, so replay equals the projection. `invertChange` already maps a consume to a `correct` inverse.
- `proposeDeductions(lines, items, baseServings, targetServings, system)` where `items` are `DeductionItem` (`PantryEntry` plus `expiryDate: string | null`, `createdAt: string`). Per line, in recipe order, with a running `remaining` per item so two lines for the same ingredient never over-allocate in the preview:
  - text lines: kind `none`.
  - candidates by linked ingredient id; name-only matches and archived items: listed with kind `not_selectable` (name-only) or excluded (archived).
  - deductible = linked, not archived, `confidence !== "estimated"`, numeric value greater than zero, convertible to the line's base unit.
  - requirement: scaled high end (T008-A6). Allocation order: earliest expiry, then oldest `createdAt`, then item id, no expiry last. Greedy: each item gives `min(remaining need, item remaining)`; exact decimals, so parts sum exactly to the line amount.
  - status: `deduct` (held covers the need; pre-selected), `short` (held is less; proposal is the amount held; not pre-selected), `uncertain` (candidates exist but none deductible; no proposal; not selectable), `none`.
- `mergeAllocations(list)`: sums by item id (rejecting mixed units for one item) and returns per-item totals sorted by item id. This is the first step of validation (T008-A13).
- `validateCook(totals, lockedItems)`: for each total, in order: item exists and is not archived, is deductible, unit matches the item's unit, total greater than zero, total not above the item's current value. Returns the per-item next quantity or a typed error (`not_found`, `archived`, `not_deductible`, `unit_mismatch`, `not_positive`, `exceeds_quantity`).
- `deductQuantity(stored, amount)`: returns the new `StoredQuantity` with value reduced (zero allowed, never negative), `issues` cleared, `originalText` regenerated like `adjustStoredQuantity`.
- `canonicalCookInput(versionId, servings, totals)`: the canonical string `versionId|servings|itemId:value:unit,...` with items sorted by item id and each value written as a plain decimal with no exponent and no trailing zeros (`1.0` and `1` give `1`; input values must match `^(0|[1-9][0-9]{0,11})(\.[0-9]{1,38})?$`, no leading zeros (up to 38 decimal places so an exact proposal such as a third of a cup round-trips)), hashed with SHA-256 in the API layer (domain stays free of Node APIs). The hash uses the final merged per-item totals. Mixed units for one item are rejected as `UNIT_MISMATCH`.

### 4. API contract (`packages/api/src/cooking.ts`; one owner, see Locks)

All procedures use `householdProcedure` (active session, household membership, one RLS-scoped transaction). Error messages are the existing token style; none carries data.

| Procedure | Input | Output | Notes |
| --- | --- | --- | --- |
| `cooking.preview` (query) | `{ recipeId, servings? }` | recipe title, `recipeVersionId`, servings, measurement system, `lines[]` (position, name, required text, kind, note, `allocations[]` with item id/name/display/base value+unit/expiry), `items[]` (current value/unit/display for referenced items), summary | Writes nothing. Recipe must be curated or the household's (else `NOT_FOUND`). |
| `cooking.confirm` (mutation) | `{ idempotencyKey: uuid, recipeVersionId, servings: int 1..100, allocations: [{ position 1..60, pantryItemId: uuid, value: decimal string, unit: g|ml|each }] (1..200) }` | `{ record, replayed }` | Single transaction; see 5. |
| `cooking.get` (query) | `{ id }` | record with deductions (item, before, after, amount display), `undone`, `canUndo`, `undoBlockedReason` | Powers the confirmation and undo screen only. |
| `cooking.undo` (mutation) | `{ id }` | `{ record, changed }` | All or nothing; repeated undo returns `changed: false`. |

Also changed (the only edit to `pantry.ts`): `pantry.undo` rejects (CONFLICT `USE_COOK_UNDO`) any event that a cooking deduction references as its consume event or its revert event, which covers both a cook's `consume` events and the `correct` events written by the cook undo (T008-A9). `cooking.ts` has its own event insert and item lock helpers, so the shared `recordEvent` and `lockItem` in `pantry.ts` stay unexported and unchanged. No other existing procedure changes; `shopping.*` is untouched (AC20).

Validation order (so each token is deterministic and testable): shape and size limits; `DUPLICATE_ALLOCATION` (same position and item twice); per-item merge and `UNIT_MISMATCH`; replay or key check (a replay succeeds even if the recipe version has since become unreadable); then the version is checked as readable and `BAD_POSITION` is raised; then after the locks, per item in id order: `NOT_FOUND`, `ARCHIVED`, `NOT_DEDUCTIBLE` (including a pair that is not a candidate for that line), `UNIT_MISMATCH` against the item's own unit, `AMOUNT_NOT_POSITIVE`, `EXCEEDS_QUANTITY`. The crafted overdraw of AC22 uses distinct positions, so it reaches `EXCEEDS_QUANTITY`.

Error tokens: `NOT_FOUND`; `BAD_REQUEST`: `AMOUNT_NOT_POSITIVE`, `UNIT_MISMATCH`, `NOT_DEDUCTIBLE`, `EXCEEDS_QUANTITY`, `BAD_POSITION`, `DUPLICATE_ALLOCATION` (same position and item twice); `CONFLICT`: `ARCHIVED`, `KEY_REUSED`, `NOT_LATEST`, `USE_COOK_UNDO`, `BUSY` (a lock wait timed out; safe to retry with the same key).

### 5. Transaction, locking, and idempotency model

`cooking.confirm`, inside the procedure's single transaction (isolation stays at the default READ COMMITTED; a test asserts `show transaction_isolation`; `set local lock_timeout = '5s'` is applied first and a lock wait timeout maps to `BUSY`):

1. Parse input and run the shape and duplicate checks. Look up an existing record for `(household, idempotencyKey)`. If found: same fingerprint returns it with `replayed: true` (also after an undo, and even if the recipe version has since become unreadable), a different fingerprint is `CONFLICT KEY_REUSED`; in both cases nothing is written.
2. Otherwise verify the recipe version is readable (curated or the household's, else `NOT_FOUND`) and each position exists in it; merge allocations per item (domain `mergeAllocations`); compute the fingerprint from the final per-item totals.
3. `insert into cooking_records ... on conflict (household_id, idempotency_key) do nothing returning *`. If a row comes back this request owns the key. If none came back, a concurrent request owns it: select it and handle as step 1. If that select also finds nothing (the other request rolled back in between), retry the insert once; if it still fails, throw an internal error. A concurrent same-key request blocks on the unique index until the first finishes: after a commit it returns the original result, after a rollback it takes over the key.
4. Lock every referenced pantry item `for update`, in ascending item id order, scoped by `household_id` (a missing or foreign id is `NOT_FOUND`).
5. On the locked rows apply the validation order above. Any failure throws and rolls back the cooking record insert, so a failed attempt leaves nothing and the key stays reusable.
6. Take `now = new Date()` after the locks are held. For each item in id order: update the row (new quantity, `updated_at = now`), insert one `consume` event (before and after from `diffItemState`, explicit `occurred_at = now` and `created_at = now`) and one `cooking_deductions` row for it. At commit the database verifies the whole cook (see "Design reopened"). (Postgres `now()` is the transaction start time, so the timestamps must be set explicitly.)
7. Return the record DTO.

`cooking.undo`: select the record `for update` (household-scoped, else `NOT_FOUND`); if `undone_at` is set return `changed: false`; load its `consume` events through its deductions; lock the items ascending; require per item: not archived, the item's most recent event (by `occurred_at`, `created_at`, then id, descending) is this cook's consume event, and the current stored quantity equals that event's after value; otherwise throw (`NOT_LATEST` or `ARCHIVED`) and nothing changes. Then per item write a `correct` event (inverse of the consume, `reverts_event_id` set, explicit timestamps taken after the locks), restore the exact before quantity, link the correction as the deduction's `revert_event_id`, and set `undone_at` and `undone_by`; the database verifies at commit that every deduction is reverted and every quantity restored. The same `lock_timeout` and `BUSY` mapping apply.

Lock order is always: the cooking record (own insert or the target of undo) first, then items in ascending id. Two confirms with different keys touching the same items serialize on the item locks; undo and confirm use the same item order, so no deadlock cycle exists.

### 6. Authorization model

- Procedures: `householdProcedure` only; anonymous and expired sessions fail in `requireActiveSession`; users without a household get `FORBIDDEN` from `resolveHouseholdAccess`.
- Every query is scoped by the caller's `household_id` and RLS applies on top. Cross-household record, item, or version ids give `NOT_FOUND` with no data.
- `cooking_records` and `cooking_deductions` have RLS, no `anon` or `PUBLIC` grants, no delete grant, and update grants limited to the undo columns. Composite foreign keys keep deductions in their cook's household and on that household's items, the `cooking_records` insert policy requires a readable recipe version, and the deferred integrity triggers make a direct write that does not match the real pantry and event trail impossible to commit, subject to the residual risks R1 to R3 in "Design reopened" (AC23).
- Household deletion cascades to `cooking_records` and `cooking_deductions` (and `inventory_events`) through the household foreign keys.
- No new network call, no logging of pantry or recipe contents; failures log codes only.

### 7. Client (web)

New page `apps/web/app/(app)/recipes/[id]/cooked` (review) and `apps/web/app/(app)/cooking/[id]` (confirmation and undo), modeled on the existing `/recipes/[id]/shop`; paths are finalized against the existing route layout in the implementation. A new idempotency key is generated when the review page opens and reused for retries. The confirm button is disabled while saving; the selection and edits are kept on any failure; amounts are shown in the user's measurement system and sent in base units. "I cooked this" links are added to the recipe detail and suggestion views. Rules stay in `packages/domain`; the client only renders the server's proposal and sends selections.

### 8. Test seams

- Domain: pure functions with table-driven tests and property tests (proposals never exceed what is held; merged totals equal the sum of parts; fingerprint stable across different line splits with equal totals).
- API and database: `createTestDb()` (PGlite) with `createCaller`, as in `shopping.test.ts`, covering AC1 to AC22 including row-count proofs, cross-household denial for every procedure, a `boundary.test.ts` entry for each new procedure, RLS and grants assertions, migration forward, rollback, and mid-failure tests, and the replay equals projection invariant.
- PGlite limitation: it has one connection and serializes transactions, so local tests prove serial semantics (second identical request returns the original; unique conflict path; lock-order code paths) but cannot show true parallel contention. True concurrent evidence (two separate connections confirming with one key, concurrent undo against undo or an edit) is a Hosted Verification item.
- Component tests (Vitest and Testing Library, as for the shop review) and Playwright signed-out checks; axe on the new pages.
- Hosted concurrency (cannot be shown on PGlite): a Release Manager script opens separate real connections using the direct `DATABASE_URL`, each through `withUserScope` as role `authenticated` with the test identity's claims. Deterministic interleavings: connection A holds the item lock (open transaction plus `pg_sleep`), connection B is shown blocked via `pg_locks` or `pg_stat_activity`, then released; repeated for N = 20 iterations with zero `40P01` (deadlock) errors. Cases: same-key race (one record, loser returns the original); undo versus undo; undo versus a pantry edit of an affected item; a first request that rolls back and frees the key. Exact before and after row counts for each case.
- Additional local tests required by review: cook-undo `correct` events carry the link and are blocked by `pantry.undo`; undo refusal when quantity no longer equals the consume's after value; rollback frees the key (fails with `EXCEEDS_QUANTITY`, zero records, same key succeeds); isolation assertion; defensive no-row branch via a stubbed insert; fingerprint equality read from `cooking_records.request_fingerprint` (64 hex characters) and through replay-versus-`KEY_REUSED`; crafted-overdraw fixture is a private recipe created through `recipes.create` with three lines linked to one ingredient; direct-SQL checks that `authenticated` cannot clear or re-attribute `undone_at`, cannot insert a record for an unreadable version, and cannot delete; Drizzle schema matches the migration; down migration succeeds with cook events present.
- Hosted: the Q-TESTACCT procedure above with exact before and after counts.

### 9. Failure modes

| Failure | Behavior |
| --- | --- |
| Preview request fails or is slow | Loading then error with retry; nothing saved |
| Confirm fails (network or server) | Selection and edits kept; button re-enabled; retry reuses the same key |
| Confirm response lost after success | Retry with the same key returns the original record, no second deduction |
| Pantry changed since preview | `EXCEEDS_QUANTITY` or `ARCHIVED`, whole confirm rejected, message to refresh and review again |
| Crafted overdraw across lines | Merged per-item total checked against the locked quantity; rejected (AC22) |
| Same key, different payload | `KEY_REUSED`; nothing applied |
| Undo after later edits or archive | Refused with explanation; nothing changes |
| Item-level undo on a cook's event | `USE_COOK_UNDO` pointing to the cook undo |
| Household deleted | Cooking rows cascade away |
| Migration fails midway | One transaction: nothing remains |

### 10. Residual risks and notes

- Idempotency keys are never expired in Phase 2 (small unbounded growth).
- `occurred_at` ordering uses application time taken after the locks are held; tie-breaking by `created_at` then id keeps the order deterministic. A pre-existing weakness of `pantry.undo` ordering by timestamp is not changed here.
- Concurrency cannot be exercised on PGlite; hosted verification closes that gap.
- Hosted Verification depends on credentials being provisioned (section 1).

## Implementation status

Implemented 2026-10-13 on branch `claude/relaxed-bell-igb0db` (Implementation gate): migration `0007_cooking.sql` and `.down.sql`; Drizzle schema; `packages/domain/src/cooking.ts` (`proposeDeductions`, `mergeAllocations`, `canonicalCookInput`, `validateCook`, `deductQuantity`, `consume` event type); `packages/api/src/cooking.ts` (`cooking.preview`, `confirm`, `get`, `undo`); the `pantry.undo` guard; web pages `/recipes/[id]/cooked` and `/cooking/[id]` with an "I cooked this" link on the recipe; tests at every layer. `packages/api/src/shopping.ts` has no changes (AC20).

Local results at the Implementation gate: `pnpm check` passes; `pnpm test` passes (domain 303, database 37, API 181, web 104, after the review fixes); `pnpm build` passes; Playwright 17 passed (run with a temporary local config that points at the sandbox's Chromium; the committed config is unchanged and CI installs its own browser).

Design amendments made during implementation (all within the approved scope; none weakens a criterion):

- T008-IA1. **Transaction rollback fix in `packages/api/src/trpc.ts`.** tRPC's `next()` returns a failed result instead of throwing, so `authedProcedure` committed the transaction even when a procedure failed after writing. The design's guarantees (a failed attempt leaves nothing and frees the key, AC10, AC13) depend on rollback, so a failed result now rolls the transaction back and is returned unchanged. This is a shared change and affects every procedure; previously all other procedures validated before writing, so none relied on the old behavior, and the full suite passes. Regression test: `packages/api/test/transaction.test.ts`. Reported to the Portfolio PM as a latent defect.
- T008-IA2. Decimal input allows up to 38 decimal places (see Design note 3).
- T008-IA3. Validation order places the replay check before the version-readability check (see Design note 4).
- T008-IA5. Review findings fixed at the Implementation gate: any lock timeout in confirm or undo (including the key claim and the item updates) maps to the retryable `BUSY`; the undone-cook wording is "Was {after}, back to {before}"; a Refresh action reloads the pantry check (and says it discards edits); proposals are cut to 38 decimal places (never rounded up) so they always pass input validation. Tests added for each.
- T008-IA6. Independent QA fixes: `validateCook` refuses an amount so small that subtracting it changes nothing at 40 significant digits (new token `AMOUNT_TOO_PRECISE`, QA-1), and `mergeAllocations` validates the plain-decimal pattern itself instead of relying on the API layer alone (QA-3). Both QA tests that proved the findings now run as ordinary tests. Rounding at the 40th significant digit for ordinary amounts (for example a third of a cup against a litre) is the platform's established precision and is not refused.
- T008-IA4. `.env.example` gains a placeholder `SUPABASE_SECRET_KEY` for the Release Manager's hosted verification script.

Known limits: events from other pantry paths use the Postgres transaction start time while a cook's events use application time taken after the locks; a clock difference can only make undo refuse (it fails safe), and hosted verification checks it. PGlite is single connection, so true parallel contention, deadlock freedom, and lock-wait behavior are Hosted Verification items; the Q-TESTACCT credentials are a Hosted Verification precondition; no manual screen-reader session has been run (axe scans and keyboard tests cover the new pages).

## Design review

History note: rows 1, 6, and 7 below describe the superseded link-column design; see "Design reopened" above for the current design. The reopened design is reviewed in "Design review 2" below once complete.

Independent QA testability review of the Design/Architecture gate (fresh read-only reviewer session; it did not write the design and will not implement it). Verdict: Pass with changes. All findings are resolved in the design note and acceptance criteria; no criterion was weakened.

| # | Severity | Finding | Resolution |
| --- | --- | --- | --- |
| 1 | High | Cook-undo `correct` events were not blocked from item-level undo | Cook-undo events carry `cooking_record_id`; `pantry.undo` rejects any linked event; AC15 extended |
| 2 | High | `now()` is transaction start; timestamps and `recordEvent` signature unspecified | Explicit timestamps taken after locks; `cooking.ts` has its own helpers, `pantry.ts` edited only for the undo guard; T008-A2 and T008-A5 clarified |
| 3 | Medium | Rollback branch of the key race, impossible no-row branch, isolation assumption | Design 5 steps 1 to 3, isolation assertion, AC13 clause and test |
| 4 | Medium | A stalled first request makes a same-key retry hang | `lock_timeout` 5 s mapped to retryable `BUSY` |
| 5 | Medium | Fingerprint canonicalization, merge error token, validation order, fixture, observability | Canonical decimal form, token and order specified, fixture and fingerprint observation required |
| 6 | Medium | Class A status of the composite foreign key; Drizzle schema and tests | Ruling recorded (T008-A11 permits it; Portfolio PM audit is final); schema.ts and drift and down-order tests listed |
| 7 | Medium | Recipe and version could be mismatched; unreadable version insertable | `recipe_id` dropped (derived from the version); insert policy requires a readable version |
| 8 | Low | Update policy could clear or re-attribute the undone mark; replay after version becomes unreadable | Update policy constrained; replay check runs before version readability |
| 9 | Medium | Concurrency has no local evidence; hosted plan thin | Deterministic hosted interleavings with `pg_locks`, N = 20, zero deadlocks, four named cases |
| 10 | Low | Network, log, and mid-migration failure mechanisms unnamed | Stubbed `fetch` and socket spy, logger spy, failing-statement technique in AC19 and AC21 |

## Design review 2 (reopened gates, 2026-10-13)

Independent Technical Lead review of the integrity redesign, from a fresh reviewer session that wrote none of it. It attacked the invariants with scratch PGlite scripts. Verdict at `1b9841c`: Design/Architecture Approve (after two wording fixes, made), Implementation Approve. Class A confirmed.

| # | Severity | Finding | Resolution |
| --- | --- | --- | --- |
| 1 | High | `SET CONSTRAINTS ALL IMMEDIATE` lets a caller force the check early and then re-edit the pantry in the same transaction | Claim narrowed (AC23 scope, R1); a trigger on `pantry_items` would be Class B; pinned by a test; for the Portfolio PM to accept |
| 2 | Medium | After commit, the pantry and ordinary events can still be edited directly; raw-SQL undo does not enforce "latest event" | Recorded as R2 (pre-existing Task 004 architecture); pinned by a test |
| 3 | Medium | Events are caller-written: two cooks can claim one transition; an earlier ordinary consume event can be claimed | Recorded as R3 |
| 4 | Medium | Six mutants of the check survived the tests | Tests added; five now killed, the sixth (`e.household_id` match) is redundant with RLS and the composite keys, and the revert-link clause is covered by the guard and update policy |
| 5 | Low | `created_txid` insertable by clients | Column-level insert grant excludes it; not in the Drizzle schema; permission test |
| 6 | Low | Malformed payload gives a raw cast error | Safe (the transaction aborts); a test pins the rejection |
| 7 | Low | Cascade choices, rollback with cooks present, xid8 availability | Safe; tested with cooks present; Postgres 13 or later is required and must be confirmed on the hosted project (hosted item) |
| 8 | Docs | Two statements claimed more than R1 to R3 allow | Corrected |

Technical Lead dispositions: QA-2 is resolved for the named cases (a cook without matching events, an undo without restore, a cleared or partial undo, deductions added to an existing cook), with R1 to R3 as accepted-pending-Portfolio-PM residual risks.

## Specification review

Independent reviewer (fresh context, did not write the spec). Verdict: Pass with changes. All findings resolved in this file.

| # | Severity | Finding | Resolution |
| --- | --- | --- | --- |
| 1 | High | Domain event type lacks `consume`; undo event type and item-level undo unspecified | Scope text, T008-A2, T008-A9, AC12, AC15 |
| 2 | High | Undo ordering, one-event-per-item, revert linkage, archived items, concurrency | T008-A2, AC12, AC15, AC15a |
| 3 | High | Fingerprint, unique-violation race, household key scope, retry after undo | T008-A3, AC13 |
| 4 | Medium | Row locks, archived or removed items and versions, double-click | T008-A4, AC13, AC14 |
| 5 | Medium | Name-only matches, zero quantity, ranges, counts, rounding, short totals | T008-A10, AC7, AC8, AC8a |
| 6 | Medium | Export/deletion claim unverified; AC19 hard to verify | T008-D2, AC19, follow-up |
| 7 | Medium | Class A conditions for the `inventory_events` link; down migration | T008-A11 |
| 8 | Medium | Delegation line must match the gate wording | T008-D3 |
| 9 | Medium | T008-D1 partly ordinary | T008-D1 split into already-decided and decided here |
| 10 | Low | Default labels, missing section, gate log format | T008-A labels, this section, gate log |
| 11 | Low | "Record view" vs no history browser | Scope text, T008-D2 |
| 12 | Low | Plan deviation on uncertain lines | T008-A12 |

## Claude implementation prompt

```text
Implement only this task. First read CLAUDE.md, docs/00-index.md,
docs/delivery/status.md, this file, and the related documents listed above.
Decisions T008-D1 to T008-D3 must be approved or amended by the founder, and the
Design/Architecture gate must pass, before coding. Summarize assumptions and
affected files. Reuse packages/domain (conversion, scaling, matching, pantry
events); do not duplicate rules in clients. Do not touch the shopping-list
endpoint. Do not create or apply a migration without the reserved number, the
recorded migration class, and the approvals in docs/delivery/phase-gates.md.
Make the smallest coherent change that satisfies every acceptance criterion. Run
relevant checks and finish with the consolidated report defined in
docs/delivery/phase-gates.md.
```

## Independent QA

Owner: Independent QA Engineer session (did not write the implementation or its
tests). Approver: a separate Technical Lead reviewer session that implemented
neither the feature nor the QA evidence (the owner does not approve its own gate).

Status: Gate 5 was passed at `5b89096` and then REOPENED because the Portfolio PM withheld
approval of migration 0007 (QA-2 reclassified Medium, migration rewritten, `apps/web/lib/trpc-client.ts`
changed). The evidence below is for the FINAL PRODUCT COMMIT `429f651` on `claude/relaxed-bell-igb0db`.
Product code is frozen at `429f651`. QA changed no product source, migration, or existing test. The
QA files added since `429f651` (two new test files, this section, and the hosted script) are
committed at `17cb3db`, the head commit the approver reran. Earlier history: `36e805c`,
re-verified at `b16eacf`, approver reruns at `5b89096`. The Implementation status text above was
treated as a claim; every row below was rerun by QA.

### Check results (fresh at 429f651, forced past the Turborepo cache)

| Check | Result |
| --- | --- |
| `pnpm check` (ESLint, tsc via Turborepo, Prettier) | Pass. ESLint exit 0; typecheck passes in all packages; Prettier "All matched files use Prettier code style" (also with QA's new files) |
| `pnpm test` (forced) | Pass at 429f651 before QA's new files: domain 324 (15 files), database 61 (3 files), API 216 (8 files), web 113 (8 files); 0 failures, 0 expected fails. With QA's two new files: domain 324, database 96 (4 files), API 223 (9 files), web 113; 0 failures |
| `pnpm build` (forced) | Pass. `/cooking/[id]` and `/recipes/[id]/cooked` present |
| Playwright, all tests (temporary sandbox config pointing at the sandbox Chromium, `CI=1`, then deleted) | Pass. 17 of 17 passed. Temporary file removed; `git status` shows only QA's new files |

### Scope review (at 429f651; diffs 2908e80..429f651 and 36e805c..429f651 read in full)

- `git diff 36e805c..HEAD -- packages/api/src/shopping.ts`: empty (AC20). Task 007 tests unchanged and green.
- Migration 0007 is two files only. It was never applied: no migration runner, script, or hosted credential exists or was used; `delivery/status.md` records it as not applied. Hosted preflight in the script checks for both new tables, both functions, and all three triggers.
- Secrets: only the empty placeholder `SUPABASE_SECRET_KEY=` in `.env.example`; a pattern search of the added lines found no key, token, password, connection string, or JWT.
- Network, logs, analytics: no `fetch`, XHR, WebSocket, beacon, analytics, `console.*`, or logger call in added non-test code. The AC19 spy test passes.
- Migration SQL review (fresh eyes): strictly additive (2 tables, 2 functions in the existing `private` schema, 3 triggers on the new tables, policies and grants on the new tables only). Both functions run with invoker rights and a fixed `search_path`; execute is not granted to `authenticated` or `anon` (catalog test). `created_txid xid8 default pg_current_xact_id()` is excluded from the column-level insert grant; the guard compares it to the current top-level transaction, which a client cannot choose and which savepoints do not change. No delete or truncate grant. Down migration drops tables before functions, keeps events.
- API review: `cooking.confirm` inserts the consume event, then its deduction, in the same transaction; `cooking.undo` inserts the correct event, sets `revert_event_id`, then marks the cook; `pantry.undo` now blocks any event a deduction references (consume or revert). `trpc.ts` rollback fix (T008-IA1) is still in effect. No issue found that the Technical Lead review missed. One design note (not a finding): two cooks of the SAME item in one transaction cannot commit because the first no longer matches the pantry; the API never does this.

### Traceability matrix

Commit for every row: `429f651` (all rows rerun by QA at this commit; QA-authored tests and docs were added in the head commit `17cb3db`, which the approver reran in full). A separate session reviewed the earlier QA files at `5b89096`; the two new files need the same review. "Own" means a QA-authored test in `packages/api/test/qa-cooking.test.ts` (API), `packages/domain/test/qa-cooking.test.ts` (Dom), `packages/api/test/qa-cooking-integrity.test.ts` (Int API), `packages/database/test/qa-cooking-integrity.test.ts` (Int DB) or `apps/web/test/qa-cooking-ui.test.tsx` (Web). Implementer tests are named by file: `cooking.test.ts` in the api, domain, database, or web package as stated.

| AC | Statement (short) | Evidence (rerun by QA) | Commit | Result |
| --- | --- | --- | --- | --- |
| AC1 | 3 cups held, 2 cups needed: proposed exactly 2, pre-selected, reason, pantry unchanged | api `cooking.test.ts` "proposes the scaled amount, pre-selected, and writes nothing (AC1, AC2)"; domain `cooking.test.ts` "proposes the scaled amount, pre-selected, when the pantry holds enough (AC1)" | 429f651 | Pass |
| AC2 | Preview writes no rows | api "...writes nothing (AC1, AC2)" (row counts); own API "previews write nothing, for archived private recipes too, and keep working at 1 and 100 servings" | 429f651 | Pass |
| AC3 | 1/3 cup at 4 is exactly 1/2 cup at 6; recompute from exact amounts | api "recomputes from exact scaled amounts when servings change (AC3)"; domain AC3 test; own Dom "scales exactly: 1/3 cup for 4 is 1/2 cup for 6, and 100 servings stays exact" | 429f651 | Pass |
| AC4 | ml vs cups exact and shown in user's system; mass vs volume uncertain | api "labels a short pantry... (AC4, AC6)" and "describes a cook in the user's measurement system"; domain "converts within a dimension and never across mass and volume (AC4)"; own API "shows US and metric display, and the same stored amounts"; own Dom "makes no mass-to-volume conversion without a density" | 429f651 | Pass |
| AC5 | Short pantry: amount held, labeled, not pre-selected, never negative | api AC5 test; domain "proposes only what is held when the pantry has less (AC5)"; own Dom seeded sweep (150 pantries) and own API "never negative" seeded sequence (60 requests) | 429f651 | Pass |
| AC6 | Approximate, unknown, incomparable: no proposal, not selectable, confirm rejects | api "refuses approximate, unknown, estimated, and name-only items and unrelated pairs (AC6)"; domain AC6 tests; own API "refuses archived, estimated, zero-quantity, and pair-mismatched items"; own Dom "refuses archived, estimated, unknown, zero, and unitless items" | 429f651 | Pass |
| AC7 | Allocation order, exact sums, remainder to last, short drains in order | api "orders items by expiry and ignores archived and other households' items (AC7, AC8)"; domain "Allocation across items (AC7)" group (6 tests); own API "allocates earliest expiry, then oldest created, then id; no expiry last"; own Dom "splits thirds across items so the parts add back to the exact scaled amount" and seeded sum sweep | 429f651 | Pass |
| AC8 | Text, archived, quantity 0, name-only: no deduction; name-only listed not selectable | domain "proposes nothing for text lines, archived items, empty items, or missing items (AC8)"; api AC7/AC8 test; own Dom "ignores archived and zero items, and name-only matches are never allocations"; web "lists lines that cannot be deducted with a reason, and gives them no checkbox" | 429f651 | Pass |
| AC8a | Range covered at low end only: held amount, labeled, not pre-selected; count in dozens exact | domain "deducts the high end of a range, and a range covered only at the low end is short (AC8a)" and "handles counts and dozens exactly (AC8a)"; own API "handles ranges, dozens, and thirds exactly" (3 each vs 2-4 is short, 1 dozen vs 3 eggs deducts 3 each) | 429f651 | Pass |
| AC9 | No confirmation, nothing saved | web "shows loading, then pre-selected exact lines and says nothing is deducted until confirmed" (confirm never called); own Web "unchecking every line leaves nothing to send"; api atomicity rows (AC10) | 429f651 | Pass |
| AC10 | One transaction, all or none | api "is all or nothing when one of several items is invalid (AC10)"; `transaction.test.ts` "roll back every write when a procedure fails"; own API "every failure kind frees the key and leaves zero records" (7 failure kinds, including a valid first item then an invalid second) | 429f651 | Pass |
| AC11 | Edited amounts: used; above held, zero, negative, non-numeric, other dimension rejected with message | api "applies an edited amount and rejects invalid edits with nothing applied (AC11)"; own API "rejects malformed numbers at the API edge" (25 crafted strings), "rejects wrong-unit tampering for every base-unit pairing", "allows an upward edit only up to the quantity held, exactly at the boundary"; web "uses an edited amount, and explains a wrong unit, zero, or text without sending"; own Web "converts an edited metric amount to base units and refuses cross-dimension or empty edits" | 429f651 | Pass |
| AC12 | One consume event per item, linked, before/after; replay equals projection | api "deducts exact amounts, writes one linked consume event per item, and replays to the same state (AC10, AC12)"; domain "the consume event replays..."; own API "cook, undo, cook again: the event trail replays to the stored state" and "accepts 200 valid allocations at the maximum and merges them to one exact event" (60 lines to one event); Int API "confirm writes one deduction per item that matches its consume event and the pantry; replay writes nothing" (deduction rows join to events and pantry); the link is now `cooking_deductions`, the `cooking_record_id` column no longer exists | 429f651 | Pass |
| AC13 | Idempotency: same key and payload once; different payload rejected; new key new cook; household scope; after undo; concurrent; rollback frees key | api "Idempotency (AC13)" group (5 tests); own API "same key in another household with a different payload is simply a new cook there", "a replay with a different servings count, version, or unit is KEY_REUSED, even after undo", "every failure kind frees the key", "many concurrent different-key cooks of one item never overdraw it" (12 requests, exactly 3 apply) | 429f651 | Pass (local) + hosted item H1 (true parallel same-key race) |
| AC14 | Stale preview or archived item rejected; unreadable version denied | api "rejects when the pantry changed or the item was archived after the preview (AC14)"; api "rejects bad positions, duplicate pairs, mixed units, and unreadable versions"; boundary "returns not found when A requests B's record ids" | 429f651 | Pass |
| AC15 | Undo restores exact prior quantity with one correct event per item; refusals; repeat no-op; item-level undo blocked | api "restores exact quantities with linked correct events, is repeatable, and blocks item-level undo"; "is refused... changed afterward"; "is refused... archived afterward"; own API "restores every stored quantity column exactly, not just the number" (full row equality), "is refused after an edit, an edit back to the same number, or an archive then restore", "two cooks of one item", "undo of a cook to zero and of a multi-item cook restores everything, once", "item-level undo cannot be used to undo a cook, nor the cook's undo", "a cook undo when one of two items is intact and the other changed changes neither"; Int API "undo links every deduction to its correct event, restores exactly, and a replay after undo changes nothing" and "item-level undo is blocked for both a cook's consume event and its correction, by deduction reference"; Int DB "QA integrity: forged and replaced undos" group (7 tests) | 429f651 | Pass |
| AC15a | Concurrent undo vs undo, undo vs edit serialize by item row locks, no deadlock | api "serializes two undos of one cook so exactly one applies (AC15a, serial semantics)" (PGlite is one connection) | 429f651 | Pass (local) + hosted item H1 (real connections, zero 40P01) |
| AC16 | Cross-household denial for every procedure; signed-out, expired, no household; anon and other household denied by RLS; composite FK | boundary.test.ts entries for the 4 procedures (signed-out, expired, B's ids NOT_FOUND, B data unchanged); database `cooking.test.ts` RLS, anon, FK groups (10 tests); own API "answers signed-out and expired callers before looking at the input, and no-household users with FORBIDDEN", "returns NOT_FOUND with the same message for another household's ids as for unknown ids", "rejects a foreign item id inside the caller's own recipe", "QA: cooking_records and inventory_events under direct SQL" (7 tests incl. anon every operation, delete, other columns, undone mark, composite FK, catalog ACL with no PUBLIC or anon); Int DB "cross-household references are refused in every direction" and "anon has no access to either table, any column, or any operation" | 429f651 | Pass (local) + hosted item H2 (same checks on the hosted database) |
| AC17 | Empty, loading, error with retry, offline, permission-denied states; selection kept; confirm disabled while saving; polite announcements | web "CookReview" group: loading, "keeps the selection and edits on failure...", "explains a pantry that changed, a busy pantry, and disables the button while saving", "handles not-found, expired sessions, and offline with retry"; "CookConfirmation" group; own Web "shows the denied state on the review page", "...on the confirmation screen", "keeps the selection and edit when the confirm itself is denied or the session expires", "shows an honest empty state", "a double click or Enter-spam sends one request while saving" | 429f651 | Pass (local) + hosted item H3 (real Chrome: slow network, offline) |
| AC18 | Labels, real list, status by text, keyboard end to end, axe clean | web "is fully keyboard operable", "has no detectable accessibility violations", confirmation "...has no accessibility violations"; own Web "conveys short and cannot-deduct status as text, not only as color", empty-state axe scan | 429f651 | Pass (local) + hosted item H3 (browser axe) and open item H4 (manual screen reader not run) |
| AC19 | No pantry/recipe/cook data in logs or analytics; no network call; cascade on household delete | api "writes no logs and makes no network calls on the cooking paths (AC19)" (console spies, stubbed fetch, socket spy); database "cascades cooking records and their linked events"; own API "a household delete removes its cooking rows and nothing of another household"; QA diff review of added code (no console, fetch, analytics) | 429f651 | Pass |
| AC20 | Shopping untouched | `git diff main -- packages/api/src/shopping.ts` is empty; shopping API and UI test files unchanged and green | 429f651 | Pass |
| AC21 | Migration reversible, RLS, explicit grants, household-scoped FKs, mid-failure leaves nothing | database "migration 0007" group: additive, "rolls back cleanly even with cook events present, keeping the events", "leaves nothing behind when it fails part-way", "matches the Drizzle schema"; grants and anon tests; own API catalog ACL test; QA read of the SQL (one transaction each, no drop, no existing policy or grant changed); Int DB "cannot turn the triggers off: replica role, disable trigger, drop trigger, drop function", "the trigger functions cannot be called or executed by authenticated or anon"; QA re-read of the rewritten SQL and the implementer's "is strictly additive", "rolls back cleanly even with cooks present", "leaves nothing behind when it fails part-way" tests | 429f651 | Pass (local) + hosted item H5 (preflight, apply, hosted RLS and grants) |
| AC22 | Crafted multi-line overdraw rejected; combined within quantity writes one event; same fingerprint for different splits | api "rejects an overdraw built from several individually valid lines, and merges valid ones into one event (AC22)"; domain "rejects an overdraw built from several individually valid lines (AC22)" and "gives the same fingerprint input however the lines were split"; own Dom "is stable under any permutation and any split of the same totals"; own API "two lines for one ingredient share one balance" (crafted overdraw rejected); web "blocks a selection that together uses more than an item holds" | 429f651 | Pass |
| AC23 | Direct authenticated SQL: forged cook or undo cannot commit; no deductions added later, reused, or pre-reverted; undo mark cannot be cleared, replaced, re-marked, attributed; other household denied; complete cook and undo commit; normal confirm, replay, undo atomic | Implementer database `cooking.test.ts` groups "a forged cook cannot commit", "a forged undo cannot commit, and a done undo cannot be changed", "every part of the commit-time check is exercised" (positive control included); Int DB (35 tests): positive controls, "forged cooks" (event of another item, unit disagreements, negative and zero values, non-numeric and empty payloads, archived item, later deduction through savepoint and upsert, reused consume and revert events, cross-household in every direction, created_txid), "forged and replaced undos" (alone steps, wrong item, wrong event, wrong value, partial undo, cleared or replaced or re-marked, shared revert event, wrong attribution, upsert), "SET CONSTRAINTS and privilege tricks"; Int API (7 tests): atomicity with injected commit-time failures for confirm and undo, key freed, mid-request error rolls back deductions | 429f651 | Pass (local) + hosted item H2, H8 (R1 to R3 stay as residual risks awaiting Portfolio PM acceptance) |

Summary: 25 criteria (AC1 to AC23 plus AC8a and AC15a). 18 Pass. 7 Pass (local) + hosted item (AC13, AC15a, AC16, AC17, AC18, AC21, AC23). 0 Fail. 0 without evidence. AC23 is scoped by the criterion itself to ordinary transactions; R1 to R3 below are outside it.

### QA-authored tests (new files need review by a separate session before they count as evidence)

| File | Tests | Result at 429f651 |
| --- | --- | --- |
| `packages/api/test/qa-cooking.test.ts` | 35 (crafted confirm requests 9, idempotency edges 4, undo edges 7, never negative 1, preview display and ordering 5, authorization 2, direct SQL 7). The delivery lead patched it minimally for the redesign; QA reviewed each edit: the removed `cooking_record_id` column is replaced by `cooking_deductions` joins, the QA-1 test now requires exactly `AMOUNT_TOO_PRECISE` with nothing written, and the QA-2 test now asserts the forged mark is refused and the normal undo still works. The edits strengthen, not weaken, the assertions | 35 pass |
| `packages/domain/test/qa-cooking.test.ts` | 20 (merge and fingerprint 5, validateCook and deductQuantity 4, proposals 6, no-op guard and plain-decimal re-verification 5) | 20 pass |
| `apps/web/test/qa-cooking-ui.test.tsx` | 8 (denied, signed-out, expired, empty, double click, metric edit, status as text) | 8 pass |
| `packages/database/test/qa-cooking-integrity.test.ts` (new) | 35 (positive controls 4, forged cooks 10, forged and replaced undos 7, SET CONSTRAINTS and privilege tricks 5, residual risks R1 to R3 pinned 9) | 35 pass |
| `packages/api/test/qa-cooking-integrity.test.ts` (new) | 7 (confirm and undo write matching deductions, replay and undo atomic, injected commit-time failures, mid-request error, get reads deduction rows) | 7 pass |

Deterministic: fresh household per group, fixed LCG seeds, no sleeps. The failure-injection triggers exist only in the throwaway test database. I verified by logging that the direct SQL rejections fail for the intended reason (for example "does not match its pantry events", "deductions can only be added in the transaction that creates", "permission denied", "must be owner", unique violations), not by accident.

### Findings log

No Critical or High finding. QA-2 is Medium and resolved for the named cases; the residual risks R1 to R3 are awaiting Portfolio PM acceptance. QA tried to break R1 to R3 further than the Technical Lead review and found no bypass beyond them (details below). Behaviors confirmed correct on purpose: overdraw across lines, key reuse after undo, rollback frees the key, item-level undo guard on both cook events, undo refusal after edits, exact full-row restore on undo, never-negative quantities in randomized sweeps, 200-allocation maximum, identical NOT_FOUND answers across households, anon and PUBLIC denial, triggers that clients cannot disable.

| ID | Severity | Finding | Steps to reproduce | Expected fix | Status |
| --- | --- | --- | --- | --- | --- |
| QA-1 | Low | A crafted tiny amount was rounded away at 40 significant digits, giving a cook that deducted nothing and could not be undone | Own API test "never records a deduction that changed nothing (QA-1)" | Refuse a no-op deduction | Verified fixed at b16eacf and again at 429f651 (`AMOUNT_TOO_PRECISE`, nothing written); domain probes at five quantity sizes and 38 magnitudes |
| QA-2 | Medium (reclassified from Low by the Portfolio PM audit) | Direct authenticated writes could forge a cook, a consume event link, or an undo mark without matching pantry changes | Originally: `update cooking_records set undone_at = now(), undone_by = <me> where id = <cook>` committed with the pantry still deducted | Database-enforced integrity | Resolved for the named cases at 429f651 (no deductions, wrong event, wrong item, wrong unit or amounts, pantry not reduced, later or reused or pre-reverted deductions, partial or missing or replaced undo, wrong attribution, cross-household): all refused at commit in tests Int DB. Residual R1 to R3 below |
| R1 | Medium (residual, design boundary) | `SET CONSTRAINTS ALL IMMEDIATE` forces the commit-time check early; the pantry can then be re-edited in the same transaction. Demonstrated for a cook and for an undo | Int DB "R1: forging an UNDO by forcing the check early, then putting the pantry back": `begin; <complete undo writes>; set constraints all immediate; update pantry_items set quantity_value = '400' where id = <item>; commit;` leaves the cook marked undone with the pantry not restored. Forcing it BEFORE writing cannot create a cook without deductions (tested) | Class B trigger on `pantry_items`, or route pantry writes through functions | Open, awaiting Portfolio PM acceptance. Self-inflicted, own household only, equals a direct pantry edit |
| R2 | Medium (residual, pre-existing architecture) | After commit the pantry and ordinary events remain directly editable; a raw-SQL undo ignores the latest-event rule | Int DB "R2": update the item to 777 after the cook, then a complete raw undo commits | Same as R1 | Open, awaiting Portfolio PM acceptance |
| R3 | Low (residual) | Events are caller-written: two cooks can claim one transition; a cook can claim an earlier ordinary consume event; the claimed `before` is not compared with the item's history; extra payload fields, JSON numbers, huge values (10^60), a false `cooked_at`, and event columns that disagree with the payload are accepted | Int DB "R3" group (5 tests), each a committed forged cook | Same as R1, and cannot be fully closed even then | Open, awaiting Portfolio PM acceptance |
| QA-3 | Low | Domain `mergeAllocations` accepted exponent, hex, and signed strings | Own Dom test | Plain-decimal pattern in the domain | Verified fixed at b16eacf and 429f651 |
| QA-4 | Low | Wording: a bare number such as "6" has no unit and is shown as "has no amount" | Pantry "Eggs 6", recipe "2 eggs" | Product decision (Task 006) | Accepted by the Technical Lead as a follow-up; disposition sensible |
| QA-5 | Low (observation) | After two cooks of one item, undoing the later one leaves the earlier cook non-undoable | Own API test | None required | Accepted as specified (T008-A2) |
| QA-6 | Low (observation) | A lost response followed by an edit and retry applies a second cook (new key) | Web test | None for this task | Accepted as specified (AC13) |

New findings from this reopening: none. Observation only: two cooks on the same item in one transaction cannot commit (the first no longer matches the pantry); the API never does this.

### Hosted verification items (cannot be shown locally)

- H1. True parallel concurrency on real separate connections: same-key race, undo vs undo, undo vs pantry edit, rolled-back first request frees the key, lock timeout to `BUSY`, opposed item order; 20 iterations with zero `40P01` (AC13, AC15a). Deferred constraint triggers add commit-time reads of the item rows: the same cases must also show no deadlock and no commit-time failure under contention.
- H2. Hosted catalog and direct-SQL checks for both new tables, both functions, and all three triggers: RLS, policies, column-level grants (no `created_txid` insert, no delete or truncate), anon denial, composite foreign keys, no `PUBLIC` or `anon` execute on the functions, triggers enabled (`tgenabled = 'O'`) (AC16, AC21, AC23).
- H3. Signed-in Chrome pass with the Q-TESTACCT ephemeral identity: slow and offline states, double click, keyboard, in-browser axe (AC17, AC18).
- H4. Manual screen reader session (AC18). [Historical: not run at QA time. Current: steps 1 to 10 reported passed by the observer; steps 11 to 13 NOT certified, see the last section.]
- H5. Migration 0007 preflight (neither table, neither function, no `cooking_record_id` column), apply in one transaction, post-checks, and exact cleanup counts for `cooking_records` and `cooking_deductions` (AC21).
- H6. Database clock versus application clock ordering of event timestamps on the hosted service. Script step 6.14.
- H7. Class A approval for migration 0007 recorded by the Portfolio PM before apply, including acceptance or rejection of R1 to R3.
- H8. AC23 on the hosted database with real separate connections: forged cook and undo attempts refused at commit on the real service, `SET CONSTRAINTS` behavior (R1) and post-commit edits (R2) reproduced as documented, deferred triggers behave the same through the pooler and the direct connection, the Postgres major version supports `xid8` and `pg_current_xact_id()`.

The script, signed-in browser step list, and cleanup plan are in
`008-hosted-verification-script.md` (updated for the redesign).

### QA verdict (owner)

Ready for approver review at product commit `429f651`, with these stated conditions. All 25 criteria have passing local evidence; seven of them have hosted items still open by design. No Critical or High finding. QA-2 is Medium and resolved for the named cases; R1 to R3 are real, reproduced bypasses of a narrower guarantee that stays open until the Portfolio PM accepts or rejects them (they cross no household boundary and equal abilities members already have on their own pantry). Product code is frozen at `429f651`. QA's two new test files, this section, and the hosted script were committed in the head commit `17cb3db`, which the approver reran in full (see "Gate 5 sign-off (reopened QA)"); a separate session must review the two new test files before they count as evidence.

### Earlier re-verification at b16eacf (history)

- Diff `36e805c..b16eacf` in `packages` and `apps`: two product edits only (`packages/domain/src/cooking.ts`: `PLAIN_DECIMAL` check in `mergeAllocations`, `too_precise` guard in `validateCook`; `packages/api/src/cooking.ts`: one line mapping `too_precise` to `AMOUNT_TOO_PRECISE`), the flipped domain test, and the committed QA test files.
- New probes in `packages/domain/test/qa-cooking.test.ts` (5 tests, all pass): 38 magnitudes from 1e-1 to 1e-38 against held quantities 1, 1000, 1000.5, 123456789.123456789 and 999999999999 (never a no-op, never negative, refusals are exactly `too_precise`); the cutoff is monotone; 1e-30 beside 1000; ordinary thirds against 1000 and 999999999999 are accepted; the full quantity is accepted; 200 summed 38-decimal values stay within 1e-36 of the exact sum and keep the same fingerprint when reordered; 12 non-plain strings rejected and 5 plain ones accepted by the domain itself.
- Observation: the guard refuses only a deduction that changes nothing. Amounts that fit the 40 digit precision are exact (checked 1e-37, 1.5e-37, 5e-37 against 1000: no drift). No new finding.
- QA-2 (accepted, own household data only, trigger is a candidate for a later migration) and QA-4 (accepted as a follow-up, product decision outside this task, carried to status follow-ups): dispositions are sensible. QA-5 and QA-6 match the specification.

### Earlier Gate 5 sign-off at 5b89096 (history; superseded because Gate 5 was reopened at 429f651)

- Approver: a separate Technical Lead reviewer session (reviewed the implementation but did not write it, and did not author the QA evidence). Verdict at `5b89096`: Approve with changes. The approver reran `pnpm check`, `pnpm test` (domain 324, database 37, API 216, web 112), and a targeted sample covering every boundary and high-risk row (API 153, database 13, domain 49, web 8), found the QA-authored tests free of sleeps, skips, order dependence, and tautologies, and ruled they may count as evidence.
- Changes requested and made after `5b89096`: corrected the QA record wording and commits above; tightened the QA-1 API test so it requires `AMOUNT_TOO_PRECISE` and nothing written; mapped `AMOUNT_TOO_PRECISE` to a clear message in the web client, with a test.
- Technical Lead dispositions: QA-2 accepted (own household only), QA-4 follow-up (Task 006 behavior), QA-5 and QA-6 as specified.
- Release Manager completeness check (before Hosted Verification, 2026-10-13): matrix covers all 24 criteria; every finding has a disposition; approver and commit SHAs recorded; QA-authored tests reviewed by a separate session; hosted script and cleanup plan exist (`008-hosted-verification-script.md`). Complete.
- Gate 5 result: PASSED 2026-10-13. Hosted items H1 to H7 stay open for Gate 6.

### Gate 5 sign-off (reopened QA, 2026-10-13)

- Tested head: `17cb3db`. Product code is frozen at `429f651` and unchanged since (`git diff --stat 429f651..17cb3db -- packages/*/src apps` is empty); `17cb3db` adds only QA-authored tests and documents. Commits after `17cb3db` are documentation only.
- Approver: the independent Technical Lead reviewer session that reviewed the redesign (it wrote none of the code and none of the QA evidence). Verdict: Approve with changes. Its own forced run at `17cb3db`: `pnpm check` passes; `pnpm turbo run test --force` passes (domain 324, database 96, API 223, web 113); `pnpm build` passes; Playwright 17 of 17 passed (temporary sandbox config, deleted).
- QA-authored tests may count as evidence. The approver ran 17 scratch mutants of the commit-time check against the QA integrity file: 13 killed for the intended reasons; with the implementer's own database tests added, all but three survive-nothing-critical ones are killed. The three survivors are recorded and none is a bypass: the event payload `before` value is not compared in a test (Low), the insert policy's `undone_at is null` is equivalent to the trigger and guard (equivalent), and replacing an existing revert link with a second valid correction is not tested (Low). Optional follow-up: add those two tests.
- Changes requested and made: the "uncommitted" wording above and the tested head recorded here. Optional and not made: the two tests above and an explicit R3 step in the hosted script.
- Release Manager completeness check, second pass (2026-10-13): matrix covers all 25 criteria at the tested commits; every finding has a disposition; approver and SHAs recorded; QA-authored tests reviewed by a separate session; hosted script rewritten for the redesign with preflight, AC23 on separate connections, R1 and R2 steps, version and `xid8` check, and exact cleanup counts. Complete.
- Gate 5 result: PASSED at `17cb3db` (reopened gate). Hosted items H1 to H8 stay open and Hosted Verification is NOT open.
- Request to the Portfolio PM: approve or refuse migration 0007 as Class A, and explicitly accept or reject residual risks R1 to R3 in "Design reopened" (rejecting R1 means a Class B change with a deferred trigger on `pantry_items`, which needs the founder).

### Portfolio PM approval (2026-10-13)

Migration 0007 is APPROVED as Class A for the hosted development project, by the Codex Portfolio PM - Smart Pantry project thread. Lineage: implementation `429f651`, QA tested head `17cb3db`, reviewed head `d2cdfea` (tests and docs only). Rollback tested locally. R1, R2, and R3 are ACCEPTED for Phase 2 hosted development as residual risks (not resolved defects). The approval is void if migration 0007, product, API, domain, or client code, authorization behavior, or the database design changes after this lineage; the exact tree hashes are recorded in `delivery/status.md`. Hardening follow-up `H-R1-3` (reconsider R1 to R3 before production or multi-member release) is required and is not part of this task. The approval does not authorize a production migration or release, or closure of a founder-only gate.

## Hosted Verification and consolidated report (2026-10-13) (HISTORICAL: first hosted run, Gate 6 failed on HV-1; superseded by the rerun sections below)

Full evidence: `008-hosted-verification-record.md`. Result: **Gate 6 FAILED. Task 008 does not qualify as Done.** It returns to Implementation for HV-1, with a regression test required before a rerun (`phase-gates.md`, Gate 6 transitions). Product code was not changed.

1. Gate reached: Hosted Verification, failed. Closure not started.
2. Work completed: lineage verified (nine audited hashes identical to `429f651`); preflight; migration 0007 applied once in one transaction (success, no retry); post-apply checks; hosted catalog and direct-SQL checks (H2, H8 on direct connections); API workflow on isolated households (6.1 to 6.14); concurrency with real separate connections, N=20 (H1); signed-in Chrome pass with an ephemeral identity (H3); cleanup to exact counts (H5).
3. Changed files: evidence only (`008-hosted-verification-record.md`, this section, `delivery/status.md`). Migration 0007 is now applied to the hosted development project (tables empty after cleanup).
4. Acceptance-criterion evidence at hosted level: AC10 to AC12, AC16, AC21, AC23 pass (record steps 4.x, 6.3 to 6.6, 7.7a to 7.7d); AC13 passes (6.7 equivalents 7.1 to 7.4 of the API workflow, concurrency 7.1, 7.4, 7.5, 7.6); AC15a passes on mutual exclusion and no lost update (7.2, 7.3, 7.6) but its trail-replay requirement FAILS (HV-1); AC17 and AC18 pass in Chrome (8.3 to 8.20, axe zero violations) except H4 (screen reader NOT RUN) and the Low console finding HV-2; AC16 cross-household and signed-out denial pass (6.12, 6.13, 8.19). Local criteria rows are in the Independent QA matrix above.
5. Test results: hosted harness results are in the record; local suites unchanged and not rerun in this step. CI green on `e6a6613`.
6. Independent QA review of the hosted evidence (a separate reviewer session): agreed with HV-1 root cause and High severity (pre-existing Task 004 behavior), HV-2 Low; required corrections to the record, all made (stale browser server found and the browser phase and log check rerun on a fresh server; 7.3 marked fail; weak-pass gaps G10 and G11 added). Verdict: Gate 6 failed; Done not supported.
7. Hosted verification and cleanup: BEFORE equals AFTER for every table; `cooking_records` and `cooking_deductions` 0 and migration stays applied; 12 curated recipes and their version checksum unchanged; founder household untouched; ephemeral auth users deleted; no secret or token in outputs.
8. CI: PR 2, run 38438782686 on `e6a6613`, success; run 38438044004 on `39fb9f5`, success.
9. Residual risks: HV-1 (open, High); HV-2 (open, Low); G1 pooled connection untested (abort rule A4 pooler clause unverified); H4 screen reader not run; R1 to R3 accepted by the Portfolio PM; weak spots G10. `H-R1-3` hardening follow-up remains outside this task.
10. Decisions requiring the founder or Portfolio PM: classify HV-1; choose the fix. Giving pantry events explicit post-lock timestamps changes approved product code and voids the lineage approval for those files (migration 0007 itself would not change, so the hosted migration approval need not be repeated unless the Portfolio PM says otherwise). Provide a pooled connection string if the pooler check is required. Both are outside what the Release Manager seat may decide.
11. Recommended next gate: Implementation (fix HV-1 with a regression test for the queued-edit race, including a confirm-versus-edit case and an edit-first ordering), then Independent QA, then a rerun of Hosted Verification sections 6.14, 7.3, 7.7e and the browser pass. Task 009 is not started.

## Hosted Verification rerun after the HV-1 fix (2026-10-13)

> SUPERSEDED as to its verdict: the "CONDITIONAL" wording below was true when written. The pooler comparison and H4 were completed afterwards; see "Closure package" at the end of this file for the current state.

Evidence: `008-hosted-verification-record-rerun.md`. Portfolio PM decision recorded: HV-1 confirmed High; fix pantry event timestamps after the item lock; migration 0007 unchanged and not reapplied.

1. Gate reached: Hosted Verification rerun, CONDITIONAL. Closure NOT started. Task 008 does NOT qualify as Done.
2. Work completed: `packages/api/src/pantry.ts` stamps every pantry event with the post-lock application clock, the same instant as the row's `updated_at` (commit `f6f1067`); 6 deterministic regression tests (4 fail on the old code); missing `apps/web/app/icon.svg` added (HV-2) with a Playwright test. Independent Technical Lead review: Approve, no required changes (follow-ups: a consistent final `id` tiebreak in the pantry orderings; fix the test-header wording about PGlite's clock).
3. Changed files: `packages/api/src/pantry.ts`, `packages/api/test/event-ordering.test.ts`, `apps/web/app/icon.svg`, `apps/web/e2e/signed-out.spec.ts`, docs. Migration 0007 blob `273b7b75` and the migrations tree unchanged. The prior product-code lineage approval is superseded for `packages/api/src` and `apps/web/app`.
4. Local results at `f6f1067`: `pnpm check` pass; tests 324 / 96 / 229 / 113 (forced); build pass; Playwright 18 of 18.
5. Hosted results (direct connection): section 4 incl. strengthened refusing-control probes (composite foreign key, `consume_event_id` and `revert_event_id` unique indexes) pass; section 6 incl. 6.14 and a full-fold replay pass; section 7 N=20, zero `40P01`, no negative quantity: 7.1 to 7.6, 7.7a to 7.7d pass; 7.3a undo-first and 7.3b edit-first pass with full trail fold; 7.8a and 7.8b confirm versus edit pass (7.8a first failed on a harness wait-count error and was rerun, both documented); fresh browser pass passes including axe zero violations, 0 unexpected console errors, icon served, 6.15 on a fresh server.
6. Independent QA review of the rerun (separate session): record matches raw logs; HV-1 and HV-2 resolved; verdict conditional; six record corrections made.
7. Cleanup: BEFORE equals AFTER after every phase and for the whole rerun; both cooking tables 0; 12 curated recipes and checksum unchanged; no founder data touched; no secret in outputs; no server process left.
8. CI: see `delivery/status.md` for the run on the final documentation commit.
9. Residual risks: 7.7e session-pooler comparison NOT run (A4 pooler clause unverified); H4 screen reader NOT run; R1 to R3 accepted by the Portfolio PM; same-millisecond event ties and multi-instance clock skew (follow-up); `H-R1-3` hardening outside this task.
10. Decisions needed: (a) supply a genuine Supabase session-pooler connection string. `DATABASE_POOLER_URL` currently equals `DATABASE_URL` (direct, port 5432), so it is not a pooler. (b) Portfolio PM ruling on H4 (accept as residual, or run).
11. Next: after (a), rerun 7.7a, 7.7b, 7.7d through the pooler and compare with the direct results, then Closure review. Task 009 is not started.

## Closure package (2026-10-13) (SUPERSEDED in part: see "Closure package update after the H4 steps 11 to 13 rerun" below)

> HISTORICAL as to Hosted Verification having passed and H4 being complete. The update at the end of this file is current.

Consolidated report, final. Evidence: `008-hosted-verification-record.md` (first run, failed on HV-1), `008-hosted-verification-record-rerun.md` (rerun, pooler comparison, H4), `008-h4-voiceover-checklist.md`.

1. Gate reached: Closure evidence prepared. Hosted Verification passed on the rerun. The task is NOT marked Done here: `phase-gates.md` Gate 7 also requires the merge, green CI on the merge commit, and the Portfolio PM audit recorded in `status.md`. Merging and Task 009 were not done.
2. Work completed: confirmed post-cooking pantry deductions end to end (domain, `cooking.*` API, review and confirmation pages, migration 0007 with database-enforced cook integrity), the HV-1 fix (`f6f1067`), the icon (HV-2), and the hosted evidence.
3. Changed files and migrations: migration `0007_cooking.sql` and `.down.sql` (applied once to the hosted development project 2026-10-13, never reapplied); product, API, and client code as in the Implementation record; `packages/api/src/pantry.ts` (post-lock event timestamps); regression tests; docs.
4. Acceptance-criterion evidence: local matrix in "Independent QA" above; hosted mapping: AC10 to AC12, AC16, AC21, AC23 (record sections 4, 6, 7.7); AC13 (7.1, 7.4, 7.5, 7.6, idempotency 7.x of section 6); AC15a (7.2, 7.3a, 7.3b, 7.8a, 7.8b with full trail fold); AC17 and AC18 (Chrome pass with axe zero violations, plus the manual VoiceOver pass H4, 13 of 13).
5. Test results: `pnpm check` pass; tests domain 324, database 96, API 229, web 113; build pass; Playwright 18 of 18; hosted harness sections 4, 6, 7 (N=20, zero `40P01`, direct and Session pooler), 8.
6. Independent QA findings and resolutions: QA-1 to QA-6 (earlier, resolved or accepted); HV-1 (High, fixed and verified); HV-2 (Low, fixed); weak-probe findings strengthened; QA review of the first run, of the rerun, and of the final closure evidence recorded in the records.
7. Hosted verification and cleanup: BEFORE equals AFTER after every phase and at the end; cooking tables 0; 12 curated recipes and checksum unchanged; founder data untouched; ephemeral auth users deleted; no secret in outputs.
8. CI: PR 2 (draft); runs on `f6f1067` (38467747368) and `0436f5d` (38471449839) passed; the final run is recorded in `delivery/status.md`.
9. Residual risks: R1 to R3 (accepted by the Portfolio PM, `status.md`); R4 same-millisecond event ties and multi-instance clock skew (Low, development-only, approved; hardening required before beta or multi-instance deployment: a per-item sequence or database-assigned monotonic ordering, or a consistent `id` tiebreak is a stop-gap only, since a random id is not a real ordering); H4 provenance observation (empty cooking-record count in the prepared household, see the rerun record); transaction-mode pooler untested; `H-R1-3` hardening stays OUTSIDE Task 008.
10. Decisions requiring the founder or Portfolio PM: confirm the H4 provenance of steps 11 to 13 (H4 is accepted by PM ruling; provenance unconfirmed) or have those steps rerun with the cooking-record count captured; record the final audit; merge when ready (not done by this session).
11. Next: Portfolio PM audit and merge; then Task 009 starts at its own Intake. Task 009 was not started.

### Closure package update after the H4 steps 11 to 13 rerun (2026-10-13)

This update SUPERSEDES the Closure package above wherever they differ. The earlier statements that Hosted Verification passed, that H4 was complete (13 of 13), or that it was accepted with unconfirmed provenance are HISTORICAL.

- Gate 6 (Hosted Verification): NOT complete. Reason: H4 steps 11 to 13 (confirm, change link, undo) are not certified. In the dedicated isolated rerun the hosted database showed 0 cooking records after the observer said the steps were done, so the one record, undone mark, linked deductions and correction events, and restored quantities could not be verified. Steps 1 to 10 are reported passed by the observer (not database-dependent).
- Everything else stands: HV-1 fixed and verified; HV-2 fixed; sections 4 to 8 pass; Session pooler comparison identical to direct; cleanup exact after every session; R4 recorded as a Low development-only residual risk; `H-R1-3` outside this task.
- Task 008 does NOT qualify as Done. Needed: a database-verified repeat of H4 steps 11 to 13 (or an explicit Portfolio PM acceptance of that risk), then the merge, green CI on the merge commit, and the Portfolio PM audit.

### Risk acceptance and current state (2026-10-13, latest)

ACCEPTED as a residual risk by the user on 2026-10-13 ("I accept the risk"): H4 steps 11 to 13 (confirm, change-and-undo link, undo) have no database-verified screen-reader evidence. This is an acceptance of the risk, not a pass: the steps remain uncertified. Compensating evidence, which is not a screen-reader pass: the automated hosted Chrome pass (8.8 to 8.15, axe zero violations) and the API tests cover the same behaviour. Steps 1 to 10 are the observer's report.

- Gate 6 (Hosted Verification): PASSED with this accepted residual risk. The earlier "NOT complete" statements in the update above are HISTORICAL.
- Residual risks now open and accepted: R1 to R3 (Portfolio PM), R4 (Low, development-only; hardening before beta or multi-instance), H4 steps 11 to 13 (user), transaction-mode pooler untested. `H-R1-3` stays outside Task 008.
- HISTORICAL: the Gate 7 requirements listed here when written (Portfolio PM audit recorded in `status.md`, pull request merged, green CI on the merge commit) were subsequently satisfied: the Portfolio PM final audit was approved and recorded, pull request 2 was merged as `f870a5a`, and CI on the merge commit passed (run 38483085151). See "Done (2026-10-13)" below. Task 009 not started.

### Done (2026-10-13)

Gate 7 satisfied: consolidated report complete (sections above, current state in "Risk acceptance and current state"); Portfolio PM final audit APPROVED and recorded in `delivery/status.md`; pull request 2 merged with a merge commit `f870a5a`; CI on the merge commit passed (run 38483085151); the migration number 0007 and the API contract owner locks are released; the human release gates remain open as listed in `delivery/status.md`. R5 (H4 steps 11 to 13) is an accepted residual risk by the founder, not a test pass. Task 009 is not started.
