# Domain package

Reserved for provider-independent types and deterministic business rules such as
serving scaling, compatible unit conversion, pantry matching, and shortfalls.

Contents (task 002): decimal-based `Quantity` with original text, confidence and
issues; unit registry (US customary and metric mass/volume, counts; mass `oz` and
`fl_oz` are distinct); text parser that never guesses; same-dimension conversion;
density-registry interface (production table is empty in Phase 1); serving
scaling; fullness-to-amount; shortfall arithmetic; display formatting.

This package must not import React, Next.js, database, auth, or API packages. This
is enforced by ESLint (`no-restricted-imports`) and a test on `package.json`.

