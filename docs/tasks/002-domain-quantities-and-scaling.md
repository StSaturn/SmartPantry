# Task 002: Domain quantities, unit conversion, and serving scaling

- Status: Done
- Owner:
- Related decision/docs: `architecture/data-model.md` (quantity representation, invariants), `product/roadmap.md` D5 D7, `product/open-questions.md`

## User outcome

Amounts in pantry, recipes, and shopping lists are always computed exactly, so
scaling a recipe or comparing quantities can be trusted.

## In scope

In `packages/domain`, pure functions and types only:

- `Quantity`: decimal value (nullable), canonical unit (nullable), fullness band, original text, confidence (`confirmed | estimated | inferred`)
- `decimal.js` for every stored and calculated quantity; conversion constants are reviewed decimal strings
- Unit registry with dimensions: mass, volume, count; US customary and metric. Mass ounce (`oz`) and fluid ounce (`fl_oz`) are distinct units; ambiguous "oz" input is never guessed and must be resolved explicitly by the user
- Conversion within a dimension only; explicit failure result for incompatible dimensions or unknown density
- Ingredient-density registry **interface** (entry validation, lookup) for volume↔mass. The production density table is **empty during Phase 1**; absent entries mean "cannot convert" (D7). Tests may use fixture densities to exercise the mechanism, but fixtures live only under `test/` and must never be shipped as production data
- Parsing of simple user text ("1 1/2 cups", "2 lb", "a dozen") that preserves the original string and marks confidence; unparseable input returns an uncertain quantity, never throws
- `scaleServings(amount, baseServings, targetServings)` using `base × target / base_servings`
- Subtraction helper producing shortfall that is never below zero and carries uncertainty
- Display formatting helpers (round for humans, never for storage)

## Out of scope

- Database storage, API, or UI
- Fullness-to-amount calculation beyond a typed mapping (see below)
- Locale-specific number formats beyond US English
- Substitution rules

## Acceptance criteria

- Given 1.5 cups and a target of cups→milliliters, when converted, then the result matches the reference value to the registry's stated precision using decimal math (no binary float error, e.g. 0.1 + 0.2 equals 0.3).
- Given a 4-serving recipe with 1/3 cup of an ingredient, when scaled to 6, then the result is exactly 1/2 cup.
- Given scaling to 0 or negative servings, when called, then a typed error is returned.
- Given grams and cups with no density entry (the production table is empty), when converted, then the result is "cannot convert" and callers can detect it.
- Given "8 oz", when parsed, then the unit is unresolved and flagged ambiguous; "8 fl oz" is volume; "8 oz wt" is mass; the user can resolve the ambiguity explicitly.
- Given a density entry supplied by a test fixture, when converting, then the registry mechanism works, and no fixture density exists in production code.
- Given text "half a bag", when parsed, then original text is kept, confidence is `estimated`, and no numeric value is invented.
- Given have 2 and need 5, then shortfall is 3; given have 5 and need 2, then shortfall is 0.
- Given an estimated or unknown pantry amount, when shortfall is calculated, then the result is flagged uncertain.
- Fullness band to fraction mapping uses the D5 defaults (unopened 100%, mostly_full 75%, half 50%, low 20%, empty 0%) and is applied only when package size is known; otherwise the quantity is marked uncertain.

## Data and API impact

Defines the canonical shapes later persisted in task 003. Decimals serialize as
strings. No migration yet.

## Privacy and safety

No personal data. Conversions that could affect allergen or safety decisions are
not performed; this task only does arithmetic.

## Test plan

- Unit: table-driven tests for every unit pair in a dimension, round trips, scaling fractions, zero/negative, shortfall clamp, uncertainty propagation, parser cases (fractions, mixed numbers, ranges, junk text).
- Property tests: scale(x, a, b) then scale back equals x; conversion round trips within tolerance.
- Integration/end-to-end: none.

## Claude implementation prompt

```text
Implement only this task. First read CLAUDE.md, docs/00-index.md, this file, and
the related documents listed above. Roadmap decisions D5 and D7 are approved; the production density table stays empty. Summarize assumptions
and affected files. Make the smallest coherent change that satisfies every
acceptance criterion, with no dependencies from packages/domain on UI or
database packages. Run relevant checks and report changed files, verification
results, remaining risks, and any decision that still needs human approval.
```
