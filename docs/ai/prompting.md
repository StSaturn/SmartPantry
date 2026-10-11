# AI interaction design

## Division of responsibility

Use deterministic code for unit conversion, serving arithmetic, pantry
subtraction, allergen blocks, authorization, and purchase totals. Use a language
model to interpret messy input, propose recipes/substitutions, rank options,
explain tradeoffs, and rewrite cooking steps.

## Context packet

Send the smallest structured packet needed for the request:

```json
{
  "task": "suggest_recipes",
  "household_constraints": {},
  "available_inventory": [],
  "equipment_capabilities": [],
  "request": {
    "servings": 4,
    "max_minutes": 30,
    "meal_type": "dinner"
  },
  "allowed_output_schema": "recipe_suggestions_v1"
}
```

Exclude names, email addresses, retailer tokens, unrelated pantry history, and
community data. Summarize preferences instead of replaying entire conversations.

## Model instruction pattern

```text
Role: You propose practical cooking options from structured household context.
Goal: Produce results matching the requested schema and constraints.
Hard rules:
- Never weaken allergy or dietary exclusions.
- Do not state that an uncertain item is available.
- Identify every substitution and missing ingredient.
- Do not calculate final scaled quantities; return base quantities for the
  application calculator.
- Do not mutate inventory or initiate purchases.
Output: Valid JSON matching the supplied versioned schema, with no extra text.
```

## Validation pipeline

1. Minimize and classify context.
2. Call the model with a versioned prompt and JSON schema.
3. Parse and schema-validate output.
4. Resolve ingredients against canonical IDs.
5. Run deterministic diet, allergen, equipment, quantity, and unit checks.
6. Reject, repair, or label uncertainty.
7. Present proposals for user confirmation.
8. Record evaluation metadata without sensitive prompt contents.

## Token controls

- Send IDs plus relevant display fields, not full database records.
- Pre-filter candidate pantry items and recipes before a model call.
- Use compact enums and omit null/default fields.
- Cache stable ingredient and equipment summaries by version/hash.
- Separate recipe ideation from detailed instructions.
- Retrieve only the chosen recipe when generating cooking guidance.
- Never paste the whole repository into a coding prompt; use `docs/00-index.md`.

## Evaluation cases

Maintain fixtures covering empty pantry, approximate quantities, incompatible
units, missing equipment, six-to-two and six-to-eight serving changes, strict
allergy exclusions, expired items, duplicate ingredients, and model-invalid JSON.

