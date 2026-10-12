# Task 004: Pantry item management

- Status: Done (depends on 002 and 003, both Done)
- Owner:
- Related decision/docs: `architecture/data-model.md`, `product/mvp.md` (Pantry), `product/user-stories.md` US-1.4 to US-1.8

## Implementation status

Implemented (migrations 0002 and 0003, domain `pantry` module, `pantry.*` and
`ingredients.list` procedures, `/pantry` screen). Verified locally: domain unit
tests (stored quantity, adjust, event projection, alias matching, duplicates),
API integration tests on PGlite (CRUD, quantity round trip, event trail equals the
replayed projection, archive/restore/undo, cross-household denial for every
procedure, composite foreign keys, append-only events, read-only reference data),
component tests of the screen (empty/loading/error+retry, input kept on failure,
labelled keyboard +/- controls, announced archive and undo, axe), and Playwright
signed-out checks.

Design notes: amounts are parsed by `parseQuantity` on the server and stored
normalized to g/ml/each with the display unit, original text, confidence, and issues;
approximate items ("half a bag") store a fullness band and no number. `pantry_items`
holds the current state; every change also writes an `inventory_events` row with the
touched fields (`before`/`after`) in the same transaction, and `replayInventoryEvents`
reproduces the row from the trail. Undo applies the inverse of an item's latest event
(older events are refused with a clear message). Items are archived, never deleted.
Free text that matches no seeded ingredient is accepted and shown as unlinked; an
exact name/alias match links automatically and the user can unlink. The 173-entry
ingredient seed is project-authored and makes no allergen or nutrition claims.

Hosted verification (2026-10-12): migrations 0002 and 0003 applied to the development
Supabase project. Checked there: RLS and policies on the new tables, explicit grants
(no anon/PUBLIC, no delete, no update of identity columns), anonymous denial, exactly
173 seeded ingredients, create/adjust/archive/restore/undo with the event trail, and
isolation against a temporary second household (all removed afterward).

Signed-in browser verification (2026-10-12, founder, Chrome): six items appeared in the
correct Pantry, Refrigerator, and Freezer groups; an approximate "half a bag" entry and
an unlinked free-text entry worked; edit, quick adjust, archive, Undo, and persistence
after reload all worked. The six UI-test items and their 16 events were then deleted
from the development database; the account, household, preferences, locations, and
ingredient seed were untouched.

Acceptance criteria: all verified. Empty, loading, error-with-retry, and
input-kept-on-failure behavior and the labelled, keyboard-operable +/- controls and
polite announcement of archive/undo are covered by component tests and axe scans; a
manual screen-reader session was not run and remains a low-risk follow-up. Offline
queueing is Phase 2 by design.

## User outcome

A user can build and maintain a practical, approximate-friendly inventory by
hand in a few seconds per item.

## In scope

- Tables: Ingredient (small canonical seed list of common ingredients, with aliases), PantryItem, InventoryEvent (add, adjust, archive, correct)
- API procedures: create, list (by location), update, archive, restore; all authorized per task 003
- Quantity stored using the task 002 shape: normalized value/unit when parseable, plus original text and confidence
- Ingredient linking: user types a name, app suggests canonical ingredients; free text allowed and flagged unlinked
- Fields: name, category, amount, unit, location, approximate fullness band, expiry date, notes
- Web UI: pantry list grouped by location, add/edit form, quick +/- adjust, archive with undo
- Duplicate hint (same ingredient already present) that the user can ignore
- Every change writes an InventoryEvent; current state is a projection

## Out of scope

- Barcode scanning and catalog lookup (Phase 2, D4/D11)
- Lots, purchase history, expiry notifications
- Deduction from cooking (Phase 2)
- Import/export of pantry

## Acceptance criteria

- Given a signed-in user, when they add "flour, 2 lb, pantry", then it appears under Pantry with normalized mass and original text preserved.
- Given "half a bag of rice", when saved, then it is stored as estimated with no invented numeric amount and displays as approximate.
- Given an item, when adjusted or archived, then an InventoryEvent records who/what/when and the change can be undone from the list.
- Given an unlinked free-text item, when saved, then it is accepted and marked unlinked rather than rejected.
- Given another user's item id, when requested or modified, then access is denied (reuses 003 tests for this resource).
- Given no items, a failed request, or a slow request, then the UI shows empty, error with retry, and loading states respectively.
- Given loss of network, when saving, then the user sees a clear failure message and their input is not lost (offline queue is Phase 2).
- Accessibility: every control labeled, +/- operable by keyboard, undo announced to screen readers.

## Data and API impact

New migrations and typed procedures; seed list of ingredients (~150 common,
US-oriented, authored by the project, no scraped data).

## Privacy and safety

Household inventory is private; no sharing. Notes are free text and must not be
logged. Ingredient seed contains no allergen claims.

## Test plan

- Unit: ingredient alias matching, event-to-projection logic, validation.
- Integration: CRUD with authorization, event trail correctness, archive/restore, quantity round trip.
- End-to-end: add six items across locations, edit, archive, undo, reload.

## Claude implementation prompt

```text
Implement only this task. First read CLAUDE.md, docs/00-index.md, this file, and
the related documents listed above. Summarize assumptions and affected files.
Reuse packages/domain for all quantity logic; do not reimplement it in clients.
Make the smallest coherent change that satisfies every acceptance criterion.
Run relevant checks and report changed files, verification results, remaining
risks, and any decision that still needs human approval.
```
