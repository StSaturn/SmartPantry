# Task 012: Mobile client foundation

- Status: **Done (2026-10-18)**. Closure (Gate 7) passed: PR #23 merged as `2df6458`, PR #24 merged as `c6b0d3e`, merge-commit CI green on both; see "Closure record (Gate 7, 2026-10-18)" at the end of this file. Task 013 not started; no release.
- Owner: Delivery Lead (Intake); Product/UX Designer (Specification, drafted); Technical Lead (Design/Architecture, drafted 2026-10-16)
- Related decision/docs: `012-design-architecture.md` (Gate 3 design note), `../decisions/0004-mobile-bearer-token-authentication.md` (Proposed ADR), `012-test-and-verification-plan.md` (test, accessibility, hosted, and founder-setup detail), `product/roadmap.md` (Phase 2, P1 mobile client; D1, D3, D9, D10, D12), `product/user-stories.md` US-2.5, `product/mvp.md`, `product/open-questions.md`, `delivery/phase-2-plan.md` (Task 012, Q-MOBILE, Wave C), `delivery/quality-strategy.md` (Mobile row; known gaps), `architecture/overview.md` (offline and typed API), `architecture/security-privacy.md` (mobile credential storage), `decisions/0001-technology-stack.md` (Expo, Supabase Auth, tRPC)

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

A household member can use Smart Pantry on their phone: sign in with Apple or Google, then see their pantry, what they can cook, and their shopping list, with the same amounts, uncertainty labels, and match summaries the web shows.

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

Superseded by AC1 to AC30 in "Specification (Gate 2)" below; kept as Intake history. Likewise the "Smallest founder decisions (proposed)" table is superseded by the "Founder decision package".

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

## Specification (Gate 2, Product/UX Designer, 2026-10-15)

Authority: the founder explicitly said "Start task 012" after Intake merged (PR #17, `f97274a`). This section finalizes scope, numbered acceptance criteria, screens and states, identity handling, and the founder decision package. It replaces the Intake-level A1 to A10 (kept above as history). It makes no design decision for Design/Architecture: the bearer transport, token-storage mechanism, navigation library, and test tooling stay with the Technical Lead. Detailed test, accessibility, hosted-verification, and founder-setup content is in `012-test-and-verification-plan.md`.

### Scope confirmation

Intake scope stands unchanged. Confirmed defaults (ordinary choices, not founder decisions): the first release is read-only apart from the one existing `account.bootstrap` call; email magic link is not offered on mobile; camera scanning follows this task; Task 013 (offline cache) follows. Nothing is added. Account export and deletion workflows, store-policy requirements (for example in-app account deletion), and push, analytics, and deep links remain out of scope; store-policy requirements were not verified in this Specification and must be checked before any store decision.

Allowed procedures (the mobile client's allow-list; anything else is a test failure): `account.bootstrap` (mutation, once per sign-in), `pantry.list`, `suggestions.list`, `shopping.get`, and `preferences.get` only if Design finds the measurement system is needed to render the same text the web shows. These exist today; no input or output changes (S1, S3).

### Official-source evidence (accessed 2026-10-15; short facts, no copied passages)

| Fact used | Official source | Effect |
| --- | --- | --- |
| Apple Developer Program: US$99 per membership year; fee waivers exist for eligible nonprofits, schools, and governments | https://developer.apple.com/programs/whats-included/ | T012-D1 cost and cap |
| A free Apple Account allows running on up to 3 registered devices through a Personal Team with profiles that expire after 7 days; TestFlight and distribution are Program features | https://developer.apple.com/support/compare-memberships/ | Free path exists for local development only; not for internal builds the founder reinstalls |
| Sign in with Apple is enabled on an App ID in Certificates, Identifiers & Profiles; the page does not say in so many words that paid membership is required | https://developer.apple.com/help/account/capabilities/about-sign-in-with-apple/ | Unresolved constraint U1 |
| EAS cloud iOS device builds need a paid Apple Developer account; a local build is the only way to put a development build on an iPhone without one; simulator builds need no Apple account; Android APKs install by dashboard, Orbit, QR, or USB | https://docs.expo.dev/develop/development-builds/create-a-build/ | T012-D1, internal distribution |
| `expo-apple-authentication` supports iOS and tvOS only (not Android or web), needs the Sign in with Apple capability in a native build, exposes an availability check, requests no scopes unless asked, and returns name and email only on the first authorization | https://docs.expo.dev/versions/latest/sdk/apple-authentication/ | AC2; identity attributes |
| Supabase native Apple sign-in passes the Apple identity token to `signInWithIdToken`; needs an Apple Developer account (except Expo Go), the App ID with the capability, and each bundle ID listed under Client IDs; native-only apps need no Services ID or signing key and no six-month key rotation; Apple sends the full name only on first authorization; the user may hide their email, which Apple relays | https://supabase.com/docs/guides/auth/social-login/auth-apple | AC2, AC4; D2 checklist |
| Supabase native Google sign-in uses `@react-native-google-signin/google-signin`, OAuth clients for Web plus iOS and Android (Android needs the SHA-1 of each signing key), client IDs listed comma-separated with Web first; the Expo example sets no nonce and the page implies "Skip Nonce Check" may be needed | https://supabase.com/docs/guides/auth/social-login/auth-google | U3; D2 checklist |
| Supabase automatically links an OAuth identity to an existing user with the same email; does not auto-link unverified emails; manual linking is in beta; the page says nothing about Apple private relay or about turning automatic linking off | https://supabase.com/docs/guides/auth/auth-identity-linking | T012-D3, U4 |
| Supabase access tokens last one hour by default; refresh tokens are single-use with a 10-second reuse window; ending a session removes it from the database but does NOT invalidate an already-issued access token before it expires (checking the token's `session_id` against `auth.sessions` is needed to detect sign-out) | https://supabase.com/docs/guides/auth/sessions | AC6, AC11, H6, U6 |
| A server verifies a Supabase access token locally against the project's public key set when asymmetric signing keys are in use, or through the Auth server's user endpoint for shared-secret (HS256) tokens; `getClaims` is recommended | https://supabase.com/docs/guides/auth/jwts | Input to the Design ADR (not decided here) |
| Supabase Free plan: 50,000 monthly active users for auth; Pro from US$25/month; social providers are included on all plans | https://supabase.com/pricing | Cost: no change expected |
| EAS Free plan: US$0, up to 15 Android and 15 iOS builds (the page states no period; queue speed was not re-confirmed by the Gate 2 review); Starter US$19/month plus usage; Production US$199/month plus usage | https://expo.dev/pricing | T012-D1 cost |
| Google Play registration: US$25, one time | https://support.google.com/googleplay/android-developer/answer/6112435 | Not needed without a store release |
| Google OAuth apps in Testing status are limited to 100 test users, but apps requesting only openid, email, and profile need no test-user list and their authorizations do not expire after 7 days; whether production publishing of a basic-scope app needs verification was not settled by the page | https://support.google.com/cloud/answer/15549945 | D2 checklist, U2 |
| Expo SecureStore uses the iOS Keychain and Android Keystore-encrypted storage; some iOS releases refused values above about 2048 bytes; iOS data can persist across reinstall (not guaranteed); the docs page is for Expo SDK 58 | https://docs.expo.dev/versions/latest/sdk/securestore/ | AC11, AC12, U5 |

Not found on the pages read, so recorded as project thresholds rather than vendor claims: touch-target size and contrast ratios (see the accessibility baseline in `012-test-and-verification-plan.md`). Google Cloud fees for OAuth sign-in: no fee was stated on the pages read; unverified.

### Unresolved vendor constraints (carried to the founder checklist or to Design; none is hidden by a default)

| ID | Constraint | Handling |
| --- | --- | --- |
| U1 | Apple's pages read do not state outright that the Sign in with Apple capability needs paid membership; Apple and Expo pages together imply it for EAS device builds | Assume paid; confirm when the founder enrolls; T012-D1 (c) and S2 cover a decline |
| U2 | Whether publishing a basic-scope Google app to production requires verification is not settled; internal use stays in Testing, which the page says suits basic scopes | No action in this task; revisit at any public release (D12) |
| U3 | Supabase checks sign-in nonces by default; the Expo example turns the check off | Design must prefer a nonce-verifying flow; skipping the nonce check is a Technical Lead decision with a security note, never a silent default |
| U4 | The pages read give no switch to disable automatic linking | T012-D3 option (b) "never link" is not promised; if D3 (a) turns out not to match observed behavior, stop and escalate once |
| U5 | SecureStore may refuse values near 2 KB and a Supabase session record can be larger | Design selects the storage layout (for example storing the secret part in the keystore and the rest elsewhere) without putting a token in unprotected storage; recorded as a new risk R-012-11 |
| U6 | Reuse of a single-use refresh token outside the 10-second window revokes the session; two app instances or a retry race could trigger it | Design owns a single refresh path; AC6 requires that a normal relaunch never signs the user out |

| U7 | The Google or Apple identity token may carry a name or photo claim, and the auth vendor may store provider claims in its own user metadata; the pages read do not say what Supabase stores. The app requests no name and never reads or copies one, but vendor-side storage is unverified | Design/Technical Lead confirms what the auth service stores against a test identity and records it; the sign-in screen copy and privacy table claim only what the app does; if the vendor stores more than email, that is disclosed to the founder before any real sign-in run (S5) |

### Numbered acceptance criteria

IDs are stable. "Web" means the existing web behavior for the same data. Every state wording below is the default copy; QA verifies meaning and presence, and the Designer may refine wording without reopening the gate.

Sign-in and account

- AC1. Given a signed-out person on iOS or Android with a Google account, when they choose "Continue with Google" and complete the Google sheet, then the app calls `account.bootstrap` once for that sign-in (repeated only through the explicit "Try again" or "Set up again" actions of AC10 and AC8), the person lands on the Pantry tab, and a household exists for their user.
- AC2. Given iOS and an available native Apple sign-in, when the person chooses "Continue with Apple" and completes the sheet, then AC1 holds with Apple. Given Android, or an iOS device where Apple sign-in is unavailable, then no Apple button is shown and no error is shown for its absence.
- AC3. Given a user who already has an account (first or second device, reinstall, or sign-in after sign-out), when `account.bootstrap` runs again, then it returns the same household identifier and creates no second household, profile, or default rows (the existing idempotency, proven through the mobile path).
- AC4. Given T012-D3 option (a): when a person signs in with Google or Apple and the provider reports a verified email equal to an existing web account's email, then the same user and household appear and the Account screen shows which provider and email are signed in; when the provider shares no email or an Apple private relay address, then a separate account is created, the Account screen says "This is a separate account from any account you use on the web", and the empty-pantry state (AC14) applies. Under other D3 options the criterion is reworded by the Specification owner in the same change that records the founder's answer, and reviewed by the Technical Lead; it is not guessed.
- AC5. Given a request with no token, a malformed token, or an expired token, when it reaches any procedure the app can call, then it is denied with the same signed-out or expired result the cookie path gives, no data is returned, no household is created, and the app shows "Sign in to continue" (signed-out) or "Your session expired. Sign in again to continue." (expired) with a Sign in action. A cryptographically valid access token whose session was ended (sign-out) or whose user was deleted may remain accepted until its one-hour expiry unless Design adds a session check (see AC11); in that window it must still reach only its own household's data and, for a deleted user, create no household and no data. Hosted evidence records which behavior occurs.
- AC6. Given a signed-in user whose access token has lapsed but whose refresh token is valid, when the app makes a request or is relaunched, then the session is renewed without user action or visible error. Given the refresh itself fails or is revoked, then the expired-session message of AC5 appears, the stored credential is removed, no pantry, suggestion, or list content remains on screen, and sign-in is reachable.
- AC7. Given two households A and B, when A's token calls any procedure on the allow-list (including with identifiers or inputs belonging to B where an input exists), then only A's data is returned and nothing about B is revealed. The same denial tests that pass on the cookie path pass on the bearer path.
- AC8. Given a signed-in user with no household (account setup never finished), when the app loads a tab, then it shows "You do not have access to this household. Try setting up your account again." with a "Set up again" action (calls `account.bootstrap`) and a Sign out action, and shows zero data.
- AC9. Given the built app, when its network calls are enumerated by test, then they contain only allow-listed procedures plus the sign-in vendor calls; there is no control or code path that adds, edits, checks off, deducts, archives, or deletes pantry, recipe, or shopping data.
- AC10. Given the person dismisses the Apple or Google sheet, then the app returns to sign-in, shows no error, calls nothing on the API, and stores no credential. Given the provider or Supabase sign-in fails, then "Sign-in did not complete. Try again." appears with the buttons still usable. Given sign-in succeeds but `account.bootstrap` fails, then "We signed you in but could not finish setting up your account. Try again." appears with "Try again" and "Sign out", and the session is kept for the retry.
- AC11. Given a signed-in user, when they choose Sign out in Account, then the credential is removed from secure storage and the app asks the auth service to end the session; the app returns to sign-in and a relaunch shows sign-in with no data. Given the end-session request cannot be made (offline), then the local credential is still removed and the app says "Signed out on this device". Hosted evidence records whether the old refresh token is refused and whether the old access token is still accepted until expiry; that residual window (vendor default up to one hour) is stated, not treated as a pass of "cannot be used again" unless Design closes it.
- AC12. Given any run, then session credentials exist only in platform-secure storage, and no token, email, or pantry content appears in logs, crash reports, analytics events, screenshots, fixtures, or documentation. The app contains no analytics or crash-reporting SDK in this task. Tests assert the sign-out clearing and scan app log output for token-shaped strings.

Views and states

- AC13. Given a signed-in user with pantry items, when the Pantry tab loads (`pantry.list` with archived items excluded, the default), then each item shows what the web pantry row shows read-only: its name; the amount text and approximate or normalized text produced by `packages/domain` formatting; the uncertainty text from `describeUncertainty` when present; package size; the user's original entered text; "Not linked to an ingredient" when unlinked; expiry date; and notes, in the API's order. Storage location is not shown (its lookup is not on the allow-list). Archived items are not shown, and no edit, adjust, archive, reconcile, or review control appears.
- AC14. Given a user with no pantry items, then Pantry shows "Your pantry is empty. Add items on the web; this app cannot add them yet." and no list.
- AC15. Given pantry items and recipes, when the Suggestions tab loads, then (`suggestions.list` with default input: `includeHidden` false, no servings or time filter) each row shows what the web suggestion row shows read-only: title, match percent and match summary, servings and time (or "time not given"), curated or own-recipe label, dietary tags labeled "(author-supplied)", equipment notes from `describeEquipment`, and the "lowered because it includes something you dislike" note, in the API's order, with no ranking or filtering logic in the client. Per-ingredient match reasons and shortfall amounts come from `suggestions.explain` and recipe detail, which are not on the allow-list and would add a destination (S4); they stay on the web in this task and the Account note says so. This narrows Intake criterion A3 deliberately (recorded as Gate 2 finding G2-1).
- AC15a. Given `exclusionCount` is above zero, then Suggestions shows a notice that recipes listing an ingredient matching the user's dietary exclusions are hidden, the hidden count from the result, that the check uses ingredient names only and is not a safety guarantee so labels must be checked, and that exclusions are changed on the web; no control lists or reveals hidden recipes. Given `equipmentHiddenCount` above zero, then the equipment-hidden count text from `hiddenCountLabel` is shown.
- AC16. Given `pantryItemCount` is zero, then Suggestions shows the banner "Your pantry is empty, so every ingredient shows as missing. Add items on the web to get useful matches." above whatever the API returns, as the web does (it does not replace the list). Given the API returns no suggestions, then Suggestions shows "No recipes match yet." (plus the AC15a hidden counts when present); an empty result is never shown while loading.
- AC17. Given a shopping list with items, when the Shopping list tab loads, then each item shows name, amount text from domain formatting using the list's `measurementSystem`, the recipes it is for ("For {title} ({n} servings)") and "you edited this amount" when the web shows them, and its checked state as text ("Checked" or "Not checked") plus a non-color cue, with open items before checked items as the API orders them, and no control to change anything. Given an empty list, then "Your shopping list is empty. Build it from a recipe on the web."
- AC18. Given any tab or the sign-in setup step is waiting for a response, then a loading state with visible text ("Loading your pantry…" and similar) is shown, is announced to screen readers, and never shows an empty state until the response arrives.
- AC19. Given a request fails for a reason other than session or network (server error, unexpected response), then the tab shows "Something went wrong. Try again." with a Retry action, reveals no technical detail, and keeps the rest of the app usable. Retry repeats the request.
- AC20. Given no network connection (request cannot reach the server), then the tab shows "No connection. Check your connection and try again." with Retry, shows no previously loaded data as if current, and recovers on Retry or on the next successful refresh. The sign-in screen shows the same message if sign-in is attempted offline. Stale display is Task 013.
- AC21. Given a loaded tab, when the user pulls down or chooses the visible Refresh control, then the data reloads (loading state per AC18) and the same results appear as a fresh load.
- AC22. Given the mobile bundle, then it imports no database driver, no provider key, and no server-only package, and no business rule is implemented in `apps/mobile`: amounts, uncertainty, matching, and shortfall text come from `packages/domain` or from API results. A test or lint rule fails the build otherwise.
- AC23. Given the built app's manifest and Info.plist, then it requests no camera, location, contacts, notification, tracking, or microphone permission, and requests only the identity data in "Identity attributes and privacy handling" below.
- AC24. Given the same seeded household, then the data fields and domain-formatted text (amounts, uncertainty, match summary, equipment and dislike notes, hidden counts) shown on mobile equal what the web produces from the same API results; surrounding wording that is deliberately mobile-specific (empty states, "Edit on the web" notes) is listed in the task file by QA as a deliberate difference.
- AC25. Given the existing web application, then every current unit, integration, end-to-end, and accessibility check passes unchanged, cookie-session behavior is unchanged, and the only `apps/web` change is the mobile token path in context construction (S1 otherwise).

Accessibility

- AC26. Given any screen and state, then every interactive and informative element meets the baseline in `012-test-and-verification-plan.md` section 2: accessible name, role and state; touch target at least 44 by 44 points (iOS) and 48 by 48 dp (Android); contrast 4.5:1 text and 3:1 large text and UI parts in light and dark; no information by color alone.
- AC27. Given the largest system text size and at least 200 percent, then no text is clipped, nothing needs horizontal scrolling, and every control is reachable. Given any screen change, retry, refresh, or error, then focus moves to the screen heading or stays on the used control, and loading, completion, and errors are announced.
- AC28. Given the VoiceOver and TalkBack checklist (section 5 of the plan), then, per T012-D5, either the designated person's run is recorded (date, device, OS, results; no personal data), in which case AC28 can be Pass, or the founder has accepted the missing evidence in writing as a numbered residual risk (proposed as R8), in which case AC28 is recorded as "Not run, risk accepted", never Pass, and the automated label, role, target-size, and contrast evidence stands as compensating evidence only. Closure cannot mark AC28 Pass without a recorded run.

Boundary and delivery

- AC29. Given the final diff, then it contains no migration, table, grant, row-security change, or router input or output change; `pnpm check`, `pnpm test`, and `pnpm build` pass with `apps/mobile` present; the run and test commands are in `CLAUDE.md` only after they exist and pass; the `apps/mobile/README.md` "framework selection pending" sentence is corrected; a secret scan of the diff is clean.
- AC30. Given T012-D1 and T012-D4 outcomes, then the app runs on an iOS simulator and an Android emulator, and the founder or designee installs an internal (non-store) build on one iPhone and one Android device (iPhone installation depends on the D1 outcome; under option (c) it is split to Task 012b per S2). The build uses exactly the identifier, display name, and URL scheme approved in T012-D4 and registers no other URL scheme, except the development-client scheme `exp+pantry-internal` (enumerated in the native-configuration gate), whose launcher is compiled out of Release builds (only inert no-op package stubs remain). (Wording corrected 2026-10-17 by the Technical Lead delta review, ruling 5; the original ended "and no other". The correction adds no capability.)

### Screens and states

Navigation: after sign-in, three bottom tabs "Pantry", "Suggestions", "Shopping list"; the header of each tab has an "Account" button. No other destinations: Account is a sheet over the tabs, not a fourth destination (S4). No deep link. System back from a tab root leaves the app and never returns to sign-in while signed in.

| Screen | Purpose and content | Loading | Empty | Error | Offline | Permission or session |
| --- | --- | --- | --- | --- | --- | --- |
| Launch | Shown while the stored session is read and renewed; app name; no content | "Opening…" announced | n/a | If storage cannot be read: treated as signed out (sign-in) | If renewal cannot reach the server but a stored session exists: show "No connection" with Retry, do not show data, do not sign out | Revoked or invalid: expired message (AC6) |
| Sign in | Heading "Sign in"; text "Use Apple or Google to see your pantry, what you can cook, and your shopping list. To change items, use the web for now."; buttons "Continue with Apple" (iOS, when available) and "Continue with Google"; line "We use your Apple or Google sign-in identity and email. This app does not request or keep your name." (copy claims only what the app does; see U7); reason banner when arriving from expiry or sign-out | Button shows busy state and is disabled while the sheet is open | n/a | AC10 wording | "No connection. Check your connection and try again." | Cancel is not an error (AC10) |
| Account setup | After first sign-in: "Setting up your account…"; on failure the AC10 message with "Try again" and "Sign out" | "Setting up your account…" | n/a | AC10 | AC20 wording | Denied: AC8 |
| Pantry | AC13 list | AC18 | AC14 | AC19 | AC20 | AC5, AC6, AC8 |
| Suggestions | AC15 and AC15a list and notices | AC18 | AC16 | AC19 | AC20 | AC5, AC6, AC8 |
| Shopping list | AC17 list | AC18 | AC17 empty text | AC19 | AC20 | AC5, AC6, AC8 |
| Account (sheet from the header) | "Signed in with {provider}" and the email the provider shared, or "Signed in with Apple (private email)"; note about separate account (AC4) when applicable; "Edit items, exclusions, and recipe details on the web" note; app version; Sign out button | n/a | n/a | Sign-out failure wording in AC11 | AC11 offline wording | n/a |

The email on the Account screen is read from the on-device session; it is never sent to the application API, logged, or put in analytics.

### Account bootstrap and empty-pantry behavior

- On the first successful provider sign-in the client calls `account.bootstrap` (idempotent; proven for the existing web path). It creates one profile, one implicit household with the signed-in user as owner, preference defaults, and the three storage locations (migration 0001 `private.provision_account`). It is not an inventory mutation.
- Calling it on every sign-in is allowed and safe (AC3). The client calls it after each fresh sign-in, not on every launch or request.
- A person whose first-ever sign-in is on mobile gets a valid account with an empty pantry; the app says plainly (AC14, AC16, AC17) that items are added on the web. This is a recorded consequence of the read-only first release, covered by T012-D3.
- Failure leaves the session in place and offers retry (AC10); the user is never silently signed out for a setup failure.

### Identity attributes and privacy handling

| Attribute | Requested? | Where it lives | Handling |
| --- | --- | --- | --- |
| Provider identity token (Apple, Google) | Yes, produced by the native sheet | In memory only, passed once to the auth service | Never stored by the app, never logged |
| Auth user identifier (UUID) | Yes (issued by the auth service) | Application database `user_profiles.auth_user_id` (the only identity column; no email or name column exists), and the auth service | The only identity the application database stores; this is what links all household data |
| Email and its verified flag | Yes, the minimum needed (Google `email`; Apple email scope) so the auth service can match an existing web account (T012-D3) and the app can show "Signed in as" | The auth service (a vendor system) and the on-device session | Not stored in the application database, not sent to the application API, not logged, not in analytics; displayed on the Account screen only |
| Name and photo | No. Apple full-name scope is not requested; if the Google library returns a name or photo it is ignored by the app and not copied to the application database. The identity token itself may carry such claims and the auth vendor may store them (U7, unverified). Design confirms whether the Google library lets the profile scope be omitted | Not stored by the app or application database | Disclosed in U7; confirmed against a test identity before any real sign-in run |
| Photo, phone, contacts, location, device identifiers, advertising identifier | No | n/a | AC23 |
| Session access and refresh tokens | Yes (issued by the auth service) | Platform-secure storage only (iOS Keychain; Android Keystore-encrypted storage), layout chosen at Design (U5) | Removed at sign-out (AC11) and on refresh failure (AC6) |

Privacy consequence of automatic linking (stated plainly for T012-D3): anyone who can sign in to a Google or Apple account whose verified email equals a web account's email reaches that web household. That is the same trust the web magic link already places in control of that email; it is not a new data category.

### Internal build and distribution boundaries

- Internal builds only: iOS simulator build (no Apple account needed), Android emulator and APK, and, per T012-D1, an iPhone build installed by the founder or designee. No store listing, no TestFlight external testing, no Play Console, no public link, no store review, no name reservation.
- No build service account is created by agents. The default is local builds (no Expo account needed). If the free build-service tier is used later, its account is the founder's act and its 15 + 15 build allowance and low-priority queue are accepted limits.
- Provider consoles, signing keys, and secrets are founder-owned (checklist in the plan, section 6). No secret enters source, fixtures, chat, logs, or screenshots. Public build configuration (client IDs, bundle identifier) is not a secret but is kept out of this documentation beyond the D4 identifier values.
- API base URL for hosted development is build configuration, not a secret.

### Exact internal identifier and display-name proposal (for T012-D4)

| Item | Proposed value | Notes |
| --- | --- | --- |
| iOS bundle identifier and Android application ID | `io.github.stsaturn.pantry.internal` | A reverse-domain style value derived from the founder's public GitHub handle, a common convention that needs no domain purchase (it is a naming convention, not verified domain ownership) and uses neither "Smart Pantry" nor any brand under D12. One identifier for every internal build profile, so each provider registers only one client per platform |
| Device display name | `Pantry (internal)` | Plain, clearly internal |
| App URL scheme | `pantryinternal` | Used only if the sign-in libraries need one; no deep links are offered |
| Store listing, name reservation, public build | None | Until D12 clearance |

If the founder prefers a namespace under a domain they own, they supply it and the Delivery Lead substitutes it in one pass. Changing it after provider registration means re-registering the Apple App ID and the Google iOS and Android clients (internal cost only before any store listing).

### Founder decision package (T012-D1 to T012-D5, presented once)

Nothing below is accepted until the founder answers. Verified costs and constraints are in "Official-source evidence". Total proposed new recurring spend: US$99 per year (about US$8.25 per month, inside D9). Everything else recommended costs US$0.

| ID | Decision | Verified facts | Options | Recommended default | Unlocks | Cap |
| --- | --- | --- | --- | --- | --- | --- |
| T012-D1 | Paid developer programs and build distribution | Apple Developer Program US$99 per year; the founder enrolls and accepts the terms personally. Google Play registration US$25 one time, not needed without a store release. EAS Free US$0 with up to 15 Android + 15 iOS builds (no period or queue speed confirmed); Starter US$19/month plus usage. Local builds need no Expo account. A free Apple Account runs apps on up to 3 devices but profiles expire after 7 days; EAS iPhone builds need the paid program. U1 | (a) Approve the Apple enrollment now; (b) approve in principle within the cap, with the founder doing the enrollment act only when the first iPhone build needs it; (c) no paid enrollment: Google sign-in and Android only, Apple deferred (S2: Task 012a Android and simulator, Task 012b Apple and iPhone) | (b): approve Apple Developer Program enrollment up to US$99 per year (renewal reviewed at Task 018); no Google Play registration; local builds and the EAS Free tier only; no paid build tier; internal builds only | iPhone installation, Apple sign-in on a real device (AC2, AC30); under (c) Task 012 becomes 012a | US$99 per year, Apple Developer Program only. Any other paid item returns to the founder |
| T012-D2 | Sign-in providers and setup | Apple native sign-in needs the App ID capability and the bundle ID in Supabase; native-only needs no Services ID or key rotation. Google needs a Cloud project and Web, iOS, and Android OAuth clients; Testing status with basic scopes suits internal use. No Google fee stated on pages read. Supabase Free allows 50,000 monthly active users and includes social providers. Agents create no accounts and hold no secrets. U2, U3, U7. D1 option (c) implies D2 option (b) | (a) Apple and Google in this task using accounts and consoles the founder owns; (b) Google first, Apple as a follow-on (S2) | (a), executed by the founder from the checklist in `012-test-and-verification-plan.md` section 6, only after D1 and D4 are answered; no magic link on mobile | Real sign-in verification (AC1, AC2, AC4); Design ADR and implementation proceed with mocks meanwhile | US$0 (stop and tell the Delivery Lead if Google Cloud demands billing) |
| T012-D3 | Identity linking, relay email, and mobile-first account creation | Supabase links a new OAuth identity to an existing user with the same verified email automatically and does not link unverified emails; the pages read offer no off switch (U4). Apple private relay addresses never equal a web email. The application database stores only the auth user id; first sign-in on mobile calls `account.bootstrap` and creates a household | Linking: (a) link on verified matching email and show which account is signed in; (b) never link (not promised achievable); (c) ask each time (needs manual linking, which is beta). Relay: accept as a separate account, or require a real email. Creation: allowed or not | (a); a relay user is a separate account and is told so on the Account screen; account creation from mobile allowed with the empty-pantry guidance; no manual-linking screen in this task. If observed vendor behavior differs, stop and escalate once | AC1, AC3, AC4 final form; the Design ADR | US$0 |
| T012-D4 | Internal identifier, display name, and URL scheme (D12) | Identifiers become costly to change once providers and any store listing exist; exact values are in the proposal table above | (a) the proposed neutral internal identifiers; (b) use the working name in identifiers; (c) wait for D12 clearance | (a) with the exact values `io.github.stsaturn.pantry.internal`, `Pantry (internal)`, `pantryinternal`, or a founder-supplied namespace; no store listing or reservation | Provider registration, any signed build (AC30) | US$0 |
| T012-D5 | Who performs the required VoiceOver and TalkBack passes | Both are required for the first mobile task by `quality-strategy.md`; no manual pass has ever been run; R5 and R6 recorded founder acceptance for web tasks and the founder asked not to be asked again about those, so this is a new, mobile-only request; a short scripted checklist takes about 30 minutes per platform | (a) a person the founder designates (not the founder by default) runs the checklist before Closure; (b) record a founder-accepted residual risk (a new numbered risk R8, as R5 and R6) and ship nothing beyond internal builds; (c) recruit a tester | (b): consistent with the standing ruling and R6 (the founder asked not to be asked again about VoiceOver and the project posture is low cost); record a new numbered founder-accepted risk R8, AC28 shows "Not run, risk accepted" (not Pass), internal builds only, and any public or store release re-opens it. Choose (a) only if the founder wants the evidence: a designated person (not the founder by default) runs the checklist. The automated label, role, target-size, and contrast checks run regardless | Closure of AC28 only; nothing earlier waits | US$0 |

The standing ruling that VoiceOver is not a priority for the current build, and R6 ("the founder will not be asked for another VoiceOver check"), were made for web tasks. Mobile makes the pass a required evidence item in `quality-strategy.md`, so the question is asked once more here, with the ruling-consistent option (b) recommended. A recorded risk is not a pass.

Founder-only acts that follow (not decisions): enrolling in or accepting any vendor program terms; creating provider accounts and secrets; one real Apple and one real Google sign-in run (or designating someone); reviewing the Proposed bearer-token ADR at Design.

### Founder decisions recorded (2026-10-16)

The founder's exact authorization, received 2026-10-16: "approve T012-D1 through T012-D5 as recommended; merge PR #19; start Task 012 Design/Architecture." Each decision is therefore approved as the recommended default in the package above, with no amendment:

| ID | Approved |
| --- | --- |
| T012-D1 | Option (b): Apple Developer Program enrollment approved in principle, up to US$99 per year (renewal reviewed at Task 018); the enrollment act and acceptance of Apple's terms stay the founder's own, done only when the first iPhone build needs it. No Google Play registration, no paid build tier, local builds and EAS Free only, internal builds only |
| T012-D2 | Option (a): Apple and Google sign-in in this task, on accounts and consoles the founder owns, set up by the founder from the checklist in `012-test-and-verification-plan.md` section 6 after D1 and D4; no magic link on mobile; US$0, stop if Google Cloud demands billing |
| T012-D3 | Option (a): link only on a provider-verified email equal to an existing web account's; show which account is signed in; Apple relay users are separate accounts and are told so; account creation from mobile allowed with the empty-pantry guidance; no manual-linking screen; if observed vendor behavior differs, stop and escalate once |
| T012-D4 | Option (a): `io.github.stsaturn.pantry.internal`, display name `Pantry (internal)`, URL scheme `pantryinternal`; no store listing, reservation, or public build until D12 clearance |
| T012-D5 | Option (b): a new founder-accepted residual risk R8 (manual VoiceOver and TalkBack passes not run; accepted, NOT a pass), consistent with R6; AC28 is recorded as "Not run, risk accepted", never Pass; internal builds only, any public or store release re-opens it; automated label, role, target-size, and contrast checks run regardless |

R8 (new, accepted by the founder 2026-10-16): the required mobile VoiceOver and TalkBack passes will not be run for Task 012. Compensating evidence is automated only. It closes only with a recorded manual run.

What this authorizes: the task is Ready and the go for Design/Architecture is recorded. What it does not authorize and no agent has done: Apple enrollment or acceptance of any term, any provider account or credential, a migration 0011 reservation, a shared-contract change, or product code. Design/Architecture (bearer-token ADR as Proposed, bundle spike, S4 determination, test seams) runs in its own session and its Proposed ADR still needs the founder's review at Gate 3.

### Ordinary choices recorded (documented defaults; no founder input)

Navigation library, styling, and component sharing with `packages/ui`: Design chooses the smallest set that satisfies AC26 and AC27. Local builds and free tiers first. API base URL as build configuration. Type-only import of the router type, no server code in the bundle (AC22). Test tooling: chosen at Design; component and unit tests must run under `pnpm test` in CI without a device; a recorded manual simulator and emulator run is the default end-to-end evidence. Refresh: pull-to-refresh plus a visible Refresh control; refetch on app foreground is allowed but not required.

### Data and API impact, privacy and safety, migration

- Data: none new. API: no router contract change. The one authentication-path change (accepting a mobile access token in `apps/web` context construction) is decided at Design as a Proposed ADR and must not alter `Context` or `SessionState` (S1). Inputs for that ADR from official sources are in the evidence table; nothing is decided here.
- Privacy and safety: see "Identity attributes and privacy handling". No new inventory mutation exists; AI is not involved.
- Migration line: not applicable; any migration triggers S1. No development migration approval is delegated or needed for this task (Class not applicable). Migration 0011 is not reserved and no API contract owner is assigned.

### New and updated risks

| ID | Risk | Impact | Mitigation |
| --- | --- | --- | --- |
| R-012-11 | The Supabase session record may be too large for the keystore-backed storage's value limit (U5), tempting an insecure fallback | Medium | Design chooses a layout that keeps tokens in platform-secure storage; AC12 test; a fallback to unprotected storage is a stop |
| R-012-12 | Single-use refresh tokens can sign the user out if two refreshes race (U6) | Medium | One refresh path; AC6 relaunch test |
| R-012-13 | Skipping the nonce check to make Google sign-in work weakens token replay protection (U3) | Medium | Prefer a nonce-verifying flow; skipping needs a Technical Lead note |
| R-012-14 | Automatic account linking surprises a person or merges identities they did not intend (T012-D3) | Medium | D3 default (a); Account screen shows which account; relay users told they are separate |

R-012-1 to R-012-10, R1 to R7, `H-R1-3`, L-010-1, and L-011-1 to L-011-4 are carried unchanged.

### Traceability (planned evidence; QA owns the final matrix)

| AC | Primary evidence (planned) |
| --- | --- |
| AC1, AC2, AC3 | Unit and integration test of the sign-in orchestration with a faked provider token; `account.bootstrap` twice returns one household (API test); real sign-in run (plan section 1); hosted H2 |
| AC4 | Real sign-in run with a web-known verified email (D3 outcome); recorded; relay case recorded |
| AC5, AC6, AC7, AC8 | API integration tests through the bearer path; hosted H4 to H9; component tests for the messages |
| AC9 | Unit test enumerating network calls against the allow-list; QA "not present" check of write controls |
| AC10 | Component tests per branch; simulator run |
| AC11 | Unit test of storage clearing; hosted H9 |
| AC12 | Unit test and log scan; secret scan; review of dependencies for analytics SDKs |
| AC13 to AC17 including AC15a | Component tests per state with fixtures (including non-zero exclusion and hidden counts); parity test; simulator run |
| AC18 to AC21 | Component tests per state; simulator run with forced offline and slow responses |
| AC22 | Bundle-graph check in CI |
| AC23 | Built-configuration check |
| AC24 | Parity test over shared fixtures |
| AC25 | Existing web suites unchanged; hosted H10 |
| AC26, AC27 | Component accessibility checks; contrast and target-size checks; simulator run at largest text |
| AC28 | Plan section 5 record or the founder-accepted risk |
| AC29 | Final diff review; commands; secret scan |
| AC30 | Simulator and emulator runs; install record |

### Gate 2 self-check (Product/UX Designer; the Technical Lead is the approver)

| Gate 2 requirement | Where met |
| --- | --- |
| User outcome, in and out of scope | "User outcome", "Scope", "Scope confirmation" |
| Given/when/then criteria with IDs, including empty, loading, error, offline, permission-denied, and accessibility | AC1 to AC30; state matrix |
| Data and API impact, privacy and safety, test plan | This section; `012-test-and-verification-plan.md` |
| Decisions list with task-scoped IDs, defaults, ordinary choices | T012-D1 to D5 table; ordinary choices |
| Delivery record | Below |
| Migration delegation line | "not applicable; any migration triggers S1" |
| Every criterion observable by someone who did not write it | Each AC names an observable result; QA wording refinements allowed |
| Triggers resolved or listed with defaults | Founder triggers are all in D1 to D5; none is deferred to Design. The material-architecture trigger (bearer-token ADR) cannot be decided before Design; the founder's review of the Proposed ADR is a Gate 3 act (`phase-gates.md`), and answering D1 to D5 pre-approves no token design. It must leave `Context` and `SessionState` unchanged (S1) |

This is the Designer's self-check. It is not the Technical Lead's approval. No Design/Architecture work, product code, provider account, credential, accepted term, enrollment, migration reservation, or shared-contract change was made.

## Gate 2 review (Technical Lead approver, independent session, 2026-10-15)

Verdict: PASS WITH CHANGES. All changes were made in one docs-only pass on this branch. The corrected Specification is ready for the Portfolio PM audit and the founder's answers on T012-D1 to T012-D5. Nothing here starts Design/Architecture, decides a founder question, or records a "go".

Checked and confirmed:

- One bounded outcome, approved-roadmap fit (Phase 2 P1, D1, D3, D9, D10, D12), non-schema, external-provider, privacy, material-architecture, cost, and D12 triggers classified accurately; migration 0011 and the contract owner correctly unreserved; split triggers S1 to S6 intact; migration delegation line present ("not applicable", none delegated).
- All five decision rows are the only founder-level items; the bearer-token ADR cannot be decided before Design and stays a Gate 3 act (clarified in the self-check).
- Code claims verified in the repository: `account.bootstrap` is an idempotent `authedProcedure`; `pantry.list`, `suggestions.list`, `shopping.get`, `preferences.get` exist with the cited inputs; `Context` and `SessionState` carry no token.
- Vendor facts re-fetched from official pages on 2026-10-15 and supported: Apple Developer Program US$99 per year with fee waivers (the page does not state that Sign in with Apple needs paid membership, so U1 stands); EAS Free US$0 up to 15 Android and 15 iOS builds, Starter US$19, Production US$199; Supabase automatic same-email linking of verified emails with no stated switch to disable it and no mention of Apple private relay; one-hour access tokens and a 10-second refresh reuse window; SecureStore backends, the roughly 2048-byte note and iOS reinstall persistence; Google basic-scope apps exempt from the test-user list and 7-day expiry. Supabase pricing, Google Play US$25, the Expo Apple-authentication and Supabase Apple and Google setup pages were accepted from the Designer's record, not re-fetched; no capability beyond those pages is invented.
- Recommendations fit the low-cost posture: new recurring spend is at most US$99 per year, everything else US$0, internal builds only.

Findings and corrections:

| ID | Severity | Finding | Correction |
| --- | --- | --- | --- |
| G2-1 | High | AC15 required per-ingredient "match reasons, uncertainty labels, and missing or shortfall amounts" on Suggestions, but those come only from `suggestions.explain` and recipe detail, which are not on the allow-list; satisfying AC15 would need a by-id read and a fourth screen (S4) and would contradict the allow-list and H7 | AC15 rewritten to the fields `suggestions.list` returns and the web row shows; per-ingredient reasons and shortfalls explicitly stay on the web; narrowing of Intake A3 recorded; user outcome reworded |
| G2-2 | High | Safety parity: the web Suggestions screen tells users that recipes matching their dietary exclusions are hidden, how many, that the check is names-only and not a safety guarantee, and shows dietary tags as author-supplied. The mobile spec showed none of it, so a user with an allergen exclusion would silently get a filtered list | New AC15a (exclusion notice, hidden counts, equipment-hidden count, no reveal control); tags labeled author-supplied; test and hosted seeding cover non-zero counts |
| G2-3 | Medium | AC5/H5 required a token for a deleted user, and AC11 "cannot be used again", to be denied; Supabase says sign-out does not invalidate an issued access token before expiry, and local verification does not see deletion | AC5, AC11, H5, H9 reworded to record observed behavior and the stated window (up to the one-hour lifetime) unless Design adds a session check; evidence row updated |
| G2-4 | Medium | AC13 listed "storage location", which the web row does not show and the allow-list cannot supply; omitted package size, original text, linked, notes shown by the web | AC13 enumerates what the web row shows and drops location |
| G2-5 | Medium | AC16 replaced the suggestion list with "Nothing to suggest yet" for an empty pantry, whereas the web shows the list with a missing-ingredients banner | AC16 matches the web behavior |
| G2-6 | Medium | Privacy: the table and sign-in copy said a name is not requested or stored, but the identity token may carry name or photo claims that the auth vendor may store; unverified | New U7, privacy row and sign-in copy reworded to what the app does; vendor storage to be confirmed on a test identity before any real sign-in run (S5 if it exceeds the minimum) |
| G2-7 | Medium | T012-D5 recommended option (a) (a manual VoiceOver and TalkBack pass), contradicting R6 ("the founder will not be asked for another VoiceOver check"), the standing ruling, and the low-cost posture; AC28 could be read as passing on an accepted risk | Recommendation changed to (b) with proposed R8; (a) remains available; AC28 reads "Not run, risk accepted", never Pass; plan section 5 conditional |
| G2-8 | Low | AC17 and AC24 omitted shopping sources, edited flag, measurement system, and equated "text" too strictly with the web | AC17 and AC24 reworded to fields and domain-formatted text, with deliberate differences listed |
| G2-9 | Low | EAS "waits of 90+ minutes" and a monthly period were not supported by the page read; D4 called a GitHub-derived value "founder-owned" | Evidence and D1 reworded; D4 described as a naming convention, not verified ownership |
| G2-10 | Low | Account sheet could be read as a fourth destination (S4); AC1 "exactly once" conflicted with the retry actions; AC4 said the Technical Lead approves a reworded criterion; D1 (c) and D2 (b) overlap unmentioned | Clarified in navigation, AC1, D2; D2 cap notes stop on Google billing |
| G2-11 | Low | The self-check said the material-architecture trigger was "already required" without isolating it | Self-check states it is a Gate 3 review and D1 to D5 pre-approve no token design |

Not founder decisions: all corrections above are documentation within Specification authority; none changes cost, privacy category, provider contract, or scope beyond narrowing the already-unspecified detail to the existing procedures.

Exact decisions for the founder (unchanged IDs; T012-D5 default changed): see "Founder decision package".

## Design/Architecture (Gate 3, Technical Lead, 2026-10-16)

Authority: the founder approved T012-D1 to T012-D5 as recommended, accepted R8, approved PR #19 (merged as `41d7b17`, merge CI run 38908176777 passed), and authorized Design/Architecture. Full design, diagrams, classification, test mapping, and the implementation authorization package: `012-design-architecture.md`. The Proposed ADR is `../decisions/0004-mobile-bearer-token-authentication.md`. Docs-only: no product code, provider account, credential, accepted term, enrollment, hosted change, or migration.

Summary of results:

- Bearer path: `Authorization: Bearer` on the existing `/api/trpc`, resolved to the unchanged `SessionState` in `apps/web` context construction and verified by the Supabase Auth server (`getUser(jwt)`); the cookie path is unchanged; `Context`, `SessionState`, routers, `packages/*`, schema, grants, and row security are untouched (S1 not triggered).
- Classification: every privileged writer and database effect is listed in the design note, section 4. No new writer, none Class B, no migration. Locks: migration number none (0011 unreserved); API contract owner none; non-schema slot held.
- S4 determination: the token path fits this task (no preceding task); explicit re-arm conditions are in the design note, section 10.
- Resolved in design: SecureStore layout and chunking (U5), single refresh path (U6), nonce handling (U3, Google through the PKCE browser flow, Apple through a hashed nonce), linking (U4), navigation, package boundaries, bundle separation, test tooling and seams, `account.bootstrap` orchestration (reducer with single-flight per sign-in), and the final four-procedure allow-list (`preferences.get` is not needed).
- Spike (throwaway copy of `main`, not committed): Metro bundles the shell for both platforms with the domain package imported at runtime and no server module in the graph; a deliberate server import fails the bundle; Jest with `jest-expo` runs a render test. Native builds and real sign-in were not exercised.
- **Founder-only boundary found (resolved 2026-10-16, T012-D6 and T012-D7 approved as recommended): U7, new decision T012-D6.** Vendor source shows the auth service will store the Google account's name and profile-picture URL (it always requests the profile scope and cannot be told not to). This exceeds the Specification's minimum and was pre-declared as split trigger S5. The app's behavior and data are unchanged. It gates only the Google console setup and any real Google sign-in; Implementation with mocks does not wait on it. Recommended: accept (a). See the design note, section 9.
- Amendments T012-A1 to T012-A8 to the approved Specification are listed in the design note, section 12; none changes scope, cost, or an approved decision. T012-A3 (Google PKCE flow, reduced founder setup checklist) and the physical-device transport rule go to the founder as T012-D7.
- New risks R-012-15 to R-012-21; R-012-1 to R-012-14, R1 to R8, `H-R1-3`, L-010-1, and L-011-1 to L-011-4 carried unchanged.

### Founder decisions and Implementation go (2026-10-16)

The founder's exact instruction: accept ADR 0004 exactly as proposed; approve T012-D6 and T012-D7 exactly as recommended; merge PR #21; authorize Task 012 Implementation under the reviewed design.

| ID | Approved |
| --- | --- |
| ADR 0004 | Accepted exactly as proposed (`../decisions/0004-mobile-bearer-token-authentication.md`) |
| T012-D6 | Option (a): the auth service may store the Google account's name and profile-picture URL; the app never reads, shows, copies, logs, or forwards them; sign-in wording corrected to say so (design note section 9); stored metadata keys recorded at H12 on the first real runs |
| T012-D7 | Option (a): Google through the Supabase PKCE browser flow with the reduced setup checklist (plan section 7.3, T012-A3); physical-device runs over the LAN use test identities only and no real person's token crosses a LAN in cleartext; real-account sign-ins run on simulator and emulator loopback; no HTTPS deployment, tunnel, or relay; no new provider, account, cost, or term |

Implementation is authorized on the package in `012-design-architecture.md` section 14: scope, locks (migration none, 0011 unreserved; API contract owner none), classification, stop conditions, evidence, and the founder-only acts that follow (Apple enrollment and terms, provider consoles, real sign-in runs) are unchanged. Not authorized: store submission, public build, push or analytics, write flows, camera scanning, offline cache, HTTPS deployment, or any hosted migration. Start from `main` at the merge commit of PR #21 on a fresh implementation branch; the server slice (design note section 13 step 1) is first and is reviewed before any client code lands.

### Technical Lead design review (independent session, 2026-10-16)

Verdict: PASS WITH CHANGES (2 High, 6 Medium, 6 Low), all corrected in one docs pass. Confirmed against code and vendor source: the authority check (`getUser(jwt)` loads user and session each call), cookie and bearer separation, unchanged shared contracts, the E1 to E9 classification, locks, the four-procedure allow-list, nonce and U7 derivations. Findings: TL-1 High (cleartext LAN transport was an ordinary choice; now a founder-visible rule and part of T012-D7); TL-2 High (the Google flow change altered the founder-approved checklist; now T012-D7, not a PM-only acknowledgement); TL-3 Medium (junk-token claim over-stated; added verifier timeout, failure cache, concurrency cap, `parseBearer` rules); TL-4 Medium (`processLock` rationale outdated; dropped); TL-5 Medium (key space not enumerable; fixed two-slot layout and crash test); TL-6 Medium (`createContextWith` unreachable under `server-only`; moved to `trpc-context-core.ts`); TL-7 Medium (revocation over-claimed; qualified, offline H9 variant); TL-8 Medium (spike claims relabeled Reported, re-proof is an Implementation exit criterion); TL-9 to TL-14 Low (S4 wording, stale status text, amendment IDs renamed T012-A1 to T012-A8, forced refresh and tRPC error-code trigger, anonymous-sign-in check H13, CI headroom and turbo outputs). The reviewer recommends the Portfolio PM not authorize Implementation until the founder has accepted ADR 0004 and answered T012-D6 and T012-D7.

### Independent QA testability review (independent session, 2026-10-16)

Verdict: PASS WITH CHANGES (4 High, 8 Medium, 3 Low), corrected in one docs pass, recorded as Q1 to Q15 in `012-design-architecture.md` section 8.1 and the plan section 7. High: Q1 resolver tests could not prove the verifier id (not a decoded claim) is used, unprovisioned and cookie-never-read cases missing; Q2 the hardening had no test rows and sat in a `server-only` module (split into `bearer-verifier.ts`); Q3 simulator evidence had no identity or seeded data source (named supply or "Not run", no bypass); Q4 route wiring unprovable under Vitest (CI probe against `next start`). Medium and Low: adapter-level tests below the `AuthPort` fake, an AC24 parity method, guard-test mechanisms, AC23 and AC30 native checks, a disposition table for evidence that cannot be produced, hosted step order, users, cleanup scope and H12 expected keys, scope wording for `packages/config`, `turbo.json`, and CI files, and ID and reference hygiene. The reviewer confirmed testable: the resolver table, cookie-path checks, bootstrap idempotency, reducer, chunk storage with crash injection, error mapping, allow-list, token tests, and AC28 as "Not run".

Pass-wording amendments (QA Q9, applied to the Specification): AC5 and AC11 "may remain accepted until expiry" is superseded by ADR 0004: a token of an ended session or deleted user is expected to be rejected at once (when the sign-out request reached the server); acceptance is a hosted deviation for the Technical Lead and Portfolio PM, not a pass. Effective once the founder accepts ADR 0004.

## Implementation record (Gate 4, 2026-10-16)

Branch `task-012-implementation`, started from `main` at `e702929` (PR #21 merge). Scope: the approved design and ADR 0004 only. No migration, no change under `packages/api`, `packages/domain`, or `packages/database`; the only `packages/*` file touched is the shared ESLint config (`packages/config/eslint.mjs`, mobile guard blocks) and a test script in `packages/config`. Locks unchanged: migration none (0011 unreserved), API contract owner none, non-schema slot held. No provider account, credential, accepted term, enrollment, hosted change, store submission, or public build exists or was made. PR #20 and the draft record PR #22 are untouched and unmerged.

### What was built

- Server slice (reviewed first, separately, before any client code): `apps/web/lib/auth/bearer.ts` (pure resolver), `bearer-verifier.ts` (timeout, failure-only cache, concurrency cap, vendor response classifier), `bearer-server.ts` (server-only wiring, one stateless client), `lib/trpc-context-core.ts` and `lib/trpc-context.ts`, `lib/trpc-handler.ts`, the route change, tests, the CI route probe, and the hosted probe script `apps/web/scripts/bearer-probe.mjs`. Production code is 302 gross lines and 221 code lines (blank and comment lines excluded), so the S4 "roughly 250 lines" budget was not exceeded and S4 is not re-armed. `Context`, `SessionState`, routers, `proxy.ts`, the cookie path, and every page are unchanged.
- Mobile app `apps/mobile` (Expo SDK 58): config, chunked keystore storage with install marker, single Supabase client (PKCE, foreground-only auto refresh), Apple and Google adapters, session machine and controller, typed API client with the single-flight 401 handling, the four-procedure `AllowedApi`, view models, three read tabs and the Account sheet, sign-in, launch, setup, and needs-setup screens, theme tokens, announcements, build gates.
- Tooling: Jest 30 with `jest-expo` 58 and React Native Testing Library 14 under `pnpm test`; `expo export` for both platforms plus the bundle-graph gate and the native-configuration gate under `pnpm build`; a mobile block in the shared ESLint config proved by a plain Node test (`packages/config/test`); the named secret scan (`apps/mobile/scripts/secret-scan.mjs`).

### Local results at the implementation commit

`pnpm check` passes. `pnpm test` passes: domain 427, database 159, API 508 (one skipped file as before), web 288 (was 246; new: bearer resolver, verifier, full-chain handler, probe static check, parity), mobile 178 (15 suites), config 7 (Node test of the lint guards). `pnpm build` passes (web production build; mobile two-platform export and both gates). `pnpm --filter @smartpantry/web e2e` passes 23 of 23 (22 existing plus the new route probe, Q4). `node apps/mobile/scripts/secret-scan.mjs` is clean. CI environment: `EXPO_NO_TELEMETRY=1` added to the workflow; the 15-minute limit is unchanged and the PR run measures cold install plus export (recorded in the Delivery record).

### Re-proved spike claims (exit criterion of Implementation step 2)

| Reported claim | Result in this implementation |
| --- | --- |
| Isolated pnpm install resolves the Expo tree | Passed (warm install a few seconds; cold CI install measured by the PR run) |
| Jest 30 with `jest-expo` runs a render test and imports `@smartpantry/domain` source | Passed (the shell test, then the full mobile suite; the domain package is imported at runtime in view models) |
| `jest-expo` peer / `expo install --check` suggests Jest 29.7 | Confirmed; Jest 30 is pinned and `jest` and `@types/jest` are listed in `expo.install.exclude` as a recorded vendor-check exception, so `expo install --check` passes |
| Metro bundles iOS and Android with the domain source and no server module | Passed: `expo export` for both platforms (Hermes bytecode compiled), source-map scan finds the domain sources and zero denied modules |
| A deliberate runtime import of a server package fails | Proved at the unit level, not by re-running Metro: the gate test feeds the checker a denied path for each deny-list entry and an empty map (fails); the lint test proves a runtime `@smartpantry/api` import is an error. The spike's Metro failure on `node:crypto` was not re-run as a separate experiment |
| `tsc` passes only with Node types | Re-proved: `tsc --types jest` (no Node types) fails; with `types: ["node", "jest"]` it passes. The mobile lint block bounds the widening (no `node:` imports in `src`) |
| `expo config --type introspect` runs headlessly | Passed, and is parsed by the native-configuration gate in `pnpm build` |
| Plugin options remove unneeded permissions | `expo-secure-store` with `faceIDPermission: false` leaves no `NSFaceIDUsageDescription`; Android `blockedPermissions` removes storage and overlay permissions; the introspected Android permissions are `INTERNET` only |

Found while doing this (recorded, not design deviations): (1) with no explicit setting the Expo default for development builds writes `NSAllowsArbitraryLoads: true` into the iOS config; `app.config.ts` now always sets App Transport Security explicitly (`NSAllowsArbitraryLoads: false`, or `NSAllowsLocalNetworking` only when the API address is plain http) and the gate rejects a broad exception. (2) auth-js 2.118 retries a failed refresh with back-off for up to about 30 seconds and then suppresses further refresh requests with the same refresh token for 60 seconds. The app stops waiting after 8 seconds and reports No connection (the session is kept); a Retry inside the 60-second window may report No connection again even if the network is back. Recorded as R-012-22 (Low). (3) The tab bar items expose role "button" with a selected state in React Navigation 7 (not a "tab" role); the selected state also has a weight and underline cue. Assistive-technology behavior is R8 (not run).

### Acceptance criteria to evidence (draft traceability matrix; QA owns the final matrix)

Files are under `apps/mobile/test` (Jest) unless marked W (`apps/web/test`, Vitest), E (`apps/web/e2e`, Playwright), C (`packages/config/test`). "Not run" means the evidence needs a device, an account, or the hosted project and carries the Q11 disposition.

| AC | Evidence | Status |
| --- | --- | --- |
| AC1 | `screens.test.tsx` "account setup": one `account.bootstrap` after a fresh sign-in, lands on Pantry; `session-machine.test.ts` epoch/effect rows; real Google run | Automated pass; real run Not run (founder setup) |
| AC2 | `screens.test.tsx` sign-in: no Apple button when unavailable; button when available; `native-bindings.test.ts` (Android gets no Apple dependency); `providers.test.ts` Apple nonce (Q5) | Automated pass; real Apple run Not run (D1 enrollment) |
| AC3 | W `bearer-handler.test.ts` "provisions through the bearer path once and idempotently" | Pass |
| AC4 | `account-theme.test.ts` (provider hint, relay, no email), `screens.test.tsx` account sheet; the web-email link case is vendor behavior | Automated pass; link case Not run (real run) |
| AC5 | W `bearer.test.ts` resolution table, `bearer-handler.test.ts` denial run (no token, junk, expired claim, rejected token, two values; no data, no household created), E route probe; app messages in `screens.test.tsx` and `corrections.test.tsx` ("Sign in to continue" for signed-out, the expired message for expired); hosted H5, H6 | Automated pass; hosted Not run |
| AC6 | `api-client.test.ts` (401 then refresh then retry once; refused; offline; same token), `supabase-adapter.test.ts` (one refresh for concurrent reads; relaunch offline keeps the session), `screens.test.tsx` launch rows | Automated pass; hosted H6 Not run |
| AC7 | W `bearer-handler.test.ts` two households through the real handler, the Q1 rows (verifier id beats a decoded `sub`, by-id probe, unprovisioned user) | Pass |
| AC8 | W `bearer-handler.test.ts` (FORBIDDEN NO_HOUSEHOLD, zero rows); `screens.test.tsx` "NO_HOUSEHOLD shows the setup message" | Pass; hosted H8 Not run |
| AC9 | `api-client.test.ts` "AC9" full scripted session; `allow-list.test.ts` (exactly four members, a five-member fixture fails, `.mutate(` once, no write control labels) | Pass |
| AC10 | `session-machine.test.ts`, `screens.test.tsx` (dismissed: no error, no API call; failed; setup failure keeps the session, Try again, Sign out) | Pass |
| AC11 | `supabase-adapter.test.ts` (scope=local request, purge of every key, offline and timed-out sign-out), `chunk-store.test.ts`, `screens.test.tsx` ("Signed out on this device"); hosted H9 including the offline variant | Automated pass; hosted Not run |
| AC12 | `supabase-adapter.test.ts` no-log spies on success paths and on refused, offline, and failed sign-out branches (sentinel email and tokens), W `bearer.test.ts` and `bearer-handler.test.ts` no-log spies, `guards.test.ts` (no analytics, crash, tracking, or async-storage dependency; secret scan), `chunk-store.test.ts` (keystore-only, key and size limits) | Pass |
| AC13 to AC17, AC15a | `view-models.test.ts` (including exclusion and equipment-hidden counts, zero and non-zero hidden count, empty states, API order), `screens.test.tsx` | Pass |
| AC18 to AC21 | `screens.test.tsx` (loading text and announcement, error with Retry and no technical text, offline with no earlier data, Refresh control) | Automated pass; slow-server and airplane-mode simulator run Not run (no simulator runtime) |
| AC22 | `pnpm build` bundle gate; `guards.test.ts`; C `mobile-lint.test.mjs` (asserts the rule that fires); `view-models.test.ts` (order preserved, no decimal library, no arithmetic) | Pass |
| AC23 | `pnpm build` native-configuration gate on the introspected config; `guards.test.ts` (permission-bearing config fails). `aapt2`/`plutil` on built artifacts (Q8) | Config pass; built-artifact dumps Not run (no native build) |
| AC24 | W `mobile-parity.test.tsx` (web render to goldens) with `view-models.test.ts` | Pass; deliberate differences listed below |
| AC25 | W full suite unchanged (existing 246 tests pass), `bearer-handler.test.ts` cookie rows (cookie resolver never runs with a Bearer header; runs without), E route probe; hosted H10 | Pass; hosted Not run |
| AC26, AC27 | `accessibility.test.tsx` (names, 48 target both ways including tab items, list grouping, tab selected cue, no font-scaling opt-out, states), `account-theme.test.ts` (contrast of every listed pair, light and dark; QA measured every rendered text pair in several states clean), C lint rules, announcement and focus assertions in `screens.test.tsx` and `corrections.test.tsx` (focus helper called on screen change and on opening Account; the helper itself is native and unverified until a device run); Account sheet has a visible Close control; simulator run at the largest text size and dark appearance | Automated pass; simulator run Not run; text clipping at 200 percent rests on the no-opt-out test only |
| AC28 | Not run, risk accepted (R8). Automated evidence above is compensating only | Never Pass |
| AC29 | Final diff review, secret scan, `pnpm check`, `pnpm test`, `pnpm build`, no migration or `packages/api|domain|database` change | Pass at the commit |
| AC30 | Exact-equality identifiers in the native-configuration gate; simulator, emulator, and internal install runs | Config pass; installs Not run |

### Deliberate mobile versus web differences (AC24)

Empty-state and "do it on the web" wording (mobile cannot link to a page); the empty-pantry banner text (no link); the exclusion note adds "Change your exclusions on the web"; hidden recipes are never listed or revealed (web offers a Show button); equipment-hidden recipes are counted, not listed; the checked state is a text line ("Checked" or "Not checked") instead of a checkbox; no per-recipe link, filters, or servings control; sign-in wording follows T012-D6; the Account sheet states the separate-account note.

### Assumptions and Unverified items (Q11 dispositions)

- No iOS Simulator runtime and no Android SDK are installed on this machine, and installing them is a multi-gigabyte download that was not authorized. So no simulator or emulator run, native build, `aapt2` or `plutil` dump, install-time semantics check, Hermes storage behavior check, LAN reachability check (R-012-19), or largest-text-size and dark-appearance run was possible. Each stays Unverified with this reason; Closure is blocked for any that affects an acceptance criterion until it is run or the founder accepts the risk in writing. The Hermes bytecode compile of the whole bundle succeeded.
- URL support: the Expo runtime installs `URL` and `URLSearchParams` (`expo/src/winter/runtime.native.ts`, read in this session); the callback parser does not rely on them. Need for `react-native-url-polyfill` is Unverified until a device run; none was added.
- The vendor behavior in ADR 0004 (the auth server refuses a token whose session ended or whose user was deleted) is read from source and is a hosted fact (H5, H9). The probe script `apps/web/scripts/bearer-probe.mjs` exists for the Release Manager; it was syntax-checked and reviewed but not run (it needs the service credential and a hosted project, which this session does not hold).
- Real Apple and Google sign-in, H12 (stored metadata keys), and the AC4 web-email link case remain founder or designee actions after the provider setup.
- Library behavior recorded: R-012-22 above. Server residual risk F6 (below).

### Technical Lead and QA reviews of the full implementation, and one consolidated correction pass (2026-10-16)

Two independent sessions that did not write the code: a Technical Lead code review (verdict FAIL for head `0e80578`, narrow and quickly fixable) and a QA evidence review (PASS WITH CHANGES; fresh run of check, test, build, e2e, and secret scan all green; 50 server and many mobile adversarial probes). All findings were corrected in one pass; the numbered dispositions follow. TL = Technical Lead report, QA = QA report.

| ID | Sev | Finding | Disposition |
| --- | --- | --- | --- |
| TL-1 | Critical | `App.tsx` rendered the launch and configuration screens outside a navigator and `Heading` used `useFocusEffect`, which throws without one: the app died on first render; no test rendered the real root | Fixed: `Heading` reads `NavigationContext` and works with or without it; `wire()` has a catch and a startup-failed screen; `corrections.test.tsx` renders the real `App.tsx` (configuration missing, Opening… then sign-in, wiring throws) |
| TL-2 | High | auth-js falls back to a `plain` PKCE challenge and a `Math.random` verifier when WebCrypto is missing, as on Hermes; Jest on Node could not see it | Fixed: `src/auth/crypto-shim.ts` installs `getRandomValues` and SHA-256 `digest` from expo-crypto before the client exists (`wire()` test); the Google adapter fails sign-in unless the authorize URL says `code_challenge_method=s256` and never opens the browser otherwise; tests delete the global `crypto` and prove plain without the shim, S256 of the stored verifier with it. Unverified on a device until a simulator run |
| TL-3 | Medium | A second UNAUTHORIZED after a successful refresh purged credentials, though the server maps its own verifier timeout, concurrency cap, and failure cache to `expired` | Fixed: a token the server still refuses after renewal raises a plain error (Something went wrong, Retry) and keeps the credentials; only a refused refresh ends the session. Tests updated |
| TL-4 | Medium | The cleartext-LAN rule covered the API address only | Fixed: `transportAllowsTokens` requires both the API and the auth-service address; tests and a `wire()` test |
| TL-5 | Medium | The Account sheet had no Close control | Fixed: visible Close button (48 target) that goes back; tested |
| TL-6 | Medium | auth-js suppresses a repeat refresh with the same refresh token for 60 s after a failure, so Retry after an offline launch can say No connection again | Accepted as open Medium by the independent Technical Lead re-check (a29ac3a), with one required change made: the offline-launch screen now says "If this keeps failing, close and reopen the app." (tested). Recorded as R-012-22 (now Medium, was Low): rebuilding the client to bypass the cache could race a late success of the first client's retry loop and reuse a rotated single-use refresh token (R-012-12), which would sign the user out, so it was not done. The session is never discarded; a relaunch resets it. Verify at the first device run |
| TL-7 | Medium | `purgeAll()` result ignored; `meta` deleted before chunks | Fixed: chunks first, `meta` last; sign-out retries a failed purge once and reports "Signed out, but this device could not clear its saved sign-in" instead of a clean sign-out; tested |
| TL-8 | Low | Sign-out timeout abandoned, not cancelled; fire-and-forget purge can race an immediate new sign-in | Timer now cleared; the race stays Low and open (accepted, rare, the user must complete a browser sheet in between) |
| TL-9 | Low | `onSessionLost` not epoch-tagged; 429 on refresh treated as refused | 429 is now offline/retryable (tested); the epoch tag is accepted Low (the session machine already discards stale results) |
| TL-10, QA-7 | Low | Offline account setup showed the generic failure text | Fixed: setup-failed carries an offline flag and shows the AC20 wording |
| TL-11 | Low | Native-config check was deny-by-pattern; ATS and cleartext checks incomplete; lint tests accepted any rule id | Fixed: Info.plist allow-list, ATS exception only in the http variant, Android cleartext checked through the build-properties plugin per variant, lint tests assert the rule id. `10.0.2.2` is still accepted on any platform (Low, accepted) |
| TL-12 | Low | Tab items excluded from the size check; AC9 test did not assert methods; `wire()` untested | Fixed: tab items asserted, POST only for bootstrap, `wire()` and platform-gating tests |
| TL-13, QA-13 | Low | Stale counts and records; CLAUDE.md lacked mobile commands | Fixed in this change (counts, Delivery record, status, gate log, PROJECT_PM.md, CLAUDE.md commands) |
| TL-14 | Low | Web parity test imports fixtures from the mobile test tree | Accepted Low: the fixtures are the shared contract of the parity test; moving them to a neutral package would add a package for one file |
| QA-1 | High | Hosted probe counted a table that does not exist (`shopping_items`) and omitted tables it seeds | Fixed: real table names plus `shopping_lists`, `inventory_events`, recipes, versions, equipment, restrictions; a static Vitest test parses the migrations and fails on an unknown table |
| QA-2 | Medium | H12 could not do its job; H3 did not seed the equipment-gated and exclusion cases | Fixed: H3 seeds both and checks non-zero counts; H12 has a standalone mode (`PROBE_H12_USER_ID`, `PROBE_H12_PROVIDER`) that prints key names only and diffs against the expected sets |
| QA-3 | Low | No signal handling during the one-hour H6(b) wait; H6(b) proves the local pre-check only | Fixed: SIGINT and SIGTERM run cleanup. Recorded: H6(b) proves rejection of a naturally expired token by the local expiry pre-check, not the vendor; the vendor-rejection proof is H5 and H6(a) |
| QA-4 | Medium | "Sign in to continue" was not implemented | Fixed (see TL-1 tests) |
| QA-5 | Medium | No evidence that focus moves to the heading | Fixed: tests assert the focus helper on screen change and on Account |
| QA-6 | Medium | A well-formed response of an unexpected shape crashed a tab | Fixed: a boundary around the rendered rows shows the plain error with Retry; tested with a malformed payload |
| QA-8 | Low | A surrogate pair could be split at a chunk boundary | Fixed: chunks never split a pair; tested through a UTF-8 lossy keystore |
| QA-9 | Low | Overstated test titles | Fixed |
| QA-10 | Low | "Pantry, 1 items" | Fixed for the list labels; "For 1 servings" and "1 minutes" are the web's own wording (parity goldens) and stay |
| QA-11 | Low | Error branches not covered by the no-log spy | Fixed: refused, offline, and failed sign-out branches |
| QA-12 | Low | Composition root untested; Supabase URL not subject to the cleartext rule | Fixed (TL-1, TL-4) |
| QA-14 | Low | `Basic x, Bearer y` as two Authorization lines fell to the cookie path | Fixed: a Bearer element behind another scheme is malformed (signed-out); test rows added |
| QA-15 | Info | Identical in-flight tokens are not coalesced; staggered 401s trigger two refreshes | Accepted (R-012-23; refresh rotation is safe) |

New residual risks from this pass: R-012-22 (refresh retry cooldown, Medium, open), R-012-23 (verifier saturation from forged future-expiry tokens, Low, accepted), R-012-24 (PKCE S256 and the Expo crypto shim are unverified on a device, Medium, closes at the first simulator or device run; sign-in is refused rather than downgraded if it fails). All other Unverified items are listed under "Assumptions and Unverified items".

### Findings from the server-slice review (independent session, before any client code) and dispositions

PASS WITH CHANGES. F1 High (hosted probe cleanup assumed households cascade; they do not, `households.created_by` has no cascade) fixed: the probe deletes the run's households first, checks every delete result, and never bootstraps the deleted-user probe user. F2 Medium (all 4xx were cached as rejections, including 429 and 408) fixed: only 400, 401, 403, 404, 422 are definitive and cached; everything else is unavailable and uncached, with test rows. F3 Low fixed: the probe refuses a non-loopback API address. F4 Low fixed: a skipped H6(b) is counted as skipped and fails the run. F5 Low fixed: a verifier construction failure logs one fixed line. F8 Low fixed: the test asserts the concurrency slot is held until the vendor call settles. F7 Low: S4 line count recorded above (221 code lines). F6 Low, accepted as a design tradeoff and recorded as R-012-23: 16 stuck vendor calls (each bounded by a 10 second abort) make every bearer request report `expired` briefly, so an unauthenticated sender of forged future-expiry tokens can degrade the mobile path; identical in-flight tokens are not coalesced; the web path has the same vendor dependency. Revisit with the first mobile write slice or if observed.

## Independent QA (Gate 5, 2026-10-16)

Owner: an Independent QA Engineer session that did not write or previously review this code. Commit under test: `d52e135` on `task-012-implementation` (base `main` at `e702929`, delivery PR #23). This record lives on branch `task-012-qa` (docs plus QA-authored tests, draft PR into `task-012-implementation`, unmerged). The separate-session approver and the Release Manager completeness check are still to come; nothing here is an approval.

### Verdict: PASS WITH CHANGES

No Critical or High finding. Every criterion that can be proven without a device, a provider account, or the hosted project has passing evidence that QA opened and read. Every other criterion keeps the honest "Not run" disposition below. The "changes" are not product-code fixes:

1. Done (2026-10-17): a separate session reviewed the two QA-authored test files; they count as evidence after the bounded correction recorded below (R1 to R3).
2. The approver must sign off (Gate 5 requires a session that neither implemented nor authored this QA evidence).
3. The Low findings and the Not run dispositions are recorded; the Not run items still block Closure as the Implementation record already says.
4. Medium TL-6 / R-012-22 (refresh retry cooldown) stays open as accepted by the Technical Lead; QA found nothing that changes that decision.

### Fresh run at the commit under test

All with the turbo cache bypassed (`TURBO_FORCE=true`, "0 cached"), after `pnpm install --frozen-lockfile` (lockfile up to date).

| Check | Result |
| --- | --- |
| `pnpm check` (lint, typecheck, Prettier) | Pass, 5 of 5 tasks, 0 cached |
| `pnpm test` | Pass, 6 of 6 tasks: domain 427, database 159, API 508 (1 skipped file, as before), web 288 (20 files), mobile 178 (15 suites), config 7 (Node test) |
| `pnpm build` | Pass, 2 of 2, 0 cached: web production build; mobile two-platform export; "mobile build gate passed: 2 source maps, no server-only modules, native config within allow-list" |
| `pnpm --filter @smartpantry/web e2e` | Pass, 23 of 23 (includes the Q4 route probe) |
| `node apps/mobile/scripts/secret-scan.mjs` | Clean, 101 files |
| Same scan over `docs packages .github .env.example CLAUDE.md` | Clean, 191 files |
| Added lines of the whole diff grepped for JWT-looking strings, provider key prefixes, emails, `.supabase.co`, private-key headers | Only the scanner's own patterns and unsigned `alg: none` test fixtures |
| After adding the QA tests (`pnpm check` and `pnpm test` again, cache bypassed; scan over `docs packages .github .env.example CLAUDE.md apps/web/test apps/mobile/test`) | Pass; web 304 (21 files), mobile 201 (16 suites); scan clean, 232 files |

The mobile run prints React "environment is not configured to support act(...)" console errors from the existing suites (see QA-6).

### Boundary confirmations (diff `e702929..d52e135`, 89 files)

| Guard | Result |
| --- | --- |
| No migration; 0011 unreserved | Confirmed: no file under `packages/database/migrations` changed; the highest is `0010_catalog.sql` |
| Nothing under `packages/api`, `packages/domain`, `packages/database` | Confirmed (`git diff --stat` empty for all three). The only `packages/` files changed are `packages/config/eslint.mjs`, `package.json`, and `test/mobile-lint.test.mjs` |
| `Context`, `SessionState`, routers, no new procedure or write flow | Confirmed unchanged (no `packages/api` diff). The mobile client has exactly four calls, one mutation (`account.bootstrap`); `apps/web/lib/trpc-context-core.ts` only builds the same `Context` |
| Web changes limited to the token path | Confirmed: `app/api/trpc/[trpc]/route.ts`, `lib/auth/bearer*.ts`, `lib/trpc-context*.ts`, `lib/trpc-handler.ts`, `scripts/bearer-probe.mjs`, tests, one e2e test. Cookie path (`proxy.ts`, `lib/auth/server.ts`) untouched |
| No secret or personal data | Clean (scans above); `.env.example` adds three public build variables with no values |
| `apps/mobile/README.md` "framework selection pending" sentence | Removed |

### Final traceability matrix, AC1 to AC30

*Reading note (added at the Closure audit): this matrix is the Gate 5 record at `d52e135`. Cells that say "Not run" for hosted probes, the simulator, the emulator or built artifacts were true then; the Hosted Verification, Device verification, Correction pass and QA delta sections below supersede them (hosted H1 to H13 passed; simulator and emulator signed-out half passed; AC23 and AC30 resolved at `cbf5aee`). Real sign-in, signed-in views, physical devices and AC28 remain Not run.*

Paths: M = `apps/mobile/test`, W = `apps/web/test`, E = `apps/web/e2e`, C = `packages/config/test`. "QA read" means QA opened the test and confirmed it asserts what is claimed. "QA probe" means a QA-authored test (reviewed by a separate session on 2026-10-17 and accepted as evidence after the bounded correction R1 to R3).

| AC | Evidence | Result |
| --- | --- | --- |
| AC1 | M `screens.test.tsx` "calls account.bootstrap once after sign-in, shows Setting up, then lands on Pantry"; M `session-machine.test.ts` "signs in, then bootstraps once for that sign-in epoch", "restores, signs in with one bootstrap, and lands ready"; QA probe: double taps emit one effect (state machine), a stale bootstrap result is discarded by epoch | Automated Pass. Real Google run: Not run (founder provider setup pending) |
| AC2 | M `screens.test.tsx` "no Apple button when unavailable" and "only when the native sheet is available"; M `native-bindings.test.ts` (Android never gets the Apple dependency); M `providers.test.ts` "sends hash(raw) to Apple and the raw nonce to Supabase; requests the email scope only", "uses a fresh nonce each time" | Automated Pass. Real Apple run: Not run (D1 enrollment) |
| AC3 | W `bearer-handler.test.ts` "provisions through the bearer path once and idempotently (AC3)"; M `session-machine.test.ts` "AC3: bootstrap is never called on launch or by a restored session"; QA probe: bootstrap with A's token returns A's household twice, never B's | Pass |
| AC4 | M `account-theme.test.ts` Google verified email, hint wins, Apple relay hidden and separate, no email separate, account wording; M `screens.test.tsx` account sheet (provider and email; relay note) | Automated Pass. The web-email link case is vendor behavior: Not run (real sign-in) |
| AC5 | W `bearer.test.ts` resolution table; W `bearer-handler.test.ts` "denies no token, malformed, expired-claim, and rejected tokens ... and creates nothing (AC5)" (4 procedures by 6 cases, status, message, no result, counts unchanged); E "the bearer path is wired into the real route (ADR 0004, Q4)"; M `corrections.test.tsx` "a SIGNED_OUT result shows 'Sign in to continue'"; M `screens.test.tsx` expired message. QA probes: header edge cases, exp boundaries, batch denial, no cookie or echo in denials, invalid Bearer with a valid cookie returns nothing | Automated Pass. Hosted H5, H6: Not run |
| AC6 | M `api-client.test.ts` (refresh once then retry once; 207 batch body; refused is terminal; retryable never loses the session; same token is not a sign-out); M `supabase-adapter.test.ts` "two concurrent token reads ... exactly one refresh request", "concurrent forced refreshes share one request", "restore: ...", "a retryable refresh failure never signs the user out"; M `screens.test.tsx` launch rows; QA probes: two separate expired requests retry once each, no loop; a renewed token refused again keeps credentials; 401 with a non-JSON body is not a sign-out; the session ending during a Refresh shows sign-in, no rows, one purge | Automated Pass. Hosted H6 and the 60 second cooldown (R-012-22): Not run |
| AC7 | W `bearer-handler.test.ts` "returns only A's data for A's token and only B's for B's (AC7)" (pantry, shopping, suggestions), "uses the verifier's id, never a decoded claim (Q1)", "answers A's bearer with B's identifier as not found"; QA probe: valid Bearer for A with a cookie for B returns only A | Pass. Hosted H4, H7: Not run |
| AC8 | W `bearer-handler.test.ts` "gives a never-bootstrapped user FORBIDDEN NO_HOUSEHOLD and zero rows (AC8)"; M `screens.test.tsx` "NO_HOUSEHOLD shows the setup message with zero data, Set up again, and Sign out"; QA probe: losing the household during a Refresh shows the setup message and zero rows | Pass. Hosted H8: Not run |
| AC9 | M `allow-list.test.ts` (exactly four members from the real source; a five-member source fails; `.mutate(` once, only for `account.bootstrap`; no write-control label in any `label="..."`); M `api-client.test.ts` "AC9" scripted session (procedure paths and methods); QA probe: a hung `account.bootstrap` renders no write controls | Pass (the allow-list test is a static source scan; the scripted session and lint guard cover behavior) |
| AC10 | M `session-machine.test.ts` (dismissed, failed, setup failure keeps the session); M `screens.test.tsx` "a dismissed sheet shows no error and calls nothing on the API", "a failed sign-in ...", "on failure keeps the session, offers Try again and Sign out, and retries only on the action" | Pass |
| AC11 | M `supabase-adapter.test.ts` "sign-out requests scope=local, then purges every key, whatever the network says", "offline and timed-out sign-out still purge ..."; M `chunk-store.test.ts` purge rows; M `corrections.test.tsx` "an incomplete sign-out purge is reported"; M `screens.test.tsx` "Signed out on this device"; QA probe: after sign-out and a new sign-in the previous rows never reappear | Automated Pass. Hosted H9 (refresh refused, old access token refused at once, offline variant): Not run |
| AC12 | M `supabase-adapter.test.ts` no-log spies over success, refused, offline, and failed sign-out branches; W `bearer.test.ts` and `bearer-handler.test.ts` no-log spies (sentinel email and tokens); M `guards.test.ts` "no analytics, crash-reporting, tracking, or unprotected-storage dependency" and secret-scanner tests; M `chunk-store.test.ts` (keystore only, key and size limits); QA scans above | Pass |
| AC13 | M `view-models.test.ts` "pantry rows equal the web rows line for line, in API order", "shows what the web row shows and nothing else (no storage location)"; W `mobile-parity.test.tsx` "pantry rows"; QA probe: whitespace-only original text, 10,000 character note, unicode name | Pass |
| AC14 | M `view-models.test.ts` "an empty pantry has no rows and the exact guidance"; M `screens.test.tsx` loading test resolves to the empty text | Pass |
| AC15, AC15a | M `view-models.test.ts` "suggestion rows equal the web rows", "AC15a: exclusion notice, hidden count and the not-a-safety-guarantee sentence; equipment-hidden count", "AC15a fixtures cover exclusionCount above zero with hiddenCount zero and above zero", "marks tags author-supplied"; M `screens.test.tsx` "suggestions shows the exclusion notice and counts (AC15a)" (no reveal control); QA probe: reversed scores keep API order, an unknown dietary tag shows no "undefined" | Pass |
| AC16 | M `view-models.test.ts` "AC16: empty pantry banner sits above the API's list ..."; M `screens.test.tsx` "empty states for suggestions and shopping" | Pass |
| AC17 | M `view-models.test.ts` "shopping rows equal the web rows apart from the added Checked / Not checked text line", "uses the list's measurement system", "keeps API order (open before checked) and has the empty text"; QA probe: edited item without sources | Pass |
| AC18 | M `screens.test.tsx` "loading text is shown and announced, never an empty state before the response (AC18)", launch "Opening…" | Automated Pass. Native announcement behavior: R8, Not run. Device (2026-10-17): the loading, error and tab states need a session: Not run |
| AC19 | M `screens.test.tsx` "a server error shows the plain message with Retry that repeats the request, no technical text (AC19)"; M `corrections.test.tsx` "a response with an unexpected shape shows the plain error with Retry instead of crashing" | Pass |
| AC20 | M `screens.test.tsx` "offline shows No connection with Retry and no earlier data as if current (AC20)", offline sign-in; M `corrections.test.tsx` offline setup; QA probe: a failed refresh after a good load removes the earlier rows | Automated Pass. Airplane-mode simulator run: Not run (needs a session; sign-in offline happens in the browser). See `012-device-verification-record.md` |
| AC21 | M `screens.test.tsx` "the Refresh control reloads like a fresh load (AC21)"; QA probe: repeated Refresh presses, the last issued request wins when answers arrive in reverse order | Pass for the visible Refresh control. Pull-to-refresh (`RefreshControl onRefresh={onReload}`, `ResourceView.tsx`) has no test (QA-3, Low) |
| AC22 | `pnpm build` bundle gate ("no server-only modules", source maps scanned); M `guards.test.ts` (each deny-list entry fails; empty scan and missing domain sources fail); C `mobile-lint.test.mjs` (server packages types only, `node:` banned, libraries confined, only `EXPO_PUBLIC_*`, colors in theme); M `view-models.test.ts` order preservation, no decimal library, no arithmetic | Pass |
| AC23 | `pnpm build` native-configuration gate on the real introspected config (passed); M `guards.test.ts` (each camera, location, contacts, microphone, tracking, photo, notification permission or entitlement fails; allow-list of Info.plist keys; ATS and cleartext per variant) | Config Pass. Built artifacts Pass (2026-10-17, `012-device-verification-record.md`): none of the prohibited permissions on iOS or Android; exact identifiers; ATS and cleartext exceptions as enumerated. Gaps for the Technical Lead: F3 (Android merged manifest adds `USE_BIOMETRIC`, `USE_FINGERPRINT`, Play install referrer, invisible to the introspected-config gate) F3 and F4 RESOLVED at `cbf5aee`, see "Correction pass". |
| AC24 | W `mobile-parity.test.tsx` (web components rendered to the committed goldens) with M `view-models.test.ts` against the same goldens; deliberate differences listed in "Deliberate mobile versus web differences" and re-checked against the view-model code | Pass |
| AC25 | Full web suite unchanged (existing tests all pass; 288 at the commit); W `bearer-handler.test.ts` "never reads cookies when any Bearer header exists, and reads them when none does (AC25)"; E route probe; QA probes: invalid Bearer plus a valid cookie yields no data, a valid Bearer plus another user's cookie yields only the Bearer user | Pass. Hosted H10 and the signed-in browser run: Not run |
| AC26 | M `accessibility.test.tsx` (every control named and with a 48 target both ways, list grouping, tab selected cue, errors with a text mark, checked state as text); M `account-theme.test.ts` (every pair in `colorPairs`, light and dark; QA re-derived the used tokens from the source and ran primary and border on the surface: 6.09, 9.59, 4.39, 5.62, all above their minimums); C `mobile-lint.test.mjs` | Automated Pass (static styles, not rendered layout). Device layout: Not run |
| AC27 | M `accessibility.test.tsx` "never opts out of system text scaling, and no maximum multiplier is set"; C text-scaling lint rule; focus helper called on each screen and on Account (M `corrections.test.tsx`) | Partial: sign-in screen at the largest text size (iOS accessibility XXXL, Android 2.0) and in dark appearance: Pass on both platforms (2026-10-17); a safe-area defect (F1) was found and fixed in `aacdda7`. Tabs, Account, real focus movement: Not run (no session) |
| AC28 | R8 accepted by the founder 2026-10-16 | Not run, risk accepted. Never Pass |
| AC29 | Fresh `pnpm check`, `pnpm test`, `pnpm build`, e2e; boundary confirmations above; scan clean; README corrected; commands in `CLAUDE.md` exist and were run by QA | Pass |
| AC30 | M `guards.test.ts` "requires the exact identifiers, display name, scheme and portrait lock"; the gate in `pnpm build` | Config Pass. Simulator and emulator install and launch with the exact bundle id, package and display name: Pass (2026-10-17). Extra Expo-added URL schemes (F4): for the Technical Lead. Internal installs on physical devices: Not run Wording corrected and F4 RESOLVED at `cbf5aee`, see "Correction pass". |

### Design note section 8.1, Q1 to Q14

| ID | Evidence | Result |
| --- | --- | --- |
| Q1 | W `bearer-handler.test.ts` (verifier id beats a decoded `sub`; unprovisioned user; counts unchanged; cookie resolver spy; by-id probe); W `bearer.test.ts` (missing or non-numeric `exp` signed-out, `exp` equal to now expired). QA probes add result-based checks of the cookie rule | Pass |
| Q2 | W `bearer-verifier.test.ts` (cache hit one call; 60 s expiry; 1000 eviction; 17th concurrent call; 3 s timeout; success never cached). QA probes: unavailable vendor never locks out a good token, late rejection after timeout is not cached and causes no unhandled rejection, saturation sheds the 17th and recovers | Pass |
| Q3 | No session injector or auth bypass exists (QA grep of `apps/mobile/src` for `__DEV__` and `process.env`: only the three `EXPO_PUBLIC_*` reads). No simulator identity supplied | Not run (no legitimate session path: providers not enabled); no bypass present, none added in the device pass |
| Q4 | E "the bearer path is wired into the real route (ADR 0004, Q4)" | Pass |
| Q5 | M `providers.test.ts` (Apple nonce, PKCE callback parsing, cancel/failure/offline); M `supabase-adapter.test.ts` (real supabase-js, chunk store, stub fetch: one refresh for concurrent reads, `scope=local`); `FakeSecureStore` rejects illegal keys and values over 2048 bytes; M `native-bindings.test.ts` | Pass |
| Q6 | W `mobile-parity.test.tsx` and goldens, M `view-models.test.ts`; deliberate differences listed | Pass |
| Q7 | C `mobile-lint.test.mjs` uses `ESLint.lintText` (2 uses) on virtual paths; M `guards.test.ts` failing fixtures; M `allow-list.test.ts` five-member fixture; M `view-models.test.ts` order test and decimal ban | Pass |
| Q8 | Exact-equality identifiers in `guards.test.ts` and the build gate; `aapt2` and `plutil` dumps | Pass: dumps recorded 2026-10-17 (`012-device-verification-record.md`); F3 and F4 open for the Technical Lead |
| Q9 | Pass wording amended in the Gate 3 section of this file; the probe script expects rejection at once (H5, H6a/H9) | Pass (documentation); hosted result Not run |
| Q10 | `bearer-probe.mjs` reviewed against the order, users A to D (plus H for the held token), table list, H12 expected keys, and cleanup (see the hosted package below) | Script review Pass with notes; hosted run Not run |
| Q11 | The disposition table in the design note, applied in this matrix and in the Not run list below | Pass |
| Q12 | No Q12 row exists in section 8.1 (the table jumps from Q11 to Q13). Numbering gap only | Documentation nit (QA-7) |
| Q13, Q14 | M `corrections.test.tsx` AC5/AC6 app messages; `supabase-adapter.test.ts` sentinel email and tokens; secret-scan command exists and is clean; C lint bans (AsyncStorage, colors outside the theme); M `allow-list.test.ts` write labels plus the QA runtime check; M `accessibility.test.tsx`; M `view-models.test.ts` AC15a fixtures. The color pair list is hand-maintained, not enumerated from the rendered tree (QA-5) | Pass with one Low note |

### Not run, with reason (Q11 dispositions stand; none is a Pass)

Real Google and Apple sign-in, the AC4 web-email link case, and H12 on real identities (founder provider setup and Apple enrollment pending). All hosted probes H1 to H13 (needs the Release Manager's service credential). iOS Simulator, Android emulator, native builds, `aapt2`/`plutil` dumps, internal installs, largest-text and dark-appearance runs, airplane-mode and slow-server runs (no runtime or SDK installed). Manual VoiceOver and TalkBack (R8, accepted, never Pass). Device-only unknowns still Unverified: S256 PKCE with the Expo crypto shim (R-012-24), the real focus helper, URL support, Hermes storage behavior, install-time marker, LAN reachability, and the R-012-22 cooldown.

### QA-authored tests (reviewed by a separate session 2026-10-17; see "Review of the QA-authored tests" below; accepted as evidence)

| File | Tests | What they add |
| --- | --- | --- |
| `apps/web/test/qa-bearer-adversarial.test.ts` | 16 (Vitest, PGlite, real tRPC handler) | Duplicate Authorization lines; invalid Bearer with a valid cookie (result check); valid Bearer with another user's cookie; `exp` boundaries and types; batch verifies once and a batch denial; denials set no cookie and echo nothing; `account.bootstrap` household identity; a 3,000-case parser fuzz; verifier throwing or returning junk; vendor unavailable vs rejected caching; timeout through the handler; late rejection with no unhandled rejection; saturation and recovery; odd vendor response shapes; and a dry run of the hosted probe's H3 seeding inputs (every call the script makes, with the non-zero AC15a counts) |
| `apps/mobile/test/qa-adversarial.test.tsx` | 23 (Jest) | Session machine random walks (invariants), stale results by epoch, double taps; chunk store size boundary with the old value kept, structurally invalid meta, purge past a failing delete, and `QA-F1` as `it.failing`; API client races (two separate expired requests, renewed token refused again, non-JSON 401, 500 claiming UNAUTHORIZED, token read failure, error mapping); view models with odd payloads; screens under races (last-issued Refresh wins, failure after data removes rows, session ending and household loss during a Refresh, no previous-user rows after sign-out and sign-in, hung bootstrap) |

Mutation checks QA ran on the code under test (each reverted; `git status` clean afterwards): letting the bearer path fall back to the cookie when the token is invalid fails four web probes; removing the stale-response guard in `use-resource.ts` fails the Refresh race probe; removing the epoch check on `BOOTSTRAP_RESULT` fails the epoch probe. (The first draft of the epoch probe did not catch the last mutation; it was strengthened and re-run.) `it.failing` marks QA-F1: it passes while the defect exists and turns red when fixed, at which point the marker is removed.

### Gate 5 approver sign-off (2026-10-17)

The Portfolio PM recorded: Gate 5 is APPROVED. The approver is the Portfolio PM, who neither implemented Task 012 nor wrote this QA evidence. Basis: the matrix (AC1 to AC30, Q1 to Q14) read against this file, the QA findings log (no Critical, High, or Medium finding), the separate-session review of the QA-authored tests (accepted after the bounded correction R1 to R3), and the green fresh runs on commit `d52e135` (QA branch head `4f4f47e`, CI green). Gate 5 approval is not an approval of Hosted Verification: that needs its own explicit approval after the Release Manager completeness check. Not run items (simulator and emulator, real sign-in, hosted H1 to H13, R8) stay Not run and still block Closure.

### Review of the QA-authored tests (separate session, 2026-10-17)

A fresh session that did not implement Task 012 and did not write this QA evidence reviewed `apps/web/test/qa-bearer-adversarial.test.ts` and `apps/mobile/test/qa-adversarial.test.tsx`, the findings log, and the matrix (read-only; it ran the tests, ran ten mutation experiments on the code under test, and reverted all of them). Verdicts: the web file ACCEPT AS EVIDENCE (16 of 16; three shuffled runs pass; PGlite and run-time fake tokens only, no network, no real token or email; the unhandled-rejection listener is removed in a `finally`); the mobile file ACCEPT WITH CHANGES. Mutations that the QA tests catch: bearer fallback to cookies (4 failures), `exp >=`, caching an unavailable result (2), loosened `parseBearer` (fuzz), freeing the concurrency slot at timeout, removing the stale-response guard, removing the `BOOTSTRAP_RESULT` epoch check, removing the purge on `SESSION_ENDED` (2), mapping any FORBIDDEN to denied; the mutation removing the epoch check on `SIGN_IN_RESULT` is caught only by the existing `session-machine.test.ts` (1 of 201). `it.failing` (QA-F1) was confirmed non-vacuous (as a plain `it` it fails on `Received: null`, the claimed reason) and safe for CI (it goes red when the defect is fixed, which is the signal to remove the marker). The matrix was spot-checked on 20 or more rows including every row citing a QA probe: each cited test exists and asserts what the row says; the Not run items are honestly stated. The reviewer found nothing missed at Medium or higher.

Review findings R1 to R6 and the bounded correction made on this branch:

| ID | Sev | Finding | Disposition |
| --- | --- | --- | --- |
| R1 | Low/Medium | The mobile "older, slower response" race test leaked React act state into later tests in its file: any reorder (`--randomize`) failed 3 to 5 of them (QA-6 had worked around it by running it last) | Fixed: the test moved to its own file `apps/mobile/test/qa-adversarial-refresh.test.tsx` (file isolation), the hung-bootstrap test unmounts; the whole mobile suite now passes under `--randomize` with five seeds (this also exposed and fixed an order dependence in the implementer's `corrections.test.tsx` App-root test: the wiring mock is cleared before each test) |
| R2 | Low | One test title claimed a stale sign-in result was checked; the body checks only a stale bootstrap result | Fixed: renamed; the stale sign-in result is covered by `session-machine.test.ts` "discards a result for an older epoch" |
| R3 | Low | The web saturation test used a fixed 1 ms wait against a 15 ms timeout (flaky on a stalled CI machine) | Fixed: waits for the vendor call to exist instead of a fixed delay |
| R4 | Low | The hung-bootstrap test's label regex is loose | Accepted: corroboration only; the main AC9 evidence is the static allow-list test |
| R5 | Info | `it.failing` would also pass if its setup broke | Accepted; noted |
| R6 | Info | Some matrix citations use truncated test titles | Accepted; every one checked exists |

With R1 to R3 corrected the QA tests are evidence. After the correction, fresh runs: web 304 (21 files) and mobile 201 (17 suites), both green; the mobile suite also green under `--randomize`; `pnpm check` green.

### Findings log

No Critical, High, or Medium finding. Dispositions below are proposals for the approver; none needs a product-code change before Hosted Verification.

| ID | Sev | Finding | Disposition |
| --- | --- | --- | --- |
| QA-1 | Low | Hosted probe: the cleanup query passes the user ids as `any(${ids})` to postgres.js, and this path has never run against a database (only a static test and syntax check exist). By postgres.js 3.4.9 source (parameter types come back from the server and an array serializer is registered), it should work, but QA could not run it (no hosted access, no local Postgres) | Unverified. The Release Manager should do a dry run on a throwaway local Postgres first, or change it to `sql(ids)`; a failure only warns and leaves the run label for manual cleanup, and the H11 count check would catch it. Implementation owns any script edit |
| QA-2 | Low | Hosted probe: stale comment ("equipment-gated recipe seeding is added by the Release Manager") although H3 now seeds it. QA's local dry run proves the exact H3 inputs work and give non-zero `equipmentHiddenCount`, `exclusionCount`, `hiddenCount` | Cosmetic; QA-authored dry run recorded |
| QA-3 | Low | AC21 says "pulls down or chooses the visible Refresh control"; only the Refresh button is tested. The pull handler is one line (`refreshControl onRefresh={onReload}`) | Add a pull-to-refresh test in the next Implementation touch, or cover it in the first simulator run |
| QA-4 | Low (QA-F1) | `secure-chunk-store.ts` `getItem` treats a missing chunk as corruption and wipes the key. A read that overlaps a slot switch by `setItem` (reader on the old slot while the writer deletes it) would delete the freshly written session. The auth library serializes storage access in one process (getSession, refresh, and save all hold its lock), so this is not reachable today; it is defense in depth | Accepted Low by recommendation; the probe is an `it.failing` characterization. A fix would re-read the meta once before purging |
| QA-5 | Low | The contrast test uses a hand-maintained `colorPairs` list; Q14 asked for pairs enumerated from use. QA verified the list against every token the source uses (`primary` text on the background and `border`) and measured the extra pairs: all pass | Accepted; drift risk only |
| QA-6 | Low | The existing mobile suites print "The current testing environment is not configured to support act(...)" and "not wrapped in act" errors; state updates run outside `act`, which can hide ordering problems (the suite relies on `waitFor`). Also, an unresolved render in one test left `screen` empty for the next test in the QA file, so QA ordered its race test last | Accepted Low; consider setting `IS_REACT_ACT_ENVIRONMENT` in the Jest setup in a later cleanup |
| QA-7 | Low | Design note section 8.1 has no Q12 row | Documentation nit; no action |
| QA-8 | Info | Session size: a conservative session JSON (Google plus Apple plus email identities, long avatar URL) is about 4,700 characters against the 6,144 character cap (12 chunks of 512). A larger real session would make `setItem` throw `StorageWriteError`, after which a rotated refresh token could not be saved and the user would be signed out | No action; record the real session size at the first device run or at H12 |
| QA-9 | Info | Offline at launch with a stored session shows only Retry (no Sign out) | By design (Launch row of the spec); noted |
| QA-10 | Info | Server design tradeoffs already accepted and re-observed by QA probes: while 16 vendor calls hang, a good token is answered "expired" (R-012-23); identical in-flight tokens are not coalesced | Accepted by the Technical Lead earlier |

### Hosted verification package (Gate 5 required items; nothing here was run)

Review of `apps/web/scripts/bearer-probe.mjs` as the Release Manager would run it, against plan section 7.2 and Q10. QA ran only offline commands: `node --check` (syntax ok), `--list`, no environment (exits 2 with the missing names), and a fake environment with a non-loopback address (exits 2, "must be a loopback http address", no network call). Nothing was run against any hosted service.

Matches the plan: order H13, H1, H2, H3, H4, H5, H6a, H7, H8, H10, H9, H12, H6b, H11 (H10 before H9 ends A's session; H6b minted before everything else and awaited last, before cleanup); users A, B, C (deleted, never bootstrapped), D (signed in, never bootstrapped), plus H for the held token; before and after counts for auth users, identities, sessions, the household tables, and every table the probes seed, compared at H11 (skipped steps count as a failure); H12 expected key sets equal Q10; token acquisition by admin `generateLink` and `verifyOtp` (the Q-TESTACCT method); loopback-only API address; log lines carry names, status, and counts only; SIGINT and SIGTERM run cleanup.

Release Manager run sheet:

1. Preconditions: Gate 5 approved and the completeness check recorded in `status.md` on this exact commit; the hosted development project; a local server of this commit built with the hosted public values (`NEXT_PUBLIC_*` are inlined at build time) and started with `next start` on loopback; the service credential and `DATABASE_URL` only in the shell's own secret store.
2. Environment: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `DATABASE_URL`, `API_BASE_URL=http://localhost:3000`. Optional `PROBE_SKIP_H6B=1` (a skipped H6b exits non-zero and must still be recorded before Closure).
3. Dry run first: `--list`, then a throwaway local Postgres for the cleanup query (QA-1).
4. Run `node apps/web/scripts/bearer-probe.mjs`; allow about an hour for H6(b); do not interrupt (Ctrl-C does clean up).
5. Expected: all PASS, "N/N passed, 0 skipped", exit 0. H5 and H6a/H9 expect rejection at once (`401 SESSION_EXPIRED`); acceptance of an ended session's or deleted user's token contradicts ADR 0004 and goes to the Technical Lead and Portfolio PM, it is not a pass.
6. Record: timestamped step log, the H6 token lifetime line, and the H12 key lists (names only).
7. After the first real sign-ins, run H12 alone: `PROBE_H12_USER_ID`, `PROBE_H12_PROVIDER=google|apple` (prints key names; any key beyond the expected set goes to the founder).
8. Optional additions QA suggests (not blocking): a hosted by-id probe (A's bearer reading a recipe id from B) as in Q1, which the local QA test covers through the real handler.

Signed-in browser script (web regression only; `quality-strategy.md`; the mobile sign-in is not exercised here). Release Manager, Chrome, hosted development, an ephemeral test identity (admin-created, one-time session, no bypass), run label `qa-012-<date>-<random>`:

1. Sign in through the normal flow with the test identity; land on the app; record console errors (expect none).
2. Pantry: add one labelled item; it appears with its amount text; edit nothing else.
3. Suggestions: list renders, exclusion and equipment notes behave as on the previous task; Shopping list: add a manual item, check it off, uncheck it.
4. Reload: still signed in (cookie path unchanged); the same data appears.
5. Sign out: returns to sign-in; a protected page redirects with "Sign in to continue"; a stale cookie shows the expired-session message.
6. Force states: empty (fresh identity), offline (network off, expect the web's existing error handling), signed-out and expired as in step 5.
7. Record step log with timestamps and results; no tokens, links, or emails in artifacts; screenshots without personal data.

Cleanup plan (documented, not executed): the run label marks every created name; the probe deletes its households first (`households.created_by` has no cascade) and then its auth users, and H11 compares the 16 counted tables with the H1 record. After the browser run: delete that identity's rows the same way and record exact before and after counts for the same tables. Real sign-in identities and their households get their own record and are deleted only with the identity owner's agreement, otherwise listed as retained. If any step leaves a difference, list the run label and delete by label, then re-count; do not leave an unexplained delta.

### Deliberate mobile versus web differences (AC24), QA re-check

QA compared the list in "Implementation record" against the view-model code and the goldens: the differences are the empty-state wording, the empty-pantry banner without a link, the exclusion note's added "Change your exclusions on the web", hidden recipes never listed or revealed, the equipment-hidden count shown without a list, the Checked / Not checked text line, no per-recipe link, filter, or servings control, the D6 sign-in wording, and the Account sheet's separate-account note. No other difference was found in the parity tests.

### Next action

*Superseded (historic Gate 5 text): the approver sign-off, the completeness check, Hosted Verification and the device continuation are all done; see "Next steps" items 7 to 12 and "Closure completeness audit".* The QA-authored test review is done (2026-10-17). Still to come: the Gate 5 approver, a session that neither implemented nor authored this evidence, signs off on the matrix, the findings, and the commit under test; then the Release Manager runs the completeness check (matrix covers every criterion, findings have dispositions, approver and commit SHA recorded, QA tests reviewed, scripts and cleanup plan exist) and records it in `status.md`, before Hosted Verification. Findings QA-1 to QA-3 and QA-6 are optional Implementation touches and do not block that path.

## Release Manager completeness check (2026-10-17)

Role: Release Manager, a fresh session that did not implement Task 012, write the QA evidence, review the QA tests, or approve Gate 5. Scope: only the completeness check defined in `phase-gates.md` Gate 5 ("Completeness check"). Checked out `task-012-qa` at head `56163a8` (PR #24, base `task-012-implementation` `d52e135`, delivery PR #23). Evidence was taken from the repository, not from summaries. No hosted call, credential, account, term, or enrollment was used; no product code or existing test was edited; nothing was merged.

### Verdict: COMPLETE

The QA package is complete. Nothing returns to Independent QA. The gaps below are advisory or are Hosted Verification prerequisites (the Release Manager's own run sheet), not defects in the package. This is not an approval of Hosted Verification, which is not started and needs its own explicit approval.

| # | Item | Result | Evidence |
| --- | --- | --- | --- |
| 1 | Matrix covers AC1 to AC30 and Q1 to Q14 | Pass | "Final traceability matrix, AC1 to AC30" has 29 rows (AC13 to AC17 share rows with AC15a; every AC1 to AC30 is named); the Q table has Q1 to Q14 with a stated numbering gap at Q12 (no such row exists in design note 8.1; QA-7). Every Not run item is honestly marked (AC28 "Not run, risk accepted", never Pass; AC30 config Pass, installs Not run). 31 cited tests were grepped by exact title and all exist (`screens.test.tsx` 9, `bearer-handler.test.ts` 6, `corrections.test.tsx` 3, `supabase-adapter.test.ts` 3, `guards.test.ts` 2, `providers.test.ts` 2, `view-models.test.ts` 3, `session-machine.test.ts` 2, the e2e route probe 1); the cited files `accessibility`, `account-theme`, `allow-list`, `chunk-store`, `native-bindings`, `mobile-parity`, `bearer`, `bearer-verifier`, `mobile-lint` exist. Every row citing a QA probe is backed by the QA files: 16 tests in `qa-bearer-adversarial.test.ts`, 22 in `qa-adversarial.test.tsx` (one `it.failing`, QA-F1), 1 in `qa-adversarial-refresh.test.tsx` (22 + 1 = the 23 recorded) |
| 2 | Findings have dispositions | Pass | Implementation record: TL-1 to TL-14 and QA-1 to QA-15 (TL-10/QA-7, TL-13/QA-13 merged rows; QA-15 Info accepted) each have a disposition; QA record: QA-1 to QA-10 and R1 to R6 each have one. No Critical or High is open (TL-1, TL-2, QA-1 High all Fixed with tests). The one open Medium, TL-6 / R-012-22, carries the accepted-by note ("Accepted as open Medium by the independent Technical Lead re-check (a29ac3a)", with the N1 change made at `10fe86f`). R-012-24 (Medium, PKCE S256 shim unverified on a device) is open by design and closes at the first device run |
| 3 | Approver and SHAs recorded | Pass | Task file "Gate 5 approver sign-off (2026-10-17)", `status.md` gate-log row dated 2026-10-17, and `PROJECT_PM.md` (item 7, 2026-10-17) all record that the Portfolio PM approved Gate 5. The approver neither implemented nor wrote the QA evidence. Commit under test `d52e135`; QA head `4f4f47e` named at approval; the history is consistent (`d52e135` → `8f52783` QA record → `3a1946d` review → `4f4f47e` CI record → `56163a8` approval). `git diff d52e135..56163a8` touches only docs and test files (plus one line in `apps/mobile/test/corrections.test.tsx`); no product code |
| 4 | QA tests reviewed by a separate session; fresh runs | Pass | Review recorded ("Review of the QA-authored tests", R1 to R6; web file ACCEPT AS EVIDENCE, mobile file ACCEPT WITH CHANGES, corrected by R1 to R3, which moved the race test to `qa-adversarial-refresh.test.tsx`). Fresh runs at `56163a8` on this machine: `pnpm install --frozen-lockfile` (lockfile up to date); `pnpm check` 5 of 5, run with the cache bypassed (`TURBO_FORCE=true`, 0 cached); `pnpm test` 6 of 6, cache bypassed: domain 427, database 159, API 508 (1 skipped file), web 304 (21 files), mobile 201 (17 suites), config 7; `pnpm build` 2 of 2, 0 cached, "mobile build gate passed: 2 source maps, no server-only modules, native config within allow-list"; `pnpm --filter @smartpantry/web e2e` 23 of 23; `node apps/mobile/scripts/secret-scan.mjs` clean, 104 files. Mobile Jest with `--randomize` seeds 11, 222, 3333: 17 suites, 201 of 201 each time. The mobile run still prints the known React `act(...)` warnings (QA-6, accepted Low) |
| 5 | Scripts and cleanup plan exist | Pass | `apps/web/scripts/bearer-probe.mjs` (441 lines) read in full. `node --check` ok; `--list` prints the order H13 H1 H2 H3 H4 H5 H6a H7 H8 H10 H9 H12 H6b H11; no environment: exit 2 naming the five missing variables; fake environment with `API_BASE_URL=http://192.168.1.5:3000`: exit 2, "must be a loopback http address", before any client or database connection. The hosted run sheet, the signed-in browser script (7 steps), and the cleanup plan (households first, then auth users, H11 count check, delete by run label) are in "Hosted verification package". Gaps are listed below |
| 6 | Boundary | Pass | PR #20, #22, #23, #24 all OPEN and draft (`gh pr list`); PR #17, #18, #19, #21 merged earlier. No migration (highest is `0010_catalog.sql`; `git diff --name-only e702929..HEAD` has no migration file). `git diff --stat main...HEAD` is empty for `packages/api`, `packages/domain`, `packages/database`. Locks: migration 0011 unreserved, API contract owner none. No credential, account, term, enrollment, or hosted call occurred in this check. `git status` clean before this record |
| 7 | Hosted Verification readiness | Pass (see below) | Items the approval must cover and what the founder or PM must supply are listed below |

### Gaps a Release Manager would hit before or during the hosted run

Blocking means Hosted Verification cannot start or cannot be called passed until it is settled. Advisory means it can be handled during the run or at a later touch.

| ID | Gap | Class | Handling |
| --- | --- | --- | --- |
| G-1 | Explicit Hosted Verification approval does not exist (Gate 5 approval is not that approval) | Blocking | PM and founder give it in chat, covering the items in the next list |
| G-2 | Hosted development project access and the service credential (`SUPABASE_SECRET_KEY`), plus a `DATABASE_URL` for before/after counts and cleanup deletes, exist only in the founder's or PM's secret store; none is held by any session | Blocking | Founder supplies them into the Release Manager's shell secret store only, never chat, source, logs, or this record; `DATABASE_URL` must be a direct or Session-pooler connection (the probe sets `prepare: false`; transaction-mode pooling is the untested R7) |
| G-3 | Loopback server: a local `apps/web` build of this exact commit with the hosted `NEXT_PUBLIC_*` values inlined at build time, started with `next start` on loopback (`API_BASE_URL=http://localhost:3000`) | Blocking, but routine | Release Manager does it after G-1 and G-2; the hosted values are public configuration, not secrets |
| G-4 | The hosted project must have anonymous sign-ins disabled (H13), or the run fails at its first step (the probe deletes the user it created) | Blocking if enabled | Check at the start of the run; changing a hosted auth setting is a hosted change the approval would have to name, otherwise stop and report |
| G-5 | QA-1: the cleanup query `auth_user_id = any(${ids})` has never executed against a database (static test and syntax check only) | Advisory; do first | Dry run on a throwaway local Postgres, or have Implementation change it to `sql(ids)` (a script edit, not mine to make). A failure only warns and leaves the run label for manual cleanup, and H11 would catch the leftover, so it cannot silently leak, but it would leave test rows in the hosted project |
| G-6 | H6(b) waits about one hour for natural token expiry; a skipped H6(b) exits non-zero and must still be recorded before Closure | Advisory | Founder or PM chooses run or skip (recommendation: run it once; it proves the local pre-check on a naturally expired token) |
| G-7 | The probe deletes rows (households, then auth users) and creates auth users through the admin API; the plan's wording "read-only database access is sufficient" does not hold for the cleanup | Blocking for the approval wording | The approval must name hosted writes limited to the run label's own rows, and the role behind `DATABASE_URL` must be allowed to delete them |
| G-8 | Q-TESTACCT method: ephemeral identities by admin `generateLink` plus `verifyOtp` (no email sent, no bypass in the app); the signed-in browser run also needs one admin-created ephemeral identity and a Chrome session | Advisory | Follow the run sheet; record before and after counts for the 16 counted tables |
| G-9 | Real Apple and Google sign-in, H12 on real identities, and the AC4 web-email link case need provider consoles, an Apple enrollment, and a person to complete the sheets | Blocks Closure, not Hosted Verification | Founder-only acts; H12 can run alone later (`PROBE_H12_USER_ID`, `PROBE_H12_PROVIDER`) |
| G-10 | Stale text: the task file Status line, "Delivery record" Gate and Independent QA lines, "Next action" and "Next steps" (item 7), the QA matrix legend ("awaiting review"), and `status.md` Dashboard rows (Last updated, Gate, Next task, Work in progress, task board) still describe the pre-QA state | Advisory | Corrected afterwards in a bounded docs-only pass on the same branch (2026-10-17, by the implementing session acting as Delivery Lead): Status line, Delivery record, QA matrix legend, Next steps, and the `status.md` Dashboard rows now state the Gate 5 approved / completeness COMPLETE / Hosted Verification not approved state |
| G-11 | QA-2 (stale script comment), QA-3 (no pull-to-refresh test), QA-4 (chunk-store defense in depth), QA-5, QA-6, QA-8, QA-9 | Advisory | Optional Implementation touches or the first device run, as already recorded |

### Not run, and still blocking Closure

Hosted probes H1 to H13 and the signed-in browser run with its cleanup record; real Google and Apple sign-in, the AC4 web-email link case, and H12 on real identities; iOS Simulator, Android emulator, native builds, `aapt2` and `plutil` dumps and internal installs (AC23 built artifacts, AC30); largest-text-size, dark-appearance, airplane-mode, and slow-server runs (AC18 to AC21, AC26, AC27 device evidence); the device-only unknowns (R-012-24 PKCE S256 with the crypto shim, R-012-22 refresh cooldown, the real focus helper, URL support, Hermes storage behavior, install marker, LAN reachability, real session size). AC28 (VoiceOver and TalkBack) stays "Not run, risk accepted" (R8) and is never a pass; Closure must carry R8 forward rather than treat it as evidence.

### What the explicit Hosted Verification approval must cover

1. Which commit: `d52e135` of the product (the PR #24 head `56163a8` adds only docs and tests), built locally as a loopback server with the hosted public values.
2. Which project: the hosted development project only, never production, named by the approver.
3. Hosted effects: creation of ephemeral auth users and households labelled `qa-012-<date>-<random>` through the admin API and the app, a one-time anonymous-sign-in probe (H13) that creates and immediately deletes one user, and deletion of exactly those rows afterwards; no migration, no schema change, no setting change.
4. Credentials: the service credential and `DATABASE_URL` supplied by the founder into the shell's own secret store, used only by the probe, never printed, stored, or pasted; revoke or rotate afterwards at the founder's discretion.
5. H6(b): run (about one hour) or skip, stated explicitly; a skip is recorded and still blocks Closure.
6. QA-1: dry run on a throwaway local Postgres first, or authorize Implementation to switch to `sql(ids)`.
7. The signed-in web browser run with one ephemeral test identity, then cleanup with exact before and after counts, and what to do with any unexplained delta (stop, list the run label, delete by label, re-count).
8. Stop conditions: any probe accepting an ended session's or a deleted user's token, any key beyond the H12 expected set, any cleanup delta, any request to touch a provider console or a term goes to the Technical Lead, Portfolio PM, or founder; no retry or repair on hosted.

Founder-only, not delegable: handing over the service credential and database connection, any provider console, Apple enrollment and terms, creating provider accounts, real Apple and Google sign-in, accepting residual risks, and rotating the data.gov key (still optional and unrelated).

## Hosted Verification (Gate 6, 2026-10-17)

Release Manager, with the founder's explicit approval (all recommended options), product commit `d52e135`, hosted development project only. Full record: `012-hosted-verification-record.md`. Summary: QA-1 dry run passed on a throwaway Postgres (no script change); baseline counts taken; bearer probe 16/16 passed, 0 skipped, exit 0, including H5 and H6(a)/H9 rejection at once (401 `SESSION_EXPIRED`) and the full one-hour H6(b) natural expiry (token lifetime 3600 s); H12 keys for the email test identity were the email-provider keys only (observational; no Google or Apple expected-set comparison was possible); H13 anonymous sign-ins disabled; signed-in web browser run steps 1 to 7 passed (offline simulated at page level); both runs' cleanup left counts identical to the baseline.

| Criterion | Hosted evidence now recorded |
| --- | --- |
| AC3 | Bootstrap through the bearer path, idempotent (H2); the same provisioning in the browser run |
| AC5 | Missing, malformed, deleted-user, ended-session and naturally expired tokens all rejected (H5, H6a, H6b, H9, H10), nothing created |
| AC6 (server half) | Refresh token of an ended session refused (H9); the client refresh cooldown (R-012-22) is NOT evidenced |
| AC7 | Each user reads only own rows; no cross-household data (H4, H7) |
| AC8 | Unprovisioned user gets 403 `NO_HOUSEHOLD` with no data (H8) |
| AC11 (server half) | Ended session token refused at once (H6a/H9); device purge not run |
| AC15a | Non-zero `equipmentHiddenCount`, `exclusionCount`, `hiddenCount` on hosted (H3) |
| AC25 | Cookie path unchanged: signed-in browser run steps 1 to 7 and H10 |
| Q9, Q10 | H5/H6 expectations and the probe script confirmed on hosted; QA-1 closed |

Not run (unchanged blockers for Closure): real Google and Apple sign-in, AC4 web-email link case, H12 on real identities (providers not enabled); iOS Simulator, Android emulator, native builds, AC18 to AC21, AC23 built artifacts, AC26, AC27, AC30 installs, R-012-22 and R-012-24 device checks (no runtime or SDK installed; download not authorized); AC28 stays "Not run, risk accepted" (R8, never a pass). R-012-22 (Medium, open), R-012-24 (Medium, open) and R8 (accepted) are unchanged.

## Device verification (Gate 6 continuation, 2026-10-17)

Release Manager / Client Engineer, under the founder's recorded authority (see "Next steps" item 8). Full record: `012-device-verification-record.md`. Summary: the official no-cost iOS 27.0 Simulator runtime and Android SDK/emulator were installed (names and sizes in the record; standard Android SDK licenses only); both platforms were built from `d52e135` as Release builds and run. The signed-out half ran on both platforms: sign-in screen, privacy wording, Apple button only on iOS, transport block banner (iOS), provider sheet launch and cancel with no error (AC10), largest text and dark appearance, built-artifact identifiers and permissions (AC23, AC30). R-012-24: `code_challenge_method=s256` observed on iOS (local, uncommitted log) and implied on Android by the shipping S256 guard plus the browser launch. One in-scope defect (F1: every screen drew under the status bar and notch) was fixed in one bounded pass, commit `aacdda7` on `task-012-implementation` (PR #23; `pnpm check`, `pnpm test` (mobile 181), `pnpm build`, e2e 23 all green); the commit under test for device evidence is now `aacdda7`, and the Gate 5 verdict on `d52e135` needs a Technical Lead delta review of that commit. New open items for the Technical Lead: F2 (native builds need pnpm's `NODE_PATH`), F3 (extra Android library permissions invisible to the gate), F4 (extra Expo URL schemes). Not run, unchanged blockers: real Google and Apple sign-in, everything behind a session (AC13 to AC21 on a device, tabs, Account, R-012-22 reproduction), physical-device installs, AC28 (R8, never a pass).

## Technical Lead delta review (2026-10-17)

Independent Technical Lead (a fresh session: did not implement, QA, run hosted or device verification for, or approve any part of Task 012). Scope: product commit `aacdda7` (delta against `d52e135`) and device-record findings F2, F3, F4 and risk R-012-24. Read-only on product code; builds and tests ran in scratch worktrees outside the repository (removed afterwards); the emulator `sp-pixel` was started once and shut down; no credential, account, hosted call, payment or provider setup. Exact patches: `012-tl-delta-patches.md` (not applied to `task-012-implementation`).

### Verdicts

| # | Item | Verdict |
| --- | --- | --- |
| 1 | Safe-area fix `aacdda7` | ACCEPT |
| 2 | R-012-24 (PKCE S256 with the expo-crypto shim) | Evidence sufficient: downgrade to Low, physical-device-and-real-exchange residual |
| 3 | F2 (`babel-preset-expo` unresolved in native builds) | Fix specified and verified: declare it in `apps/mobile` devDependencies |
| 4 | F3 (library-added Android permissions) | Block all four plus `VIBRATE`; gate extended; verified on a real build and the emulator |
| 5 | F4 (extra URL schemes) | Remove the iOS bundle-identifier alias; keep `exp+pantry-internal` as an enumerated, inert exception; AC30 wording corrected |
| 6 | Other findings | One Medium (the gate's Android permission check was dead), three Low; none High |

### 1. Safe-area fix (`aacdda7`): ACCEPT

- Logic: `useScreenPadding(includeBottom)` adds `useSafeAreaInsets()` top, left, right and (stack screens only) bottom to a 16 point base. Stack screens (`Screen`: sign-in, offline launch, set-up, needs-set-up, launch, Account) pad all four sides; the three tab screens (`ResourceView`) leave the bottom to the tab bar, which already covers the home indicator, so there is no double padding. Padding is independent of font size, so the largest text size cannot break it: confirmed on the emulator at `font_scale 2.0` (heading below the status bar, text wraps, nothing clipped). The portrait lock makes left and right insets zero in practice; they are still applied, which is correct for a notch or cutout.
- Tests, mutation check (scratch copy, each mutation reverted): dropping the top inset fails 2 of 3 tests; dropping the bottom inset fails 1; applying the bottom inset on tabs fails 1 (the tab test); reverting `ResourceView` fails 1; reverting `Screen` fails 2. The 3 tests therefore fail without the change and each protects a distinct behaviour. Not asserted: left and right insets and the Account modal (same `Screen`, so covered by construction). Low, no change required.
- Gate 5 evidence: the diff touches only `theme.ts`, `screens.tsx`, `ResourceView.tsx`, `safe-area.test.tsx`, `harness.tsx` (layout only; the harness change is an optional `insets` default of zero, so the other 178 tests render as before). The only prior evidence affected is layout (AC26, AC27). No hard-coded colour (the file's lint guard is untouched; `pnpm check` passes), no new dependency (`react-native-safe-area-context` was already a dependency and the provider already existed), no scope, privacy or permission change.
- Observation (Low, L1): Account is presented with `presentation: "modal"`. The provider is at the app root, so inside an iOS sheet the top inset may add spare space; nothing can clip. Unverified (Account needs a session). No change.

### 2. R-012-24: downgrade to Low

Evidence now direct on both platforms, no credentials entered. iOS (device record C15): `error=null hasUrl=true s256=true hasChallenge=true redirect ok`. Android (this review, local uncommitted log line in a scratch build, flags only, never committed, reverted): on a Release build of the patched tree the Google button produced `error=null hasUrl=true s256=true challengeLen=43 base64url=true digestKnownVectorOk=true redirectOk=true`. `challengeLen=43` is the length of a base64url-encoded SHA-256 (a `plain` challenge would be the verifier itself, longer); `digestKnownVectorOk` compares `crypto.subtle.digest("SHA-256", "abc")` through the installed shim with the published vector prefix `ba7816bf8f01cfea`. The system log also showed the VIEW intent to Chrome for the hosted auth host, and no secure-store write error appeared (the PKCE verifier write ran). The shipping guard in `providers.ts` fails closed (refuses to open the browser unless `code_challenge_method=s256`).

New status wording: **R-012-24 (Low, residual, open until Closure): PKCE S256 with the expo-crypto shim is verified on the iOS 27 simulator and the Android 16 emulator Release builds (S256 flag, 43-character base64url challenge, SHA-256 known-vector digest). Not exercised on a physical device or through a real provider code exchange (deferred with provider setup and accepted as explicit residual risk at Closure, never a pass). Sign-in fails closed if the challenge is not S256.**

### 3. F2: declare `babel-preset-expo`

Cause: `babel.config.js` lists `babel-preset-expo`, which pnpm does not link into `apps/mobile/node_modules`; `pnpm exec` hides it through `NODE_PATH`, Xcode and Gradle do not. Fix (patch F2): `"babel-preset-expo": "~58.0.16"` in `apps/mobile` devDependencies, the same range `expo@58.0.12` already depends on, so the lockfile change is three lines (one importer entry resolving to the already-installed `58.0.16`), no new package. Verified from a clean scratch worktree with `NODE_PATH` unset: `expo export:embed` fails without the patch and succeeds with it; the Android Gradle release build (`assembleRelease`, Metro bundling inside Gradle) succeeds; `pnpm install --frozen-lockfile` remains valid.

### 4. F3: Android permissions

Sources (manifest merger report): `USE_BIOMETRIC` and `USE_FINGERPRINT` from `androidx.biometric:1.1.0` (`expo-secure-store`), the Play install-referrer permission from `installreferrer:2.2` (`expo-application`), `VIBRATE` from the Expo template, `DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` from `androidx.core:1.17.0`. The app uses secure storage without biometric authentication and `getInstallationTimeAsync`, so the first three libraries' permissions are unnecessary; `VIBRATE` is unused. Ruling: block `USE_BIOMETRIC`, `USE_FINGERPRINT`, the install-referrer permission and `VIBRATE` in `android.blockedPermissions`; keep the own-package signature-level `DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` (required by `androidx.core` below API 33, grants nothing outside the app) as an enumerated exception.

Verification (scratch worktree, real Android prebuild and Release build, no `NODE_PATH`): `aapt2 dump permissions` of the baseline `aacdda7` lists the six permissions recorded in the device record; after the patch it lists only `INTERNET` and the own receiver permission. The app installed and launched on `sp-pixel`, showed the sign-in screen, and the Google button reached Chrome and the secure-store write ran without error (so the blocked biometric permissions are not needed by the shipped path).

Gate: the existing check read `config.android.permissions`, a field Expo's introspection never produces, so it was dead for Android; that is why `VIBRATE` and the library permissions passed unseen (finding L2, Medium, process). The patch (a) requires all seven enumerated permissions in `blockedPermissions`, (b) checks the generated app manifest in the introspection for any non-removed `uses-permission` outside the allow-list and for any Android activity scheme outside the two allowed, (c) adds `check-merged-manifest.mjs`, a documented release step on a BUILT APK, which sees library manifests, with `checkMergedPermissions`. Run against the unpatched `aacdda7` introspection, the new gate reports the alias scheme, the four unblocked permissions and `VIBRATE`. Twelve new tests prove failure when each permission is present or unblocked (mobile suite 181 to 193).

### 5. F4: URL schemes

`io.github.stsaturn.pantry.internal` is added unconditionally by Expo core on iOS and is unused (no native Google sign-in). The patch removes it with a config mod and the iOS Info.plist then holds only `pantryinternal` and `exp+pantry-internal` (verified at prebuild; the iOS Release rebuild is part of the correction pass). `exp+pantry-internal` comes from `expo-dev-client`; one `app.config.ts` cannot drop it for Release only without a separate dev variant (a workflow change, not the smallest correct fix). It adds no capability in a shipped build: the iOS launcher pod is `debugOnly`, the Android Release dex contains no `DevLauncher` class, and the app registers no JavaScript URL handler other than the approved auth callback. Corrected AC30 wording (an acceptance-wording correction with an enumerated exception list, adding no capability): "The build uses exactly the identifier, display name, and URL scheme approved in T012-D4 and registers no other URL scheme, except the development-client scheme `exp+pantry-internal` (enumerated in the native-configuration gate), whose launcher code is not present in Release builds." The gate allow-list is consistent: iOS and Android both allow exactly `pantryinternal` and `exp+pantry-internal`, and the dev-tooling exception list names both platforms.

### 6. Other findings

| ID | Severity | Finding | Disposition |
| --- | --- | --- | --- |
| L1 | Low | Account modal may carry spare top padding on iOS (root-level insets inside a sheet); unverified, cannot clip | Note only; look at it on first signed-in run (deferred) |
| L2 | Medium (process; the exposure itself is Low) | The native-configuration gate's Android permission check was dead, so library permissions could not be caught; the device record's "does not include library manifests" understates it (the app manifest was also unchecked: `VIBRATE`) | Fixed by the F3 patch and the release step |
| L3 | Low | Android backup exclusion content (`secure_store_backup_rules`, `secure_store_data_extraction_rules`) was referenced but not inspected in the device record; not inspected here either | Inspect in the correction pass (`aapt2`/prebuilt `res/xml`), one line in the record |
| L4 | Low | Safe-area tests do not assert left/right insets | Accept |

Checked and clean: ADR 0004 compliance (no change to the token path, sign-out scope, storage), the cookie path (untouched: `apps/web` is not in either delta), cleartext rule (https variant built has `usesCleartextTraffic=false`; the http variant is still gated), bundle separation (mobile build gate: no server-only module), privacy and tracking (no analytics or permission added; the delta only removes requested permissions and one URL scheme), scope (no new feature). No High finding.

### Required correction list for the single consolidated bounded correction pass (exact)

1. Apply the F2 patch (`apps/mobile/package.json`, `pnpm-lock.yaml`).
2. Apply the F3 and F4 patch (`app.config.ts`, `native-config-check.cjs`, `check-merged-manifest.mjs`, `gates.d.ts`, `guards.test.ts`, `README.md`).
3. Correct AC30 to the wording in ruling 5; set R-012-24 to the wording in ruling 2; record F2 to F4 as resolved with the rebuilt values.
4. Rebuild both platforms from the corrected commit with `NODE_PATH` unset (iOS Release simulator build with ad-hoc signing, Android `assembleRelease`); rerun `node apps/mobile/scripts/check-merged-manifest.mjs <apk>`; re-dump the iOS Info.plist URL schemes; relaunch both and repeat C1, C5 and C14; re-measure and inspect the backup rules (L3).
5. Rerun `pnpm check`, `pnpm test`, `pnpm build` (both mobile gates), Playwright; green CI on PR #23 and #24.
6. Fresh QA delta review, then the Closure package and the PM and Release Manager audit.

### Residual risk statuses after this review

R-012-22 unchanged: Medium, open, deferred (reproduction needs a real session). R-012-24: Low, residual (wording in ruling 2). R8 unchanged: accepted, never a pass. Not closed; nothing merged.

## Correction pass (2026-10-17, one consolidated bounded pass)

Commit `cbf5aee` on `task-012-implementation` (PR #23) applies the Technical Lead delta-review patches verbatim (`012-tl-delta-patches.md`): F2 (`babel-preset-expo ~58.0.16` declared in `apps/mobile` devDependencies; three-line lockfile change), F3 (`android.blockedPermissions` gains `VIBRATE`, `USE_BIOMETRIC`, `USE_FINGERPRINT` and the Play install-referrer permission; the gate now requires all seven enumerated permissions blocked, checks the generated manifest, and `scripts/check-merged-manifest.mjs` checks a BUILT APK), F4 (the iOS bundle-identifier URL scheme alias is removed; AC30 wording corrected above). Mobile tests 193 (was 181). The product commit under test for device evidence is now `cbf5aee` (delta over `aacdda7`: build and gate configuration plus tests; no application source change).

Local gates at `cbf5aee`: `pnpm install --frozen-lockfile` valid; `pnpm check` green; `pnpm test` green (domain 427, database 159, API 508 plus 1 skipped file, web 304 on this branch lineage 288, mobile 193, config 7); `pnpm build` green with both mobile gates (https and http variants); Playwright 23 of 23; secret scan clean.

Rebuilt from a clean scratch worktree of `cbf5aee` with `NODE_PATH` unset (this proves F2):

| Check | Result |
| --- | --- |
| Android `expo prebuild` + `./gradlew :app:assembleRelease` | BUILD SUCCESSFUL; APK 25.96 MB for the single-ABI build (`-PreactNativeArchitectures=arm64-v8a`); the default four-ABI build is about 77.8 MB (QA delta review) |
| `aapt2 dump permissions` | only `android.permission.INTERNET` and the app's own `...DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` (was six permissions) |
| `node apps/mobile/scripts/check-merged-manifest.mjs <apk>` | "merged manifest permissions within the allow-list" |
| Android URL schemes | `pantryinternal` and `exp+pantry-internal` only (the `https` in the manifest is a package-visibility `<queries>` entry, not an activity URL scheme) |
| Android backup rules (finding L3) | `fullBackupContent` and `dataExtractionRules` reference expo-secure-store's rules: `sharedpref` `SecureStore` is excluded from cloud backup and device transfer (read from `expo-secure-store/android/src/main/res/xml`) |
| Emulator `sp-pixel` | installed, launched: heading below the status bar, no Apple button, privacy wording, no error; Google button opened Chrome (first-run page, terms NOT accepted) and Back returned to sign-in with no error; largest text (`font_scale 2.0`) and dark appearance (`cmd uimode night yes`) on the sign-in screen: wraps, nothing clipped |
| iOS `pod install` + `xcodebuild` Release simulator (ad-hoc signing) | BUILD SUCCEEDED (CocoaPods needed `LANG=en_US.UTF-8`) |
| iOS Info.plist (`plutil -p`) | URL schemes `pantryinternal` and `exp+pantry-internal` only (bundle-identifier alias gone); display name and bundle id exact; no usage descriptions; `NSAllowsLocalNetworking` only (the loopback build) |
| iOS simulator `sp-iphone` | installed, launched; largest text (`xcrun simctl ui ... content_size accessibility-extra-extra-extra-large`) and dark appearance: heading clear of the status bar, text wraps |

F2, F3 and F4 are RESOLVED. Simulators and the emulator were shut down; scratch worktree and logs removed. R-012-24 is set to Low per the delta review (below). R-012-22 and R8 unchanged.

## QA delta review of `cbf5aee` (fresh independent session, 2026-10-17)

Verdict: **PASS WITH CHANGES**, no Critical, High or Medium finding, no product-code change required. A fresh QA reviewer that did not implement, author the QA tests, verify hosted or on devices, or review as Technical Lead reviewed the delta `d52e135..cbf5aee` (13 files, +324/-20: safe-area layout plus the F2 to F4 correction; nothing under `packages/*`, `apps/web`, or migrations; the blocked permissions are used by no shipped feature: zero hits for `requireAuthentication`, `getInstallReferrerAsync`, `Vibration`, biometric APIs in `apps/mobile/src`). Fresh runs in a scratch worktree of `cbf5aee` with the cache bypassed: `pnpm check` clean; `pnpm test` domain 427, database 159, API 508 (1 skipped file), web 288, mobile 193 (16 suites), config 7; `pnpm build` both mobile gates; Playwright 23 of 23; secret scan clean (257 files). The QA-authored tests (web 16, mobile 23 including the `it.failing` QA-F1 marker) pass against `cbf5aee`, mobile also under `--randomize`. Mutation probes (all reverted): removing each of the seven entries from `blockedPermissions`, adding a CAMERA permission or an unknown scheme, re-adding the iOS bundle-identifier scheme, removing the plugin wrap, reverting the safe-area padding (3 of 3 tests fail), feeding the merged-manifest check each library permission, another package's receiver permission, a spoofed prefix and an empty dump: all caught. The manifest introspection field the new gate reads exists in real output (https and http), and the gate run on `aacdda7` reports exactly the F3 and F4 items, so it is not vacuous. The reviewer also built Android itself (`NODE_PATH` unset, `assembleRelease` successful): permissions are only `INTERNET` and the app's own receiver permission, schemes `pantryinternal` and `exp+pantry-internal`, `usesCleartextTraffic=false`. Not rebuilt by this reviewer: iOS, emulator and simulator runs, the backup-rule contents (relied on the Client Engineer and Technical Lead records); `PROJECT_PM.md` lives outside the repository and was not compared.

| ID | Sev | Finding | Disposition |
| --- | --- | --- | --- |
| F-A | Low | `corrections.test.tsx` on `task-012-implementation` fails 1 of 193 under `--randomize` (the fix is the one-line change already on `task-012-qa`, finding R1) | Recorded: not in CI (CI does not randomize). Closure package notes the two PRs merge together, or the one-line fix is cherry-picked into PR #23 first (Closure decision) |
| F-B | Low | "Android Release dex contains no `DevLauncher` class" is literally false: the dex holds the `disableInRelease` no-op package stubs (`DevLauncherPackage`, `DevMenuPackage`); no launcher activity is in the manifest | Fixed: wording changed to "the launcher is compiled out; only inert no-op package stubs remain" (AC30 text and records). The substance (inert scheme) holds. The earlier statement in the TL review section 5 is superseded by this wording |
| F-C | Low | The `https` in the Android manifest is a package-visibility `<queries>` entry, not an activity scheme | Fixed in the correction-pass table |
| F-D | Low | The recorded APK size 25.96 MB is for the single-ABI build; the default four-ABI build is about 77.8 MB | Fixed: flags stated |
| F-E | Low | QA matrix rows AC23 and AC30 still read as open | Fixed: "RESOLVED at `cbf5aee`" appended |
| F-F | Low | `status.md` dashboard and the Delivery record still named `aacdda7` / the delta review as next | Fixed in this pass |
| F-G | Low | Two "Next steps" items numbered 9 | Fixed (renumbered 9a) |
| F-H | Low (hardening) | `native-config-check.cjs` silently skips the manifest check if Expo's introspection stops exposing `_internal.modResults` (the `blockedPermissions` check still catches the permission set); the merged-dump parser ignores `optional-permission` and `uses-implied-permission` lines | Accepted Low, optional follow-up (not a Task 012 blocker) |

R-012-24 Low, R-012-22 Medium open/deferred, R8 accepted: unchanged by this review. Every Not run item stays Not run or deferred, none as a pass.

## Closure completeness audit (2026-10-17)

Fresh Release Manager session acting for the Portfolio PM audit; it did not implement, QA, review as Technical Lead, hosted-verify, device-verify, approve Gate 5 or write the Closure package. Evidence read from the repository and `gh`/`git`, not from summaries. No merge, release, hosted call, payment, account, credential, provider setting or product-code change; no existing test edited. Nothing was pushed except this docs commit.

**Verdict: INCOMPLETE.** One blocking gap (G-1, a recorded gate-evidence omission that costs one docs-only review to cure); every other gap is advisory. Nothing in the product, the tests or the CI is wrong.

**After G-1 (2026-10-17, history above unchanged): G-1 is CURED by "Independent QA review of the Gate 6 evidence (2026-10-17)" below (ACCEPT WITH CHANGES, no Critical, High or Medium finding; the changes are Low wording and record notes, none needs a hosted re-run). Completeness verdict after G-1: COMPLETE.** The advisory gaps A-1 to A-6 and the Closure items 2 to 7 below are unchanged and remain open.

### Results by audit item

| # | Item | Result | Evidence |
| --- | --- | --- | --- |
| 1 | Consolidated report: 11 sections in required order, consistent with evidence | Pass with one fixed typo | `012-closure-package.md` sections 1 to 11 match `phase-gates.md` order. Numbers verified: PR #23 `e702929..cbf5aee` 91 files +15415/-279 (git); delta `d52e135..cbf5aee` 13 files +324/-20, all under `apps/mobile` plus `pnpm-lock.yaml`; web 288/304, mobile 193/216 over 18 suites (re-run on the merged tree: 18 suites, 216 tests), domain 427, database 159, API 508 (+1 skipped file), config 7; Playwright 23; run ids 39089292781 (`cbf5aee`), 39089712530 (`9c07696`), 38927329025 (`10fe86f`) confirmed success with `gh run view`. Fixed: section 5 said "193 (201 plus the QA files: 216)"; now "193 (216 with the QA files, 18 suites)" |
| 2 | Gates 1 to 6 evidence, approvals, independence, findings dispositions | Gap G-1 (blocking); rest Pass | Gates 1 to 5 Pass: Gate 1 and 2 TL approvals plus PM audits, Gate 3 TL and QA reviews plus founder acts, Gate 4 TL/QA reviews and re-check, Gate 5 matrix, test review, PM approval, completeness check COMPLETE, TL and QA delta reviews. Every finding in TL-1..14, QA-1..15, QA-1..10, R1..R6, F1..F6, L1..L4, F-A..F-H has a disposition. No Critical or High open; only R-012-22 Medium open (TL accepted); R-012-24 Low; R8 accepted. Gate 6: hosted and device evidence recorded with exact counts and run labels. **G-1: `phase-gates.md` Gate 6 names the Independent QA Engineer as approver, who reviews the recorded evidence. Tasks 008, 010 and 011 each record that review (e.g. `status.md` Task 010 row). For Task 012 no document records a QA review of `012-hosted-verification-record.md` or `012-device-verification-record.md`; the QA delta review covered only the `d52e135..cbf5aee` product delta and says it relied on those records.** |
| 3 | Honesty of Not run / deferred items | Pass | No deferred item is marked Pass: greps of the task file, `status.md`, records and `PROJECT_PM.md` found real Apple/Google sign-in, signed-in views, physical devices, VoiceOver/TalkBack, H12 on real identities and the AC4 link case only as Not run, deferred, or accepted. The matrix rows that still read "Not run" for hosted/simulator are Gate 5-time text, now annotated (see the reading note). Founder rulings are recorded in the task file ("Next steps" 8, 9a), `status.md` gate-log rows, and `PROJECT_PM.md` 10, 10b, with the same content; they are the Portfolio PM's relayed text, not a verbatim chat quotation (advisory A-5) |
| 4 | Boundary | Pass | No migration (highest `0010`; 0011 unreserved on `main` and in both branches); `git diff --name-only e702929..origin/task-012-implementation` has nothing under `packages/api|domain|database`; locks: none held; no new privileged writer (design note section 4); ADR 0004 Accepted and respected (bearer path in `apps/web` context only; `SessionState` unchanged). Secret scan (`docs packages .github .env.example CLAUDE.md apps/mobile apps/web/scripts`): clean, 261 files on the PR #24 tree, 263 on the merged tree. Pattern grep of both PR diffs: only the scanner's own regex and a split-string fake `alg:none` test token; the six non-trivial values in the ignored `.env.local` were checked by exact match against both branches without printing: one match, the public `NEXT_PUBLIC_SITE_URL` loopback URL. PR #20, #22, #23, #24 open drafts, none merged. No payment, account, credential, enrollment, or provider-setting evidence. Disclosure: the device record shows the Android SDK licenses were accepted with `sdkmanager --licenses` (standard no-cost licenses, within the founder's recorded authority; unneeded ones removed again); Chrome's first-run terms were not accepted; no Apple terms |
| 5 | Cross-document consistency, stale text | Fixed (advisory) | See "Stale text found and corrected" below |
| 6 | Merge readiness (tested, nothing pushed) | Pass | See "Merge-order test" below |
| 7 | What Closure still needs | See "What Closure still needs" below | |

### Stale text found and corrected in this pass

- Task file Delivery record: the `Gate:` line (named Hosted Verification run with Closure "blocked by the Not run items"), `Roles held` ("Engineers, QA, Release Manager: not yet assigned"), the device-verification bullet (commit `aacdda7`, R-012-24 status "for the Technical Lead"), the hosted bullet's "NOT run ... no runtime or SDK" tail, `Findings` (Gates 1 and 2 only), `Portfolio PM audit`, `CI (Implementation)` (only `10fe86f`), `Follow-ups` ("proposed R8 only if"), and the `Decisions` clause "answer needed before the Google console setup". Matrix cells and "Not run" paragraph carry a reading note rather than a rewrite (they are the dated Gate 5 record). "Next steps" gained items 11 and 12.
- `status.md`: the `Last updated` line, Dashboard `Current phase` ("Implementation ... not yet started"), `Active task` ("Closure still blocked by Not run items"), `Gate`, `Latest CI` (no Task 012 PR #23/#24 runs), `Next task`, the Work in progress slot, the Task board row, one gate-log row stranded under "Latest consolidated report" (moved into the table), and the consolidated-report pointer for Task 012.
- `012-closure-package.md`: section 5 test-count parenthesis; section 8 now notes the later PR #24 heads and this audit.
- `012-hosted-verification-record.md`: its "Not run" and "Risks after this run" sections predate the device verification; a superseded note was added at the top.
- `PROJECT_PM.md` (outside the repository): queue item 8 says R-012-24 Medium (historic), item 10c ends with "Next: fresh QA delta review ... audit" (done), and it recorded neither the QA delta review result nor the Closure package; item 10d added.

### Gaps

| ID | Gap | Class | Cure |
| --- | --- | --- | --- |
| G-1 | No recorded Independent QA review of the Gate 6 hosted and device evidence (Gate 6 approver) | Blocking | One fresh Independent QA session (not the Release Manager or Client Engineer who produced the evidence) reads `012-hosted-verification-record.md` and `012-device-verification-record.md` against the QA script and cleanup plan, records its verdict (task file and `status.md`), docs only, no cost |
| A-1 | PR #24 base is `task-012-implementation`, not `main` | Advisory | Merge #23 first; then retarget #24 to `main` (merges cleanly, tested below) |
| A-2 | F-A (randomize failure in `corrections.test.tsx` on PR #23 alone) and F-H (gate hardening) open Low | Advisory | F-A is fixed on the combined tree (216/216 under `--randomize` for seeds 11, 222, 3333); F-H optional follow-up |
| A-3 | PR #20 and #22 (older docs-only records of the Specification and Design merge SHAs) conflict on `status.md` and the task file | Advisory | See below; founder decides separately |
| A-4 | Stale text above | Advisory | Corrected in this pass; the Portfolio PM should re-read the dashboard at the audit entry |
| A-5 | Founder rulings are the PM-relayed text rather than a literal quotation of the chat | Advisory | The founder's acknowledgement in chat at Closure covers it |
| A-6 | CI on the PR #24 head is only as good as the last docs push; Gate 7 needs CI on each merge commit | Advisory | Verify after each merge |

### Merge-order test (scratch worktree from `main` at `e702929`; temp branch and worktree deleted; nothing pushed)

1. `git merge --no-ff --no-commit origin/task-012-implementation` (PR #23, `cbf5aee`): no conflicts. Then `git merge --no-ff --no-commit origin/task-012-qa` (PR #24, head `1c91907`): no conflicts, no conflict markers. The combined tree is the `cbf5aee` product code (no difference in `apps`, `packages`, `.github`) plus exactly the four QA test files (+956 lines: `qa-bearer-adversarial.test.ts`, `qa-adversarial.test.tsx`, `qa-adversarial-refresh.test.tsx`, and the one-line `beforeEach(() => wire.mockClear())` fix in `corrections.test.tsx`), plus all PR #24 docs (the implementation branch has no docs changes after `d52e135`, so nothing is lost).
2. On the combined tree: `pnpm install --frozen-lockfile` valid; `pnpm check` exit 0; `pnpm test` all 6 packages (domain 427, database 159, API 508 + 1 skipped file, web 304, mobile 216 in 18 suites, config 7); `pnpm build` passes both mobile gates; web Playwright 23 of 23; mobile Jest `--randomize` seeds 11, 222 and 3333 each 216 of 216; secret scan clean (263 files).
3. Merging PR #24 into `main` before PR #23 would be wrong (the tests need the `d52e135` lineage and the base is the implementation branch): merge #23, then retarget and merge #24.
4. PR #22 (Design merge SHA record, `1886ed1`) merges cleanly onto `main` alone but conflicts on `status.md` and the task file after #23/#24; PR #20 (Specification merge record, `06a4186`, GitHub reports CONFLICTING) already conflicts with `main`. Each changes 2 files and 3 to 5 lines (they only record merge SHAs and CI that `main` already carries in other places: `41d7b17` is in the design note and task file). Recommendation for the founder: close both without merging, or merge each first and resolve by hand; either way the conflict is mechanical and docs only.

### What Closure (Gate 7) still needs

1. G-1 cured: Independent QA review of the Gate 6 evidence recorded.
2. Founder: authority to merge PR #23 then PR #24 (retargeted to `main`); decide PR #20 and #22 (close or merge).
3. A green CI run on each merge commit on `main` (ID, SHA, conclusion recorded).
4. Founder acknowledgement of the residual risks in `012-closure-package.md` section 9 (founder-only classes: deferred provider setup and evidence, R8, R-012-22, R-012-24).
5. Portfolio PM audit entry in `status.md` (this completeness audit is input, not the entry).
6. Only then: task file status Done, `status.md` task moved to completed, locks confirmed released (none held; 0011 stays free), Task 013 named but not started, human release gates (D6 curated-recipe review, D12 name clearance, "Needed before public launch") shown OPEN.
7. Not required but open: the deferred provider setup (Apple enrollment, Google console, accounts, credentials) is a later founder decision and the only way to turn the Deferred items into evidence.

## Independent QA review of the Gate 6 evidence (2026-10-17)

Reviewer: a fresh Independent QA Engineer session. It did not implement, author QA tests, hosted-verify, device-verify, review as Technical Lead, write the delta reviews or the completeness audit, or approve Gate 5. Gate 6 names this role as approver ("reviews the recorded hosted and browser evidence"). Docs only. Nothing was run against any hosted service and the probe was not re-run; only offline commands: `node apps/web/scripts/bearer-probe.mjs --list`, reading the script, `git diff`, `gh run view`, `node apps/mobile/scripts/secret-scan.mjs docs`, greps. No merge, release or closure.

**Verdict: ACCEPT WITH CHANGES.** No Critical, High or Medium finding. The hosted and device records match the approved scope, the probe script and the repository; nothing is marked Pass that was not run. The "changes" are Low record notes (below); none needs a hosted re-run or product change. One wording correction was applied in docs (QA-G6-3).

### Results by item

| Item | Result | Evidence |
| --- | --- | --- |
| A1 Steps H1 to H13 with expected versus observed | Pass | All of H13, H1, H2, H3, H4, H5, H6a, H7, H8, H10, H9, H12, H6b, H11 are in the record with times and results. `--list` prints exactly `H13 H1 H2 H3 H4 H5 H6a H7 H8 H10 H9 H12 H6b H11` |
| A2 Ordering rules | Pass | H13 first (06:23:20); H10 (06:23:39) before the sign-out that ends A's session (H6a/H9, same second, after it in the script); H6(b) token minted 06:23:22 (before H2 at :24) and finished 07:23:27, before H11 at 07:23:29. The wait of 3588 s from 06:23:39 ends 5 s after `exp` (07:23:22), as the script computes |
| A3 "16/16" consistent with the script | Pass | Counted from `bearer-probe.mjs`: `step()` is called for H13, H2, H3 seed a, H3 seed b, H3 AC15a, H4 a, H4 b, H5 no/malformed, H5 deleted user, H7, H8, H10, H6a/H9, H9 refresh, H6b, H11 = 16. H1, H9 offline and H12 are `info()` lines, not steps. The record's step table has exactly those 16 PASS rows. The script exits non-zero if any step fails or any is skipped; "0 skipped, exit 0" is consistent |
| A4 Ended-session and deleted-user criteria (ADR 0004 decision 3; Q9; plan 7.2) | Pass | Deleted user: `read=401 bootstrap=401`, `SESSION_EXPIRED`, no household created. Ended session: access token `401 SESSION_EXPIRED` at once; old refresh token refused. Natural expiry refused (H6b). No acceptance of an ended or deleted token occurred, so no contradiction of ADR 0004 and no escalation is triggered |
| A5 H12 expected-key comparison honest | Pass with note (QA-G6-3) | The full probe only prints key names for the email-provider test identity (`info`, no diff). The record says it does not substitute for Google or Apple (Q10 expected sets live only in the `PROBE_H12_USER_ID` mode, Not run). Two summaries said "the expected set"; reworded in docs |
| A6 Connection and substitution disclosed | Pass | Session pooler on 5432 (not transaction mode 6543); `DATABASE_POOLER_URL` exported as `DATABASE_URL` for that shell only; the direct host `ENOTFOUND` (IPv6-only); R7 stays untested. Disclosed in the record, `status.md` and the Closure package |
| A7 Baseline and after counts; tables seeded | Pass with note (QA-G6-1, QA-G6-2) | The 16 listed tables equal the script's `TABLES` array (16 entries) and the Q10 list. Baseline values are listed; "during" browser-run values are consistent with the baseline (users 1 to 2, storage_locations 3 to 6, one pantry item, one list, one item, one event). `recipes.create` also writes `recipe_ingredients`, `recipe_steps`, `recipe_equipment`, which are not counted; they cascade from `recipe_versions` and `recipes` and then `households` (migrations 0004, 0009), so the household delete removes them. The "after" state is asserted identical (probe H11 diff, empty diff for the browser run) rather than listed table by table |
| A8 H13 anonymous attempt | Pass | Sign-in refused; no user created; counts equal the baseline afterwards. The script would have deleted a created user |
| A9 Browser run steps 1 to 7 versus the QA script | Pass with notes (QA-G6-4, QA-G6-5) | Steps 1 to 7 and the signed-out pre-check have observed results. Offline was a page-level `fetch` rejection (the record says so; not network-level). Step 3 exclusion and equipment notes were not triggered for a fresh identity and are covered only by the probe's AC15a counts (API level), as disclosed. The pane is the built-in browser, not Chrome proper; no per-step timestamps are recorded for the browser run |
| A10 Cleanup counts | Pass | Probe: H11 PASS (own diff). Browser run: 1 labelled user, 1 household deleted, then all 16 tables identical to the baseline, no `qa-012-` row. Founder user, household, session and the 12 curated recipes: counts unchanged (12 and 12) |
| A11 No secret, token, email, link or id | Pass | `node apps/mobile/scripts/secret-scan.mjs docs`: clean (53 files). Targeted greps (JWT-like strings, `sb_secret_`, `sb_publishable_`, email addresses, `*.supabase.co` hosts) over the three Task 012 records and the added lines of the PR #24 docs diff: no match. The device record states the hosted host name seen in an iOS sheet was not repeated; confirmed |
| A12 No hosted setting or schema change | Pass (by statement; Unverified by an independent hosted read) | The records state none; the probe and the browser helper only create and delete users and rows. QA did not and may not read hosted settings: Unverified (relies on the Release Manager record) for the absence of any setting change |
| A13 Commit under test | Pass | `git diff d52e135..cbf5aee --stat`: 13 files, +324/-20, all `apps/mobile` plus 3 lines in `pnpm-lock.yaml`; `git diff --name-only d52e135..cbf5aee -- apps/web packages` is empty. `git diff d52e135 task-012-qa -- apps/web/scripts/bearer-probe.mjs apps/web/lib apps/web/app` is empty. So the hosted evidence (server and web) applies to `cbf5aee` too. CI of `d52e135`: run 38928529194, conclusion success, head SHA `d52e1356...` (checked with `gh run view`) |
| B Device record honesty | Pass | Per check: Pass, Fail (C3 on `d52e135`, Pass on `aacdda7`) or Not run, each with a reason. Not run and never marked Pass: C8, C9, C10, C11, C12, C17, C13 (partial), C4 Android, physical devices, real Apple and Google sign-in, signed-in views, VoiceOver and TalkBack (R8). F1 (content under the status bar and notch, both platforms) found on the first launch, fixed in `aacdda7`, with 3 tests that fail without it (3 failed, then pass) and a 59/34 inset proof; after-fix screenshots listed. F2 to F4 resolved at `cbf5aee` (addendum, rebuilt artifacts). F5, F6 Info. The AC23 and AC30 artifact tables are the `d52e135`/`aacdda7` values; the addendum says it replaces them, and the Correction pass table has the `cbf5aee` values (Android permissions `INTERNET` plus the app's own receiver permission; schemes `pantryinternal` plus `exp+pantry-internal`): consistent, no contradiction |
| B2 Licenses | Pass with note (QA-G6-6) | Accepted: `android-sdk-license`, `android-sdk-preview-license`, `android-sdk-arm-dbt-license` (names only); no Apple Developer Program or Google Play terms; Chrome first-run terms not accepted (C9). The single `sdkmanager --licenses` command accepted a broader set (Google TV, XR, GDK, MicroXR and MIPS images) than the packages need; the record says the extra license files were deleted again |
| B3 R-012-24 wording | Pass | Device record C15: iOS logged flags (`hasUrl`, `s256`, `hasChallenge`, redirect), Android "by control flow, not logged". The Android flags (`s256=true`, `challengeLen=43`, known-vector digest) come from the Technical Lead delta review session (Technical Lead delta review, section 2), not from the device record; the status wording (Low, residual, physical device and real exchange not exercised, never a pass) does not overclaim. R-012-22 (Medium, open) and R8 (accepted) are untouched in both records |
| C Traceability | Pass with reading rows | See the table below |
| D Cleanup and safety | Pass with note (QA-G6-7) | Hosted cleanup: exact (above). Device installs: the app never signed in (no provider enabled, no session path, no injector, Q3), so the app made no API call (C16) and wrote no hosted row. The Google button did send the system browser to the hosted authorize endpoint, which answers "provider is not enabled" and creates nothing. No hosted recount was taken after the device runs |
| E Missing for Gate 6 and Closure | See "Missing" | None blocks |

### Matrix rows that cite hosted or device evidence (how to read them now)

The Gate 5 matrix carries a reading note for stale cells. Row-level result after this review (no matrix cell was rewritten; it is the dated Gate 5 record):

| Row | Cell says | Correct reading now | Over- or under-statement |
| --- | --- | --- | --- |
| AC3 | Pass | Pass; hosted H2 adds idempotent bootstrap on both users | None |
| AC5 | Hosted H5, H6 Not run | Hosted Pass: no token, malformed, deleted-user, ended-session and naturally expired tokens rejected, nothing created | Stale (under-states) |
| AC6 | Hosted H6 and cooldown Not run | Server half Pass (H9 refresh refused, H6a/b); the 60 s cooldown R-012-22 is NOT evidenced and stays Medium open | Stale; the hosted summary is honest |
| AC7 | Hosted H4, H7 Not run | Hosted Pass | Stale |
| AC8 | Hosted H8 Not run | Hosted Pass (403 `NO_HOUSEHOLD`, no data) | Stale |
| AC11 | Hosted H9 Not run | Server half Pass (ended session's access token refused at once, refresh refused). Offline variant is observational only; device purge Not run | Stale; do not read the hosted Pass as covering the offline variant |
| AC15a | Pass | Pass; hosted H3 shows all three counts non-zero (API level, not a mobile screen) | None |
| AC20 | Airplane mode Not run | Still Not run on a device (needs a session); web offline was page-level only | None |
| AC23 | Config Pass; built artifacts Pass; F3/F4 resolved | Pass at `cbf5aee` (Android merged permissions `INTERNET` plus own receiver; iOS no usage strings) | None |
| AC25 | Hosted H10 and browser run Not run | Pass: H10 is the negative half (no credentials denied); the positive cookie path is the browser run steps 1 to 7 | Stale |
| AC26 | Device layout Not run | Sign-in screen layout on both platforms Pass (after F1); 48 target size not measured on a device; tabs and Account Not run | Under-stated for the sign-in screen, correctly open elsewhere |
| AC27 | Partial | Sign-in screen largest text and dark: Pass on both; tabs, Account and real focus movement Not run | None |
| AC30 | Config Pass; sim/emulator Pass; physical Not run; F4 resolved | Same; physical devices Not run | None |
| Q3 | Not run, no injector | Confirmed: no injector; text-size and dark commands are recorded (C6, C7) | None |
| Q8 | Pass, F3/F4 open | Pass; F3/F4 resolved at `cbf5aee` | Stale tail |
| Q10 | Script review Pass; hosted run Not run | Pass; hosted run done (see A1 to A13) | Stale |
| AC28 | Not run, risk accepted | Unchanged; never Pass | None |

### Findings

| ID | Severity | Finding | Disposition |
| --- | --- | --- | --- |
| QA-G6-1 | Low | Q10 asks for before/after counts of "every table the probes seed". `recipes.create` also writes `recipe_ingredients`, `recipe_steps` and `recipe_equipment`, which are not among the 16 counted tables | Accepted: all three cascade (`on delete cascade`) from `recipe_versions`, then `recipes`, then `households`, and the household delete is exact (migrations 0004, 0009 read by QA). Residue by an orphan is not possible by FK; not measured on hosted. Optional: add the three tables to `TABLES` before any later hosted run (script change, not needed for this acceptance) |
| QA-G6-2 | Low | The after-cleanup state is evidenced by the probe's own H11 diff and by "diff of the count lines is empty" for the browser run; the 16 after values are not listed | Accepted (baseline is listed, the diff method is stated, the during-run values are consistent). Next hosted record should list the after values |
| QA-G6-3 | Low | The Hosted Verification summaries said H12 keys "were the expected set"; for the email identity the probe only prints the key names (no expected-set diff, and Q10 defines expected sets for Google and Apple only) | Fixed in docs by QA: this task file's Hosted Verification paragraph and `status.md` now say "the email-provider keys only (observational; no Google or Apple comparison)". H12 on real identities stays Not run |
| QA-G6-4 | Low | Browser run: no per-step timestamps (Gate 6 asks for "a step log with timestamps"); run in the built-in browser pane, not Chrome; "console errors: none" rests on a console reader that returned no entries | Accepted as a recorded deviation for a web-regression run on unchanged web code (`apps/web` is identical to the commit under test). Next hosted record should timestamp the browser steps |
| QA-G6-5 | Low | Browser step 3 exclusion/equipment notes and step 6 offline are covered only indirectly (probe AC15a counts; page-level `fetch` rejection) | Accepted, both disclosed in the record. No change to AC15a, AC20 or AC25 results |
| QA-G6-6 | Low (founder awareness) | `sdkmanager --licenses` accepted every Android SDK license at once, including packages the task never installed; extra license files were then deleted | Not an Apple/Google program term and within the standard no-cost SDK licenses, but broader than "those installations require". Disclosed by the Release Manager and the completeness audit; no action. Founder may note it |
| QA-G6-7 | Low | No hosted recount after the device runs, so "no hosted row created" is by construction (the app never signed in, the authorize call fails before any user exists), not by count | Unverified (relies on the Release Manager record). A read-only recount at the next hosted contact would close it; not required for Closure |
| QA-G6-8 | Info | The device record's check table and AC23/AC30 tables keep the `d52e135`/`aacdda7` values with the addendum "replacing" them; the Android S256 flags live in the TL review, not the device record | Accepted as dated history; the Correction pass table and addendum carry the `cbf5aee` values. No edit |

### Missing for Gate 6 and Closure

Nothing that blocks. For the record: (1) the verbatim probe stdout was not kept (logs removed with the scratch directory by design, to avoid tokens); the record's table is a transcription of the PASS lines and times, which QA could cross-check only against the script; (2) the browser helper was a deleted scratch file, so that run cannot be repeated byte for byte; (3) commands and run labels are recorded, counts exact for the baseline, CI id and conclusion for `d52e135` recorded and verified. Still needed from the Release Manager at Closure (unchanged from the audit): CI on each merge commit.

### Effect on the Closure audit

G-1 is cured by this review. Gate 6 is accepted by its approver role as ACCEPT WITH CHANGES. The Portfolio PM audit entry, the founder's merge authority for PR #23 then PR #24, the PR #20 and #22 decision, and the founder's acknowledgement of the residual risks (R8, R-012-22, R-012-24, deferred provider-dependent evidence) remain required before Done.

## Delivery record

```text
- Gate: Closure (Gate 7) preparation. Gates 1 to 5 recorded; Gate 6 (Hosted Verification) RAN 2026-10-17 and passed everything that could run (hosted probe 16/16, signed-in web run, exact cleanup, free iOS Simulator and Android emulator verification on `aacdda7` and rebuilt on `cbf5aee`); Technical Lead delta review and QA delta review of the correction pass recorded; Closure decision package `012-closure-package.md` prepared; fresh completeness audit recorded 2026-10-17 ("Closure completeness audit" below): INCOMPLETE, one blocking gap (no recorded Independent QA review of the Gate 6 evidence). Not merged, not Done; Task 013 not started. Earlier (superseded): Gate 6 run, Gate 5 approved by the Portfolio PM with the Release Manager completeness check COMPLETE, Implementation built 2026-10-16, Design/Architecture and Specification completed 2026-10-15/16. Update: G-1 cured by "Independent QA review of the Gate 6 evidence (2026-10-17)" (ACCEPT WITH CHANGES); completeness COMPLETE after G-1.
- Roles held: Delivery Lead (Intake author; Closure package). Product/UX Designer (Specification author). Technical Lead: Gate 1 and Gate 2 approvers, Gate 3 author and reviewer, Implementation reviewers and the delta reviewer, each an independent fresh session. Implementation: one Domain/API and Client Engineer session (also the Gate 6 device-verification and correction-pass session). Independent QA: Gate 5 author, the separate test-review session, the QA delta reviewer (all different sessions). Gate 5 approver: Portfolio PM. Release Manager: completeness-check session, hosted-verification session, and the Closure completeness-audit session (all different).
- Locks (migration number, API contract owner): none held; migration 0011 NOT reserved; API contract owner NOT assigned (confirmed at Gate 3: none needed; S1 forbids taking the contract). Non-schema slot held by Task 012. Soft file ownership for Implementation: `apps/web/lib/trpc-context.ts`, the tRPC route, and the new bearer and handler files change only under Task 012.
- Migration class (A or B) and delegation: not applicable; any migration triggers S1. Gate 3 classification of every privileged writer or database effect: see `012-design-architecture.md` section 4 (no new writer, none Class B, no migration).
- Decisions: T012-D1 to T012-D5 approved as recommended by the founder on 2026-10-16 (see "Founder decisions recorded"); R8 accepted (T012-D5 b). Go for Design/Architecture recorded 2026-10-16. Approved 2026-10-16 as recommended: T012-D6 (vendor-side storage of Google name and picture URL, U7) and T012-D7 (Google PKCE flow and reduced checklist; physical-device transport), founder-only, recommended (a) for both, answered by the founder on 2026-10-16; the Google console setup itself is deferred.
- Gate log: see docs/delivery/status.md
- Traceability (AC -> evidence): planned matrix above (AC1 to AC30); final matrix by Independent QA: see "Independent QA (Gate 5, 2026-10-16)".
- Findings: Gate 1 findings G1-1 to G1-11 corrected. Gate 2 findings G2-1 to G2-11 (2 High, 5 Medium, 4 Low) corrected in one pass; see "Gate 2 review". Gate 2 review commit `fc0137b`, CI run 38813266071 passed. Implementation reviews: TL-1 to TL-14 and QA-1 to QA-15 (corrected in one pass, commit `a29ac3a`; TL-6 / R-012-22 accepted open Medium). Gate 5 QA: QA-1 to QA-10 Low/Info, test review R1 to R6 (R1 to R3 corrected). Gate 6: device findings F1 to F6; TL delta review L1 to L4; F2, F3, F4 resolved in `cbf5aee`; QA delta review F-A to F-H (F-B to F-G fixed in docs; F-A and F-H open Low). No Critical or High open; the only open Medium is R-012-22.
- Independent QA (Gate 5): 2026-10-16, PASS WITH CHANGES on `d52e135` (no Critical, High, or Medium finding); QA-authored tests reviewed by a separate session 2026-10-17 and accepted after the bounded correction R1 to R3; Gate 5 approved by the Portfolio PM 2026-10-17; Release Manager completeness check COMPLETE 2026-10-17; see "Independent QA (Gate 5, 2026-10-16)".
- Device verification (2026-10-17): free iOS Simulator and Android emulator run on Release builds of `d52e135`, then `aacdda7` (one bounded correction, F1 safe-area), then rebuilt on `cbf5aee` (F2 to F4 resolved); see "Device verification (Gate 6 continuation, 2026-10-17)", "Correction pass" and `012-device-verification-record.md`. Commit under test for the final product evidence: `cbf5aee`. R-012-24 Low (residual); R-012-22 Medium open; R8 accepted. Signed-in views, real sign-in and physical devices Not run (deferred, accepted at Closure as residual risk, never a pass).
- Hosted verification, browser record, and cleanup: DONE 2026-10-17 by the Release Manager with the founder's explicit approval, on product commit `d52e135`, hosted development project only: bearer probe 16/16 passed, 0 skipped (H6(b) full one-hour natural expiry passed; token lifetime 3600 s), signed-in web browser run steps 1 to 7 passed, cleanup counts identical to the baseline, QA-1 cleanup query dry run passed (no script change). Not run (still deferred): real Google and Apple sign-in and H12 on real identities (providers not enabled; founder-only). The simulator/emulator/device evidence listed as Not run at that time was run later (see the Device verification bullet). Record: `012-hosted-verification-record.md`. R-012-22 Medium open; R-012-24 later set to Low; R8 accepted. CI of the commit under test `d52e135`: run 38928529194, success (also: `aacdda7` run 39087095996, `cbf5aee` run 39089292781, both success).
- Portfolio PM audit: Intake audit 2026-10-15 PASS WITH ONE DOCUMENTATION CORRECTION (made); Specification audit 2026-10-15 PASS WITH ONE DOCUMENTATION CORRECTION (stale Dashboard phrase in `status.md`, made); audited head `fc0137b`, CI run 38813266071 passed. Gate 5 approval 2026-10-17 (see "Gate 5 approver sign-off"). Gate 7 audit: the fresh completeness audit below is advisory input; the Portfolio PM audit entry in `status.md` is still required before Done.
- CI (Implementation): draft delivery PR #23 (head `10fe86f`, which includes the Technical Lead re-check change): CI run 38927329025 passed in about 8.7 minutes cold (install, check, test, build with both mobile gates, Playwright), inside the 15-minute limit with about 6 minutes of headroom; the workflow limit is unchanged. A final docs-only commit records this and is checked by its own run. Earlier: PR #17 merged as `f97274a`; merge-commit run 38801598933 passed. Intake-record PR #18 merged as `7694a62`; PR head `c59ec78` run 38802591749 passed. Anomaly: GitHub created no push run for `7694a62`; the Portfolio PM verified that `7694a62` and `c59ec78` have the identical tree `f854c0fc19a56d42d76cab415a019df136751c55` (re-verified in this session with git), so the green PR run covers that exact tree. Recorded as a narrowly scoped CI-trigger anomaly, not a failed product test. Specification PR: see status.md. Later: `d52e135` run 38928529194 success; `aacdda7` run 39087095996 success; `cbf5aee` (PR #23 head) run 39089292781 success (verified with `gh run view` in the completeness audit). PR #24 head runs are in `status.md` and the audit section.
- Follow-ups and residual risks: R-012-1 to R-012-14 above; unresolved vendor constraints U1 to U7; proposed R8 only if the founder chooses T012-D5 (b); carried unchanged: R1 to R7, H-R1-3, L-010-1, and the Task 011 carried items L-011-1 to L-011-4. Store-policy requirements (for example account deletion) unverified and out of scope until a store decision. Updated by the Closure package: R8, R-012-22 (Medium open), R-012-24 (Low), R-012-23 (Low accepted), R7, R-012-15 to R-012-21 carried; the deferred provider-dependent items are listed in `012-closure-package.md` section 9 (Deferred-1 to Deferred-3). R8 and the deferred items were never a pass. Proposed-R8 wording above is superseded: the founder accepted R8 on 2026-10-16.
- Gate 3 additions: new risks R-012-15 to R-012-21 in `012-design-architecture.md` section 11; T012-D6, T012-D7, and ADR 0004 resolved by the founder on 2026-10-16; amendments T012-A1 to T012-A8 accepted with the Implementation go.
```

## Next steps

1. Done: a fresh Technical Lead session reviewed this Specification (Gate 2 approver, PASS WITH CHANGES). Done: the Portfolio PM audit passed with one documentation correction (made). Next: the founder answers T012-D1 to T012-D5.
2. Done (2026-10-16): the founder approved T012-D1 to T012-D5 as recommended.
3. Done (2026-10-16): task Ready and go recorded. Next: Design/Architecture in its own session (bearer-token ADR as Proposed, bundle spike, S4 determination, test seams); no migration 0011 reservation and no contract owner expected.
4. Done (2026-10-16): Design/Architecture drafted (design note, Proposed ADR 0004, plan addendum). Next: independent Technical Lead design review and QA testability review (one consolidated correction pass each), then the founder reviews ADR 0004 and answers T012-D6, then the Portfolio PM decides whether to authorize Implementation on the package in `012-design-architecture.md` section 14.
5. Done (2026-10-16): founder accepted ADR 0004, approved T012-D6 and T012-D7 as recommended, and authorized Implementation. Next: one fresh Implementation session starting from `main` at the PR #21 merge commit (see `status.md`, Dashboard), server slice first.
6. Done (2026-10-16): Implementation built on `task-012-implementation`; server slice reviewed first; Technical Lead and QA reviews of the whole branch corrected in one pass; draft delivery PR opened (see `status.md`). Next: Technical Lead re-check of the corrections, then Independent QA (Gate 5) by a fresh QA session and the completeness check, then Hosted Verification (Release Manager, probe script `apps/web/scripts/bearer-probe.mjs`). Founder-only acts that remain: Apple enrollment and terms, provider consoles, first real sign-in runs; installing the iOS Simulator runtime and Android SDK is needed for the simulator and emulator evidence.
7. Done (2026-10-17): Independent QA (Gate 5) record written (PASS WITH CHANGES), QA-authored tests reviewed by a separate session, Gate 5 approved by the Portfolio PM, and the Release Manager completeness check recorded COMPLETE. Hosted Verification (Gate 6) ran 2026-10-17 with the founder's explicit approval (see "Hosted Verification (Gate 6)"): hosted checks passed. Next: Closure decisions on the Not run items (real Google and Apple sign-in and H12 on real identities; simulator, emulator and device evidence) and the open risks R-012-22, R-012-24, R8. Do not merge or close the task before then.
8. Authority recorded 2026-10-17 before work began (founder, relayed by the Portfolio PM): install only the official no-cost iOS Simulator runtime and Android SDK/emulator tooling needed for Task 012; accept only the standard no-cost licenses those official installations require; run every Task 012 simulator/emulator check those tools enable, in one fresh bounded continuation of Gate 6 on product commit `d52e135` and the existing branches/PRs. The founder is deliberately deferring all payments. One consolidated bounded correction pass is allowed only if device testing exposes an in-scope defect. Prohibited and unchanged: any payment, Apple or Google developer-program enrollment, provider accounts, OAuth/API credentials, paid or separate developer-program terms, hosted migration, transaction-mode pooling, secrets exposure, merging PR #20, #22, #23, or #24, release, Task 012 closure, scope expansion, or another task. Real Apple/Google sign-in stays Not run unless existing credentials permit it and is never marked passed without evidence. Stop for any fee, account/credential request, separate enrollment terms, failed gate/CI, unbounded defect, secret exposure, storage/toolchain failure, or other founder-only boundary.
9. Done (2026-10-17): the authority in item 8 was executed (see "Device verification (Gate 6 continuation, 2026-10-17)"). Next: Technical Lead delta review of `aacdda7` and rulings on F2 to F4 and on R-012-24; Closure decisions on the remaining Not run items (real sign-in, anything behind a session, physical devices) and on R-012-22 and R8. Do not merge or close the task before then.
9a. Founder ruling (2026-10-17, relayed by the Portfolio PM), recorded before work began: paid Apple enrollment, provider-console setup, provider accounts and credentials, and all evidence that depends on them (real Apple and Google sign-in, signed-in mobile views on a device, the AC4 web-email link case, H12 on real identities, physical-device installs, the Apple nonce claim, R-012-22 reproduction) are DEFERRED and will be accepted as explicit residual risk at Closure, never as a pass. Task 012 continues through every remaining no-cost step: a fresh independent Technical Lead delta review of `aacdda7` and findings F2 to F4 (safe-area fix and its three tests; rule R-012-24 from the simulator evidence; resolve F2; handle F3/F4 conservatively, preferring blocking unnecessary Android permissions and correcting gates, config and acceptance wording over silently accepting broader access, without expanding privacy, tracking, permissions or scope); at most one consolidated bounded correction pass with all local checks and both platform builds/tests rerun; a fresh independent QA delta review; updated records; green CI on PR #23/#24; then the complete Closure decision package and a fresh Portfolio PM/Release Manager completeness audit. Prohibited: payments, creating or altering accounts, provider configuration, OAuth/API credentials, enrollment, paid or separate terms, transaction-mode pooling, secrets exposure, scope expansion, merging PR #20/#22/#23/#24, release, closing Task 012, starting Task 013. Stop only for a failed gate/CI, privacy expansion, an unbounded defect, a secret/cleanup issue, a payment/account/credential/terms requirement, or when the reviewed green Closure package is decision-ready.
10. Done (2026-10-17): Technical Lead delta review of `aacdda7` and F2 to F4 recorded (see "Technical Lead delta review (2026-10-17)" and `012-tl-delta-patches.md`). Next: the one consolidated bounded correction pass on `task-012-implementation`, a fresh QA delta review, green CI, the Closure decision package, and the Portfolio PM and Release Manager audit. Do not merge or close before then.
11. Done (2026-10-17): the correction pass `cbf5aee` (PR #23), the fresh QA delta review (PASS WITH CHANGES, Low items fixed in docs) and the Closure decision package `012-closure-package.md`. Next: the Closure completeness audit (recorded below), then the founder's merge and Closure decisions. Do not merge or close before then.
12. Closure still needs (see "Closure completeness audit"): an Independent QA review of the Gate 6 evidence (blocking), the founder's merge authority and acknowledgement of the residual risks, a green merge-commit CI run, the Portfolio PM audit entry in `status.md`, then Done, lock release and the next task named (not started).

## Closure record (Gate 7, 2026-10-18)

Executed by the Delivery Lead session under the founder's authority. Nothing here is a release.

**Authority.** The founder acknowledged every residual risk in `012-closure-package.md` section 9 and authorized the Closure chain: merge PR #23 then PR #24, close superseded docs PRs #20 and #22 without merging, and record Done only after required merge-commit CI is green and the Closure audit is recorded. Release and Task 013 were not authorized. (Relayed in the session instruction; not a verbatim chat quotation.)

**Merge evidence (reviewed order #23 then #24).**

| Step | PR | Head | Result | Merge commit | CI |
| --- | --- | --- | --- | --- | --- |
| 1 | #23 `task-012-implementation` to `main` | `cbf5aee10302b2824b885d5c84dcd6ec0a16ec90` | merged (merge commit) | `2df645848620b35eb8c6ee08f477c00619b32d07` | `main` run 39102931213, success |
| 2 | #24 `task-012-qa`, retargeted from `task-012-implementation` to `main`, closed and reopened once to re-run PR CI on the new base | `35db463b00455d3869afaaefedf2c3d22fd4fff6` (10 files vs the old base unchanged; GitHub: MERGEABLE, CLEAN, no conflict; the head tree still lacks `cbf5aee` but the three-way merge keeps main's copy: `apps/mobile/test/safe-area.test.tsx` verified present in the merge result) | merged (merge commit) | `c6b0d3e69727fb7c9eaa76143eff784ee418785c` | PR run on new base 39104525841 success; `main` run 39104858050 success |
| 3 | #20 and #22 | `06a4186`, `1886ed1` | closed WITHOUT merging, with a comment | none | none (superseded; their content is covered by this record) |

No lineage or documentation conflict arose, so no mechanical fix was needed. The one-line `corrections.test.tsx` randomize fix (finding F-A) is now on `main` through PR #24.

**Locks.** Migration: none ever reserved; 0011 stays free. API contract owner: none. Non-schema slot released. No file under `packages/api`, `packages/domain` or `packages/database` changed.

**Closure audit (final).** Performed in this session from repository and GitHub evidence, recorded on behalf of the Portfolio PM audit seat; it is not an entry from the "Codex Portfolio PM" thread and that seat may countersign or object. Checks: (1) CI green on both merge commits, exact SHAs above; (2) merge order as reviewed; (3) completeness COMPLETE after G-1 (Independent QA review of the Gate 6 evidence); (4) no migration or contract lock; (5) residual risks below unchanged and none converted to a pass; (6) `status.md` Dashboard, Work in progress, Task board and gate log, this file and the closure package agree. Verdict: **PASS, Task 012 Done.**

**Residual risks carried unchanged (accepted by the founder, never passes).** Deferred-1 (real Apple/Google sign-in, AC4 link case, H12 on real identities, Apple nonce), Deferred-2 (signed-in mobile views on a device or simulator), Deferred-3 (physical-device installs, LAN reachability R-012-19), R8 (VoiceOver/TalkBack, AC28), R-012-22 (Medium, open), R-012-24 (Low), R-012-23 (Low), R7 (transaction-mode pooler untested), R-012-15 to R-012-21, R1 to R6, H-R1-3, L-010-1, L-011-1 to L-011-4. Open Low finding F-H (optional gate hardening) remains.

**Still open (human).** Release gates in `status.md` "Human release gates" are all OPEN (curated-recipe review D6, name/trademark D12, public-launch items). US-2.5 is not complete (offline half is Task 013). Task 013 is named, not started, with no go. `PROJECT_PM.md` and `PROJECT_INSTRUCTIONS.md` live outside the repository and were not available to this session, so they were not updated; the Portfolio PM or founder must mirror this record there.
