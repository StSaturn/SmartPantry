# Architecture decision records

Create `NNNN-short-title.md` for a decision that would be expensive or confusing
to rediscover. Do not use decision records for routine implementation details.

```md
# NNNN: Decision title

- Status: Proposed | Accepted | Superseded
- Date: YYYY-MM-DD
- Owners: names or roles

## Context

What constraint or problem requires a decision?

## Decision

What was chosen?

## Consequences

What improves, what becomes harder, and what must follow?

## Alternatives considered

What credible options were rejected, and why?
```

Initial decisions to make:

1. Monorepo and package manager
2. Mobile/web frameworks and code-sharing boundary
3. Hosting, database, authentication, and regional data location
4. API style and offline synchronization strategy
5. Barcode/catalog source and licensing
6. AI provider, model-routing, evaluation, and retention settings
