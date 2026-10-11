# Task 001: Repository foundation and verified commands

- Status: Done
- Owner:
- Related decision/docs: `decisions/0001-technology-stack.md`, `architecture/overview.md`, `product/roadmap.md` (Phase 0)

## Verification note

The GitHub CI workflow (`.github/workflows/ci.yml`) is written but externally
unverified: the folder is not yet a Git repository, so it has never run on GitHub.
Local `pnpm check`, `pnpm test`, and `pnpm build` pass. Re-verify CI on the first push.

## User outcome

The team can install, check, test, and build the project with one documented
command each, so every later task has a trustworthy definition of done.

## In scope

- pnpm workspace and Turborepo config matching the existing `apps/*` and `packages/*` folders
- Strict TypeScript base config in `packages/config`; ESLint and Prettier
- Vitest wired into `packages/domain` with one placeholder test
- Minimal Next.js app shell in `apps/web` (home page only)
- Root scripts: `check` (lint + typecheck), `test`, `build`
- CI workflow running `check`, `test`, `build` on pull requests
- `.gitignore`, `.env.example` (placeholders only), secret-scanning note
- Replace "Commands" placeholder in `CLAUDE.md` with the real, verified commands
- Update package READMEs only where the stack changes what they say

## Out of scope

- Any product feature, database, authentication, or Expo app
- Deployment configuration

## Acceptance criteria

- Given a fresh clone, when `pnpm install && pnpm check && pnpm test && pnpm build` runs, then all pass.
- Given CI, when a pull request is opened, then the same three commands run and report status.
- Given `packages/domain`, when it is inspected, then it has no dependency on React, Next.js, or database packages (enforced by a lint rule or dependency check).
- Given the repo, when searched, then no real secret or credential exists and `.env*` is ignored except `.env.example`.
- `CLAUDE.md` lists exactly the commands that were run and passed.
- Accessibility: the app shell has a language attribute, a title, and a main landmark.

## Data and API impact

None.

## Privacy and safety

No personal data. Logging defaults must not print environment variables.

## Test plan

- Unit: placeholder domain test passes under Vitest.
- Integration: dependency-boundary check fails when a forbidden import is added (verify once, manually or by test).
- End-to-end: none yet.

## Claude implementation prompt

```text
Implement only this task. First read CLAUDE.md, docs/00-index.md, this file, and
the related documents listed above. Summarize assumptions and affected files.
Make the smallest coherent change that satisfies every acceptance criterion.
Run relevant checks and report changed files, verification results, remaining
risks, and any decision that still needs human approval.
```
