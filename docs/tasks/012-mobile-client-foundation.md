# Task 012: Mobile client foundation

- Status: Draft (Gate 1, Intake, drafted 2026-10-15; Technical Lead Gate 1 review 2026-10-15: PASS WITH CHANGES, all changes made, see "Gate 1 review"; Portfolio PM audit 2026-10-15: PASS WITH ONE DOCUMENTATION CORRECTION (made); Intake merged to main 2026-10-15 as `f97274a` (PR #17); awaiting the founder's "go"; Specification not started)
- Owner: Delivery Lead (Intake); Product/UX Designer (Specification, not started)
- Related decision/docs: `product/roadmap.md` (Phase 2, P1 mobile client; D1, D3, D9, D10, D12), `product/user-stories.md` US-2.5, `product/mvp.md`, `product/open-questions.md`, `delivery/phase-2-plan.md` (Task 012, Q-MOBILE, Wave C), `delivery/quality-strategy.md` (Mobile row; known gaps), `architecture/overview.md` (offline and typed API), `architecture/security-privacy.md` (mobile credential storage), `decisions/0001-technology-stack.md` (Expo, Supabase Auth, tRPC)

## Intake record (Gate 1, drafted 2026-10-15)

- Outcome (one sentence): a signed-in user can open an Expo app on a phone, sign in with Apple or Google, and view the same pantry, recipe suggestions, and shopping list that the web shows, through the same typed application API, with credentials held in platform-secure storage and web behavior unchanged.
- Roadmap item and stories: Phase 2 P1 "Mobile client (Expo) consuming the same typed API"; US-2.5 (partly: the offline-cache half of US-2.5 is Task 013, so this task does not close US-2.5 and Closure must not mark it complete); decisions D1 (Expo), D3 (mobile begins in Phase 2), D9 ($0 to $50 per month), D10 (Apple and Google sign-in when mobile begins), D12 (working name).
- Classification:
  - Schema-spanning: NO (expected). No migration, no table, no change to a router input or output contract. If Specification or Design finds either is needed, the task stops and is re-classified (split trigger S1).
  - External provider: YES. Apple and Google as sign-in identity providers (through Supabase Auth, already the auth vendor under ADR 0001); optionally a build or distribution service. No provider account, credential, or paid term exists or is created at Intake.
  - Founder triggers (`delivery/team-charter.md`, "Escalation"): external provider (sign-in providers, developer programs); cost (any paid program against D9); privacy (identity data from Apple and Google, account linking); material architecture decision (mobile session transport and token storage is a new ADR at Design); D12 working-name and identifier implications. These are batched once at Specification (see "Smallest founder decisions"). None blocks Intake.
  - Safety: no new inventory mutation. The default scope is read-only for pantry, recipe, and shopping data (see "Scope"). One existing write is in the path: first sign-in provisions the account and its household through the existing `account.bootstrap` procedure (idempotent; the web calls it from the magic-link callback in `apps/web/app/auth/callback/route.ts`). Mobile must call the same procedure; that is account creation, not an inventory mutation, and it is covered by T012-D3.
- Dependencies: Task 003 (identity, Done); Tasks 004 to 011 (the API surface the mobile views consume, all Done; the shared surface is now stable, which clears the roadmap condition "API contract stable after 008 to 010"). Decisions in force: D1, D3, D9, D10, D12. No dependency on an unmerged task.
- Work-in-progress fit: non-schema slot is free (`status.md`, Work in progress: none active). Task 012 uses the non-schema slot only. The schema-spanning slot stays free. The shared API contract has no owner now and Task 012 must not take it: it may not alter shared contracts. "Shared contracts" means every router input and output and every type exported from `packages/api` or `packages/domain` that web consumes (including `Context` and `SessionState`); the bearer-token path must be built in `apps/web` context construction without changing them, otherwise S1 applies (see "Boundary guards").
- Not reserved at Intake: migration number 0011 is NOT reserved (Task 012 is expected to need none). The API contract owner is NOT assigned. No product code, `apps/mobile` scaffold, provider account, credential, or hosted resource is touched at Intake.

## User outcome

A household member can use Smart Pantry on their phone: sign in with Apple or Google, then see their pantry, what they can cook, and their shopping list, with the same numbers, reasons, and uncertainty labels the web shows.

## Scope (proposed; confirmed or amended at Specification)

In scope:

- `apps/mobile`: an Expo (React Native) app consuming the shared typed API client (`packages/api`) and rules from `packages/domain`; no business rule is re-implemented in the client.
- Sign in with Apple and sign in with Google through Supabase Auth, per D10, resolving to the same user and implicit household model as web.
- Secure credential storage using the platform keystore (iOS Keychain, Android Keystore through the Expo secure-store module, subject to Design verification); sign-out clears it; an expired session shows a clear message and returns to sign-in.
- A navigation shell with three primary destinations: Pantry, Suggestions ("What can I cook tonight?"), Shopping list.
- Read views for those three destinations with loading, empty, error, permission-denied, session-expired, and no-connection states. Without a network the app shows a clear "no connection" state; stale cached display is Task 013.
- First sign-in provisioning through the existing `account.bootstrap` (see "Classification, Safety"); no other write.
- Mobile accessibility: labels, roles, focus order, dynamic text size, contrast, and touch-target size on every screen; required manual VoiceOver and TalkBack pass (`quality-strategy.md`, Mobile row).
- A documented way to run and test the app (simulator or device) and an entry for it in the `CLAUDE.md` Commands list only after the commands exist and pass.

Default for mutations (ordinary choice, documented default, no founder input unless the founder wants more): the first mobile release is read-only. Pantry edits, shopping check-off, cooking deductions, equipment and barcode entry stay on the web until a later slice. Adding any write flow is a scope change to be decided at Specification by the Delivery Lead with the Technical Lead; it is not a founder decision unless it adds a new inventory mutation without confirmation.

Out of scope (each returns to Intake if wanted):

- Offline read cache and any offline write queue (Task 013).
- Camera barcode scanning (follow-up mobile slice after this task; see "Camera scanning sequencing").
- Share-sheet export (Task 014 plus a later mobile slice).
- Push notifications, widgets, deep links beyond the sign-in callback, background sync, analytics SDKs.
- App Store or Google Play submission, store listings, screenshots, store review, public beta distribution, or any production release.
- Email magic-link sign-in on mobile (web keeps it; mobile is Apple and Google per D10, unless Specification finds account recovery needs it).
- Changing web behavior, the household boundary, authorization rules, or any router input or output.
- New recipes, new curated content, AI features, retailer or coupon features.
- Household invitations or additional members (Phase 3).

## Boundary guards (hold at every later gate)

- No migration, no table, no change to an existing router input or output schema, no change to Row-level-security or grants. A change to the shared API contract is a split trigger (S1), not a quiet edit.
- The API today derives the session from web cookies (`apps/web/proxy.ts`, `apps/web/lib/trpc-context`); the API package only sees a `SessionState` and never a token (`packages/api/src/context.ts`). A mobile client cannot use web cookies, so some way to present a Supabase access token to the tRPC endpoint is required. This is a transport and authentication change in `apps/web`, not a router contract change, but it touches authentication and is therefore a material architecture decision: it is decided at Design/Architecture as a Proposed ADR (number assigned then; 0003 is earmarked for Task 015 in `phase-2-plan.md`), reviewed by the founder, and implemented so that anonymous denial and cross-household denial tests pass for the bearer-token path exactly as for the cookie path. Intake records it as the central technical risk (R-012-1). It is not designed or decided here.
- No secret, token, client secret, signing key, provisioning profile, or personal data in source, fixtures, logs, prompts, screenshots, analytics, or this documentation. Provider configuration lives in the provider consoles and the hosting secrets store.
- Rules stay in `packages/domain`. The mobile app imports types and pure functions only; it must not pull server-only code (database driver, provider keys) into the mobile bundle.
- Nothing in `apps/web` changes behavior for web users (the only expected `apps/web` code change is the mobile token path in context construction). The existing web unit, integration, and Playwright suites must pass unchanged.
- Design/Architecture must record an explicit S4 determination (is the bearer-token path and its ADR a preceding, separately reviewed change, or does it fit this task) before Implementation starts. It is a required checkpoint, not an optional one, because the token path is a Critical-risk authentication surface with a different review and hosted-verification profile from the client.

## Camera scanning sequencing

Camera barcode scanning is not part of Task 012. It follows the foundation as a separate mobile slice (to be given a number at its own Intake), for these reasons: it needs a camera permission and purpose string (a privacy surface), it depends on the signed-in shell and on `catalog.lookup` from Task 011 (Done), and it must keep D11 (a miss or wrong result never blocks manual entry) and the Task 011 rule that only the barcode number leaves the server. The scan slice also depends on whether the first release has any write flow: a scan prefills a proposal that the user confirms, so it needs the pantry add flow on mobile. Recommended order: 012 (read-only shell), then 013 (offline read cache), then a mobile write-and-scan slice, then the share-sheet slice. This sequencing is stated here as a default and is ratified at Specification; no founder decision is needed unless the founder wants scanning sooner, which would be a scope change.

## Initial acceptance criteria (draft; finalized and numbered at Specification)

These are the Intake-level criteria. Specification rewrites them in given/when/then form with IDs AC1, AC2, ... and adds the empty, loading, error, offline, and permission-denied detail.

- A1. Given a person with a Google account, when they choose sign in with Google on the mobile app, then they reach the app signed in as one user with one implicit household (provisioned by the existing `account.bootstrap` on first sign-in), and, per the T012-D3 outcome, either the same user and data appear on the web for the same verified email or the app clearly shows which account is signed in. This criterion cannot be finalized before T012-D3.
- A2. Given a person with an Apple account, the same holds for sign in with Apple (subject to T012-D1, T012-D2, and T012-D3). Apple's private relay address never matches an existing web email, so a relay user is a separate account unless T012-D3 says otherwise.
- A3. Given a signed-in user, the Pantry, Suggestions, and Shopping list views show the same items, match reasons, uncertainty labels, and shortfall amounts as the web for the same data, and every rule comes from `packages/domain`.
- A4. Given a signed-out caller or an expired or revoked session, when the app calls the API, then it is denied and the user sees a clear sign-in message; one household never sees another's data through the mobile path (boundary and anonymous-denial tests include the mobile transport).
- A5. Given sign-out, the credential is removed from secure storage and cannot be used again; no token appears in logs, crash reports, screenshots, or analytics events.
- A6. Given no network, the app shows a clear no-connection state and does not show stale data as current (stale display is Task 013).
- A7. Given VoiceOver (iOS) and TalkBack (Android), a user can complete sign-in and reach and read all three views; text scales with the system setting; touch targets and contrast meet a mobile accessibility baseline that Specification defines (the project baseline in `quality-strategy.md` covers web; none exists for mobile yet). The manual pass is recorded with device, OS version, and observations.
- A8. Given the existing web application, all current unit, integration, end-to-end, and accessibility checks pass unchanged, and `pnpm check`, `pnpm test`, and `pnpm build` pass with `apps/mobile` present.
- A9. The mobile app can be installed from an internal build (not a store) by the founder on at least one iOS and one Android target, subject to T012-D1.
- A10. No migration, schema change, or router contract change is in the final diff (guard for S1), and the documentation, status, and `CLAUDE.md` commands reflect the final behavior.

## Data and API impact

None expected for data: no new table, field, event, or migration. API: the router contract is unchanged. The one authentication-path change (a way for the API to accept a mobile access token, R-012-1) is an `apps/web` and context-construction change decided at Design as a Proposed ADR. Supabase Auth gains Apple and Google as enabled providers (provider console configuration, not code). Compatibility: web cookie sessions must keep working unchanged.

## Privacy and safety

- Data collected: the identity attributes Apple and Google release at sign-in (at minimum a stable user identifier; possibly email, and Apple may supply a private relay address). Specification states exactly which attributes are requested and stored, and requests the minimum. No name is requested unless a feature needs it.
- The app stores one session credential in platform-secure storage; no pantry, household, or dietary data is written to unprotected device storage in this task (the offline cache in Task 013 is a separate privacy decision).
- Account linking: if the same person signs in with different providers or an email the web already knows, the household and data must not silently duplicate or merge in a way the person did not choose (T012-D3).
- Authorization stays on the server: every API call from the mobile client is household-scoped exactly as web calls are.
- Camera, location, contacts, notifications, and tracking permissions are not requested in this task.
- Logs and crash reports contain no token, email, or pantry data.

## Decisions

Founder decisions are batched once at Specification (`phase-gates.md`, Gate 2). The Intake proposes the smallest set and each default. Nothing is accepted by this Intake.

### Smallest founder decisions (proposed)

| ID | Decision | Why the founder | Options | Recommended default | What waits |
| --- | --- | --- | --- | --- | --- |
| T012-D1 (Q-MOBILE, part 1) | Paid developer programs and build distribution. Apple's Developer Program and Google's Play developer registration have published fees and terms, and Expo's build service has free and paid tiers; every amount and term must be verified from the vendors' own pages at Specification, none is assumed here. Questions: may the project enroll in the Apple Developer Program (needed, as far as can be verified, for the Sign in with Apple capability and for installing builds on real iPhones); is a Google Play registration needed at all while there is no store release; may a paid build-service tier be used | New paid services against D9; accepting vendor terms is prohibited for agents and is the founder's act | (a) Approve Apple enrollment now, within a stated annual cap; (b) approve in principle at Specification, within a stated annual cap, with the enrollment act itself done by the founder only when the first iOS device build needs it (the decision is made once at Specification; only the act is later); (c) no paid enrollment, Google sign-in and Android internal builds only, Apple sign-in deferred (this is split trigger S2) | (b), with the cap stated at Specification; no Google Play registration until a store release is decided; free build tiers only; internal builds only; no store publishing. Every founder trigger must be resolved at Specification (`phase-gates.md` Gates 2 and 3): "decide later at Design" is not an option | Apple sign-in verification on a real device; A2 and A9 for iOS. Specification, design, domain, and Android work proceed meanwhile |
| T012-D2 (Q-MOBILE, part 2) | Sign-in provider scope and setup. Confirm D10 for mobile: Apple and Google both, set up as providers in Supabase Auth, using accounts and consoles the founder owns (Apple developer account, a Google Cloud project for the OAuth client). Agents do not create these accounts or hold their secrets | External provider, credentials, terms; agents may not create accounts or enter credentials | (a) Both providers in this task; (b) Google first, Apple as a follow-on slice if D1 is not yet approved; (c) Apple and Google plus email magic link on mobile | (a) with split option (b) if D1 resolves late (split trigger S2). No magic link on mobile | Real sign-in verification; A1 and A2 |
| T012-D3 | Identity linking and mobile-first account creation. When a person signs in on mobile with a provider whose verified email matches an existing web account, does the app link to that one user and household, ask, or keep separate accounts. Also whether Apple's private relay email is acceptable (it never matches a web email, so it yields a separate account), and whether a person with no existing account may create one from mobile (first sign-in calls `account.bootstrap` and creates a household; with a read-only app such a user would start with an empty pantry they cannot fill on the phone) | Privacy and identity (household data reachable by a second login method) | (a) Link only when the provider reports a verified matching email, show the user which account is signed in; (b) never link, separate accounts; (c) ask each time | (a), to be verified against what Supabase Auth actually supports (how it links identities with the same email is not assumed here); (b) is not guaranteed to be achievable if the auth vendor links automatically, so if the behavior cannot be controlled, stop and escalate to the founder once instead of silently falling back. Account creation from mobile: default allowed, with the empty-pantry state telling the user to add items on the web | Specification of A1 and the account-recovery story; Design of the ADR |
| T012-D4 (Q-MOBILE, part 3; D12) | Working-name and identifier implications. "Smart Pantry" remains internal (D12). Mobile bakes names into things that are costly to change later: the application identifier (iOS bundle ID and Android application ID), the display name on the device, the URL scheme for the sign-in callback, and the provider-console app registrations. Decide the identifier namespace and display name for internal builds | Brand and clearance (D12 is a founder-only gate); the identifier is effectively permanent once a store listing exists | (a) A neutral, founder-owned reverse-domain namespace with a clearly internal display name such as "Pantry (internal)"; (b) use the working name in identifiers now; (c) wait for clearance before any identifier | (a); no store listing, name reservation, or public build until clearance. Specification states the exact value for the founder to confirm. Internal identifiers can be changed before any store release at the cost of re-registering the providers | Provider console registration and any signed build; D2 setup |
| T012-D5 | Mobile accessibility verification: who performs the required VoiceOver and TalkBack passes, on which devices. No manual screen-reader pass has ever been run; the founder accepted that gap as R5 and R6 on earlier tasks and was told not to be asked again for those, but `quality-strategy.md` makes the pass required for the first mobile task, so this is a new, separate request | The pass needs a human with devices; it cannot be done autonomously, and skipping a required evidence item needs an explicit founder-accepted risk. The charter says the founder is not the routine operator | (a) A person the founder designates (or the founder, if they choose) runs a scripted checklist prepared by QA, before Closure; (b) record a founder-accepted residual risk, as for R5 and R6, and ship nothing beyond internal builds; (c) recruit a tester | (a) with a designated person, not the founder by default; a short scripted checklist, about 30 minutes per platform; Closure cannot claim A7 without it unless (b) is chosen in writing | Gate 7 Closure, not earlier work |

### Resolved from existing policy (no founder input needed)

- Framework: Expo with React Native, per D1 and ADR 0001. `apps/mobile/README.md` still says framework selection is pending; that sentence is stale and is corrected at Specification or Implementation, not now.
- One typed API shared with web (ADR 0001, `CLAUDE.md`); business rules stay in `packages/domain`.
- Secure credential storage uses the platform keystore (`security-privacy.md`, "Required controls").
- No secrets, tokens, or personal data in source, fixtures, logs, or analytics (`CLAUDE.md`).
- Offline cache is read-only and belongs to Task 013; offline writes are a separate decision (Q-OFFLINE).
- Camera scanning follows this task (`phase-2-plan.md`, Task 011 and Task 012).
- Web behavior unchanged (roadmap direction; A8).
- Migration class: not applicable (no migration expected). If one appears, S1 applies.

### Ordinary choices for Specification and Design (documented defaults, not founder decisions)

- Navigation library and styling approach; component sharing with `packages/ui`; default: smallest set that passes the accessibility criteria.
- Whether to use Expo development builds with a local toolchain rather than a paid build service. Default: local builds and free tiers.
- How the mobile app obtains the API base URL for hosted development (configuration, not a secret).
- Whether the first release reuses `packages/api` types only (type import) or a generated client. Default: type-only import of the router type, no server code in the bundle.
- Test strategy: component tests, API contract tests through the bearer path, simulator end-to-end if a free, reliable tool is available; otherwise a recorded manual run (`quality-strategy.md`, Mobile row).

## Risks

| ID | Risk | Impact | Mitigation |
| --- | --- | --- | --- |
| R-012-1 | The API trusts web cookies only. A bearer-token path is a new authentication surface and could weaken household isolation or anonymous denial | Critical | Decide it at Design as a Proposed ADR; same authorization code path; boundary, anonymous-denial, expired, and cross-household tests on the new path; founder review of the ADR; stop if it needs a household-boundary change (Class B) |
| R-012-2 | Apple sign-in may not be verifiable without a paid developer enrollment (to be confirmed from Apple's own pages at Specification), and Apple's store review rules may require it when other third-party sign-in is offered on a store app (also to be confirmed; no store release is in this task) | High | T012-D1 and T012-D2 before Design; split trigger S2 (Google first) so work is not blocked |
| R-012-3 | Provider consoles, OAuth clients, redirect URIs, and signing assets are manual, founder-owned setup that agents cannot do | Medium | Specification gives the founder a short checklist; agents verify with a test identity only after setup; no credentials enter chat, source, or logs |
| R-012-4 | Identifier or display-name choices become permanent and collide with D12 clearance | Medium | T012-D4; internal identifiers only; no store reservation |
| R-012-5 | Expo SDK, React Native, TypeScript 6, pnpm workspace, and `packages/domain`/`packages/api` type resolution may not work together without friction, or server-only code may leak into the mobile bundle | Medium | Design spike inside the task (a build of the empty shell) before committing the design; lint rule or test that the bundle imports no server-only package |
| R-012-6 | Web and mobile diverge in behavior (roadmap risk) | Medium | Rules only in `packages/domain`; A3 compares mobile and web results for the same fixtures |
| R-012-7 | Mobile accessibility unverified, and no manual screen-reader pass has ever been run | Medium | T012-D5; QA prepares the checklist; Closure cannot claim A7 without evidence |
| R-012-8 | Scope creep: write flows, scanning, offline, store submission pulled in as "small extras" | Medium | The out-of-scope list is enforced at QA; new ideas return to Intake |
| R-012-9 | Autonomous verification of native sign-in is limited: agents cannot complete an interactive Apple or Google consent on a real account | Medium | Q-TESTACCT covers web; Specification defines what native sign-in evidence is possible (test identities where the provider allows, otherwise a founder or designated-person run recorded with date, device, and result); never an auth bypass. The bearer-token path itself does not need native consent: it can be exercised through the Q-TESTACCT ephemeral test identity's own session token, with anonymous, expired, and cross-household probes against hosted development |
| R-012-10 | Ongoing cost: any paid program renews yearly and may exceed D9 over time | Low to Medium | T012-D1 sets a cap; reviewed at Task 018 |

## Split triggers (binding; any one stops the task and re-enters Intake for the affected part)

- S1. A migration, a table, a router input or output change, or any household-boundary or grant change turns out to be required. The task becomes schema-spanning, needs the schema slot and a contract owner, and the mobile client is re-scoped around it. A household-boundary change is Class B and founder-only.
- S2. T012-D1 is unresolved or declined when Design/Architecture needs it: split into 012a (Expo shell, Google sign-in, read views, Android and simulator verification) and 012b (Sign in with Apple, iOS real-device verification).
- S3. The read views for Suggestions or the Shopping list need behavior that does not exist in the shared API today (for example, a field mobile needs that no procedure returns). Do not widen a procedure inside this task; record it and raise it as a separate schema or contract task.
- S4. The change grows beyond one reviewable change: more than the three destinations, any write flow, offline storage, or push, or if the bearer-token ADR (R-012-1) is large enough to need its own reviewed change. Then the ADR and the API-side token path are split into a preceding task (012a) and the client becomes 012b.
- S5. A provider's terms (Apple, Google, or a build service) require agreeing to something the project has not approved, or require collecting data beyond T012-D3's minimum. Stop and escalate once.
- S6. The founder-only gate D12 changes the working name before identifiers are registered: re-run T012-D4.

## Path to Specification

1. Portfolio PM and founder review this Intake (Gate 1 approver: Technical Lead; the Technical Lead seat approves Intake before Specification starts, and the Portfolio PM audits).
2. On Intake pass, the Delivery Lead records the gate transition in `status.md`. A task completing does not start the next: Specification needs an explicit "go" from the founder (`phase-2-plan.md`, Work-in-progress limit).
3. Specification (Product/UX Designer): finalize numbered acceptance criteria AC1 and onward, the exact screens and states, the exact identity attributes requested, a founder setup checklist (provider consoles, if D1 and D2 are approved), the accessibility checklist, and the test plan; present T012-D1 to T012-D5 once as a single batch with the recommended defaults; add the Delivery record section; state the migration delegation line ("not applicable: no migration expected; any migration voids this classification (S1)").
4. Design/Architecture (Technical Lead, after Specification is Ready and "go"): the bearer-token ADR (Proposed), a bundle-resolution spike, the test seams, and the lock decisions (no migration number and no API contract owner expected).
5. Implementation, Independent QA, Hosted Verification (read-only database access is sufficient if no migration, but it must include the bearer-token path through the real API code against hosted development: anonymous, expired, and cross-household probes on isolated temporary households; the signed-in mobile run is recorded), and Closure follow `phase-gates.md`.

## Test plan (Intake level; detailed at Specification)

- Unit: domain tests unchanged and passing; any mobile-specific formatting uses domain functions.
- Integration: API contract and authorization tests include the mobile token path (anonymous, expired, cross-household).
- End-to-end: web Playwright suite unchanged; a mobile run on iOS simulator and Android emulator or device, with the evidence type chosen at Specification.
- Accessibility: manual VoiceOver and TalkBack record (T012-D5); automated label checks where tooling allows.
- Static: `pnpm check`, `pnpm test`, `pnpm build` with `apps/mobile` present.

## Gate 1 review (Technical Lead approver, independent session, 2026-10-15)

Portfolio PM audit (2026-10-15): PASS WITH ONE DOCUMENTATION CORRECTION. The corrected Intake is bounded, consistent with D1, D3, D9, D10, D12 and US-2.5, classifies the external-provider, privacy, and material-architecture triggers accurately, keeps the no-migration and no-contract-change boundary, and has adequate split triggers and test seams. The one correction (`status.md` "Decisions needed" contradicted the pending founder approval) is made.

Verdict: PASS WITH CHANGES. All changes below were made in one pass on this branch. Gate 1 is passed on the corrected text; nothing here starts Specification, which still needs the Portfolio PM audit and an explicit founder "go".

Checked and confirmed:

- Bounded and roadmap fit: one outcome (read-only signed-in mobile shell), serves Phase 2 P1 and the `phase-2-plan.md` Task 012 row (Core: `apps/mobile`, secure storage, shell, three views; Gate first: provider, cost, D12). Offline cache is Task 013; US-2.5 is split correctly.
- Classification: non-schema is correct (no migration, table, or router change expected; S1 guards it). External provider YES and founder triggers (provider, cost, privacy, material architecture, D12) are correct; the plan's row listed only provider, cost, D12.
- Dependencies and work in progress: Task 003 and Tasks 004 to 011 are Done on the task board; locks released; the non-schema slot is free; migration 0011 and the contract owner are correctly not reserved.
- Consistency: D1 (Expo), D3, D9, D10, D12 and ADR 0001 hold. Code claims verified against the repository: the session comes from cookies (`apps/web/lib/auth/server.ts`, `apps/web/proxy.ts`), `packages/api/src/context.ts` exposes only `SessionState`, `apps/mobile` holds only a README.
- No Specification or Design decision is made: bearer transport, token storage library, identity-linking mechanics, and identifiers are all deferred and marked as such.

Findings and corrections:

| ID | Severity | Finding | Correction |
| --- | --- | --- | --- |
| G1-1 | Medium | "Read-only" hid an existing write: first sign-in calls `account.bootstrap`, which creates the household (web does it in the magic-link callback). A mobile-only person would also get an empty pantry they cannot fill | Safety and Scope carve-out; account creation added to T012-D3; empty-state default |
| G1-2 | Medium | T012-D1 recommended default (b) "approve only at Design" leaves a founder trigger open past Specification, against Gates 2 and 3 | Default reworded: one decision at Specification (approval in principle with a cap); only the enrollment act is later; (c) is S2 |
| G1-3 | Medium | A1 and A2 assumed the same user appears on web, which is exactly the T012-D3 question; Apple relay emails never match; the fallback "never link" may be unachievable if the auth vendor links automatically | A1 and A2 made conditional on T012-D3; fallback changed to stop and escalate once; vendor behavior explicitly not assumed |
| G1-4 | Medium | T012-D5 asked the founder to run VoiceOver and TalkBack, contradicting the recorded R5 and R6 statements and the charter ("founder is not the routine operator") without acknowledging them | History stated; default is a designated person; founder-accepted risk remains option (b) |
| G1-5 | Medium | "Shared contracts" undefined, so the bearer path could drift into `Context` or `SessionState` without tripping S1; S4 was optional for the highest-risk surface | Definition added; Design must record an explicit S4 determination before Implementation |
| G1-6 | Low | R-012-2 stated Apple policy and enrollment requirements as facts, contrary to "do not invent" | Reworded as to-be-confirmed from vendor pages |
| G1-7 | Low | A7 cited a "project accessibility baseline" that exists only for web | Specification defines the mobile baseline |
| G1-8 | Low | The bearer ADR could be taken as ADR 0003, which the plan earmarks for Task 015 | Number assigned at Design |
| G1-9 | Low | Hosted Verification wording did not require the bearer path to be probed on hosted development; R-012-9 did not say it can use the Q-TESTACCT identity | Both stated |
| G1-10 | Low | US-2.5 could be read as closed by this task | Stated as partial; Closure must not mark it complete |
| G1-11 | Low | `phase-2-plan.md` row 012 omitted the privacy and architecture triggers and the token-path risk | Row and Core updated; status page updated |

Later founder decisions (batched once at Specification, none needed now): T012-D1 to T012-D5 as amended above. Later founder-only acts, not decisions: enrolling in or accepting any vendor program terms; creating provider accounts and secrets; a real Apple or Google sign-in run if no test identity is possible; the VoiceOver and TalkBack runs unless a person is designated; the Proposed ADR review at Design.

## Delivery record

Intake gate only. The full delivery record (migration delegation line, numbered acceptance criteria, traceability) is added at the Specification gate.

```text
- Gate: Intake (Gate 1), drafted 2026-10-15; Technical Lead review PASS WITH CHANGES (changes made); Portfolio PM audit PASS WITH ONE DOCUMENTATION CORRECTION (made); Intake merged (PR #17, `f97274a`); awaiting the founder's "go". Specification not started.
- Roles held: Delivery Lead (Intake author). Technical Lead (independent approver session) passed Gate 1 with changes. Portfolio PM audit: PASS WITH ONE DOCUMENTATION CORRECTION (2026-10-15).
- Locks (migration number, API contract owner): none held; migration 0011 NOT reserved; API contract owner NOT assigned (none expected).
- Migration class (A or B) and delegation: not applicable at Intake (no migration expected; S1 applies if one appears).
- Decisions: T012-D1 to T012-D5 proposed, none decided.
- Gate log: see docs/delivery/status.md
- Traceability (AC -> evidence): not started; criteria A1 to A10 are Intake-level and are numbered at Specification.
- Findings: G1-1 to G1-11 (5 Medium, 6 Low), all corrected; see "Gate 1 review".
- Hosted verification, browser record, and cleanup: not started.
- Portfolio PM audit: 2026-10-15, PASS WITH ONE DOCUMENTATION CORRECTION (made).
- CI: PR #17 merged as `f97274a`; merge-commit run 38801598933 passed; earlier `111a410` run 38797426173 passed; see status.md.
- Follow-ups and residual risks: R-012-1 to R-012-10 above; carried unchanged: R1 to R7, H-R1-3, L-010-1, and the Task 011 carried items L-011-1 to L-011-4.
```

## Next steps

The Portfolio PM audit passed and the founder approved the merge (PR #17, `f97274a`). The founder's explicit "go" starts Specification. The Technical Lead passed Gate 1 with changes; the Delivery Lead records the transition to Specification only on the founder's explicit "go". No Specification, product code, provider account, credential, migration reservation, or shared-contract change is made by this Intake.
