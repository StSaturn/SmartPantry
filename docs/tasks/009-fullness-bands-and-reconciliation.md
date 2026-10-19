# Task 009: Fullness bands in calculations, and pantry reconciliation

- Status: Done (2026-10-14). Merged as `6b47ec2` (pull request 4); CI green on the merge commit (run 38580466377); the Portfolio PM final Closure audit PASSED. Accepted residual risks R1 to R7 (see `delivery/status.md`; R6 is founder-accepted missing VoiceOver evidence, not a pass); `H-R1-3` hardening stays outside this task.
- Owner:
- Related decision/docs: `product/roadmap.md` (Phase 2, P0; D5, D7), `product/user-stories.md` US-2.2 and US-2.9, `product/open-questions.md` (question 1, inventory accuracy), `product/mvp.md` (fullness converts to an amount only when package size is known), `architecture/data-model.md` (InventoryEvent, quantity and confidence), `architecture/security-privacy.md` (confirmation before inventory changes), `delivery/phase-2-plan.md` (Task 009, Q-FULL, Q-RECON), `tasks/008-confirmed-cooking-deductions.md` (deductions create the uncertainty reconciliation resolves)

## Intake record (Gate 1, passed with changes 2026-10-13)

- Outcome (one sentence): calculations use an item's fullness band (D5) when its package size is known, always show their uncertainty, and a quick review mode lets the user correct the pantry.
- Roadmap item and stories: Phase 2 P0 "Fullness bands in calculations; uncertainty shown, never hidden"; US-2.2 and US-2.9. Decisions D5 (fullness values) and D7 (no mass-to-volume conversion) stay in force.
- Classification:
  - Schema-spanning: YES (new nullable package-size columns on `pantry_items`, an API contract change, a client change). The one-schema-task limit applies; the slot was free when Task 008 closed.
  - External provider: NO. No retailer, barcode, nutrition, coupon, or AI service is involved or may be assumed (this includes prefilling package size from a barcode or product database, which is Task 011).
  - Founder triggers (`delivery/team-charter.md`, "Escalation"): (1) uncertainty and safety, including "anything that mutates inventory without confirmation": a wrong fullness-to-amount conversion could overstate stock, allergen-relevant stock included; reconciliation writes must be explicitly user-initiated and revertible; (2) private-beta inventory accuracy (open question 1). Privacy: no new personal data. Cost: none.
  - Founder-only decisions: batched below (T009-D1 to T009-D5), including the plan-level Q-FULL (T009-D1) and Q-RECON (T009-D2).
- Dependencies: Task 008 (Done, merged as `f870a5a`), Tasks 004 to 007 (done). Task 015 depends on this task. The approved Task 008 cooking, deduction, and undo behavior and its `reverts_event_id` chain must keep working (AC13).
- Work-in-progress fit: schema-spanning slot taken by this task; nothing else active.
- Boundedness and the BINDING split trigger: the task stays one reviewable change only while reconciliation needs no new table, no new event type, and no `CHECK`, backfill, or rewrite on an existing table. Reconciliation reuses `inventory_events` (`correct`, which already exists). If Design/Architecture finds any of those needed, work STOPS and the task is split into 009a (package size and fullness in calculations) and 009b (reconciliation review), and the split is put in front of the founder before anything else proceeds. A `CHECK` or backfill on an existing table is a Class B migration and is a founder item.
- Scope guards: no mass-to-volume conversion when applying fullness (D7); no provider or barcode prefill; no periodic or unprompted prompting (T009-D2); no automatic application of fullness to existing items (AC12).
- Not reserved at Intake or Specification: migration number 0008 and the API contract owner are reserved at Design/Architecture.

## User outcome

An Organizer who marks how full a package is (and, once, how big the package is) gets calculations that use a clearly labelled estimated amount instead of silently treating the item as unknown, and can open a quick review to confirm, adjust, empty, or skip items so the pantry stays trustworthy, with nothing changed without their explicit action.

## In scope

- Package size on a pantry item: an optional exact amount with a mass, volume, or count unit (for example 500 g, 1 l, 12 each), stored normalized with the user's original text.
- Fullness to amount in `packages/domain` (exact decimals; unopened 1, mostly full 0.75, half 0.5, low 0.2, empty 0): applied only when the package size is a known exact number, result confidence `estimated`. The existing `quantityFromFullness` is the starting point.
- Uncertainty everywhere it is used: the pantry list, matching, "cook tonight" suggestions, and shortfall keep labelling fullness-derived amounts as approximate ("about", "probably enough", estimated shortfall reasons) and never present them as confirmed.
- A user-opened "Review pantry" mode: list active items (approximate and unknown first), and per item Confirm, Adjust, Mark empty, or Skip. Writes are one item at a time, explicit, stale-checked, and recorded as `correct` events that item-level undo can revert.
- Web client for both (pantry form field and review page). Same typed API for web and (later) mobile.

## Out of scope

- Barcode, product database, or nutrition prefill of package size (Task 011); any external provider.
- Mass-to-volume conversion; a density table (D7).
- Automatic or periodic reconciliation prompts, notifications, banners, schedules, or reminders (T009-D2).
- Bulk "confirm everything" and any AI-proposed values.
- Applying fullness or package size automatically to existing items; backfilling data.
- Deducting estimated (fullness-derived) amounts in the Task 008 cooking flow: they stay non-deductible.
- A reconciliation table or session record, a new event type, and changes to Task 008 tables (see the binding split trigger).
- Mobile screens, offline writes, household roles (Phase 3), the 12 curated recipes review, and the production hardening `H-R1-3`.

## Acceptance criteria

Each criterion is observable by someone who did not write it. States listed apply to every new screen or call: loading, empty, error with retry, offline (error with retry, edits kept), permission denied (signed out, expired session, no household).

- AC1. Package size entry. Given a pantry item form, when the user enters a package size such as "500 g", "1 l", or "12 each", then it is stored normalized (g, ml, each) with the original text, and shown back in the user's measurement system. Blank clears it. Approximate or unparseable text ("about 500 g", "a big bag", "1e3", negative, zero) is rejected with a specific message and nothing changes.
- AC2. Fullness to amount. Given an item with a fullness band other than unknown and a known package size, when the band is set or the size changes, then the stored amount is size times the D5 fraction in exact decimals (for example 1 kg, half: 500 g), with confidence `estimated` and no rounding in storage. A band of empty gives 0, and the item is empty, not archived.
- AC3. No size, no number. Given an item with a fullness band and no package size, then no amount is invented: it stays uncertain, is labelled as such, and the item explains that adding a package size gives an estimate. Behavior is unchanged from today for these items.
- AC4. Explicit band beats an old exact amount only when size is known. Given an item with an exact amount and a known package size, when the user explicitly chooses a fullness band, then the amount becomes the estimate (confidence `estimated`) after the form states this plainly, and the change is recorded and undoable. Given no package size, an exact amount stays exact (today's rule).
- AC5. Dimension safety (D7). The package size unit must be in the same dimension as the item's amount unit (mass with mass, volume with volume, count with count). A mismatch is rejected with a specific message; mass-to-volume conversion is never attempted.
- AC6. Uncertainty shown, never hidden. Given an estimated fullness-derived amount, then the pantry list, matching ("probably enough" rather than "enough"), suggestions, and shortfall (available-estimated reason) all mark it approximate in words, and a confirmed amount is never described as estimated or the reverse.
- AC7. Not deductible. Given an estimated fullness-derived amount, then the Task 008 review lists it under "Cannot be deducted" and `cooking.confirm` refuses it (`NOT_DEDUCTIBLE`), exactly as for other approximate amounts.
- AC8. Reconciliation is user-opened only. Given any state of the pantry, then no prompt, modal, banner, notification, badge count, or scheduled reminder about reconciliation appears; the only entry is an ordinary link or button the user chooses (T009-D2).
- AC9. Review list. Given the Review pantry page, then active items appear grouped by location with items whose amount is approximate, estimated, or unknown first; each row shows name, location, the amount with its uncertainty in words, and when it was last corrected or added; archived items do not appear.
- AC10. Item actions. Given a row, then Confirm (only when there is a numeric amount: keeps the amount, sets confidence to confirmed), Adjust (enter an exact amount, or choose a fullness band), Mark empty (amount 0, item stays active), and Skip (writes nothing, row stays). Each write is one explicit press for one item, shows what will change, and is announced when done.
- AC11. Writes are events and are revertible. Given Confirm, Adjust, or Mark empty, then exactly one `correct` event is recorded with before and after, the item row and the event share one timestamp taken after the item lock (HV-1 rule), replaying the item's event trail gives the stored quantity, and `pantry.undo` can revert it while it is the item's latest event.
- AC12. No automatic changes. Given existing items, then no migration or code path changes any existing item's amount, confidence, fullness, or package size; package size starts empty everywhere; opening the review page, viewing, or skipping writes nothing.
- AC13. Task 008 regression. Cooking review, `cooking.confirm`, replay by idempotency key, `cooking.undo`, the revert chain, and the 0007 integrity triggers behave exactly as before. Reconciling an item that a cook touched is allowed; a later cook undo is then refused `NOT_LATEST` as already designed.
- AC14. Stale screens cannot overwrite. Given a review row loaded before the item changed, when the user acts, then the write is refused with a clear "this changed, refresh" message and nothing is written; a double press writes once.
- AC15. Authorization and privacy. Every new or changed procedure is household-scoped. A second household sees and changes none of this household's items or events (not found, identical to unknown ids); signed-out, expired, and no-household callers are refused with the existing tokens; the anonymous role has no access. No pantry names, amounts, or ids appear in logs, and no new personal data is collected.
- AC16. Migration. The migration only adds nullable columns to `pantry_items` (and any needed explicit grants for them), changes no existing column, policy, grant, constraint, or row, ships with a tested `.down.sql`, applies in one transaction, and leaves existing rows byte-identical.
- AC17. Exactness. Conversion and sums use exact decimals; the display layer rounds for reading only; round trips (size, band, back to band) lose nothing in storage.
- AC18. Accessibility. All controls have labels; the review list is a real list; status and errors are announced politely or as alerts; uncertainty and state are conveyed by words, not color; the whole flow works by keyboard with a visible focus ring; axe reports no violations. A manual VoiceOver pass of the review page is required at Hosted Verification, with database-verified evidence before cleanup (lesson from Task 008 R5).

## Data and API impact

- Database: one additive migration on the existing `pantry_items` table: nullable package-size value, unit, and original text columns (final names at Design/Architecture). No new table, no new event type, no backfill, no `CHECK` on existing tables (binding split trigger). Expected Class A.
- Domain (`packages/domain`): package-size parsing and validation reusing the quantity parser; fullness-to-amount (exists, extended); same-dimension check; describing estimated amounts. Business rules stay here.
- API: pantry create and update accept package size; new reconcile procedure(s) taking the item, the action, and the expected current version (updatedAt or last event id) for the stale check; a list procedure (or an option on `pantry.list`) for the review ordering. Contract frozen by one owner at Design/Architecture.
- Client: package-size field and fullness help in the pantry form; Review pantry page and link; uncertainty wording reused from the domain.
- Compatibility: all new fields optional; old clients and existing rows unaffected; Task 008 tables and triggers untouched.

## Privacy and safety

- Data: pantry package sizes only; no new personal data; logs carry stable error codes only.
- Confirmation: every inventory change is an explicit user press for one item; nothing is proposed-then-applied by the system; no AI.
- Safety: estimated amounts are labelled in words everywhere and never deducted by the cooking flow; matching says "probably" for estimated stock; allergen and exclusion logic is untouched and still ingredient-name based.
- Risks: users may over-trust estimates (mitigated by wording and AC6); a mistaken package size skews every estimate (mitigated by showing the size, easy edit, undo); reconciliation fatigue (mitigated by user-opened only and skip).

## Decisions

APPROVED by the founder on 2026-10-13, exactly as recommended (T009-D1 to T009-D5). T009-D5 limit: the delegation covers additive, non-destructive migrations on hosted development only; it does not authorize production migration or release, destructive changes, backfills, or changes to existing policies, grants, constraints, or household boundaries. Any such change is Class B and stops for the founder.

Founder decisions (batched once; approval records them as approved defaults or amendments):

- T009-D1 (plan label Q-FULL). Confidence and package-size entry for fullness. Recommended: a fullness-derived amount is labelled `estimated`; package size is OPTIONAL everywhere (never required to save an item); items without a size stay uncertain exactly as today. Alternatives: label them `inferred`; require a package size whenever a fullness band is chosen.
- T009-D2 (plan label Q-RECON). How often to prompt reconciliation. Recommended: never prompt. The Review pantry page is reachable only from a normal link the user chooses; no banner, badge, count, notification, or schedule. Alternative: a passive, non-blocking line on the pantry page such as "12 items have approximate amounts. Review".
- T009-D3. One task or two. Recommended: keep one task, with the binding split trigger above (stop and split into 009a and 009b if reconciliation needs a new table or event type, or a Class B change). Alternative: split now.
- T009-D4. Choosing a fullness band on an item that has an exact amount and a known package size. Recommended: the explicit choice replaces the exact amount with the estimate, after the form says so plainly, recorded and undoable (AC4). Alternative: keep the exact amount and store the band only as a note.
- T009-D5. Development migration approval. Recommended delegation line, verbatim: "development migration approval delegated to the Portfolio PM for additive, non-destructive migrations". Alternative: not delegated, founder approves every hosted migration for this task.

Ordinary choices with documented defaults (reversible, recorded as assumptions):

- Review order: approximate, estimated, unknown first, then confirmed; within a group by location then name; hard cap at the existing pantry list limit.
- Confirm applies only to a numeric amount; a fullness-only item has no Confirm and must be adjusted or skipped.
- Mark empty sets the amount to 0 and keeps the item active (as for cooking to zero); archive remains a separate action.
- The review writes `correct` events (existing type) and never `consume`.
- Stale check uses the item's `updated_at` carried from the list; refused writes ask for a refresh.
- Display rounding follows the existing formatter; storage never rounds.
- No bulk actions; Skip is per row and session-local (not stored).
- Package size is editable any time; changing it recomputes an estimate only for an item whose current amount is itself fullness-derived.

## Test plan

- Unit (domain): fullness fractions and exact decimals for every band and unit; package-size parsing and rejection list; same-dimension and no mass-to-volume; recompute rules (band change, size change, empty); describing estimated vs confirmed; round trips; matching and shortfall with mixed confirmed and estimated amounts ("probably enough", reasons).
- Integration (API on PGlite): create and update with package size; AC2 to AC5 matrix; reconcile actions each produce one `correct` event, fold equals stored, undo works, stale and double-press refusals; Skip and view write nothing; cross-household, signed-out, expired, no-household, anonymous; existing rows unchanged by the migration; forward and `.down.sql` and mid-failure rollback; Task 008 suites unchanged and passing; deterministic ordering tests like `event-ordering.test.ts` for the new writes.
- End-to-end and component (web): form field and help text; review page states (loading, empty, error with retry, offline, permission denied), per-row actions, keyboard-only run, axe, uncertainty in words.
- Hosted Verification: preflight and one-transaction apply of the additive migration, catalog and grants, anonymous and cross-household denial, the AC11 fold on real connections (direct and Session pooler), signed-in Chrome pass, manual VoiceOver pass with database-verified evidence before cleanup, exact cleanup counts.

## Delivery record

```text
- Gate: Closure passed; Done (2026-10-14). Gates 1 to 7 passed (Gates 4 to 6 re-passed for the reopened scope).
- Roles held: Delivery Lead and Product/UX Designer (author session); Technical Lead seat (independent reviewer sessions: Intake, design, code review, reopened code review); Domain/API Engineer and Client Engineer (author session); Independent QA (independent sessions, initial and reopened); Gate 5 approver (separate Technical Lead reviewer sessions); Release Manager seat (hosted verification).
- Locks (migration number, API contract owner): migration `0008_package_size` (applied once to hosted development on 2026-10-14; blobs unchanged) and the API contract owner (the Domain/API Engineer session: `packages/api/src/pantry.ts`, `validation.ts`, the `pantry.reconcile` and `pantry.reviewList` contract) were RELEASED at Closure on 2026-10-14.
- Migration class (A or B) and delegation: Class A. Delegation line, verbatim, APPROVED by the founder 2026-10-13: "development migration approval delegated to the Portfolio PM for additive, non-destructive migrations", limited to hosted development (no production migration or release, no destructive change, no backfill, no change to existing policies, grants, constraints, or household boundaries; any such change is Class B). The Portfolio PM approved `0008_package_size` as Class A on 2026-10-13 (forward blob `e6ced601f079857ca49459b02a05290108f9e100`, rollback blob `924489d05d0e4b828e79fbc3099a33ee60c68b47`, migrations tree `d0b640109f5e978ed168bedce6aaa6d14917d81a`), and accepted the column-level UPDATE grant interpretation and the Low direct-SQL package-size risk. The migration was applied once; it was not reapplied or edited.
- Decisions: T009-D1 to T009-D5 APPROVED by the founder 2026-10-13 exactly as recommended (delegation limited as above). Ordinary defaults are listed in the Decisions section. Founder acceptance 2026-10-14: the manual VoiceOver pass is NOT run (R6; missing manual evidence, not a pass).
- Gate log: Intake passed with changes 2026-10-13; Closure package prepared 2026-10-14 (consolidated report in the last section) after the Portfolio PM delta audit and a Release Manager completeness check (complete with corrections, made); Specification and founder approval 2026-10-13; Design/Architecture approved after two independent reviews; Implementation and independent code review; Independent QA and Gate 5 (2026-10-13); Portfolio PM migration approval 2026-10-13; Hosted Verification 2026-10-14 found blocking defect 7.6; Implementation reopened, fix `ff88105` reviewed (Technical Lead Approve), verified (Independent QA), Gate 5 re-passed; Hosted Verification re-run on the final code, passed; Portfolio PM focused delta audit APPROVED with documentation corrections 2026-10-14. See delivery/status.md for the full transition log.
- Traceability (AC -> evidence): complete in the Implementation status, Independent QA, and "Independent QA, reopened" sections (AC1 to AC18, all Pass locally); hosted evidence in `009-hosted-verification-record.md`; AC18's manual screen-reader part is the founder-accepted R6 gap.
- Findings: QA-1 to QA-6 and Technical Lead findings fixed or dispositioned; hosted defect 7.6 (blocking) fixed and CLOSED by the Portfolio PM audit; two Low UI findings fixed; Info notes recorded.
- Hosted verification, browser record, and cleanup: migration 0008 applied once; the final serial run on the direct connection and a confirmed Session pooler passes with zero failures (Task 009 checks, concurrency 20 of 20 per case, Task 008 regression with section 7 reconciled by a self-evidencing rerun on both modes, fresh-server browser pass); lock timeout verified on the real service (`BUSY` at about 5.5 s, nothing written, retry succeeds, 18 of 18 per mode); cleanup exact (counts, row hashes, catalog snapshots, 12 curated recipes); one disclosed residue removed. See `009-hosted-verification-record.md`.
- Portfolio PM audit: final Closure audit PASS 2026-10-14; migration 0008 APPROVED as Class A 2026-10-13; focused delta audit APPROVED with documentation corrections 2026-10-14, renewing the product lineage at `ff88105` (`packages/api/src` `3c6bcf1b75b5dc3c5456c04d8ec9be0afa7a45f1`, `packages/domain/src` `a214c172fa1c4e624eb8d3b9b24580e3c882478b`, `apps/web/components` `16d9342a795686d82b12ec25d62383bb6bf9d72a`). The final Closure audit PASSED on 2026-10-14 (below).
- CI: draft pull request 4 head `c3492bd` (product code `ff88105`): run 38508523049 passed (2026-10-14). Later documentation-only heads are recorded in delivery/status.md.
- Follow-ups and residual risks: R1 to R5 (accepted); R4 ordering hardening required before beta or multi-instance deployment; R6 founder-accepted missing VoiceOver evidence (no further VoiceOver session to be requested); Low, accepted for hosted development: unvalidated package-size values through direct own-household SQL; Low, accepted for hosted development: `lock_timeout` stays set for the rest of the transaction after the first lock (reconsider if another blocking row lock is ever added to a covered transaction); `H-R1-3` stays outside this task.
```

## Design note (Design/Architecture gate, 2026-10-13)

Read first: this file, `delivery/status.md`, `architecture/data-model.md`, and the code listed under "Surfaces touched". Locks reserved here and not earlier: migration `0008` and the API contract owner (see `delivery/status.md`, "Locks").

### 1. Split-trigger check (binding, done first)

Result: the trigger does NOT fire. Reconciliation needs no new table (it reuses `inventory_events`), no new event type (`correct` exists; `InventoryEventType` already contains it), and nothing Class B. To keep it that way the migration carries no `CHECK` (even on its own new columns, because the trigger as written forbids any `CHECK` on an existing table), no default, no `NOT NULL`, no backfill, no rewrite, no index change, and no change to any existing policy, grant, constraint, or row. If implementation finds any of these needed, work stops and the task splits (009a package size and fullness, 009b reconciliation) for the founder.

### 2. Migration `0008_package_size.sql` (reserved; Class A, expected)

One transaction (`begin; ... commit;`), exactly four nullable columns on `public.pantry_items`:

```text
package_size_value         numeric   (normalized to the base unit g, ml, or each; exact; null = unknown)
package_size_unit          text      (g | ml | each; validated by the API and domain, no CHECK)
package_size_display_unit  text      (the unit the user typed, so it is shown back in familiar terms)
package_size_text          text      (the user's original text; null when unset)
```

- Grants: `pantry_items` grants `select, insert` at table level, so inserts of the new columns need nothing. Updates are column-level, so the migration adds ONE new grant: `grant update (package_size_value, package_size_unit, package_size_display_unit, package_size_text) on public.pantry_items to authenticated;`. This grants only the new columns; no existing grant is modified. RLS policies are table-level and cover the new columns unchanged (member-scoped select, insert with `created_by`, update with household membership). No new policy.
- No change to any existing row: new columns are null for every existing item (AC12, AC16). Postgres adds nullable columns without rewriting the table.
- `0008_package_size.down.sql`: drops the four columns (their column grants go with them). It loses only data written after 0008; this is the rollback and it is tested locally forward, down, forward, and with an injected mid-migration failure leaving nothing behind (same pattern as `0007`).
- The Task 008 objects (`cooking_records`, `cooking_deductions`, the three triggers, the two `private` functions) are not touched. The commit-time integrity check reads `quantity_value`, `quantity_unit`, `archived_at` only, so the new columns cannot affect it; a test pins this.
- Residual (own household only, like R2): the database does not constrain package-size values, so a member writing SQL directly could store a nonsense size for their own items. The API and domain validate every supported write path. Recorded as a Low residual risk; adding column `CHECK`s is a later, separately approved hardening.
- Class A boundary evidence for the Portfolio PM before any hosted apply: the exact file blobs, a statement-by-statement summary, the local forward/down/forward and failure-injection results, and a catalog diff showing only the four new columns and the one new column grant.

### 3. Domain (`packages/domain`, pure, exact decimals)

- New `PackageSize` `{ value: string, unit: UnitId, displayUnit: UnitId, originalText: string }`; `parsePackageSize(text)` reuses `parseQuantity` and accepts only an exact, positive number with a mass, volume, or count unit. It rejects blank-as-error separately (blank clears), approximate ("about"), ranges, fractions-of-nothing, zero, negative, exponent forms, unit-less numbers, and unparseable text, each with a stable token (`PACKAGE_SIZE_INVALID` family).
- `PantryItemState` gains an OPTIONAL `packageSize?: PackageSize | null`. It is optional so Task 008 code that builds states without it (`cooking.ts` `stateOf`) is unchanged and `diffItemState` sees both sides undefined. `STATE_KEYS` for diff and apply gains `packageSize`; the `add` completeness check keeps requiring only the original keys, so every existing `add` event still replays. Replay and comparison treat `undefined` and `null` as the same "no package size".
- `fullness.ts`: `quantityFromFullness` is reused; new `estimateFromFullness(band, size)` returns the stored estimate (value = size x D5 fraction in exact decimals, base unit, display unit from the package size, confidence `estimated`, no issues). `band = unknown` or no size returns today's uncertain quantity (AC3). `isFullnessDerived(q)` is true only when the band is not unknown, confidence is `estimated`, the value is a number, and issues are empty, so a user-typed "about 500 g" is never recomputed.
- Transitions (all pure, return `Result`):
  - `withPackageSize(state, size | null)`: validates same dimension against a numeric amount that is NOT fullness-derived (AC5, D7: `PACKAGE_SIZE_UNIT_MISMATCH`); if the current amount is fullness-derived it is recomputed from the band; an exact amount is never touched.
  - `withFullnessBand(state, band)`: size known gives the estimate and replaces an exact amount (T009-D4, AC4; the API requires an explicit acknowledgement flag from the client, see 4); no size and no number keeps today's rule; no size with an exact amount keeps the exact amount (today's rule).
  - `reconcile(state, action)` for `confirm` (numeric amount only: confidence `confirmed`, band `unknown`, issues cleared; `NOT_CONFIRMABLE` otherwise), `adjust` (exact amount through the existing parser, or a fullness band through `withFullnessBand`; band with an exact amount and no size is `PACKAGE_SIZE_REQUIRED`), `empty` (sets amount 0 in the item's unit when it has one, otherwise band `empty`, confidence `confirmed`; band `empty` with confidence `confirmed` is a known zero).
- Calculations: matching, shortfall, and suggestions need no new branch for estimated amounts (they already sum `estimated` separately and say "probably"/available-estimated). One new rule: an item whose band is `empty` and confidence `confirmed` contributes zero and is not counted as an "unknown amount" (so "Mark empty" on a number-less item cannot leave it looking possibly available). Pinned by tests. Cooking: no change; estimated amounts are already `NOT_DEDUCTIBLE` (AC7), pinned by a test through the real `cooking.confirm`.

### 4. API contract (`packages/api/src/pantry.ts`, `validation.ts`; one owner, see Locks)

- `pantry.create` and `pantry.update` accept optional `packageSize` (text; empty string clears on update) and update accepts optional `acknowledgeReplaceExact: true` (T009-D4: required only when a fullness band would replace an exact amount; without it the call is refused `REPLACE_EXACT_ACK_REQUIRED` and nothing changes). Every write goes through the existing `lockItem`, one `now` after the lock, `diffItemState`, `classifyEdit`, `commitChange` (HV-1 rule, so row `updated_at`, `occurred_at`, and `created_at` are one instant).
- New `pantry.reconcile` mutation: input `{ id, expectedUpdatedAt, action }` with `action` one of `confirm`, `adjust { amount | fullness [, ounceKind] }`, `empty`. Lock the item; refuse archived (`ARCHIVED`); compare `expectedUpdatedAt` (milliseconds) with the locked row's `updated_at`, refuse `CONFLICT STALE` with nothing written when different (AC14; a double press fails the second call this way); apply the domain `reconcile`; no change means no event and returns the item (`eventId: null`); otherwise write exactly one event typed `correct` through `commitChange`. Errors carry the tokens named above; failures roll back (the transaction wrapper already does).
- New `pantry.reviewList` query: active items with the DTO plus `lastCorrectedAt` (latest `add` or `correct` event time, one grouped query, no N+1), ordered approximate, estimated, unknown first, then confirmed, then location and name, capped at `MAX_PANTRY_ITEMS`. Reads only; writes nothing (AC12).
- `PantryItemDTO` gains `packageSize: { value, unit, displayUnit, originalText } | null`; existing fields unchanged (compatible for old clients).
- Authorization: all through `householdProcedure`; household-scoped queries; foreign ids `NOT_FOUND`; signed-out, expired, and no-household tokens unchanged. No new database role or RLS change. Logging: stable codes only, never names, amounts, or ids.
- `cooking.*` and `packages/api/src/cooking.ts` are NOT modified (AC13). `pantry.undo` is not modified: a reconcile event is a normal `correct` event, and its inverse swaps before and after (including `packageSize`).

### 5. Client (`apps/web`)

- Pantry add and edit form: a "Package size" field with help text (what it is, "needed to estimate an amount from fullness") and the exact-number rule; a plain notice before a fullness band replaces an exact amount (sets `acknowledgeReplaceExact`); items with a band and no size show "Add a package size to estimate an amount".
- `Review pantry` page at `/pantry/review`, reached by an ordinary link on the pantry page (T009-D2: no badge, count, banner, or prompt anywhere). A real list grouped by location; per row amount with uncertainty in words, last corrected time, and buttons Confirm (hidden without a numeric amount), Adjust (inline form), Mark empty, Skip (client-only, per row, not stored). Row-level busy state; a polite status announces each result; stale or error messages are alerts with a refresh; loading, empty ("Nothing to review"), error with retry, offline retry, and permission-denied states reuse the existing screen error component. Keyboard and labels per AC18.

### 6. Transactions, concurrency, and ordering

- Each reconcile or edit is one transaction on one item row lock; no cross-item lock order issue; lock timeout 5 s maps to `BUSY` as in Task 008 (reuse the same `busy` mapping).
- One timestamp after the lock for row and event (HV-1). Fold of an item's events equals the stored quantity and package size (AC11); the R4 same-millisecond limit is unchanged and recorded, not widened.
- Task 008 interaction: a reconcile after a cook makes that cook's undo `NOT_LATEST` (already designed); a cook after a reconcile sees the reconciled amount. The deferred integrity triggers never read the new columns.

### 7. Test seams and the plan per criterion

- Pure domain tests need no database. API tests use PGlite and the existing `createTestDb`; stale and double-press are sequential calls with the same `expectedUpdatedAt` (deterministic). Ordering tests reuse the fake-clock plus `queued()` pattern from `event-ordering.test.ts` (no sleeps) and fold with `replayInventoryEvents`. Migration tests follow the `migration 0007` group (additive catalog diff, `.down.sql` round trip, injected mid-failure, existing rows unchanged, Task 008 triggers still refuse forged cooks with 0008 applied). Web tests follow the `CookReview` group (states, keyboard, axe).
- Hosted (Gate 6): preflight (0008 absent, 0001 to 0007 present), apply in one transaction, post-checks (four columns, one new column grant, nothing else changed: snapshot compare as for 0007), anonymous and cross-household denial, concurrency on real connections for reconcile versus edit (both orders, fold equals stored) and double press on the direct and Session pooler connections, signed-in Chrome pass, manual VoiceOver pass with the database verification BEFORE cleanup (R5 lesson), exact cleanup counts.

### 8. Failure modes

Invalid package size (specific token, nothing written); size/amount dimension mismatch; band with an exact amount and no size; stale row; archived item; foreign or unknown id; lock timeout (`BUSY`, retryable); offline; expired session (edits kept on screen). Migration failure leaves nothing behind (single transaction). The apply on hosted stops on any unexpected result (no retry, no repair), as for 0007.

### 9. Surfaces touched and approved-lineage impact

Changed: `packages/domain/src/pantry.ts`, `fullness.ts`, `matching.ts` (known-empty rule), `index.ts` exports; `packages/database/src/schema.ts` (four columns) and `migrations/0008_*`; `packages/api/src/pantry.ts`, `validation.ts`; `apps/web` pantry form, new review page and link. Unchanged and pinned: `packages/api/src/cooking.ts`, `packages/database/migrations/0001` to `0007` (tree hashes recorded at Implementation), the cooking UI. The Task 008 audited hashes apply only to the unchanged files.

### 10. Residual risks and notes

R1 to R5 unchanged (status.md). New Low: unvalidated package-size values via direct own-household SQL (section 2). Mistaken package sizes skew estimates; mitigated by showing the size, easy edit, undo, and labels in words. A manual screen-reader pass is planned with database-verified evidence.

### 11. Design amendments after the independent reviews (2026-10-13; these override sections 3 to 7 where they differ)

Technical Lead review (Approve with changes, C1 to C7) and Independent QA testability review (Approve with changes). No founder decision is reopened.

- A1 (C1). `STATE_KEYS` is split: `REQUIRED_ADD_KEYS` (the original eight, used only by the `add` completeness check) and `DIFF_KEYS` (the eight plus `packageSize`, used by `diffItemState` and apply). Old `add` events keep replaying.
- A2 (C2, C3). `undefined` and `null` package sizes are normalised to `null` in `diffItemState` (`?? null`), in `rowToState` (always emits `null`), and in every fold-versus-stored comparison. Events record `before.packageSize: null` explicitly, never `undefined`, so undoing a size-set clears the size. `cooking.ts` `stateOf` still leaves the key undefined on both sides; a test pins that its diffs are unchanged and that a `stateOf` state is never diffed against a `rowToState` state.
- A3 (C4). `confirm` requires a numeric value AND a unit. A unit-less item ("6") is not confirmable (`NOT_CONFIRMABLE`); it can be adjusted. For AC5, an item with no unit has no dimension to conflict with, so any package size is accepted.
- A4 (C5). A known-empty number-less item is zero in matching, shortfall, and suggestions. `packages/domain/src/cooking.ts` is NOT changed (Task 008 lineage): its blocked reason for such an item stays `approximate_amount` ("not an exact amount"), which is harmless because there is nothing to deduct. A test pins this wording difference.
- A5 (C6). `acknowledgeReplaceExact` applies to every path that lets a band replace an exact amount: `pantry.update` and `pantry.reconcile adjust { fullness }`. Precedence on create and update: (1) if an amount text is given it wins and the band is ignored for the amount (today's rule); (2) otherwise, package size (given in the same call, else stored) is applied first, then the band through `estimateFromFullness`; (3) a band with no amount and no size on a number-less item keeps today's fullness-only behavior. Create and update both route through `estimateFromFullness`. A band over an exact amount with a known size needs the acknowledgement, otherwise `REPLACE_EXACT_ACK_REQUIRED` and nothing changes; an unneeded acknowledgement is ignored.
- A6. Clearing a package size (blank on update): if the current amount is fullness-derived, the estimate is removed (value and unit become null, the band is kept, confidence `estimated`, issue `package_size_unknown`) and nothing is guessed; an exact or user-typed approximate amount is untouched. The change is an event and undoable.
- A7. `parsePackageSize` accepts mass, volume, and count units and the existing unit aliases. An ambiguous `oz` needs the form's `ounceKind` (optional `packageOunceKind` in the API); without it the result is `PACKAGE_SIZE_AMBIGUOUS_OUNCE` and nothing is written. Tokens: `PACKAGE_SIZE_INVALID`, `PACKAGE_SIZE_NOT_EXACT`, `PACKAGE_SIZE_NOT_POSITIVE`, `PACKAGE_SIZE_AMBIGUOUS_OUNCE`, `PACKAGE_SIZE_UNIT_MISMATCH`, `PACKAGE_SIZE_REQUIRED`, `REPLACE_EXACT_ACK_REQUIRED`, `NOT_CONFIRMABLE`, `STALE`.
- A8 (C7, QA). `lastCorrectedAt` is renamed `lastChangedAt` and defined as the time of the item's latest event of type `add`, `adjust`, `correct`, or `restore` (never `consume`). The review row shows it as "Last changed". This clarifies AC9's "last corrected or added"; it does not change the criterion's intent.
- A9 (QA). Exact wording, defined as constants in the domain and asserted verbatim by tests: an estimated amount renders as "about <amount>" (existing formatter) plus the caption "Estimated from <fullness label>" with the band's label from `FULLNESS_LABELS`; a number-less item with a band and no size shows "<fullness label>. Add a package size to estimate an amount."; a known-empty item shows "Empty". Matching and shortfall keep their existing "Probably enough" and "approximate" phrases and the available-estimated reason; the suggestions list reuses the matching phrases.
- A10 (QA, AC8). Absence seam: component tests render the pantry, cooking review, shopping, recipes, home, and preferences pages with approximate items and assert that the only reconciliation-related text is the single Review pantry link on the pantry page; a source scan asserts no `setInterval`, `Notification`, badge, or reminder code was added for reconciliation.
- A11 (QA, AC12, AC16). Snapshot method: before and after a migration, a list call, a review view, and a Skip, the test compares a hash of every `pantry_items` and `inventory_events` row and the count of events; they must be equal. Migration lineage is pinned by recording the blob hashes of `0001` to `0007` and `packages/api/src/cooking.ts` at Implementation start and re-checking them at QA and before the hosted apply.
- A12 (QA). The R4 same-millisecond limit applies to the stale check: two writes inside one millisecond may pass `expectedUpdatedAt`; the comparison uses `getTime()` values. This is pinned by a test that documents the limit.
- A13 (Technical Lead). Grant interpretation for the Portfolio PM, to be recorded in the Class A approval entry with the catalog diff: the one new column-level `UPDATE` grant covers only the four new columns, is not a change to any existing grant, and does not change who can read or write existing data; it must not be converted into a table-level grant. Existing catalog and grant snapshot tests and `schema.ts` are updated for the four columns and the one grant, and the pre-existing-object snapshot must still match exactly.

- A14 (confirmation review). `lastChangedAt` is the time of the item's latest event of ANY type (`add`, `adjust`, `consume`, `correct`, `restore`); the row caption is "Last changed" so a cook deduction and a cook undo both count.
- A15 (confirmation review). `acknowledgeReplaceExact` is required whenever a fullness band would replace ANY numeric amount that is not itself fullness-derived (an exact amount, or a user-typed approximate one such as "about 500 g") while a package size is known.

Added negative and boundary tests (in addition to section 7): package-size parsing cases ("0.0 g", "-1 g", "1e3", "1,5 kg", "1/2 kg", "500", "500 g g", "5 oz" with and without kind, whitespace and unicode, 0.0000001 g, an over-long string, "grams" and "L" aliases, "dozen", blank versus whitespace on create and on update); every D7 pairing including an item with no unit and a fullness-derived amount; recompute rules (size change with a derived amount, with an exact amount, with a user-typed "about 500 g", band unknown, band empty keeps the item active, clearing the size); T009-D4 matrix (refused without acknowledgement, replaces with it, ignored when unneeded, no size keeps the exact amount, also through `reconcile adjust`); stale and double press (same token twice, millisecond mismatch, another item's token); archived, foreign, and unknown ids give identical errors; empty band in matching, shortfall, and suggestions including a number-less item; estimated amounts through the real `cooking.confirm` (`NOT_DEDUCTIBLE`, nothing written, and a mix of one confirmed and one estimated ingredient); fold with package-size changes, reconcile, and undo of each; no-op reconcile writes no event; `reviewList`, Skip, and view write nothing; reconcile after a cook (the cook undo is `NOT_LATEST`) and a cook after a reconcile; the 0007 forged-cook refusals still hold with 0008 applied; an anonymous column-level update on the new columns is denied; down then forward, and an injected mid-failure leaves nothing behind.

QA-authored tests (independent authorship, reviewed by a separate session before they count): the migration 0008 catalog, grant, row-hash, down, and failure tests; the 0007 trigger regression; the cross-household and anonymous matrix for the new procedures; the no-write snapshot tests; the AC8 absence checks; the replay and undo fold tests; the hosted script, the cleanup plan, and the browser script. The implementer writes the unit and component tests.

Hosted script additions: re-run the prior Task 008 hosted checks (the table is shared); catalog diff showing exactly four new columns and one new column grant; anonymous and cross-household denial for the new columns and procedures; reconcile versus edit in both orders and double press on the direct and Session pooler connections with fold equal to stored; Chrome pass over empty, error, offline, and expired states; manual VoiceOver with the database verification before cleanup; label-based cleanup with before and after counts, and confirmation that the founder household and the 12 curated recipes are untouched.

## Claude implementation prompt

```text
Implement only this task. First read CLAUDE.md, docs/00-index.md,
docs/delivery/status.md, this file, and the related documents listed above. Summarize assumptions and affected files.
Make the smallest coherent change that satisfies every acceptance criterion.
Respect the binding split trigger: stop and report if reconciliation needs a new
table, a new event type, or a Class B change.
Run relevant checks and report changed files, verification results, remaining
risks, and any decision that still needs human approval.
```

## Implementation status (2026-10-13)

Implemented per the design note and amendments A1 to A15. Local gates at implementation commit `2157172` (task branch `task-009-intake`): `pnpm check` pass; tests domain 374, database 102, API 267, web 134 (forced); `pnpm build` pass; Playwright 19 of 19.

Changed:
- `packages/domain/src/reconcile.ts` (new: package size, estimates, transitions, wording), `pantry.ts` (optional `packageSize`, `REQUIRED_ADD_KEYS`/`DIFF_KEYS`, null normalisation, stepping ends a derivation), `matching.ts` (known-empty counts as zero), `index.ts`.
- `packages/database/migrations/0008_package_size.sql` and `.down.sql`, `src/schema.ts`.
- `packages/api/src/pantry.ts` (DTO and state mapping, create/update semantics, `reconcile`, `reviewList`), `validation.ts`.
- `apps/web`: package-size field, replace notice, estimate wording, `/pantry/review` page and component, error wording, `sr-only` style, tests, one Playwright test.
- Not modified (pinned): `packages/api/src/cooking.ts`, `packages/domain/src/cooking.ts`, migrations `0001` to `0007`.

Lineage pins at implementation (re-check at QA and before any hosted apply):
- `packages/database/migrations`: `d0b640109f5e978ed168bedce6aaa6d14917d81a`
- `packages/api/src/cooking.ts`: `f210385f4f6057b0666d0eaf328524653646f068`
- `packages/domain/src/cooking.ts`: `482ae644ca2672d178d254f168fb64c9b2494e83`
- `packages/database/migrations/0007_cooking.sql`: `273b7b7547d42d9d815d4293d8ee57a1472ecd9b`
- `packages/database/migrations/0007_cooking.down.sql`: `ebe0a5cccc67d41c52ed3c5a78507d1bf1a820ee`
Blob hashes of migrations 0001 to 0007:
- `packages/database/migrations/0001_identity.down.sql`: `ef6ff95a76359aac706db30b752062bf870f97da`
- `packages/database/migrations/0001_identity.sql`: `d3a31ed6bb2505334ea05715b15db80a7bca8a6d`
- `packages/database/migrations/0002_pantry.down.sql`: `aae426c6a3e936b435471ac8d57a3b2efe1284e9`
- `packages/database/migrations/0002_pantry.sql`: `f06416d88a55af6539aea006f253b269dae81dfb`
- `packages/database/migrations/0003_seed_ingredients.down.sql`: `962beec5cfdb1ef97e31c0f600b8ae30ae6e6472`
- `packages/database/migrations/0003_seed_ingredients.sql`: `6fff82cde24069c7e996904269f7757dca26f79d`
- `packages/database/migrations/0004_recipes.down.sql`: `85c481b6897076592b8b49bba51f13e989b14e35`
- `packages/database/migrations/0004_recipes.sql`: `430597d9fcb717a6ce154cc2ce676ed8baf8fb5a`
- `packages/database/migrations/0005_seed_curated_recipes.down.sql`: `9d3ff736a19726d59cb4bb329682df5ab122890e`
- `packages/database/migrations/0005_seed_curated_recipes.sql`: `e517aa2a9f699e4c20bc664d2ab065ea4e401173`
- `packages/database/migrations/0006_shopping.down.sql`: `b24c3e89772d259859ed0fba62462c67517c7a9a`
- `packages/database/migrations/0006_shopping.sql`: `00bc53841da6d2f778ddf78e140ddb909d73694f`
- `packages/database/migrations/0007_cooking.down.sql`: `ebe0a5cccc67d41c52ed3c5a78507d1bf1a820ee`
- `packages/database/migrations/0007_cooking.sql`: `273b7b7547d42d9d815d4293d8ee57a1472ecd9b`
Migration 0008 (the exact lineage proposed for the Portfolio PM; Class A under T009-D5):
- `packages/database/migrations/0008_package_size.down.sql`: `924489d05d0e4b828e79fbc3099a33ee60c68b47`
- `packages/database/migrations/0008_package_size.sql`: `e6ced601f079857ca49459b02a05290108f9e100`

Deviations and decisions made while implementing (none changes an acceptance criterion): (1) `parsePackageSize` is stricter than the general parser (the parser tolerates trailing words such as "500 g g"; a package size must be only a number and a unit). (2) `adjustStoredQuantity` (the +/- buttons) now clears the fullness band when it steps a number, so a stepped estimate is not later overwritten by a size change (tested). (3) The two pre-existing tests that enumerate procedures and replay states were updated for the new procedures and the explicit `packageSize` (design A2). (4) No `CHECK` or default was added (the split trigger as written).

Traceability (AC -> local evidence; QA rows are added by Independent QA):
- AC1: `packages/domain/test/reconcile.test.ts` "parsePackageSize"; `packages/api/test/package-size.test.ts` "package size entry"; web `pantry-screen.test.tsx` "package size and fullness estimates".
- AC2, AC3, AC4: domain "estimateFromFullness", "applyPackageSize", "applyFullnessBand"; API "fullness to amount".
- AC5: domain D7 table; API "refuses a mass size on a volume amount".
- AC6, AC7: API "estimates stay out of cooking" (real `cooking.confirm`, mixed ingredients, matching wording); domain "calculations with estimates and known-empty items".
- AC8: web "shows no reconciliation prompt anywhere" and the source scan; no timer or notification code.
- AC9, AC10, AC11: API "reconcile" group, "review list and views write nothing"; web `pantry-review-ui.test.tsx`.
- AC12: API snapshot tests (rows and events unchanged by list, view, skip, refused writes); database "changes only the four columns ... leaves existing rows alone".
- AC13: all Task 008 suites unchanged and passing; API "reconcile after a cook ..."; database "does not disturb the Task 008 integrity triggers".
- AC14: API "a stale screen cannot overwrite, and a double press writes once"; web "disables every action while one is saving".
- AC15: `boundary.test.ts` (both new procedures: signed-out, expired, no household, foreign ids); API foreign and unknown ids identical; database RLS and anonymous test; Playwright signed-out test.
- AC16: database `package-size.test.ts` (additive scan, catalog diff, down and up, mid-failure).
- AC17: domain exact-decimal tests; fold equals stored in API tests.
- AC18: web axe tests, keyboard test; manual VoiceOver is a Hosted Verification item with database verification before cleanup.

### Technical Lead code review (independent session, 2026-10-13): Approve with changes, all required changes made

Reviewed the diff against `main` at `2157172`. No Blocker or High finding. Required changes and dispositions:

- Finding 1 (Medium): "empty" behaved differently with and without a package size (an estimate versus a confirmed zero). Fixed: an explicit empty is always a confirmed zero (a number only when the unit is known) through every path, including a size change afterwards; tested. This clarifies AC2: the empty band is not an estimate.
- Finding 2 (Medium): reconcile "adjust" with typed fullness text such as "half full" ignored a stored package size. Fixed: it follows the band rules (estimate with the stored size, acknowledgement over an exact amount, `PACKAGE_SIZE_REQUIRED` without a size); tested.
- Finding 3 (Low): a failed list refresh after a committed write was shown as a failed write. Fixed: the write is reported as saved, with a refresh message; tested.
- Finding 4 (Low): the replace-exact tick stayed ticked when the fullness changed. Fixed; tested.
- Finding 5 (Low, accepted): `updatePayload` sends the acknowledgement whenever a band replaces a numeric amount, even if no size is present; the server then leaves the exact amount unchanged without an error. Recorded as a known small silent case in the pantry form.
- Finding 6 (Low, recorded deviation from design section 4): `reviewList` orders `needsReview` first, then name; it does not separate approximate, estimated, and unknown within the first group. The review page groups by location.

Local gates after the fixes: `pnpm check` pass; tests domain 375, database 102, API 267, web 135; build pass; Playwright 19 of 19.

## Independent QA

> HISTORICAL: written before the later events recorded in the Closure package at the end of this file (migration 0008 applied once on 2026-10-14, hosted defect 7.6 found, fixed and closed, Gate 6 passed on `ff88105`, delta audit approved). Where this section and the Closure package differ, the Closure package is current.

Owner: Independent QA Engineer session (did not write the implementation or its tests). Approver: a separate Technical Lead reviewer session that implemented neither the feature nor the QA evidence (the owner does not approve its own gate).

Product code tested: `5077712` on `task-009-intake` (product code unchanged by QA; QA added only the three test files and the hosted script listed below, and this section). The Implementation status text above was treated as a claim; every row below was rerun by QA.

### Check results (fresh at 5077712, forced past the Turborepo cache)

| Check | Result |
| --- | --- |
| `pnpm check` (ESLint, `turbo run typecheck --force`, Prettier) | Pass. ESLint exit 0; typecheck 4 of 4 tasks, 0 cached; Prettier clean (also with QA's new files) |
| `pnpm turbo run test --force` at 5077712 before QA files | Pass: domain 375 (16 files), database 102 (5), API 267 (11), web 135 (9); 0 failures |
| Same, with QA's three new files | Pass: domain 375, database 110 (6 files), API 365 passed + 4 expected fails (12 files), web 153 passed + 1 expected fail (10 files); 0 unexpected failures. The 5 "expected fail" tests are `it.fails` markers for open findings QA-1, QA-2, QA-3 (they turn into failures when the defect is fixed, so the fix must remove the marker) |
| `pnpm turbo run build --force` | Pass. `/pantry/review` present in the route table |
| `pnpm --filter @smartpantry/web e2e` | Pass. 19 of 19 passed |
| Lineage pins re-verified (`git hash-object`, `git rev-parse`) | All 16 migration blobs (0001 to 0007 up and down, 0008 up and down) equal the recorded values; migrations tree `d0b64010...`, `packages/api/src/cooking.ts` `f210385f...`, `packages/domain/src/cooking.ts` `482ae644...`, `0007_cooking.sql` `273b7b75...`, `0007_cooking.down.sql` `ebe0a5cc...` all equal; `0008_package_size.sql` `e6ced601...` and `.down.sql` `924489d0...` equal; `git diff main` over migrations, `api/src/cooking.ts`, and `domain/src/cooking.ts` shows only the two new 0008 files |

### Scope review (diff main..5077712 read for the pantry, reconcile, matching, validation, migration, and review-page code)

- Matches the design: four nullable columns and one column-level grant, no `CHECK`, default, backfill, index, policy, or trigger change; `pantry.reconcile` and `pantry.reviewList` added; `cooking.ts` (API and domain) and migrations 0001 to 0007 untouched; no timer, notification, badge, or banner code; the single "Review pantry" link is in `apps/web/app/pantry/page.tsx` only.
- Beyond or different from the design (all recorded, none blocking): `reviewList` orders `needsReview` first then name, not approximate/estimated/unknown separately (Technical Lead Finding 6, accepted); `adjustStoredQuantity` now clears the band (disclosed deviation 2); a known-empty `0 g` amount is replaced by a band without the A15 acknowledgement (code exemption `isKnownEmpty`, not stated in A15; QA-5, Low observation).
- Missing against the design: design A10 asks for component tests that render the cooking review, shopping, recipes, home, and preferences pages; the implementation covers only the pantry screen by render and the rest by a source scan. QA's source scan adds the whole-app single-link check, but a render test per page is still absent (QA-6, Low).
- Create path and "empty": the Technical Lead fix for Finding 1 says an explicit empty is a confirmed zero "through every path", but creating an item with the empty band or the text "empty" and no package size still stores an estimate (QA-1).

### Traceability matrix

Commit for every row: `5077712`. "Impl" names the implementer's file; "QA" names QA-authored tests (QA db = `packages/database/test/qa-package-size.test.ts`, QA api = `packages/api/test/qa-package-size.test.ts`, QA web = `apps/web/test/qa-pantry-review-ui.test.tsx`).

| AC | Evidence (rerun by QA) | Result |
| --- | --- | --- |
| AC1 package size entry | Impl domain `reconcile.test.ts` "parsePackageSize", api `package-size.test.ts` "package size entry", web `pantry-screen.test.tsx`; QA api "boundary and parsing cases" (12 accepted spellings, 25 rejections with PACKAGE_SIZE_ tokens and no write, unicode, whitespace, over-long, ounce kind) | Pass (QA-4 observation: "1/2 kg", "1 dozen" are accepted as exact numbers) |
| AC2 fullness to amount | Impl domain "estimateFromFullness", api "fullness to amount"; QA api "empty semantics" (all update, reconcile, and with-size create paths), "fold equals stored" | Pass for sized items; the empty band on create with no size: see QA-1 |
| AC3 no size, no number | Impl api "without a size no number is invented"; QA api scripted sequence (band without size stays number-less) | Pass |
| AC4 explicit band replaces exact (T009-D4) | Impl api "a band over a numeric amount needs the acknowledgement"; QA api "A15" matrix (4 starts x 3 paths = 12 cells), undo restores | Pass |
| AC5 dimension safety (D7) | Impl domain D7 table, api "refuses a mass size on a volume amount"; QA api "D7" 9 pairings x 4 paths (create, size update, amount update, reconcile adjust), no-unit item, derived follows new dimension, no mass-to-volume | Pass |
| AC6 uncertainty shown | Impl api "estimates stay out of cooking", domain "calculations with estimates", "wording"; QA api "QA-1 consequence in matching" (Mark empty gives missing) and cooking tests | Pass (QA-1 for the create path) |
| AC7 not deductible | Impl api "cooking.confirm refuses a fullness-derived amount"; QA api "estimates through the real cooking.confirm" (4 bands NOT_DEDUCTIBLE and nothing written; confirmed estimate becomes deductible; cook undo works) | Pass |
| AC8 user-opened only | Impl web "no reconciliation prompt", source scan; QA web "no reconciliation prompt anywhere else" (exactly one link in the whole app, AppNav has none, no timer/notification/push/dialog/bulk code in app, components, lib, API and domain sources, no automatic write on load) | Pass (QA-6) |
| AC9 review list | Impl api "review list and views write nothing", web `pantry-review-ui.test.tsx`; QA api (ordering, `lastChangedAt` = latest event of any type including a cook, archived absent, cross-household absent), QA web "uncertainty is carried by words" | Pass |
| AC10 item actions | Impl api "reconcile" group, web; QA api "fold equals stored" (confirm, adjust amount, adjust band, empty), QA web keyboard tests | Pass |
| AC11 events and revert | Impl api "reconcile"; QA api: one `correct` per write, row `updated_at` = `occurred_at` = `created_at` after the wait, scripted sequence where after every step undo returns the exact earlier state and undoing the undo returns the later one, seeded random walks (4 x 40 operations, fold equals stored after each) | Pass |
| AC12 no automatic change | Impl api snapshots, database "leaves existing rows alone"; QA db (hash of all pre-0008 columns of `pantry_items`, `inventory_events`, `cooking_records`, `cooking_deductions` equal before and after, new columns null); QA api (hash of every pantry row and event unchanged by `reviewList`, `list`, `events`, refused writes, bulk reads) | Pass |
| AC13 Task 008 regression | All Task 008 suites unchanged and green; QA db "Task 008 integrity triggers still hold with 0008 applied" (positive control cook and undo with a size write, forged cook and undo refused, mark cannot be cleared); QA api cook then reconcile gives NOT_LATEST via the real API | Pass |
| AC14 stale and double press | Impl api "stale screen cannot overwrite"; QA api (simultaneous double press: one write, one STALE; any other change, even a note or size, stales the token; other-item, future, past, plus or minus 1 ms, malformed tokens; next token chain; no-op returns same token); deterministic fake-clock ordering tests for reconcile versus edit in both orders and a queued double press | Pass (R4 millisecond limit unchanged) |
| AC15 authorization and privacy | `boundary.test.ts`; QA api (signed-out, expired, no household for 5 calls; NOT_FOUND identical to unknown id for 6 foreign attempts; foreign `create` location; wrong-token probe cannot distinguish foreign from unknown); QA db (anon update, select, insert denied; cross-household update 0 rows, insert refused; protected columns still not updatable; no delete) | Pass |
| AC16 migration | Impl db `package-size.test.ts`; QA db (catalog diff = four columns and the four new column ACL entries only, `authenticated=w` only, no anon or PUBLIC; policies, constraints, triggers, functions, indexes, table ACLs equal; applied over a database holding Task 008 cooks and an undone cook; down then forward with sizes present; double apply and double down fail without change; injected failure at three points of up and two of down leaves catalog and rows unchanged) | Pass |
| AC17 exactness | Impl domain exact-decimal tests; QA api fold equals stored everywhere | Pass except QA-2 (values over 40 significant digits are rounded silently) |
| AC18 accessibility | Impl web axe and keyboard tests; QA web (Tab order, Space/Enter, adjust form by keyboard, disabled Save, axe in loaded, adjust-open, and alert states, all states) | Pass for automated checks; QA-3 (focus lost after Confirm); manual VoiceOver is hosted item H5 |

Summary: 18 criteria; 0 Fail; 17 Pass; AC2, AC6, AC17, and AC18 carry the findings below; AC18 also has an open hosted item.

### QA-authored tests (need review by a separate session before they count as evidence)

| File | Tests | Result at 5077712 |
| --- | --- | --- |
| `packages/database/test/qa-package-size.test.ts` | 8 (catalog and row diff with Task 008 cooks, down/up round trip, double apply/down, injected failures, authorization on the new columns, Task 008 trigger regression x3) | 8 pass |
| `packages/api/test/qa-package-size.test.ts` | 102 (authorization 3, D7 matrix 13, A15 matrix 14, empty semantics 3, matching 2, stale and double press 5, no-write 3, fold 3, estimates through cooking 6, parsing and boundary 52, ordering 5; includes 4 `it.fails` markers) | 98 pass, 4 expected fail (QA-1 x2, QA-2 x2) |
| `apps/web/test/qa-pantry-review-ui.test.tsx` | 19 (keyboard 5, states 8, focus 1, absence 3 and scan, plus the list test) | 18 pass, 1 expected fail (QA-3) |

Deterministic: fresh rows per test, a fixed LCG seed, a faked `Date` only in the ordering group, no sleeps. QA tests were not copied from the implementer's.

### Mutation sanity (each mutation was reverted with `git checkout`; `git status` then showed only the new QA files)

| Mutation | Caught by |
| --- | --- |
| M1 drop the stale check in `pantry.reconcile` | Impl 1 api test; QA 7 api tests (double press, token matrix, ordering order 2 and double press) |
| M2 drop the acknowledgement check (`applyFullnessBand`) | Impl 3 domain + 2 api tests; QA A15 cells for all three paths |
| M3 make `quantityFromFullness` return `confirmed` | Impl 17 domain + 9 api tests (QA's own fullness tests also fail through the same paths) |
| M4 `reviewList` writes: a no-op `notes` rewrite SURVIVED (an identical value changes no row: equivalent mutant); `updated_at` touch caught | Impl 1 api test; QA "pure read sequence leaves the pantry hash unchanged" |
| M5 remove the dimension check (`dimensionsAgree` always true) | Impl 5 domain + 2 api tests; QA D7 matrix (count-vs-mass and count-vs-volume cells and others) |
| M6 `diffItemState` does not normalise `undefined` to `null` | Impl domain "old add event without packageSize" only; no QA test (not reachable through the API because `rowToState` always emits null; equivalent at the API level) |
| M7 remove the known-empty rule in matching | Impl domain 1 test; QA "Mark empty is MISSING in matching" |
| M8 `confirm` without the number-and-unit rule | Impl domain + api; QA no-write test |
| M9 add `id` to the migration's column grant | Impl "strictly additive" test; QA authorization test (updating `id` succeeded) |
| M10 grant the new columns to `anon` too | Impl catalog test; QA catalog and ACL diff |

### Findings log

No Critical or High finding. Severity per `delivery/quality-strategy.md`.

| ID | Severity | Finding | Steps to reproduce | Expected fix | Status |
| --- | --- | --- | --- | --- | --- |
| QA-1 | Medium | An item created with the empty band (or the text "empty") and no package size is stored as an `estimated` fullness-only item, not as a confirmed known-empty zero. Update, reconcile, and any create with a size give the confirmed zero. In matching the created item is "Your pantry has this, but without an exact amount" (uncertain), while the same item after Mark empty is "none" (missing). This overstates stock the user said is empty and contradicts the Technical Lead Finding 1 disposition ("through every path") and design A4 | `pantry.create({ name, locationId, ingredientId: "all-purpose-flour", fullness: "empty" })`, then `suggestions.explain` for a recipe using flour; compare after `pantry.reconcile` with `{ kind: "empty" }`. QA tests: api `it.fails` "QA-1" x2 | Make `buildStoredQuantity` or the create path treat band `empty` (and text "empty") as `confirmed`, issues cleared, like `estimateFromFullness`; remove the two `it.fails` markers | Open |
| QA-2 | Low | A package size or an estimate with more than 40 significant digits is silently rounded in storage (domain working precision): "123456789012345678901234567890123456789012345 g" is stored as "...789000000"; 0.75 of a 40-digit size is rounded to 40 digits. Violates "no rounding in storage" (AC17) for unrealistic inputs | api `it.fails` "QA-2" x2 (create with that text) | Refuse values that cannot be held exactly (a specific PACKAGE_SIZE_ token), or widen precision for these operations; remove the markers | Open |
| QA-3 | Low | After Confirm by keyboard the row's Confirm button disappears (the item becomes exact) and focus drops to the page body, so a keyboard or screen-reader user loses their place in a long list | web `it.fails` "QA-3" | Move focus to the row (or the next row's first action) after a successful write | Open |
| QA-4 | Low (observation, ruling needed) | `parsePackageSize` accepts "1/2 kg", "½ kg", and "1 dozen" as exact numbers (500 g, 12 each). The design lists "1/2 kg" among the negative and boundary cases without saying which way | api parsing group | Technical Lead rules accept or reject; the tests currently pin accept | Open |
| QA-5 | Low (observation) | A15 says the acknowledgement is required over ANY numeric amount that is not itself fullness-derived; the code exempts a known-empty `0 g` amount | api A15 test "pin: a known-empty amount is replaced without an acknowledgement" | Technical Lead accepts (zero is not a meaningful amount to protect) or removes the exemption | Open |
| QA-6 | Low | Design A10 asks for per-page render tests that no reconciliation text appears on the cooking, shopping, recipes, home, and preferences pages; only the pantry page is rendered, the rest are covered by a whole-app source scan (one link, no timer/notification/dialog code) | web QA "no reconciliation prompt anywhere else" | Accept the scan as sufficient, or add render tests | Open |

Behaviors confirmed correct on purpose: stale and double press (one write, one STALE, including a true simultaneous pair), tokens from other items and other formats, no write by view/skip/refusal (hash of every row and event), fold equals stored through a 12-step script with undo and redo of every step and 160 seeded random operations, legacy events without `packageSize` still replay and undo, the estimate stays out of `cooking.confirm`, a confirmed estimate becomes deductible and its cook is undoable, migration over existing Task 008 cooks leaves every old column byte-identical, the four-column/one-grant diff, anonymous and cross-household denial on the new columns, forged-cook and forged-undo refusals still hold with 0008 applied, injected failure at five points leaves nothing behind.

### Hosted verification items (cannot be shown locally; script in `009-hosted-verification-script.md`)

> HISTORICAL: written before the later events recorded in the Closure package at the end of this file (migration 0008 applied once on 2026-10-14, hosted defect 7.6 found, fixed and closed, Gate 6 passed on `ff88105`, delta audit approved). Where this section and the Closure package differ, the Closure package is current.

- H1. Preflight (0001 to 0007 present, 0008 absent), lineage re-check, apply 0008 in one transaction, post-apply snapshot comparison (four columns, one column grant, all pre-existing objects identical, per-table row hashes equal), only after the Portfolio PM approves the exact lineage and rollback evidence (AC16).
- H2. Hosted catalog and direct-SQL checks with positive controls: column grants, anonymous and cross-household denial of the new columns, Task 008 triggers still refuse forged cooks and undos (AC15, AC16, AC13).
- H3. Concurrency with real separate connections on the direct connection AND a proven Session pooler (the Task 008 `DATABASE_POOLER_URL` was not a pooler): reconcile versus edit in both orders, double press, reconcile versus cook and cook undo, lock timeout BUSY, N = 20, zero `40P01`, fold equals stored (AC11, AC14).
- H4. Hosted API workflow: T009-D4/A15 matrix, D7 pairings, empty semantics (will fail until QA-1 is fixed), clock ordering repeated 10 times, no-write snapshots, logs grep, Task 008 regression (AC1 to AC15).
- H5. Signed-in Chrome pass (harness-opened window, fresh server, request and URL capture, states, axe) and the manual VoiceOver pass of the review page with the database verification BEFORE cleanup (AC8, AC18).
- H6. Exact cleanup counts and hashes; founder household and the 12 curated recipes untouched.
- H7. Portfolio PM Class A approval for 0008 recorded before any apply (T009-D5, design A13).

### QA verdict (owner)

Ready for approver review at product commit `5077712`, with these conditions. All 18 criteria have passing local evidence; no Critical or High finding; hosted items H1 to H7 are open by design. QA-1 (Medium) should be fixed (small, local, with its two `it.fails` markers removed) or accepted by the Technical Lead with a written note before Hosted Verification, because the hosted script's empty-semantics check cannot pass otherwise. QA-2 to QA-6 are Low and may be fixed or accepted. The three QA test files and the hosted script need review by a separate session before they count as evidence. The hosted application of 0008 must not happen until the Portfolio PM approves the exact migration lineage and rollback evidence.

### QA findings: dispositions and fixes (2026-10-13, product commit after QA: `0c4f41d`)

The QA record above was written at `5077712`. The findings were then handled as follows; the five `it.fails` markers QA left were flipped to ordinary passing tests, which is the evidence that each fix works.

- QA-1 (Medium) FIXED: an explicit empty (band or typed "empty") is a confirmed known-empty on every path, including create with no package size (`buildStoredQuantity`). Matching now reports it as missing, not "has this without an exact amount".
- QA-2 (Low) FIXED by refusal: `parsePackageSize` refuses more than 30 significant digits (`PACKAGE_SIZE_INVALID`), so stored sizes and their estimates stay exact (AC17).
- QA-3 (Low) FIXED: after a review action the row takes focus (`tabIndex=-1` row, restored after the busy state), so a keyboard user keeps their place.
- QA-4 (Low) RULING: "1/2 kg", a unicode fraction, and "1 dozen" are exact numbers and are accepted (pinned in domain tests). The design needed no change.
- QA-5 (Low) FIXED: a known-empty numeric zero is replaced by a band only with the acknowledgement, like any numeric amount (A15 as written). QA's pin test and the scripted sequence were updated to this behavior by the Delivery Lead; the change is the intended one.
- QA-6 (Low) COMPENSATED: a test scans the whole app (app, components, lib) and asserts that only `app/pantry/page.tsx` references the review route, so no other page can link or prompt for it; per-page render tests for the other pages remain not done (accepted deviation from design A10).

Local gates at `0c4f41d`: `pnpm check` pass; tests domain 376, database 110, API 369, web 155 (all QA-authored tests included, no expected-fail markers); `pnpm build` pass; Playwright 19 of 19.

### Gate 5 sign-off (2026-10-13)

> HISTORICAL: written before the later events recorded in the Closure package at the end of this file (migration 0008 applied once on 2026-10-14, hosted defect 7.6 found, fixed and closed, Gate 6 passed on `ff88105`, delta audit approved). Where this section and the Closure package differ, the Closure package is current.

- Approver: a separate Technical Lead reviewer session that implemented neither the feature nor the QA evidence. Verdict: **Approve with changes** (documentation only, made below). Its own forced run at head `49db075` (product code `0c4f41d`): `pnpm check` pass; tests domain 376, database 110, API 369, web 155; `pnpm build` pass; Playwright 19 of 19. No open Critical, High, or Medium finding.
- QA-authored tests may count as evidence. The approver sampled more than eight, found no sleeps, skips, or order dependence, and ran four mutants of its own on the product code (remove the empty-is-confirmed rule, raise the digit cap, restore the known-empty acknowledgement exemption, remove the focus restore); all four were killed and the tree was restored.
- Provenance note: the QA test files were first committed at `0c4f41d`, after the Delivery Lead (not QA) edited two QA-authored tests to match the intended QA-5 behavior (the pin now requires `REPLACE_EXACT_ACK_REQUIRED` then succeeds with the acknowledgement; the scripted sequence passes the acknowledgement for "band again"). The approver verified the final form.
- Test caveats (recorded, not blocking): about 12 QA sites use a bare `.rejects.toThrow()` (authorization and failure-injection checks) that would also pass on an unrelated error; the web test "the list is a real list" ends in a tautology about orphan rows and must not be cited as evidence for that point. The QA record's "Product code tested `5077712`" and its H3/H4 notes predate the fixes; the dispositions section above supersedes them.
- Hosted script refreshed for the fixes (QA-1 and QA-2 expectations, 30-digit boundary, known-empty start state in the acknowledgement matrix).
- Lineage confirmed: against `main` only `0008_package_size.sql` and `0008_package_size.down.sql` are new in migrations; 0001 to 0007, `packages/api/src/cooking.ts`, and `packages/domain/src/cooking.ts` are unchanged.
- Gate 5 result: PASSED at product code `0c4f41d`. Hosted items H1 to H7 stay open. Hosted Verification is NOT open: it needs the Portfolio PM Class A approval of the exact migration lineage and rollback evidence below.

## Hosted Verification, first run (2026-10-14) and Implementation reopened

Evidence: `009-hosted-verification-record.md` (written at the end of the rerun). Migration `0008_package_size` was applied ONCE to the hosted development project on 2026-10-14 (preflight: 0007 present and enabled, 0008 absent, Postgres 17.11, no idle transactions; one transaction; success; post-apply: exactly four nullable columns, exactly four `authenticated=w` column ACL entries, relacl, policies, constraints, triggers, functions, indexes, per-table row hashes and all counts identical to the preflight). It is not reapplied or edited.

First-run results (product code `0c4f41d`): sections 4 and 6 (38 checks) pass; the browser pass passes on a fresh server; concurrency on the direct connection and on a confirmed Session pooler (host class, client address differs, session state kept) passes 20 of 20 for every case with zero `40P01` and every fold equal to the stored row, EXCEPT:

- **Defect 7.6 (blocking, product):** `pantry.reconcile` and the other pantry mutations set no `lock_timeout`; the design (section 6) promised a retryable `BUSY` after about five seconds. On the hosted service a blocked reconcile waited about 8.2 seconds and then applied, 3 of 3 times on each connection mode. Nothing was corrupted (the fold held), but a stuck lock holder hangs requests. Classified blocking by the Portfolio PM; Implementation reopened.
- **Low 1:** a known-empty item with no unit read "Empty (approximate)".
- **Low 2:** after a successful Adjust the form stayed open with the old text.
- Harness issues found and fixed during the run (not product defects): fold comparison by JSON key order, timestamps returned as text, a stale server holding the port, the add-form reset race, and a synchronization weakness in case 7.4b (rerun with a tighter wait, 20 of 20 on both modes).

**Manual VoiceOver pass: NOT RUN. Founder-accepted missing manual accessibility evidence (2026-10-14), recorded as an acceptance of risk, not a pass.** A session was prepared (harness-opened window, checklist `009-voiceover-checklist.md`); the observer was not used. The session was closed and its data deleted (0 rows left for the run's households). Automated keyboard, axe, labeling, focus, and alert evidence remains valid. The founder asked not to be asked for another VoiceOver check. This acceptance does NOT cover defect 7.6.

### Reopened Implementation: changes (product commit `ff88105`)

- `packages/api/src/pantry.ts`: the shared `lockItem` now sets `lock_timeout = '5s'` (transaction-local) before the `for update` wait and maps a timeout (SQLSTATE 55P03) to `CONFLICT BUSY`; every covered mutation uses it: update, adjust, archive, restore, undo, reconcile. The transaction rolls back, so no event is written and the row is unchanged. `create` takes no item lock and is unaffected. `packages/api/src/cooking.ts` is untouched.
- `packages/domain/src/pantry.ts`: a confirmed empty reads "Empty", not approximate.
- `apps/web/components/pantry-review.tsx`: a successful adjustment closes the form and clears the typed amount, fullness, and tick; a refused save keeps what was typed.
- Tests added: `packages/api/test/lock-timeout.test.ts` (10: helper sets the setting before the wait, maps only a lock timeout, rethrows others; for update, adjust, archive, undo, reconcile, restore: BUSY, hash of every row and event count unchanged, `lock_timeout` statement executed first, retry after the lock is released applies exactly one event; setting is transaction-local; two mutants of `lockItem` are killed), web tests for the closed form and for the refused save, domain and web tests for known-empty wording. One QA-authored web test (`qa-pantry-review-ui.test.tsx`, "a band over an exact amount is sent unticked") was edited by the Delivery Lead so its refused save is a real server refusal; QA re-verifies it.
- Local gates at `ff88105`: `pnpm check` pass; tests domain 378, database 110, API 379, web 159; `pnpm build` pass; Playwright 19 of 19.
- Lineage after the change: migration blobs `0008_package_size.sql` `e6ced601f079857ca49459b02a05290108f9e100` and `0008_package_size.down.sql` `924489d05d0e4b828e79fbc3099a33ee60c68b47`, and the migrations tree `d0b640109f5e978ed168bedce6aaa6d14917d81a`, are UNCHANGED. The product-code lineage approved at `0c4f41d` is SUPERSEDED for the changed files (`packages/api/src`, `packages/domain/src`, `apps/web/components`, and the tests); a focused Portfolio PM delta audit is required before Closure.

### Independent QA, reopened (ff88105)

Owner: Independent QA Engineer (did not write the fix). No product code, migration, or env file was touched, no hosted database was contacted, nothing was committed.

**Check results (fresh; tests with `turbo run test --force`, build with `turbo run build --force`).**
`pnpm check` pass. Tests at `ff88105` as delivered: domain 378, database 110, API 379, web 159, all pass (matches the expected counts). `pnpm build` pass (cache miss, executed). Playwright 19 of 19. With the QA files added below: domain 386, database 110, API 398, web 174, all pass; `pnpm check` still passes.

**Lineage.** `0008_package_size.sql` `e6ced601f079857ca49459b02a05290108f9e100` and `.down.sql` `924489d05d0e4b828e79fbc3099a33ee60c68b47` unchanged; migrations tree `d0b640109f5e978ed168bedce6aaa6d14917d81a` unchanged; `packages/api/src/cooking.ts` `f210385f4f6057b0666d0eaf328524653646f068` and `packages/domain/src/cooking.ts` `482ae644ca2672d178d254f168fb64c9b2494e83` unchanged. Product files changed since `0c4f41d` (`git diff --stat 0c4f41d ff88105` over `packages/*/src`, `apps/web/{app,components,lib}`, migrations): exactly three, `packages/api/src/pantry.ts`, `packages/domain/src/pantry.ts`, `apps/web/components/pantry-review.tsx`. Everything else in the diff is tests and docs.

**Scope review.** `lockItem` sets `set local lock_timeout = '5s'` before the `for update`, maps only `isLockTimeout` (SQLSTATE 55P03, or a message containing "lock timeout") to `CONFLICT BUSY`, and rethrows everything else. All six covered mutations (update, adjust, archive, restore, undo, reconcile) reach it (`lockItem` call sites at update, adjust, archive, restore, reconcile, undo); `create` takes no item lock; reads use `lockItemRead` (no lock). The throw happens inside the request transaction, so the transaction rolls back and no event is written. `domain/pantry.ts`: known empty means `fullness === "empty"` and `confidence === "confirmed"`. `pantry-review.tsx`: `run` now returns whether a change was saved and the form closes and clears only then; STALE, validation, BUSY, offline and unknown errors keep the form.

**Traceability.**
- Defect 7.6 (blocking): `lockItem` in `packages/api/src/pantry.ts`; implementer tests `packages/api/test/lock-timeout.test.ts` (10); QA tests `packages/api/test/qa-lock-timeout.test.ts` (19). Local evidence is by injection of the exact Postgres failure (PGlite has one connection, so a real blocked wait cannot occur); the real behavior (about 5 s, direct and pooler) is a HOSTED item, still open.
- Low 1 (known empty described as approximate): `describeStoredQuantity`; tests `packages/domain/test/reconcile.test.ts`, `apps/web/test/pantry-screen.test.tsx`, `pantry-review-ui.test.tsx`, QA `packages/domain/test/qa-known-empty.test.ts` (8), `apps/web/test/qa-pantry-review-closed-form.test.tsx` (4 of its 15).
- Low 2 (adjust form stays open): `apps/web/test/pantry-review-ui.test.tsx`, QA `qa-pantry-review-closed-form.test.tsx` (11 of its 15).

**QA-authored tests added (need review by a separate session before they count as evidence).**
- `packages/api/test/qa-lock-timeout.test.ts` (19): for update, adjust, archive, restore, undo, and reconcile confirm, empty, and adjust, an injected 55P03 on the item lock gives CONFLICT BUSY; the injection asks the REAL database for `lock_timeout` at that moment (must be `5s`); the md5 of every pantry row, the event count, and every `updated_at` are unchanged; the retry applies exactly one event. `create` is unaffected (no item lock, no setting). Reads are unaffected. A lock that is acquired leaves STALE and ARCHIVED unchanged (not BUSY). Plain error, 40P01, 57014, 40001, 23505 and 08006 are not BUSY and write nothing; a missing item stays NOT_FOUND. After a success, after a BUSY rollback, and in a fresh transaction `show lock_timeout` is the default `0`.
- `apps/web/test/qa-pantry-review-closed-form.test.tsx` (15): the form closes and clears on success (amount, band, and tick), reopens empty, and focus returns to the row; the form is not closed while the save is pending; STALE, AMOUNT_INVALID, REPLACE_EXACT_ACK_REQUIRED, BUSY, an unknown server error and an offline failure keep the typed text and show an alert, and an offline retry then saves and closes; double press writes once; known-empty reads Empty on the Pantry list and the review row, an estimated-confidence empty and a plain band stay approximate, and a confirmed zero with a number is not "about".
- `packages/domain/test/qa-known-empty.test.ts` (8): `describeStoredQuantity` and `describeUncertainty` for known empty with and without a number, blank or typed original text, estimated empty, every other band confirmed, and the matching message (none, never unknown or approximate; an estimated empty is NOT zero).

**Mutation sanity** (each applied to the product file, tests run, then `git checkout -- <file>`; `git status` afterwards showed only the three new QA test files):
| Mutation | Killed by |
|---|---|
| remove the `set local lock_timeout` statement | implementer 6 tests (helper plus update, adjust, archive, undo, reconcile); QA 8 (every op, restore included) |
| remove the BUSY mapping | implementer 7; QA 8 |
| map every error to BUSY | implementer 1; QA 6 (each non-lock error class) |
| `set` instead of `set local` | implementer 7; QA 1 (the leak check) |
| 60 s instead of 5 s | implementer 6; QA 8 |
| `describeStoredQuantity` ignores known empty | `reconcile.test.ts` 1; QA 2 |
| known empty ignores `confidence` (`fullness === "empty"` only) | NOT killed by any implementer test (domain reconcile, web pantry-screen and review tests all still pass); QA 1 |
| form does not close after a save | implementer 1; QA 5 |
| form closes even on refusal | implementer 1 and older QA tests 3; new QA 6 |

**Review of the Delivery Lead's edit of `qa-pantry-review-ui.test.tsx`.** Sound. The test "a band over an exact amount is sent unticked ..." previously relied on a default mock that succeeds; with the new behavior a successful save closes the form, so the later `getByLabelText(/Replace the exact amount/)` would fail. The edit adds `mockRejectedValueOnce(BAD_REQUEST REPLACE_EXACT_ACK_REQUIRED)`, which is what the real server does for an unacknowledged replacement, so the form stays open. The call assertion (no acknowledgement sent) and the unchecked-tick assertion are unchanged, so nothing is weakened. A weakness remains: the edited test does not itself assert that the alert is shown; `qa-pantry-review-closed-form.test.tsx` covers the refusal and alert case.

**Findings.**
- QA-6 (Info): the implementer's tests do not kill the mutation that treats any `fullness: "empty"` as known empty regardless of confidence. The QA test does; the implementer's suite is otherwise adequate.
- QA-7 (Info): the lock timeout is proven locally only by injecting the Postgres error, and the 5 s / retry / pooler behavior is not locally provable. The hosted rerun is required.
- QA-8 (Info): when the review row shows a known empty item it prints "Empty" twice (the amount and the uncertainty hint). Harmless; not changed.
- No Critical, High, Medium or Low findings.

**Hosted script.** `009-hosted-verification-script.md` section 7 step 6 now covers every mutation, a measured 4.5 to 6.5 s elapsed time (the first run showed 8.2 s), unchanged row/event/`updated_at`, the setting not leaking through the pooler, create unaffected, an under-5 s hold not reported as BUSY, and a successful retry; section 8 steps 6 and 8 add the Empty wording and the form closing and clearing after a save and keeping text on a refusal. No check was weakened.

**Hosted items still open.** Rerun of the affected hosted checks (section 7 step 6, section 8 steps 6 and 8, and the concurrency cases 7.1 to 7.7) on the direct connection AND on a confirmed Session pooler; the Task 008 regression reruns (script section 7 step 8, sections 4 and 6 spot checks); a focused Portfolio PM delta audit of the three changed product files (the `0c4f41d` lineage is superseded for them; the migration lineage is intact). The manual VoiceOver pass was NOT RUN and remains a founder-accepted missing evidence (an acceptance of risk, not a pass).

**QA verdict (reopened, `ff88105`).** Local verification passes: defect 7.6 is fixed in code and covered by independent tests and mutation checks; the two Low findings are fixed and covered. Not a closure: the fix is not proven against real separate connections until the hosted rerun passes on both connection modes. Recommend: proceed to the hosted rerun of the affected checks and the Portfolio PM delta audit; no return to Implementation is needed.

### Reopened Implementation: reviews, Gate 5, and hosted rerun (2026-10-14)

- Technical Lead code review (independent session): **Approve**, no required changes; one Low note recorded (the timeout stays set for the rest of the transaction after the first lock).
- Independent QA verification (`Independent QA, reopened (ff88105)` above): no Critical, High, Medium, or Low finding; three Info notes; nine mutants killed; 42 new QA tests.
- Gate 5 sign-off, reopened scope (a separate approver session): **Approve with changes**, made. The QA-authored tests (`qa-lock-timeout.test.ts`, `qa-pantry-review-closed-form.test.tsx`, `qa-known-empty.test.ts`) were reviewed by that separate session and COUNT as evidence, so the earlier "need review by a separate session" note is satisfied for them. The approver's non-blocking request was made (non-lock errors must propagate the original error). The Delivery Lead's earlier edit of `qa-pantry-review-ui.test.tsx` weakened nothing.
- Hosted rerun (final, serial, direct and Session pooler, product code `ff88105`): all stages pass; defect 7.6 verified on the real service; see `009-hosted-verification-record.md`. Cleanup exact (after removing the disclosed residue of a crashed earlier run).
- Local gates at head: `pnpm check`, tests domain 386, database 110, API 398, web 174, build, Playwright 19 of 19.
- Gate 6 (Hosted Verification): PASSED on the final product code, with the manual VoiceOver pass NOT RUN (founder-accepted missing manual evidence, R6; not a pass).
- Next: Portfolio PM focused delta audit of the three changed product files; then Closure review. The migration approval lineage of 2026-10-13 stays superseded for those files until the audit renews it. Task 009 is NOT Done; PR 4 is NOT merged.

## Closure package (2026-10-14): consolidated report for the final Portfolio PM Closure audit

Status of this package: PREPARED. Task 009 is NOT Done. Pull request 4 is NOT merged, the migration 0008 and API-contract-owner locks are NOT released, and Task 010 is NOT started, all until the final Portfolio PM Closure audit (Gate 7). Where this report and an earlier section differ, this report is current.

1. Gate reached: Closure review. Gates 1 to 6 passed; Gate 6 passed on the final product code `ff88105`; the Portfolio PM focused delta audit (2026-10-14) approved with documentation corrections, all made.
2. Work completed: optional package size on pantry items; exact fullness-to-amount estimates (D5, labelled `estimated`, never deductible by the cooking flow); uncertainty shown everywhere it is used; a user-opened "Review pantry" page (Confirm, Adjust, Mark empty, Skip) writing one revertible `correct` event per explicit action with a stale-screen check; a shared five second lock timeout returning retryable `BUSY` for every covered pantry mutation; known-empty and form-reset UI fixes.
3. Changed files and migrations: migration `0008_package_size.sql` and `.down.sql` (applied once to hosted development on 2026-10-14; forward blob `e6ced601f079857ca49459b02a05290108f9e100`, rollback blob `924489d05d0e4b828e79fbc3099a33ee60c68b47`, migrations tree `d0b640109f5e978ed168bedce6aaa6d14917d81a`; never reapplied or edited); product code in `packages/domain/src`, `packages/api/src`, `packages/database/src/schema.ts`, `apps/web` (renewed lineage trees recorded in `delivery/status.md`); tests and docs.
4. Acceptance-criterion evidence: AC1 to AC18 all Pass locally (matrix in "Independent QA" and "Independent QA, reopened"); hosted evidence in `009-hosted-verification-record.md`. AC18's manual screen-reader part was not run (R6, founder-accepted missing evidence, not a pass); its automated part (keyboard, axe, labels, focus, alerts) passes locally and in the hosted browser pass.
5. Automated and manual test results at head: `pnpm check` pass; tests domain 386, database 110, API 398, web 174 (forced); `pnpm build` pass; Playwright 19 of 19. Hosted: Task 009 database and API checks 37; concurrency 20 of 20 per case on the direct connection and a confirmed Session pooler; Task 008 regression sections 4 and 6 (95) and section 7 on both modes (16 each, reconciled by a self-evidencing rerun); fresh-server browser pass 26; zero failures, zero `40P01`. Manual VoiceOver: NOT RUN (R6).
6. Independent QA findings and resolutions: QA-1 (Medium), QA-2, QA-3, QA-5 fixed; QA-4 ruled; QA-6 compensated; hosted defect 7.6 (blocking) fixed, independently verified, re-verified on hosted, and CLOSED by the Portfolio PM; two Low UI findings fixed; Technical Lead Low note on `lock_timeout` scope accepted for hosted development; Info notes recorded.
7. Hosted verification and cleanup results: migration 0008 post-apply diff exactly four nullable columns and four `authenticated=w` column privileges, nothing else; final cleanup exact (14 table counts, per-table row hashes, eight catalog snapshots, 12 curated recipes and checksum, founder household untouched, no secrets, no stray process). One disclosed residue (two ephemeral users from a crashed earlier pooler run) removed by id, and a second reconciliation (stale Task 008 `7.7e` rows) resolved by a self-evidencing rerun.
8. CI: draft pull request 4, run 38508523049 on `c3492bd` passed; run 38575549170 on `d8d07fa` (the latest documentation head) passed. The final run on the merge commit is not yet applicable.
9. Residual risks: R1 to R5 (accepted by the Portfolio PM or founder); R4 ordering hardening required before beta or multi-instance deployment; R6 founder-accepted missing VoiceOver evidence (no further VoiceOver session to be requested); Low, accepted for hosted development: unvalidated package-size values via direct own-household SQL; Low, accepted for hosted development: `lock_timeout` remains set for the rest of the transaction after the first lock (reconsider if another blocking row lock is added to a covered transaction); the transaction-mode pooler remains untested; `H-R1-3` stays outside this task. Human release gates (12 curated recipes review, name and trademark clearance, pre-launch items) remain OPEN.
10. Decisions requiring the founder or Portfolio PM: the final Closure audit; merging PR 4 with a merge commit; then releasing the two locks. No new founder decision is open.
11. Recommended next gate or task: final Portfolio PM Closure audit; then merge PR 4, confirm green CI on the merge commit, update the task and status documents to Done and release the locks. Task 010 (equipment inventory and recipe filtering) starts only after that, at its own Intake.

Remaining for Done (Gate 7), none of which this session has done: the final Portfolio PM Closure audit recorded in `delivery/status.md`; the pull request merged; green CI on the merge commit; the task and status documents updated to Done with the locks released.

### Final Portfolio PM Closure audit (2026-10-14): PASS

Recorded in `delivery/status.md`. R1 to R7 and `H-R1-3` are retained exactly as documented. R6 remains founder-accepted missing manual VoiceOver evidence (no further VoiceOver run is to be requested). R7 is accepted for the current scope: transaction-mode pooling is untested and must be tested before any deployment that uses it; direct and Session-pooler verification is sufficient for Task 009. Before the merge the Release Manager seat re-checked that no product code or migration changed since `ff88105`: the renewed trees and both 0008 blobs are identical, `git diff ff88105 HEAD` over product code, migrations, and web app/lib is empty, and PR 4 is mergeable and clean at head `06ceda7` (run 38576650762 passed). Sequence: this audit documentation is pushed and must have green CI; PR 4 is marked ready and merged with a merge commit; CI on the merge commit must be green; then a separate docs-only closure update marks Task 009 Done, releases the migration 0008 and API-contract-owner locks, and names Task 010 as next without starting it; that update is merged only after its own CI is green.

### Done (2026-10-14)

Gate 7 satisfied: the consolidated report is complete (the "Closure package" section); the Portfolio PM final Closure audit PASSED and is recorded in `delivery/status.md`; pull request 4 was merged with a merge commit, `6b47ec2`; CI on the merge commit passed (run 38580466377); the migration 0008 and API-contract-owner locks are released (next free migration number 0009); Task 010 is named next in `delivery/status.md` and is NOT started. Migration `0008_package_size` remains applied to hosted development (applied once, never reapplied or edited). Residual risks R1 to R7, the Low accepted risks, R4 hardening before beta or multi-instance deployment, and `H-R1-3` stay open as recorded; the human release gates remain OPEN. R6: the manual VoiceOver pass was not run (founder-accepted missing manual evidence, not a pass); no further VoiceOver session is to be requested.
