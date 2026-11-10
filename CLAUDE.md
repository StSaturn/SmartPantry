# Claude project instructions

## Mission

Build Smart Pantry: a trustworthy household inventory, recipe, meal-planning,
and shopping assistant for mobile and web.

## How to load context

Do not read every document for every task. Always read:

- `docs/00-index.md`
- the active task file in `docs/tasks/`
- only the documents named by that task or the index

Read `docs/product/mvp.md` before changing scope. Read architecture documents
before changing schemas, APIs, authentication, integrations, or AI behavior.

## Working rules

- Ask for a decision when a requirement changes product scope, privacy, cost, or
  an external integration contract.
- Do not invent retailer, coupon, barcode, or nutrition API capabilities.
- Keep business rules in `packages/domain`; do not duplicate them in clients.
- Web and mobile must consume the same typed application API.
- Store normalized quantities and units while preserving the user's original
  text and confidence level.
- AI suggestions are proposals, never authoritative inventory mutations.
- Require user confirmation before purchases, substitutions, pantry deductions,
  household invitations, or sharing private data.
- Never put secrets, membership credentials, tokens, or personal data in source,
  fixtures, logs, prompts, screenshots, or analytics events.
- Add tests for quantity conversion, serving scaling, pantry matching, shopping
  deltas, and authorization boundaries.
- Prefer small, reviewable changes. Update the relevant docs in the same change
  when behavior or a durable decision changes.

## Definition of done

- Acceptance criteria pass.
- Relevant automated tests pass.
- Empty, loading, error, offline, and permission-denied states are handled.
- Accessibility labels and keyboard behavior are covered where relevant.
- Logs contain no secrets or unnecessary personal data.
- Documentation and decision records reflect the final behavior.

## Commands

Requires Node 22+ and pnpm 10 (the `packageManager` field pins the version).
Run from the repository root; each was run and passes as of task 012 (the iOS script: Task 021) (the tooling is Expo SDK 58 for `apps/mobile`).

- `pnpm install`: install dependencies
- `pnpm check`: lint (ESLint), typecheck (tsc via Turborepo), and format check (Prettier)
- `pnpm test`: run unit tests (Vitest)
- `pnpm build`: production build (Next.js web app)
- `pnpm format`: apply Prettier formatting
- `pnpm --filter @smartpantry/web e2e`: Playwright end-to-end tests (locally uses installed Chrome; CI installs Chromium)
- `pnpm --filter @smartpantry/database seed:recipes`: regenerate migration 0005 from the typed curated-recipe seed (a test fails if they drift)
- `pnpm --filter @smartpantry/domain coverage`: unit tests with a coverage report
- `pnpm --filter @smartpantry/mobile test`: mobile Jest suites (jest-expo, no device needed); `pnpm build` also runs the mobile two-platform export with the bundle-graph and native-configuration gates
- `pnpm --filter @smartpantry/config test`: Node test proving the mobile ESLint guards fire
- `node apps/mobile/scripts/secret-scan.mjs [paths]`: the repeatable secret scan (default roots: the mobile app and the web bearer files; pass `docs packages .github .env.example` to scan more)
- `node apps/mobile/scripts/ios-verify.mjs`: macOS only; Xcode Release build for the iOS Simulator from a disposable generated `ios/` (deleted on exit), install, launch, screenshot, Info.plist check (Task 021)
- `UPDATE_PARITY=1 pnpm --filter @smartpantry/web exec vitest run test/mobile-parity.test.tsx`: regenerate the web-to-mobile parity goldens (a test fails if they drift)

Add new commands here only after they exist and pass. Do not guess others.

