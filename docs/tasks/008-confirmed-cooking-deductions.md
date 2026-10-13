# Task 008: Confirmed post-cooking pantry deductions

- Status: Ready (Specification gate passed 2026-10-13; go recorded in `delivery/status.md`; depends on 002, 003, 004, 005, 006, 007, all Done)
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
- T008-A9. Item-level `pantry.undo` on a `consume` event that belongs to a cook is blocked with a message pointing to the cook undo, so one path owns reversal.
- T008-A10. Pantry items matched to a line by name only (Task 006 `name_match_only`, uncertain) are listed but not selectable; items with quantity 0 yield no proposal.
- T008-A11. Expected Class A. Adding the nullable cooking-record link column and the composite household foreign key to `inventory_events`, and adding new tables, is permitted under Class A. "No changed constraint" means no removal and no behavioral modification of a pre-existing constraint. Class A also requires all of: no table rewrite or backfill; no new `NOT NULL` requirement on an existing table; no change to an existing policy or grant; no household-boundary change (household tables and the isolation policies stay as they are); no destructive operation; and a tested rollback. The cooking record's undone marker needs a column-limited update grant on the new table only. If the final design violates any of these conditions, it is classified Class B, work stops, and the founder approves before any hosted apply. The down migration drops the cooking tables and the link and keeps the `consume` events (history stays valid); this rollback data loss is documented in the migration.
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

- Gate: Independent QA (Specification, Design/Architecture, and Implementation passed 2026-10-13; go recorded)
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

### 2. Migration 0007 (reserved; recorded in `delivery/status.md`)

File pair: `packages/database/migrations/0007_cooking.sql` and `0007_cooking.down.sql`. Each is one transaction.

Up:
- `public.cooking_records`: `id uuid pk default gen_random_uuid()`, `household_id uuid not null references households(id) on delete cascade`, `recipe_version_id uuid not null references recipe_versions(id)` (the recipe is derived from the version, so a version can never be paired with a different recipe), `servings int not null check (servings between 1 and 100)`, `cooked_at timestamptz not null default now()`, `created_by uuid not null references user_profiles(id)`, `idempotency_key uuid not null`, `request_fingerprint text not null check (char_length(request_fingerprint) = 64)`, `undone_at timestamptz`, `undone_by uuid references user_profiles(id)`, `unique (household_id, idempotency_key)`, `unique (id, household_id)`, `check ((undone_at is null) = (undone_by is null))`.
- `alter table public.inventory_events add column cooking_record_id uuid;` (nullable, no default: metadata only, no rewrite, no backfill) and `add constraint inventory_events_cooking_household_fkey foreign key (cooking_record_id, household_id) references public.cooking_records (id, household_id);` plus a partial index on `(cooking_record_id) where cooking_record_id is not null`. The foreign key validates existing rows by a scan; every existing row is null, so it passes without rewriting anything. A reviewer who prefers `not valid` then `validate constraint` may make that change; behavior is the same.
- Row-level security on `cooking_records`; `revoke all ... from public, anon, authenticated`; `grant select, insert` and `grant update (undone_at, undone_by)` to `authenticated` (no delete); policies: select for household members; insert `with check (private.is_household_member(household_id) and created_by = private.current_profile_id() and undone_at is null and exists (select 1 from public.recipe_versions v where v.id = recipe_version_id))` (the subquery runs under the caller's row-level security, so it succeeds only for versions the caller can read: curated or the household's own); update `using (private.is_household_member(household_id) and undone_at is null)` and `with check (private.is_household_member(household_id) and undone_at is not null and undone_by = private.current_profile_id())`, so a cook can be marked undone once and the mark can neither be cleared nor attributed to someone else.
- No policy, grant, or constraint on any existing object is changed. The existing `inventory_events` select/insert grants and policies already cover the new column.

Down: drop the foreign key, the index, and the column on `inventory_events`; drop `cooking_records`. The `consume` and `correct` events written by cooks stay in the trail (history remains valid); the link to the cook is lost. This rollback data loss is documented in the migration header.

Ruling on the foreign key: `delivery/phase-gates.md` lists new nullable columns and new objects as additive and restricts changes to existing foreign keys that alter who can read or write existing data. A new composite foreign key on an existing table is a new constraint, not a change to an existing one, it only references a new table, and T008-A11 (approved by the founder and amended by the Portfolio PM on 2026-10-13) explicitly permits it. The Portfolio PM's audit and Class A approval, recorded in `status.md` before any hosted apply, is the final ruling; if the Portfolio PM rules it is not clearly Class A, it is Class B and the founder approves. `not valid` plus `validate` is not used because both run in the same transaction and add nothing.

Other files touched by the migration work: `packages/database/src/schema.ts` (add `cookingRecords` and `inventoryEvents.cookingRecordId`; the Drizzle schema is hand-maintained), the migration-list and drift tests, and an explicit down-order test: the down migration must succeed with cook events present (drop the foreign key before the column).

Class A check against T008-A11: new tables plus a nullable column and a new composite foreign key only; no rewrite or backfill; no new `NOT NULL` on an existing table; no change to an existing policy, grant, or constraint; no household-boundary change; no destructive operation in the forward path; rollback tested locally. Classified Class A. If implementation finds any need to deviate, reclassify Class B and stop for the founder.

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

Also changed (the only edit to `pantry.ts`): `pantry.undo` rejects (CONFLICT `USE_COOK_UNDO`) any event whose `cooking_record_id` is not null, which covers both a cook's `consume` events and the `correct` events written by the cook undo (T008-A9). `cooking.ts` has its own event insert and item lock helpers, so the shared `recordEvent` and `lockItem` in `pantry.ts` stay unexported and unchanged. No other existing procedure changes; `shopping.*` is untouched (AC20).

Validation order (so each token is deterministic and testable): shape and size limits; `DUPLICATE_ALLOCATION` (same position and item twice); per-item merge and `UNIT_MISMATCH`; replay or key check (a replay succeeds even if the recipe version has since become unreadable); then the version is checked as readable and `BAD_POSITION` is raised; then after the locks, per item in id order: `NOT_FOUND`, `ARCHIVED`, `NOT_DEDUCTIBLE` (including a pair that is not a candidate for that line), `UNIT_MISMATCH` against the item's own unit, `AMOUNT_NOT_POSITIVE`, `EXCEEDS_QUANTITY`. The crafted overdraw of AC22 uses distinct positions, so it reaches `EXCEEDS_QUANTITY`.

Error tokens: `NOT_FOUND`; `BAD_REQUEST`: `AMOUNT_NOT_POSITIVE`, `UNIT_MISMATCH`, `NOT_DEDUCTIBLE`, `EXCEEDS_QUANTITY`, `BAD_POSITION`, `DUPLICATE_ALLOCATION` (same position and item twice); `CONFLICT`: `ARCHIVED`, `KEY_REUSED`, `NOT_LATEST`, `USE_COOK_UNDO`, `BUSY` (a lock wait timed out; safe to retry with the same key).

### 5. Transaction, locking, and idempotency model

`cooking.confirm`, inside the procedure's single transaction (isolation stays at the default READ COMMITTED; a test asserts `show transaction_isolation`; `set local lock_timeout = '5s'` is applied first and a lock wait timeout maps to `BUSY`):

1. Parse input and run the shape and duplicate checks. Look up an existing record for `(household, idempotencyKey)`. If found: same fingerprint returns it with `replayed: true` (also after an undo, and even if the recipe version has since become unreadable), a different fingerprint is `CONFLICT KEY_REUSED`; in both cases nothing is written.
2. Otherwise verify the recipe version is readable (curated or the household's, else `NOT_FOUND`) and each position exists in it; merge allocations per item (domain `mergeAllocations`); compute the fingerprint from the final per-item totals.
3. `insert into cooking_records ... on conflict (household_id, idempotency_key) do nothing returning *`. If a row comes back this request owns the key. If none came back, a concurrent request owns it: select it and handle as step 1. If that select also finds nothing (the other request rolled back in between), retry the insert once; if it still fails, throw an internal error. A concurrent same-key request blocks on the unique index until the first finishes: after a commit it returns the original result, after a rollback it takes over the key.
4. Lock every referenced pantry item `for update`, in ascending item id order, scoped by `household_id` (a missing or foreign id is `NOT_FOUND`).
5. On the locked rows apply the validation order above. Any failure throws and rolls back the cooking record insert, so a failed attempt leaves nothing and the key stays reusable.
6. Take `now = new Date()` after the locks are held. For each item in id order: update the row (new quantity, `updated_at = now`), insert one `consume` event with `cooking_record_id`, before and after from `diffItemState`, and explicit `occurred_at = now` and `created_at = now`. (Postgres `now()` is the transaction start time, so the timestamps must be set explicitly.)
7. Return the record DTO.

`cooking.undo`: select the record `for update` (household-scoped, else `NOT_FOUND`); if `undone_at` is set return `changed: false`; load its `consume` events; lock the items ascending; require per item: not archived, the item's most recent event (by `occurred_at`, `created_at`, then id, descending) is this cook's consume event, and the current stored quantity equals that event's after value; otherwise throw (`NOT_LATEST` or `ARCHIVED`) and nothing changes. Then per item write a `correct` event (inverse of the consume, `reverts_event_id` set, and the same `cooking_record_id`, so the item-level undo guard blocks it too, with explicit timestamps taken after the locks) and restore the exact before quantity; set `undone_at` and `undone_by`. The same `lock_timeout` and `BUSY` mapping apply.

Lock order is always: the cooking record (own insert or the target of undo) first, then items in ascending id. Two confirms with different keys touching the same items serialize on the item locks; undo and confirm use the same item order, so no deadlock cycle exists.

### 6. Authorization model

- Procedures: `householdProcedure` only; anonymous and expired sessions fail in `requireActiveSession`; users without a household get `FORBIDDEN` from `resolveHouseholdAccess`.
- Every query is scoped by the caller's `household_id` and RLS applies on top. Cross-household record, item, or version ids give `NOT_FOUND` with no data.
- `cooking_records` has RLS, no `anon` or `PUBLIC` grants, no delete grant, and an update grant limited to `undone_at` and `undone_by`. `inventory_events.cooking_record_id` is protected by a composite foreign key so an event cannot point at another household's cook, and the `cooking_records` insert policy requires a readable recipe version, so a direct insert cannot reference another household's private version.
- Household deletion cascades to `cooking_records` (and `inventory_events`) through the existing household foreign keys.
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
- T008-IA4. `.env.example` gains a placeholder `SUPABASE_SECRET_KEY` for the Release Manager's hosted verification script.

Known limits: events from other pantry paths use the Postgres transaction start time while a cook's events use application time taken after the locks; a clock difference can only make undo refuse (it fails safe), and hosted verification checks it. PGlite is single connection, so true parallel contention, deadlock freedom, and lock-wait behavior are Hosted Verification items; the Q-TESTACCT credentials are a Hosted Verification precondition; no manual screen-reader session has been run (axe scans and keyboard tests cover the new pages).

## Design review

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
