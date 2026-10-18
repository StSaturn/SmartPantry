# Task 013: Mobile offline read cache

- Status: **Draft** (Gate 1 Intake, drafted 2026-10-18; Specification NOT started and not authorized)
- Owner: Delivery Lead (Intake)
- Related decision/docs: `product/roadmap.md` (Phase 2, P1 "offline cache of pantry and list"), `product/user-stories.md` US-2.5, `product/mvp.md`, `delivery/phase-2-plan.md` (Task 013, Q-OFFLINE, risk "Offline conflicts corrupt quantities", acceptance-journey step 9), `delivery/quality-strategy.md` ("State and failure requirements", Mobile row), `architecture/overview.md` ("Offline and synchronization"), `architecture/security-privacy.md` ("Mobile sessions"), `decisions/0004-mobile-bearer-token-authentication.md` (Accepted), `012-mobile-client-foundation.md` (Closure record, residual risks), `012-design-architecture.md` (session machine, secure store)

This file holds the Intake record only. Specification, Design/Architecture, and Implementation sections are added by their own gates. Nothing here designs the cache.

## Intake record (Gate 1, drafted 2026-10-18)

- Outcome (one sentence): a signed-in household member (including one reopening the app offline with a still-valid stored session, subject to the Specification decision on the offline-at-launch case) who opens the Smart Pantry mobile app with poor or no connectivity can still read the last pantry and shopping list their device successfully loaded, clearly marked as saved data with its age, with every write unavailable while offline.
- Roadmap item and stories: Phase 2 P1 "Mobile client (Expo) consuming the same typed API; offline cache of pantry and list"; US-2.5 (this task is the offline half; Task 012 delivered the mobile half; US-2.5 can be marked complete at Closure of 013 only if the evidence limits below are accepted by a recorded founder decision); `phase-2-plan.md` Task 013 and decision label Q-OFFLINE (recommended default: read-only in Phase 2); Phase 2 acceptance-journey step 9 (see "Dependencies and evidence limits").
- Authority to start Intake: the founder's standing direction of 2026-10-18 that the Portfolio PM moves work through routine gates without requesting approval, stopping only for a genuine founder decision. It authorizes this docs-only Intake. It does not authorize Specification, Design, Implementation, a migration, provider setup, a release, or any external account, credential, or term.

### Classification

| Question | Answer | Basis |
| --- | --- | --- |
| Schema-spanning | NO (expected) | No table, no migration, no change to an API input or output. Migration 0011 stays free and is NOT reserved. If Specification or Design finds either is needed, the task stops and re-splits (trigger T013-S1) |
| API contract owner | NONE held, none needed | The mobile app already calls `pantry.list` and `shopping.get` through `AllowedApi` (`apps/mobile/src/api/allowed-api.ts`). The cache is a client-side concern. The contract owner is not taken; changing a shared contract is T013-S1 |
| External provider | NO | No new service, SDK vendor, key, or account. A local storage module from the Expo SDK already in use would be an ordinary dependency to be named at Design; a hosted sync service, analytics, or crash SDK is not allowed (T013-S5) |
| Founder triggers (`team-charter.md`, "Escalation") | None present at Intake | Scope: Q-OFFLINE default (read-only) is already the recorded plan default, and this task takes it. Privacy: see "Privacy and security boundaries" for why Intake judges the on-device copy ordinary client-side caching, not new personal data and not a retention-policy change; the Technical Lead is asked to confirm the classification only (a privacy expansion remains founder-only per `team-charter.md`), and Specification re-checks it. Safety: no new inventory mutation, no write at all. Cost: $0, no paid service. Destructive/production/release: none |
| Safety | No new mutation. Stale data must never be presented as current | See "Offline and staleness boundaries" |
| Hosted Verification | N/A expected, rationale to be approved by the Technical Lead per `phase-gates.md` rule 6 | The task adds no API change, no migration and no server code, and rule 6 forbids N/A only for a task that touches the database or API. If any server or API change appears, T013-S1 fires and the rule-6 read-only hosted minimum applies |
| Classification for locks | Non-schema slot, one slot | Task 012 released it at Closure (2026-10-18) |

### Dependencies

| Dependency | State | Effect |
| --- | --- | --- |
| Task 012 mobile client foundation | Done 2026-10-18 | Provides the session machine, secure chunk store, `AllowedApi`, `useResource`, the Pantry, Suggestions and Shopping views and their loading, empty, error, offline, denied, and expired states. 013 builds on it and must not change web behavior or the shared API |
| Tasks 004 to 011 (API surface) | Done | `pantry.list` and `shopping.get` are the sources of cached data |
| ADR 0004, `security-privacy.md` "Mobile sessions" | Accepted | Credentials stay in platform-secure storage; sign-out ends only this device's session; the cache must obey the same lifecycle (see boundaries) |
| Real Apple and Google sign-in, a real signed-in mobile session | NOT available (Deferred-1, Deferred-2). The founder deferred provider setup and Apple enrollment | A dependency and risk, never invented evidence. See "Dependencies and evidence limits" |
| Queued offline writes, client IDs and idempotency keys, conflict review (`overview.md`) | NOT available and NOT part of this task | A separate decision and candidate follow-up task with its own Intake |
| Migration 0011, API contract owner | Free; not reserved | Not needed; see classification |
| Work-in-progress limits | Fits | Non-schema slot is free; the schema-spanning slot stays free. Intake itself is docs-only and has no limit |

### Scope

In scope (bounded to one reviewable change):

- A device-local copy of the last successful `pantry.list` and `shopping.get` results for the signed-in user's own household, read through the existing mobile views when the network is unavailable.
- A visible saved-data state on the Pantry and Shopping list views: the data is shown as saved on this device, with when it was last refreshed, never as current, and the existing amounts, units, original-text and confidence/uncertainty labels are preserved exactly as the API returned them.
- Behavior on reconnect and on manual refresh: a successful load replaces the saved copy as a whole; a failed load keeps the previous saved copy and says so.
- Lifecycle rules for the saved copy: removal on sign-out, on any session end that forbids showing data, and when the user is removed from or leaves the household or deletes the account (including the export and deletion workflows in `security-privacy.md`), separation between users and households, and an explicit bound on how long and how much is kept (values are Specification's).
- Writes: the mobile app has no inventory write today (the only write is idempotent `account.bootstrap`). The task keeps it that way and states, in every saved-data view, that changes need a connection. If a write control is ever added to mobile before this task closes, it must be disabled offline with a clear message.
- Accessibility for the new states: announced status changes, labels for the saved-data banner and age, dynamic text size, contrast and touch targets, consistent with the Task 012 patterns.
- Tests and a documented, repeatable way to run them (the mobile Jest suite, `pnpm check`, `pnpm test`, `pnpm build` with the mobile gates), and a `CLAUDE.md` Commands entry only if a new command exists and passes.

Out of scope (each returns to Intake if wanted):

- Offline writes, a write queue, optimistic updates, client-generated IDs, idempotency keys, merge or conflict-resolution UI. These are the "queued offline writes" decision and a candidate follow-up task, not Q-OFFLINE's Phase 2 default.
- Caching or showing Suggestions ("What can I cook tonight?"), recipes, equipment, exclusions, or catalog results offline. Suggestions depend on exclusions, equipment and recipe data, and a stale list could mislead a dietary decision. The Suggestions view keeps its Task 012 no-connection state. Adding it requires a safety review at its own Intake (T013-S3).
- Background sync, push, silent refresh, widgets, and any process that runs while the app is closed.
- Any server, API, schema, migration, or RLS change; any web behavior change.
- Any hosted sync service, third-party storage or analytics, crash or telemetry SDK, or cloud backup of the saved copy as a feature.
- Showing saved data to a signed-out or different user, or while the session has been revoked or ended.
- Provider setup, Apple enrollment, store submission, release, or distribution.
- Resolving residual risks R-012-22, R-012-24, R8, or the Deferred items; they stay as recorded.

### Acceptance-criterion direction (not final criteria)

Specification turns these into numbered AC1, AC2, ... in given/when/then form, each observable by someone who did not write it. Direction only:

1. Given a previously successful load and no connection, when the user opens Pantry or Shopping list, then the saved items appear with a visible "saved on this device" state and its age, and no wording or styling suggests the data is current.
2. Given saved data and a reachable network, when the load succeeds, then the display and the saved copy are replaced as a whole by the server result; a failed load keeps the earlier saved copy and says the refresh failed (error is distinct from offline).
3. Given no saved data and no connection, then the existing no-connection state with its retry is shown; nothing is invented.
4. Given a mobile write control exists or is later added, when offline, then it is disabled with an explanation and loses no input; no change is queued or applied.
5. Given sign-out, an ended or revoked session, removal from or departure from the household, account deletion, a different user signing in on the same device, or a different household, then the previous saved copy is removed or unreachable, and one household never sees another's data through the cache.
6. Given the cached values, then amounts, units, original text and confidence labels are exactly those the API returned; the client computes no pantry quantity, deduction, or shortfall (rules stay in `packages/domain`).
7. Given a corrupt, unreadable, truncated, or version-mismatched saved copy, then it is discarded and treated as no saved data; it never crashes the app or shows partial data.
8. Given the saved copy exists, then no log line, error report, or analytics event contains its contents, tokens, or household data (secret scan and a log-review test cover the new paths).
9. Given VoiceOver or TalkBack, the saved-data state and age are announced and reachable (manual pass remains R8: accepted, never a pass).
10. Given any change, web unit, integration and Playwright suites and the Task 012 mobile suites pass unchanged, and `apps/mobile` still imports no server-only code (existing bundle-graph and native-configuration gates).

### Privacy and security boundaries (hold at every later gate)

- Data class: the saved copy holds only data the signed-in user already receives from the API for their own household (pantry and shopping list contents). That is sensitive under `security-privacy.md` (inventory and shopping behavior). Intake judges that storing it on the user's own device, removed with their session, is not new personal data, not sharing, and not a third-party transfer, so it is not a founder privacy trigger. The copy is local, bounded by age and size, and purged with the session, so Intake does not treat it as a retention-policy change; the retention values, and anything beyond session end, go to the founder through T013-S4 or the Specification decision batch. This is a judgment, not a decision: the Technical Lead confirms the classification only at Gate 1 (a privacy expansion remains founder-only), and if Specification or Design finds that the copy must outlive the session, leave the device, include a new data class, or be readable by another app or backup, the task stops for a founder decision (T013-S4).
- Lifecycle is the central control: the saved copy is removed on sign-out and whenever the session ends in a way that forbids showing data, is keyed so a different user or household cannot read it, and has a bounded age and size. Whether data may be shown on the offline-at-launch state (a stored session exists but renewal could not reach the server) and when the saved copy must be hidden are Specification questions, decided against the session machine's states (including how an offline device learns that its user was removed from the household; Intake default: purge at the next successful server contact and hide the data whenever the household check fails), and are the part most likely to break the household boundary.
- Baseline, binding at Intake: the copy is app-private and excluded from device and cloud backup, otherwise T013-S4 fires. Design chooses only the mechanism and encryption at rest, with a recorded rationale. Nothing about the token or credential storage may weaken: the existing secure-store key space and its sign-out purge stay as they are.
- No secret, token, personal data, or real household content in source, fixtures, logs, prompts, screenshots, analytics, or this documentation. Test fixtures use synthetic data only.
- AI is not involved. There is no proposal to treat as authoritative. The cache never mutates inventory and never triggers a deduction, substitution, purchase, invitation, or sharing, so no confirmation requirement is relaxed.
- The authorization boundary does not move. Authorization still happens on the server for every live read; the cache is a convenience copy and never a source of truth or an authorization decision.

### Offline and staleness boundaries

- Read-only by design: with no local write there is no local change to conflict with the server, so a refresh replaces the saved copy wholesale and there is no merge, no last-write-wins, and no conflict UI. This is how the plan's risk "Offline conflicts corrupt quantities" is mitigated for this task: by not having offline writes.
- Another household member can change the shared list or pantry while this device is offline. The saved copy is therefore possibly outdated by definition, and the view must say so in plain words with the age of the data; the age uses a clock-skew-safe rule chosen at Specification.
- Offline, stale, error, and unavailable are different states and have different messages (offline and stale: saved data with age; server error: retry; denied or expired: the existing session handling; empty: nothing saved).
- "Shown to the user" data is never fed into suggestions, shortfall, or deduction calculations on the device.
- Queued writes, idempotency keys, and quantity-conflict review (`overview.md`, `quality-strategy.md` "Concurrency") remain the later decision. This task neither builds nor pre-builds them, and it adds no field or storage shape whose only purpose is a future queue.

### Dependencies and evidence limits

Real provider setup and a real signed-in mobile session remain unavailable (Deferred-1, Deferred-2; founder ruling 2026-10-17). Consequences recorded now so they are never hidden later:

- Automated evidence can use the existing injectable ports and fake session patterns from Task 012 (unit, hook, and component tests with a fake storage port and a fake clock). Those prove the cache logic, lifecycle, and states; they do not prove behavior on a real signed-in device.
- Results from fake ports and a fake clock are labeled "unit/component evidence, not device evidence" in every matrix row (notably AC1, AC2, AC5). Closure must keep US-2.5 and journey step 9 open or deferred, never complete, without a real signed-in run or a recorded founder decision accepting the limit.
- A real signed-in offline run on a simulator, emulator, or device (open the loaded tab, turn the network off, relaunch) is NOT possible until a real session exists. It must be recorded as Not run and deferred, never a pass, and no session injector may be added to fake it (Task 012 Q3 decision stands).
- Phase 2 acceptance-journey step 9 ("on the phone, the user signs in, sees the pantry and list with the network off") needs that real session. It stays unsatisfied until provider setup, and `phase-2-plan.md` already says a deferred task removes its step only by a recorded founder decision, never silently. Intake raises this as a known dependency for Task 018, not as a decision now.
- The Task 012 residual risks R1 to R8, `H-R1-3`, L-010-1, L-011-1 to L-011-4, R-012-15 to R-012-24 and Deferred-1 to Deferred-3 are accepted, carried unchanged, and none becomes a pass. R-012-22 (refresh retry cooldown after an offline launch) interacts directly with this task's offline-at-launch behavior and must be addressed in the Specification risk list, still without claiming evidence that needs a real session.

### Split triggers (binding; any one stops work and returns to Intake or the founder)

| ID | Trigger | Consequence |
| --- | --- | --- |
| T013-S1 | A migration, table, server code, API input or output change, RLS or grant change, or web behavior change becomes necessary | Stop. Re-classify as schema-spanning or an API-contract task; take the lock only through the normal gates |
| T013-S2 | Any write path offline: queue, optimistic update, client IDs, idempotency keys, or conflict resolution | Split into a separate task with its own Intake and the offline-writes decision (Q-OFFLINE beyond the default) |
| T013-S3 | Caching Suggestions, recipes, equipment, exclusions, or any dietary or allergen-affecting data | Stop; a safety review and its own Intake are required |
| T013-S4 | The saved copy must outlive the session, leave the device, include a new data class, be exposed to backup or another app, or use a third party | Founder privacy decision before any further work |
| T013-S5 | A paid or external service, new vendor SDK, account, credential, or terms; or an analytics, crash, or sync SDK | Founder decision (cost or external provider) |
| T013-S6 | The storage approach needs native configuration or permission changes beyond ordinary dependency addition, or breaks a Task 012 native-configuration gate | Stop and reassess at Design; may split a storage-foundation slice |
| T013-S7 | The lifecycle (sign-out, session end, user and household separation) cannot be proven by tests without a real session or an injector | Stop; escalate the evidence gap, never add an auth bypass or claim a pass |
| T013-S8 | The change exceeds one reviewable change, for example it needs more than one new storage module, or more than the hooks of the two cached screens plus the saved-data state | Split into slices at Design; any slice split by T013-S6 or T013-S8 re-enters Intake |

### Testability

- Pure logic with injected clock, storage, and session ports is testable in the mobile Jest suite without a device: storage and reading rules, age classification, replacement on success, retention on failure, corruption handling, size and age bounds, purge on every session-ending path, and key separation between users and households.
- Component and hook tests cover loading, empty, saved-data (stale), offline-no-data, error, denied, and expired states with the existing accessibility patterns.
- Boundary tests: a purge on sign-out and on session end, a different user or household on the same device cannot read it, and a leak test (log review or capture test) for the new paths.
- Existing suites: web unit, integration, and Playwright stay unchanged; mobile bundle-graph, native-configuration, and secret-scan gates stay green.
- Not testable now and recorded as Not run: any real signed-in device or simulator offline run, and physical-device behavior (Deferred-2, Deferred-3).

### Locks

- Migration number: NONE reserved; 0011 stays free.
- API contract owner: NONE held.
- Non-schema slot: free at Intake; Task 013 would take it only when it leaves Intake under the gates. Intake is docs-only.

### Risks

| ID | Risk | Severity | Mitigation or disposition |
| --- | --- | --- | --- |
| R-013-1 | Stale data shown as current leads to a wrong shopping or pantry decision | High | Visible saved-data state and age on every cached view; replace wholesale on success; tests assert no "current" wording |
| R-013-2 | Saved data survives sign-out, session end, removal from the household, account deletion, user switch, or household change and leaks to another person | High | Lifecycle and key-separation boundary (AC5), purge tests; T013-S4 and T013-S7 |
| R-013-3 | Cache storage is readable outside the app (backup, another app, unencrypted) | Medium | Baseline: app-private and excluded from backup (binding); Design picks the mechanism and encryption with a recorded rationale; T013-S4 if the baseline cannot be met |
| R-013-4 | A real signed-in offline run cannot be performed, so on-device behavior is unproven | Medium | Recorded as Not run and deferred, never a pass; fake-port evidence labeled as such; T013-S7 |
| R-013-5 | Offline-at-launch interplay with R-012-22 (a stored session with failed renewal) shows data to a user whose session is invalid | Medium | Specification decides explicitly when saved data may be shown against session-machine states, with tests per state |
| R-013-6 | Scope creep toward suggestions or offline writes | Medium | Out-of-scope list and T013-S2 and T013-S3, enforced at QA |
| R-013-7 | A new storage dependency adds native configuration or toolchain churn | Low | Named at Design; T013-S6 |
| R-013-8 | A corrupt or oversized saved copy crashes or degrades the app | Low | Discard-on-failure and size bound (AC7) |

### Founder decisions

None required at Intake. The recommended defaults are recorded and are ordinary choices unless a split trigger fires:

- Q-OFFLINE: read-only in Phase 2 (the plan's recommended default). Not a new decision.
- Scope of cached data: pantry and shopping list only; Suggestions excluded (T013-S3).
- Privacy judgment: an on-device copy of the user's own household data, removed with the session, is not a new data class (see boundaries); Technical Lead confirmed the classification at Gate 1 (see the review below).
- Task 018 step 9 (journey) depends on provider setup; to be handled by the plan's recorded-decision rule when 018 is reached.

Founder privacy decision batch for Gate 2 Specification (not an ordinary choice, not approved, and not needed to pass Intake). The roadmap authorizes an offline cache; it does not authorize an unbounded retention policy or display after session renewal cannot be confirmed. Specification presents both once, with these options:

| ID (to be assigned at Specification) | Decision | Options | Recommendation |
| --- | --- | --- | --- |
| Offline-at-launch display | May saved data be shown when a stored session exists but renewal could not reach the server (`offline-at-launch`)? | (a) Hide: show only the no-connection state. (b) Show while the stored session is unexpired and matches the same user and household, with the saved-data banner. | Specification recommends with evidence; Intake leans (a) as the safer default, since (b) displays data when the server cannot confirm the session, and journey step 9 needs (b) |
| Retention duration | How long may the saved copy live on the device without a successful refresh? | (a) 7 days. (b) 30 days. (c) Until sign-out or session end only (no time limit). | (a) with a size bound; (c) is the unbounded option and is not recommended |

Binding baseline, not part of the batch and unchanged by it: the copy is app-private and excluded from device and cloud backup; keyed to the same user and household; hidden and purged in the signed-out, expired, revoked, denied and setup-failed states and on household removal or account deletion; real signed-in device evidence stays Not run. Until the founder decides, the stricter interpretation applies (hide when the session cannot be confirmed; the shortest retention option).

### Next gate

Gate 1 (Intake) approval by an independent Technical Lead and a Portfolio PM audit, then the Gate 2 Specification (Product/UX Designer owner; Technical Lead approver). Specification is not started. It begins only after the Gate 1 record passes and the Delivery Lead records the transition in `status.md`; no Design, Implementation, migration, provider, or release work is authorized by this file.

## Delivery record

- Gate: 1 Intake PASSED 2026-10-18 on the final docs-only head after the Portfolio PM audit corrections; Task 013 is ready for Gate 2 Specification, which is NOT started.
- Roles held: Delivery Lead (Intake author). Technical Lead Gate 1 approver: a fresh independent session (did not write the Intake). Portfolio PM: audit of PR #26 head `3fee8ba`. Designer, Engineers, QA, Release Manager: not assigned.
- Locks: migration none (0011 free, not reserved); API contract owner none.
- Migration class and delegation: not applicable (no migration). No delegation line is needed until Specification, and a migration would trigger T013-S1.
- Decisions: none at Intake (no `T013-D` IDs assigned yet). The offline-at-launch display rule and the retention duration are a founder privacy decision batch for Gate 2, recommendations recorded in "Founder decisions"; neither is approved.
- Gate log: Gate 1 drafted 2026-10-18 on branch `task-013-intake` from `main` at `ee86f3a`; Technical Lead review PASS WITH CHANGES (head `6154626`, fixes in `3fee8ba`); Portfolio PM audit PASS WITH CHANGES (head `3fee8ba`); Gate 1 PASS after the correction pass, authority: the founder's standing delegation of 2026-10-18.
- Traceability: not applicable until Specification.
- Findings: Gate 1 Technical Lead findings G1-1 to G1-9 (4 Medium, 5 Low), all fixed in `3fee8ba`. Portfolio PM audit: PASS WITH CHANGES, one docs-only correction pass (stale Delivery record and status fields; the offline-at-launch display and retention duration recast as a founder privacy decision batch for Gate 2, not ordinary choices).
- Hosted verification, browser record, and cleanup: not applicable at Intake; expected N/A for the task if no API or server change (Technical Lead to approve at Specification).
- Portfolio PM audit: 2026-10-18, PR #26 head `3fee8ba`: PASS WITH CHANGES. Bounded, on-roadmap, non-schema and client-only, household authorization and the Task 012 evidence limits preserved, fits the WIP slot, no founder decision needed to pass Intake. Corrections applied in the next docs-only commit; Gate 1 recorded PASS after them.
- CI: PR #26 head `6154626` run 39107833124 success; head `3fee8ba` run 39107940421 success. The final corrected head's PR run and the merge-commit `main` run are recorded in the PR and the merge history.
- Follow-ups and residual risks: Task 012 residual risks carried unchanged (R1 to R8, `H-R1-3`, L-010-1, L-011-1 to L-011-4, R-012-15 to R-012-24, Deferred-1 to Deferred-3). New Intake risks R-013-1 to R-013-8 above. Candidate follow-up, not part of this task: queued offline writes with idempotency keys and conflict review.

## Gate 1 review (Technical Lead approver, independent fresh session, 2026-10-18)

Reviewed head `6154626` (PR #26), read-only, against `phase-gates.md` Gate 1, the charter escalation table, `security-privacy.md`, Task 012's Closure record, and the code in `apps/mobile/src` and `packages/api`. Verdict: **PASS WITH CHANGES**, no Critical or High finding. Gate 1 pass criteria met: bounded, serves the roadmap, classified, dependencies listed, work-in-progress fit true, locks accurately none; no Specification or Design started. Code claims verified (`AllowedApi` surface, session-machine states, `purgeAll`, R-012-22/24, Deferred items, journey step 9). The privacy classification was judged sound, with findings 1 and 2 as gaps.

| ID | Severity | Finding | Disposition |
| --- | --- | --- | --- |
| G1-1 | Medium | Privacy rationale did not address the charter word "retention" | Fixed: classification states the copy is local, bounded, purged with the session; retention values and anything beyond session end go to the founder (T013-S4 or Specification); Technical Lead confirms classification only |
| G1-2 | Medium | Purge triggers omitted removal or departure from the household and account deletion | Fixed in scope, AC5, R-013-2, and the Specification questions; default: purge at next server contact, hide when the household check fails |
| G1-3 | Medium | Design could permit backup inclusion, contradicting T013-S4 | Fixed: app-private and excluded from backup is a binding baseline; Design picks only the mechanism; R-013-3 reworded |
| G1-4 | Medium | "Stricter option" undefined; offline-at-launch case unspecified | Fixed: concrete default stated, options to batch named, outcome sentence covers the case |
| G1-5 | Low | `status.md` task board row stale; gate-log row missing | Fixed |
| G1-6 | Low | `phase-2-plan.md` founder-triggers cell disagreed | Fixed |
| G1-7 | Low | Hosted Verification wording blurred rule 6 | Fixed |
| G1-8 | Low | Fake-port evidence labeling; US-2.5 completion wording | Fixed |
| G1-9 | Low | T013-S8 vague | Fixed: measurable cue and re-entry to Intake |

The reviewer expected a clean PASS once findings 1 to 4 were made. This review does not authorize Specification. The Portfolio PM audit is pending; the Delivery Lead records the Gate 1 transition only after it.
