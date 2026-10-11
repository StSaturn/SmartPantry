# Task 004: Pantry item management

- Status: Draft (depends on 002 and 003)
- Owner:
- Related decision/docs: `architecture/data-model.md`, `product/mvp.md` (Pantry), `product/user-stories.md` US-1.4 to US-1.8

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
