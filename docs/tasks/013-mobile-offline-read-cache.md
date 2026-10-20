# Task 013: Mobile offline read cache

- Status: **Done** 2026-10-20 (Gate 7 Closure PASSED: Closure package PR #40 merged as `d065fabdc8eb7ea7754ba2c2bba2ef87c59468e1`, `main` CI run 39389836184 success, on the founder's explicit authority of 2026-10-20; slices 013a and 013b merged; US-2.5 and Phase 2 journey step 9 remain OPEN and real signed-in device behavior, VoiceOver/TalkBack, backup/native behavior and R-012-22 remain Not run; see `013-closure-package.md`)
- Owner: Delivery Lead (Intake); Product/UX Designer (Specification)
- Related decision/docs: `product/roadmap.md` (Phase 2, P1 "offline cache of pantry and list"), `product/user-stories.md` US-2.5, `product/mvp.md`, `delivery/phase-2-plan.md` (Task 013, Q-OFFLINE, risk "Offline conflicts corrupt quantities", acceptance-journey step 9), `delivery/quality-strategy.md` ("State and failure requirements", Mobile row), `architecture/overview.md` ("Offline and synchronization"), `architecture/security-privacy.md` ("Mobile sessions"), `decisions/0004-mobile-bearer-token-authentication.md` (Accepted), `012-mobile-client-foundation.md` (Closure record, residual risks), `012-design-architecture.md` (session machine, secure store)

This is the one authoritative Task 013 file. It holds the Intake record (Gate 1, history), the Specification (Gate 2, below the Intake sections; **where the two differ, the Specification wins**), and later the Design/Architecture and Implementation sections added by their own gates. Nothing here designs the cache: the Specification states observable behavior and bounds, and leaves mechanism to Design.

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

**SUPERSEDED 2026-10-18 by T013-D1 and T013-D2 (founder-approved; see "Specification (Gate 2)", "Decisions"). The text below is Intake history; the Intake lean toward option (a) and the "stricter interpretation until decided" line no longer apply.**

Founder privacy decision batch for Gate 2 Specification (not an ordinary choice, not approved, and not needed to pass Intake). The roadmap authorizes an offline cache; it does not authorize an unbounded retention policy or display after session renewal cannot be confirmed. Specification presents both once, with these options:

| ID (to be assigned at Specification) | Decision | Options | Recommendation |
| --- | --- | --- | --- |
| Offline-at-launch display | May saved data be shown when a stored session exists but renewal could not reach the server (`offline-at-launch`)? | (a) Hide: show only the no-connection state. (b) Show while the stored session is unexpired and matches the same user and household, with the saved-data banner. | Specification recommends with evidence; Intake leans (a) as the safer default, since (b) displays data when the server cannot confirm the session, and journey step 9 needs (b) |
| Retention duration | How long may the saved copy live on the device without a successful refresh? | (a) 7 days. (b) 30 days. (c) Until sign-out or session end only (no time limit). | (a) with a size bound; (c) is the unbounded option and is not recommended |

Binding baseline, not part of the batch and unchanged by it: the copy is app-private and excluded from device and cloud backup; keyed to the same user and household; hidden and purged in the signed-out, expired, revoked, denied and setup-failed states and on household removal or account deletion; real signed-in device evidence stays Not run. Until the founder decides, the stricter interpretation applies (hide when the session cannot be confirmed; the shortest retention option).

### Next gate

Gate 1 passed (history). Gate 2 Specification is now drafted below (Product/UX Designer owner; Technical Lead approver, independent session). Next: Technical Lead Gate 2 review, one correction pass, Portfolio PM audit, then the Delivery Lead records "go" in `status.md`. Design/Architecture is NOT authorized by this file; no Implementation, migration, provider, or release work is authorized either.

## Specification (Gate 2, Product/UX Designer, 2026-10-18)

Drafted from `main` at `af66d2313befef19a2a5a0cce0f68c36c9f453f3` (Gate 1 merged by PR #26, `main` CI run 39109101129 success). Authority: the founder approved T013-D1 and T013-D2 on 2026-10-18 (recorded exactly below); the standing PM delegation authorizes this Specification phase and routine corrections and reviews. It does not authorize Design, Implementation, a migration, provider setup, or a release.

### User outcome

A signed-in household member who opens the Smart Pantry mobile app with poor or no connectivity (including reopening it offline after the access token has elapsed) can still read the last pantry and shopping list their device successfully loaded for their own household, plainly labelled as saved on this device with its age, for at most 7 days after that load, with every change unavailable until they are connected.

### Scope confirmation (unchanged from Intake, tightened where stated)

In scope: a device-local, read-only copy of the last successful `pantry.list` and `shopping.get` results for the signed-in user's own household; the saved-data state, age, and reconnect behavior on those two views; the offline-at-launch display (T013-D1); the 7-day bound and the purge lifecycle (T013-D2 and the binding baseline); corruption, version, size and backup rules; accessibility for the new states; tests and evidence labeling.

Out of scope (unchanged; each returns to Intake): offline writes of any kind (queue, optimistic update, client IDs, idempotency keys, merge or conflict UI: T013-S2); Suggestions, recipes, equipment, exclusions, catalog or any dietary or allergen-affecting data (T013-S3); background sync, push, widgets; any server, API, schema, migration, RLS or web change (T013-S1); hosted sync, third-party storage, analytics, crash or telemetry SDKs (T013-S5); a user-facing "clear saved data" control (see R-013-12); provider setup, Apple enrollment, release.

### Task 012 behavior this builds on (verified against `main` at `af66d23`)

| Fact | Where | Consequence for 013 |
| --- | --- | --- |
| Session states: `booting`, `offline-at-launch`, `signed-out`, `signing-in`, `setting-up`, `setup-failed`, `ready`, `needs-setup`, `signing-out` | `apps/mobile/src/auth/session-machine.ts` | The cache is shown only in `ready` and (T013-D1) `offline-at-launch`; it is hidden in every other state |
| `offline-at-launch` is entered when `restore()` returns `offline`: `getSession()` timed out (8 s) or failed with a retryable error (network, 429, 5xx). A launch with a valid unexpired local token goes straight to `ready` with no server contact | `supabase-port.ts` `restore`, machine `RESTORED` | Two ways to be offline: `ready` with a failed live load, and `offline-at-launch`. Both are specified (AC1, AC2) |
| `RETRY_LAUNCH` returns `offline-at-launch` to `booting` and re-runs `restore()`; a refused restore becomes `signed-out` `expired` | machine | AC13 (reconnect) |
| `SESSION_ENDED`, `BOOTSTRAP_RESULT` `expired` and sign-out (`SIGN_OUT_DONE`, incl. `purged: false` reported as `signed-out-incomplete`) purge credentials (the `purge` effect clears the secure-store key space via `purgeAll`). `RESTORED` `expired` goes to `signed-out` with NO purge effect today, and `READ_DENIED` goes to `needs-setup` with no effect (the session is kept) | machine, `session-controller.ts`, `secure-chunk-store.ts` | 013 adds a snapshot purge on `RESTORED` `expired` and on `READ_DENIED` (AC15, AC16); credential behavior on those two paths is unchanged. Sign-out, `SESSION_ENDED` and expired bootstrap purge snapshots in the same transition |
| `mapApiError` kinds: `signed-out`, `expired` (both `UNAUTHORIZED`), `denied` (`FORBIDDEN` `NO_HOUSEHOLD`), `offline` (no server answer: `NetworkError` or `TypeError`), `unknown` (everything else, including `SessionRejectedError`: a renewed token the server still refused; 012 keeps the credentials and does not sign out, but under T013-D1 it is a confirmed server rejection for the cache) | `api/errors.ts`, `api/client.ts` | The failure classification table (AC3) |
| `useResource` shows `loading`, then `ready` or `failed`; a failure never leaves earlier data on screen; `ResourceView` renders the loading, offline, error states and Retry; `ViewBoundary` turns a render throw into the plain error with Retry | `features/use-resource.ts`, `ResourceView.tsx`, `ViewBoundary.tsx` | 013 adds a saved-data outcome beside these; the existing states and wording are otherwise unchanged |
| `AllowedApi` exposes exactly `account.bootstrap`, `pantry.list`, `suggestions.list`, `shopping.get`; the only write is the idempotent `account.bootstrap`; `bootstrap` returns `{ householdId }` | `api/allowed-api.ts` | No mobile inventory write exists to disable (AC11) |
| R-012-22 (auth-js suppresses a repeat refresh for 60 s after a failure, so Retry after an offline launch can say No connection again; Medium, open, deferred) and R-012-24 (Low, residual), R8 (accepted), Deferred-1 to Deferred-3 | `012-mobile-client-foundation.md` | Carried unchanged; R-012-22 interacts with AC13 and is handled in R-013-13 |

### Founder decisions (approved 2026-10-18, recorded exactly)

- **T013-D1.** At offline launch, show the cached Pantry and Shopping list read-only when session renewal cannot reach the server, including when the local access token has elapsed, only when the last successful authenticated sync is no more than 7 days old and the cached user and household match. Network failure or timeout is not an auth rejection. Any confirmed server rejection, revocation, permission denial, household mismatch, sign-out or account deletion hides and purges the cache.
- **T013-D2.** Retain the cache for at most 7 days from the last successful authenticated sync. After 7 days, purge it and require reconnection. Every cached view is visibly labelled as saved on this device with its age and remains read-only.

These are inputs, not Specification text to be improved. Ordinary choices that interpret them are listed under "Decisions" (T013-D3 onward) with their reasoning, so a reviewer can disagree with an interpretation without reopening the decision.

### Terms used by the criteria

- **Snapshot**: the saved copy of one view (Pantry or Shopping list). Each view has at most one snapshot. A snapshot is bound to one user and one household and carries the time it was saved and a format version.
- **Eligible snapshot**: readable, in a known version, within the size bound, bound to the current user and household, and at most 7 days old by the age rule (T013-D5).
- **Saved view**: the Pantry or Shopping list screen showing an eligible snapshot with the saved-data banner.
- **Saved-data banner**: the visible, announced block at the top of a saved view (wording in AC4).
- **Confirmed rejection**: the server answered `UNAUTHORIZED` (expired or signed-out), the restore was refused as expired, the renewal was refused, the server still refused a just-renewed token (`SessionRejectedError`), or the server answered `FORBIDDEN` `NO_HOUSEHOLD`. Network failure, timeout, a retryable auth error (429, 5xx) and a missing connection are NOT rejections.
- **Cache purge is independent of session handling**: a confirmed rejection hides and purges the snapshots (T013-D1). For `SessionRejectedError` Task 012 keeps the credentials and the session (no sign-out, unchanged); only the snapshots are purged, by the load handler, not by a session-machine transition.

### Numbered acceptance criteria

Given/when/then; each is observable by someone who did not write it through the mobile Jest suites (screen, hook and pure-logic tests with an injected fake storage port, fake clock and fake session/auth ports), the native-configuration gate, or the stated inspection. Every criterion's evidence is **unit/component/configuration evidence, not device evidence** (see AC27).

**Reading saved data**

- **AC1 (offline with a live session).** Given an eligible Pantry snapshot and the session in `ready`, when the Pantry load fails with an `offline` failure (no server answer) or does not finish within the load budget (T013-D4), then the Pantry shows the snapshot's items with the saved-data banner and a Retry control, in place of the existing "No connection" message; the same holds for the Shopping list with its own snapshot. The two views are independent: one may be saved and the other show the no-connection state.
- **AC2 (offline at launch, T013-D1).** Given the session in `offline-at-launch` (renewal could not reach the server, including a local access token that has elapsed), when at least one eligible snapshot exists, then the Pantry and Shopping list tabs are shown read-only with the saved-data banner and a "Try to reconnect" control. A view without an eligible snapshot shows the existing no-connection state. The Suggestions tab shows its existing no-connection state. No sign-in or account-changing control is offered in this state beyond what Task 012 already offers there. When no snapshot is eligible for either view, the existing `OfflineLaunch` screen is shown unchanged. In `offline-at-launch` the saved views make NO API call (Pantry, Shopping, Suggestions); the only network action is Try to reconnect (restore). A confirmed rejection is therefore observed only through restore (refused leads to `signed-out` and the purge) or after the state becomes `ready`; the machine ignores `SESSION_ENDED` and `READ_DENIED` in this state, and 013 does not change that. Test: no API port call is made while a saved view is shown in `offline-at-launch`.
- **AC3 (failure classification).** Given a saved or unsaved view, when a live load ends, then the snapshot is treated exactly per this table, each row a test:

  | Live outcome | Display | Snapshot |
  | --- | --- | --- |
  | Success | live data, no banner | replaced as a whole (AC5) |
  | `offline` failure, timeout | saved view if eligible (AC1, AC2), else existing No connection | kept |
  | Server error or any `unknown` failure other than `SessionRejectedError` (for example 5xx, a 429 answer, a malformed response) | saved view if eligible with the "Couldn't refresh" line (AC6), else the existing error with Retry | kept |
  | `SessionRejectedError` (the server refused a just-renewed token) | existing error with Retry; saved data NOT shown; credentials and session kept as in Task 012 | purged (confirmed rejection, T013-D1; AC15) |
  | `UNAUTHORIZED` (`expired` or `signed-out`), renewal refused, restore refused | existing session handling (sign-in screen with its message); nothing shown | purged (AC15) |
  | `FORBIDDEN` `NO_HOUSEHOLD` (`denied`) | existing needs-setup handling; nothing shown | purged (AC16) |

  A network failure or timeout never purges a snapshot and never changes the session state.
- **AC4 (saved-data banner, age, wording).** Given a saved view, then a banner is visible above the content that: names the data as saved on this device ("Saved on this device"); states its age with the exact local date and time it was saved; says in plain words that it may be out of date because another household member may have changed it; and says changes need a connection. Age wording: under one minute "just now"; under one hour "N minutes ago"; under 24 hours "N hours ago"; 24 hours or more "N days ago" and the added words "This is more than a day old" (T013-D8). The banner never uses the words "current", "latest", "up to date" (except in the negation "may be out of date"), "live" or "synced". The age is computed by the rule in T013-D5 (clock-skew safe).
- **AC5 (replacement on success).** Given saved data and a reachable network, when a load succeeds, then the display and the snapshot are both replaced as a whole by the server result (an item deleted on the server no longer appears; the saved time becomes the new load time; the banner disappears); nothing from the earlier snapshot is merged, kept, or recomputed. A snapshot is written only after the response has produced displayable rows (it is not written for a response that would show the plain error through `ViewBoundary`).
- **AC6 (refresh failure keeps the copy and says so).** Given a saved view, when the user taps Refresh, pulls to refresh, or Try to reconnect and the load fails, then the earlier snapshot stays (unchanged saved time) and the view says the refresh failed, distinctly for no connection ("Still offline. Showing what was saved on this device.") and for a server error ("Couldn't refresh. Showing what was saved on this device."); the second is announced as an alert, the first as a status. During the load the view shows the existing loading state, not the old data (T013-D3).
- **AC7 (no snapshot, offline).** Given no eligible snapshot (never saved, purged, expired, mismatched, corrupt) and no connection, then the existing No connection state with Retry is shown on that view; no data, placeholder row, or invented text is shown; the message does not claim anything was saved.
- **AC8 (saved empty vs nothing saved).** Given a snapshot taken when the pantry (or list) was empty, then the saved view shows the banner and "Your pantry was empty when it was last saved on this device." (list: "Your shopping list was empty ..."), which is different from AC7's state.
- **AC9 (loading).** Given any view with or without a snapshot, while a live load is pending, then the existing loading state and its announcement are shown; saved items are not rendered as if they were the result of that load, and no banner is shown until the load has failed (T013-D3). A load that exceeds the load budget (T013-D4) ends as a timeout under AC3.
- **AC10 (values preserved exactly).** Given a snapshot, then every displayed amount, unit, original-text string, confidence and uncertainty label, and ordering is exactly what the same response renders live through the same view model; the client computes no pantry quantity, deduction, shortfall, match, or substitution from saved data, and saved data is never an input to Suggestions or any calculation (rules stay in `packages/domain`). Test: render the same fixture live and from a snapshot and assert identical rows.

**Writes, scope fences**

- **AC11 (read-only).** Given any saved view, then it offers no control that changes inventory or the list, and says "Changes need a connection." Given a mobile write control is ever added before this task closes, then while offline or showing saved data it is disabled with that explanation, keeps any input already typed, and queues or applies nothing. The only mobile write, `account.bootstrap`, is never invoked from a saved view and never retried silently in the background by this task.
- **AC12 (Suggestions excluded).** Given the Suggestions API result, then nothing from it is written to device storage; offline, the Suggestions tab shows its existing No connection state. Test: after a successful Suggestions load the stored data contains no Suggestions payload.

**Reconnect and re-evaluation**

- **AC13 (reconnect from offline at launch).** Given `offline-at-launch` with a saved view, when the user taps Try to reconnect, then the app runs the existing restore. If it succeeds (a session), the session becomes `ready` and the views load live (AC5); if renewal is refused, the session becomes `signed-out` and the snapshots are purged (AC15); if it is still offline, the saved views stay with the Still-offline line (AC6). If the 60-second refresh cooldown (R-012-22) makes a retry report offline again, the saved views stay visible and the screen shows the existing hint "If this keeps failing, close and reopen the app." Reproducing the cooldown needs a real session and is Not run.
- **AC14 (age and bound re-evaluated while open).** Given a saved view on screen, when the snapshot's age passes exactly 7 days (fake clock: 7 days exactly is still eligible, 7 days plus one millisecond is expired, per AC21), then the snapshot is purged and the view shows the existing No connection state (AC7) without a restart, with no grace period (T013-D2). The expiry is scheduled for the exact moment the snapshot becomes ineligible while a saved view is displayed; eligibility is also checked on every read and render, when the app returns to the foreground, and on every Refresh, Retry, Try to reconnect and tab switch (T013-D10). If a timer is delayed by the platform, the next foreground or action check applies the same exact rule.

**Lifecycle, separation and purge (T013-D1, D2, binding baseline)**

- **AC15 (sign-out and session end).** Given sign-out (any network state), an ended or revoked session (`SESSION_ENDED`, `BOOTSTRAP_RESULT` `expired`, renewal refused, restore refused), or `signed-out-incomplete`, then all snapshots for this device are purged in the same transition (013 adds the snapshot purge to `RESTORED` `expired`, which today purges nothing; credential behavior there is unchanged) and never shown again; a purge failure is retried once and then reported through the same "signed out incompletely" path as credentials, and saved data is hidden regardless of whether the purge succeeded. Test for each session-ending path.
- **AC16 (permission denied, household change, account deletion).** Given `FORBIDDEN` `NO_HOUSEHOLD` (`READ_DENIED` to `needs-setup`; 013 adds the snapshot purge there, the session is kept as in 012), a bootstrap result or other server-confirmed household identity that differs from the snapshot's (`pantry.list` and `shopping.get` carry no household id; the binding is established at sign-in/bootstrap time, see Design obligation 1), or an account that was deleted (the server rejects it at the next contact under AC15), then the snapshots are purged and nothing is shown. Given the user was removed from or left the household while the device was offline, then the stale snapshot stays eligible only until the next server contact or 7 days (whichever is first) and is hidden and purged at the first contact that shows the removal (accepted residual risk R-013-9, bounded by T013-D2).
- **AC17 (user separation).** Given a snapshot saved by user A, when user B signs in on the same device (or any session whose user differs), then B can never read it: the snapshot is purged no later than the start of B's first successful load, B's first save replaces the whole record after the purge, and a test with two fake users proves B's read returns nothing even if purge is delayed.
- **AC18 (household separation).** Given a snapshot bound to household H1, when a server-confirmed household identity (the `account.bootstrap` result) is H2 (for example after re-provisioning), then it is not shown, and is purged. The cache is keyed so that one household's data cannot be reached through another's identity; no key or record contains an email address or display name.
- **AC19 (offline-at-launch identity proof, T013-D1 "match").** Given `offline-at-launch`, then saved data is shown only if the current user and household can be positively matched to the snapshot's from information that exists on the device without a server call. If the match cannot be proven (the local session yields no readable user, or the household cannot be established), then nothing is shown (existing OfflineLaunch screen) and the snapshots are NOT purged on that evidence alone (a hide, not a confirmed mismatch); a provable mismatch purges. How the match is obtained is a Design question with a hard stop: T013-S7 (see "Design obligations").

**Integrity, bounds, and storage**

- **AC20 (corruption and version mismatch).** Given a snapshot that is unreadable, truncated, not valid for its stated format, of an unknown or older/newer format version, or whose payload fails validation against the current response shape, then it is discarded, treated as no snapshot (AC7), never throws to the screen, never shows partial data, and is deleted on discovery. Test with: random bytes, a truncated record, a future version number, a record for another view, a record with missing binding fields.
- **AC21 (age and size bounds).** Given a snapshot, then: it is eligible while its age is at most 7 days (inclusive to the millisecond: 7 days exactly is eligible, 7 days plus one millisecond is purged); age is measured from the time of the last successful authenticated load of that same view (T013-D6), and neither a successful `account.bootstrap`, a token renewal, nor the other view's load extends it; the serialized size of one snapshot is at most 1 MiB and at most one snapshot per view and two per device exist (T013-D7); a response that would exceed the size bound is not saved, the live data is still shown, any older snapshot of that view is removed (so an older copy never masquerades as the newest), and nothing crashes. Test the exact boundaries.
- **AC22 (clock safety, T013-D5).** Given a device clock that moves backwards by more than 5 minutes relative to the snapshot's saved time, then the age cannot be trusted: the snapshot is treated as ineligible and purged. A backward move of up to 5 minutes shows "just now". A clock moved far forward makes the snapshot expire earlier (fail closed).
- **AC23 (backup exclusion and app-private).** Given a release build, then snapshots are stored in app-private storage and excluded from device and cloud backup and device-to-device transfer on both platforms, and no other app can read them. The native-configuration gate asserts what configuration can show (Android: the existing `configureAndroidBackup` / extraction rules in `app.config.ts` cover the storage location; iOS: the chosen store's documented backup class); runtime flags such as an excluded-from-backup file attribute are asserted by a unit test of the storage module. Design records the mechanism, encryption-at-rest decision and rationale; if the baseline cannot be met, T013-S4 fires. On-device confirmation is Not run (AC27). The existing secure-store key space and its sign-out purge are unchanged.
- **AC24 (concurrency with session changes).** Given a load that completes after the session epoch changed (sign-out, session end, another user signing in), then it writes no snapshot and shows nothing; given two loads of one view in flight, only the newest request's result is displayed and saved.

**Privacy, accessibility, evidence**

- **AC25 (privacy in logs and analytics).** Given any new code path, then no log line, error text, thrown message, crash report, analytics event, screenshot, fixture, or documentation contains REAL snapshot contents, tokens, emails, user or household identifiers, or item names (a real user's or household's data is never logged, stored in source, or sent to any sink); the synthetic user, household and item fixtures that the tests need are allowed and carry no real identifiers or content; the secret scan covers the new files (`node apps/mobile/scripts/secret-scan.mjs`), and a capture test (using synthetic markers as the snapshot content) fails if any console or error sink receives snapshot content during save, read, purge, corruption and failure paths.
- **AC26 (accessibility).** Given VoiceOver or TalkBack semantics (as far as automated tests can show): the saved-data banner is exposed as a status region that is announced politely when a saved view appears, with the age in the accessible text in words (not only an icon or color); a refresh failure on a saved view is announced (alert for a server error, status for still offline); "Try to reconnect", Refresh and Retry have labels and roles and a minimum touch target of 44 points; the banner is not conveyed by color alone and meets the contrast checks used in Task 012; text wraps at the largest dynamic text size without truncating the age or "may be out of date"; focus order is banner, then controls, then items. Manual VoiceOver and TalkBack remain R8 (accepted, never a pass).
- **AC27 (evidence labeling).** Given the traceability matrix and every evidence record for this task, then each row states its evidence type; results from fake storage, fake clock and fake session ports are labelled "unit/component evidence, not device evidence"; a real signed-in offline run (open the loaded tab, turn the network off, relaunch) is recorded Not run; no session injector, auth bypass, or fake signed-in build is added to produce it; US-2.5 stays open and Phase 2 acceptance-journey step 9 stays unsatisfied until a real signed-in session exists or a recorded founder decision accepts the limit.
- **AC28 (no regression, no boundary change).** Given the change, then the web unit, integration and Playwright suites and the Task 012 mobile suites pass unchanged; `apps/mobile` still imports no server-only code (bundle-graph and native-configuration gates pass); nothing changes under `packages/api`, `packages/domain`, `packages/database`, `apps/web`, or `packages/database/migrations`; migration 0011 stays free; the existing Task 012 state wording and tests for loading, empty, error, offline, denied and expired states keep passing, and any intended wording change in them, the machine purge additions, the rejected failure kind and the request timeout are listed in the Design/Implementation record.

### Screens and states (observable behavior; layout is Design's)

| State | Pantry / Shopping list shows | Suggestions / Account |
| --- | --- | --- |
| Loading, no snapshot | existing loading state | unchanged |
| Loading, snapshot exists | existing loading state (old data not shown) | unchanged |
| Live success | live data, no banner | unchanged |
| Empty live result | existing empty state | unchanged |
| Offline, eligible snapshot (`ready`) | saved view + banner + Retry (AC1, AC4) | Suggestions: existing No connection state |
| Offline, eligible snapshot (`offline-at-launch`) | saved view + banner + Try to reconnect (AC2) | Suggestions: No connection state; Account and sign-out not offered (unchanged from 012) |
| Offline, no eligible snapshot | existing No connection + Retry (AC7) | unchanged |
| Server error, eligible snapshot | saved view + "Couldn't refresh" alert (AC6) | unchanged |
| Server error, no snapshot | existing error + Retry | unchanged |
| `SessionRejectedError` (confirmed rejection) | existing error + Retry; saved data not shown and purged; session kept as in 012 | unchanged |
| Expired / revoked / signed out | existing sign-in screen with its message; nothing cached shown | unchanged |
| Permission denied / no household | existing needs-setup screen; nothing cached shown | unchanged |
| Snapshot older than 7 days, corrupt, mismatched, wrong version | treated as no snapshot (AC7, AC20) | unchanged |

### Data and API impact

- **Database, migration, RLS, server, API, web:** none. No table, column, procedure input or output, policy, grant, or migration changes. Migration 0011 stays free and is NOT reserved. No API contract owner is held or needed. Any need for one fires T013-S1.
- **New client-local storage (not an API or schema):** logically, one record per view holding the unmodified response, the time it was saved, a format version, and an opaque binding to the user and household (not an email or name). Mechanism, encoding, encryption at rest, and key derivation are Design decisions with a recorded rationale. No field exists whose only purpose is a future write queue.
- **Dependencies:** a storage module from the Expo SDK already in use would be an ordinary dependency, named at Design; anything needing native configuration beyond ordinary dependency addition fires T013-S6.
- **Compatibility:** a format version lets a later app release discard an older snapshot safely (AC20). Because the cache is read-only and replaced as a whole, there is no merge and no migration of cached data.

### Privacy and safety

- **Data class and authority:** the snapshot holds only data the signed-in user already receives for their own household (pantry and shopping contents, sensitive under `security-privacy.md`). The two privacy decisions the Intake queued, display when renewal cannot be confirmed and retention, were decided by the founder (T013-D1, T013-D2). Nothing else expands: the copy is local, bounded to 7 days and 1 MiB per view, app-private, excluded from backup, bound to one user and household, never sent anywhere, and purged on every session-ending path.
- **No founder trigger remains.** Privacy (retention, display) decided by T013-D1 and T013-D2; scope (read-only, no Suggestions) is the recorded Q-OFFLINE default; cost $0; no external provider, term, or account; no destructive, production or release action. Founder-level triggers that would reappear are listed as T013-S1 to S7 (a new decision is needed only if one fires).
- **Authorization boundary does not move.** Every live read is authorized on the server for the current household; the snapshot is a convenience copy, never a source of truth or an authorization decision. Offline, the only protection is the device (secure storage, app-private data) and the bounds above, which is why D1 requires a positive user and household match and why a confirmed rejection hides and purges.
- **Stale data safety:** inventory and list data can be wrong after another member's change; AC4 and AC6 make that visible; saved data feeds no calculation, deduction, shortfall, substitution, purchase, invitation, or sharing (AC10, AC11, AC12). AI is not involved.
- **Logging:** AC25. **Lost or shared device:** see R-013-9 and R-013-12.

### Decisions

Founder decisions are approved and recorded exactly above (T013-D1, T013-D2). Ordinary choices below are documented defaults, not founder decisions; none expands scope, privacy, cost, or an external contract.

| ID | Choice | Default and reasoning |
| --- | --- | --- |
| T013-D1 | Offline-at-launch display rule | **Founder-approved 2026-10-18**, text under "Founder decisions" |
| T013-D2 | Retention | **Founder-approved 2026-10-18**, text under "Founder decisions" |
| T013-D3 | Saved data while a live load is pending | Not shown (loading state first); saved data appears only after the load fails. Reason: showing old data first risks a stale value read as current; the cost is a short wait. Revisit only by a new Specification amendment |
| T013-D4 | Load budget before a load counts as a timeout | A load not finished within 15 seconds of its start ends as a timeout (offline outcome). Design may choose a different bound up to 20 seconds, never unbounded. Reason: D1 treats timeout like network failure, so it must exist and be finite |
| T013-D5 | Age and clock rule | Age = now minus the device-clock time stored when the snapshot was saved. Negative by up to 5 minutes counts as zero ("just now"); more than 5 minutes backwards = untrustworthy = purge; far-forward expires early. Reason: an offline device has no trusted time, and failing closed protects the 7-day bound |
| T013-D6 | What "last successful authenticated sync" means | Per view: the time of the last successful authenticated load of that view. Not extended by bootstrap, token renewal, or the other view. Reason: the strictest honest reading of D1/D2; the banner's age is then true for the data shown |
| T013-D7 | Size and count | 1 MiB per snapshot, one snapshot per view, two per device, one user and household at a time. Reason: far above a household list, small enough to bound crash and storage risk; exceeding it is "not saved", not an error |
| T013-D8 | Strong age wording | From 24 hours the banner adds "This is more than a day old". Reason: a plain visual step for older data without a new state |
| T013-D9 | `SessionRejectedError` | Treated as a confirmed server rejection under T013-D1: saved data is hidden and the snapshots are purged. Task 012 credential and session behavior is preserved (the session is kept, no sign-out); the cache purge is independent of it. Reason: the server answered by refusing a just-renewed token, and D1 says any confirmed rejection hides and purges (Portfolio PM ruling PM-1; the earlier "unconfirmed" exception is withdrawn) |
| T013-D10 | Re-evaluation | Exact-expiry check (no grace period) while a saved view is displayed, plus on every read and render, on foreground, and on Refresh/Retry/Try to reconnect/tab switch (Portfolio PM ruling PM-2) |
| T013-D11 | One account at a time on a device | A different user's sign-in purges any earlier snapshot before the first save. Reason: simplest separation rule that satisfies AC17 and AC18 |
| T013-D12 | Offline-at-launch controls | Pantry, Shopping list and Suggestions tabs (making no API calls) plus Try to reconnect; no Account or sign-out (not available in 012's offline-at-launch either). A "clear saved data" control is not added (R-013-12). Reason: scope |
| T013-D13 | Hosted Verification | N/A, rationale for Technical Lead approval: no database, API, server, or web change, so `phase-gates.md` rule 6 does not forbid N/A. If any appears, T013-S1 fires and the read-only hosted minimum applies |

### Migration delegation line

**Not applicable: no migration is expected, and any migration fires T013-S1. No development migration approval is delegated or needed for this task; migration 0011 is not reserved and no API contract owner is assigned.** (Equivalent to "not delegated: founder approves" if a migration ever appears.)

### Split triggers (unchanged from Intake; T013-S1 to T013-S8 stay binding)

Additions by Specification: **T013-S9** (a new trigger): the offline-at-launch user and household match (AC19) can only be satisfied by storing a new class of identifier or by weakening the secure store, or by any Task 012 change to the session machine beyond adding the saved-data outcome, the snapshot purge on `RESTORED` `expired` and `READ_DENIED` (AC15, AC16), and the two listed client changes (a rejected failure kind and a request timeout): stop for the Technical Lead; if it needs a privacy expansion, it is a founder decision.

### Design obligations (handed to Gate 3; not designed here)

1. Source of the current user and household for AC19 without a server call (what the secure local session exposes after an elapsed token; where the household id comes from at a `ready` launch that skipped `bootstrap`); if impossible, report T013-S7/S9 instead of weakening AC19. Household binding exists only if a server-confirmed household id is available at save time (`account.bootstrap` is the only source; it does not run on a `ready` launch from a stored session and the id is not persisted today), so AC1 (`ready`, offline) shares this dependency. If the household id must be persisted to bind snapshots, that is the T013-S9 case: record it as the only new identifier and show why it is not a privacy expansion, or ask the founder.
2. Storage mechanism, encryption at rest, backup exclusion mechanism per platform, and the rationale (AC23); the dependency, if any (T013-S6).
3. How the offline-at-launch machine state renders the tabs (a Task 012 change limited to adding the saved-data outcome), and that the load budget (T013-D4) exists on the real client.
4. The test seams: storage port, clock port, session/user port, and the log-capture test (AC25).
5. Two Task 012 file changes are implied and must be listed in the Design record: `ApiFailure` gets a rejected kind so `SessionRejectedError` is distinguishable and can trigger the snapshot purge without any session-state change (AC3; today `mapApiError` returns `unknown`), and the client gets a request timeout (T013-D4; none exists today). Both are allowed by T013-S9 and AC28 as listed exceptions.
6. Whether the slice fits T013-S8 (one new storage module plus the two screens' hooks and the saved-data state), else split.

### Risks (Intake risks R-013-1 to R-013-8 stand; changes and additions)

| ID | Risk | Severity | Disposition |
| --- | --- | --- | --- |
| R-013-5 | Offline-at-launch interplay shows data to a user whose session is invalid | Medium | Resolved to a rule by T013-D1: shown only for a matched user and household within 7 days and no confirmed rejection; residual in R-013-9 |
| R-013-9 | A user removed from the household, a revoked session, or a deleted account stays offline and still sees saved data until the next server contact or 7 days | Medium | Accepted by T013-D1 and T013-D2 as the cost of offline reading; a `SessionRejectedError` is a confirmed rejection and purges (T013-D9); bounded by 7 days; hidden and purged at first contact (AC16). The founder approved the rule, so no new decision |
| R-013-10 | The offline-at-launch user and household match cannot be proven from local data | Medium | Fail closed (AC19): nothing is shown; a Design obligation with stop T013-S7/S9 |
| R-013-11 | Device clock changes defeat the 7-day bound | Low | Fail-closed rule T013-D5 (AC22); cannot be fully solved offline |
| R-013-12 | No user control to clear saved data from the offline-at-launch screen (sign-out is not offered there in 012) | Low | Accepted; data is bounded to 7 days and removed at the next contact or sign-out; a clear control is a candidate follow-up |
| R-013-13 | R-012-22 (refresh cooldown) makes Try to reconnect report offline for up to 60 s | Medium (carried) | Saved views stay visible with the existing hint (AC13); reproduction needs a real session: Not run |
| R-013-14 | Backup exclusion and app-private storage are asserted by configuration only, not seen on a device | Medium | Configuration gate (AC23) plus Not run on device; closes only with a real device inspection |
| R-013-15 | Two members' views of the same list diverge in what they read offline | Low | By design; AC4 states it |

### Traceability

**Roadmap and story.** Roadmap Phase 2 P1 "Mobile client (Expo) consuming the same typed API; offline cache of pantry and list" (`product/roadmap.md`, 012 delivered the mobile half); US-2.5 "use the app on my phone and still view my pantry and list with poor connectivity" (`product/user-stories.md`; 013 is the offline half: AC1 to AC10, AC13, AC14); `phase-2-plan.md` Task 013 and Q-OFFLINE (read-only default: AC11, AC12); `architecture/overview.md` "Offline and synchronization" (cache only; queued mutations are explicitly not built here); `quality-strategy.md` "State and failure requirements" (offline, error, loading, empty: AC1 to AC9; concurrency: AC24) and the Mobile row (cache staleness, writes disabled, recovery on reconnect: AC4, AC11, AC13); `security-privacy.md` "Mobile sessions" (secure credential storage unchanged; lifecycle: AC15 to AC19). Phase 2 acceptance-journey step 9 ("on the phone, the user signs in, sees the pantry and list with the network off, with a stale/offline message and writes disabled") maps to AC2, AC4, AC11 and is UNSATISFIED until a real signed-in session exists (Deferred-1, Deferred-2).

**Planned evidence (QA owns the final matrix; every row is unit/component/configuration evidence, not device evidence, per AC27).**

| AC | Planned evidence |
| --- | --- |
| AC1, AC2 | Screen and hook tests with a fake clock and fake storage/session/auth ports in each state (`ready` offline, `offline-at-launch`); per-view independence |
| AC3 | One test per row of the classification table, including `SessionRejectedError` (hides and purges, session kept), 429, malformed response, timeout |
| AC4, AC26 | Banner text and age-bucket table tests (0 s, 59 s, 1 min, 59 min, 23 h 59 min, 24 h, 6 d 23 h, 7 d), forbidden-word test, role/label/target-size/contrast/largest-text checks reusing the 012 accessibility harness |
| AC5, AC6, AC9 | Hook tests: replace-as-a-whole, failure keeps snapshot and time, loading not showing old data, announcements |
| AC7, AC8 | State tests for no snapshot and saved-empty |
| AC10 | Identical-rows test (live versus snapshot), no domain import into the cache module |
| AC11, AC12 | Control inventory test; storage content test after a Suggestions load |
| AC13, AC14 | Reconnect outcomes with a fake restore; fake-clock expiry at the exact moment (7 days eligible, +1 ms purged, no grace) while displayed, plus a delayed-timer case |
| AC15 to AC19 | Per-path purge tests (every session-ending event and `purged: false`), two-user and two-household tests, identity-proof-fails test |
| AC20, AC21, AC22 | Corruption/version table, exact 7-day, 1 MiB and 5-minute boundaries |
| AC23 | Native-configuration gate assertions for the chosen mechanism; Not run on a device |
| AC24 | Epoch/race tests |
| AC25 | Console/error sink capture test, secret scan over new paths |
| AC27, AC28 | Matrix labeling review; `pnpm check`, `pnpm test`, `pnpm build` with both mobile gates, Playwright unchanged, no-change-under-server-paths diff check |

### Test plan

- **Unit (mobile Jest, no device):** pure snapshot rules with injected clock/storage/session ports: eligibility, age buckets, clock rule, size bound, version/corruption handling, binding checks, replacement, retention on failure, purge on every session-ending path, key separation. Add boundary and two-user tests as required by `quality-strategy.md`.
- **Component/hook:** Pantry and Shopping screens in each state of the table above, with the 012 accessibility harness.
- **Integration (existing harness):** the session controller with a fake auth port driving restore, bootstrap, sign-out, and refused renewal, asserting the cache effects.
- **Configuration/gates:** the native-configuration gate extended for backup exclusion; the bundle-graph gate; the ESLint guards; the secret scan.
- **End-to-end:** the web Playwright suite stays unchanged. No mobile end-to-end exists without a session.
- **Not run (recorded, never a pass):** any real signed-in simulator, emulator or device offline run (open a loaded tab, network off, relaunch); backup exclusion confirmed on a device; VoiceOver and TalkBack (R8); the R-012-22 cooldown reproduction; Hosted Verification (N/A under T013-D13).

### Gate 2 self-check (Product/UX Designer; the Technical Lead is the approver)

- Every criterion has an ID and is given/when/then, with loading (AC9), empty (AC8), offline (AC1, AC2, AC7), stale (AC4, AC14, AC21), error (AC3, AC6), permission-denied (AC16), expired/revoked (AC15), corruption/version (AC20), user and household separation (AC17, AC18), sign-out and deletion purge (AC15, AC16), accessibility (AC26), size and age bounds (AC21, AC22), backup exclusion (AC23), and evidence labeling (AC27).
- No founder trigger is open; none was created by this Specification.
- No schema, API, server, or web change; migration 0011 free; no contract owner; no code written.

## Design/Architecture (Gate 3, Technical Lead, 2026-10-18)

Drafted from `main` at `103ed039335b7a3da021a7b8298111f68b740cac` (Gate 2 closed by PR #28, `main` CI run 39117423724 success) on branch `task-013-design`. Docs only: no product code, dependency, schema, API, server, web or migration change; no provider, account or credential; no claim of real signed-in device evidence (Not run). Authority: the standing PM delegation (it authorizes this Design phase and routine reviews and corrections; it does not authorize Implementation, a migration, provider setup or a release). The Specification above is unchanged; no criterion needed an amendment.

Evidence labels: **Verified** (read from the repository code, an installed package's source or types on 2026-10-18, or a vendor page), **Design** (a choice made here), **Unverified** (needs a device, a real session or a build; carried to a named later check). Vendor pages used (accessed 2026-10-18; facts paraphrased, none copied): Android "Back up user data with Auto Backup" (`developer.android.com/identity/data/autobackup`), Android "File-based encryption" (`source.android.com/docs/security/features/encryption/file-based`), Apple "File System Programming Guide, File System Basics" (`developer.apple.com/library/archive/documentation/FileManagement/Conceptual/FileSystemProgrammingGuide/FileSystemOverview/FileSystemOverview.html`), Apple Platform Security "Data protection classes" (`support.apple.com/guide/security/data-protection-classes-secb010e978a/web`), Expo "FileSystem" (`docs.expo.dev/versions/latest/sdk/filesystem/`), Expo "SecureStore" (`docs.expo.dev/versions/latest/sdk/securestore/`), Expo "Crypto" (`docs.expo.dev/versions/latest/sdk/crypto/`). Apple QA1719 (`developer.apple.com/library/archive/qa/qa1719/_index.html`) returned only its title to the fetch tool, so no claim here rests on it.

### 1. Result in one page

| Question | Result |
| --- | --- |
| User and household binding (obligation 1) | **The user id is read locally; the household id is persisted once, as a one-way tag, at the only moment the server confirms it.** User: a new `AuthPort.localIdentity()` reads `user.id` from the session record that auth-js keeps in the existing secure store, with no server call; auth-js keeps that record when a refresh fails retryably, so it works in `offline-at-launch` with an elapsed token (Verified in `GoTrueClient` 2.118.0). Household: `account.bootstrap` is the only source; its `householdId` is today discarded. Design persists, at bootstrap success only, one small binding record in the secure store: SHA-256 tags of the user id and household id plus the cache's AES key. This is the **only new persisted identifier** (T013-S9 case); it is judged not a privacy expansion (section 3.4) and goes to the Portfolio PM audit for confirmation. If that audit disagrees it becomes a founder decision and Gate 3 does not pass |
| Fail closed | Any missing piece (no readable session, no binding record, locked keystore, tag mismatch, failed decryption) shows nothing. Only a **provable** mismatch purges; an unprovable match only hides (AC19) |
| Storage (obligation 2) | `expo-file-system` (an ordinary SDK 58 package, already in the lockfile as a dependency of `expo`; becomes a direct dependency) writing to `Paths.cache/sp-cache-v1/`, one file per view. Cache directory chosen because it is documented as excluded from backup on both platforms. Snapshots are additionally AES-256-GCM encrypted with `expo-crypto` (already a direct dependency), the key held in the secure store. No new native configuration (T013-S6 does not fire; a gate proves it) |
| Backup | iOS `Library/Caches`: not backed up (Apple). Android `getCacheDir()`: always excluded from Auto Backup and device transfer (Android). Cost: the OS may evict the cache; that is a safe "no snapshot". Direct iPhone-to-iPhone migration is not documented either way: Unverified, carried in R-013-14 |
| Expiry (obligation 3, AC14, AC21, AC22) | Injected clock; eligible while age is at most 604 800 000 ms; +1 ms is expired; more than 5 minutes backwards is untrusted and purged. Eligibility is evaluated at render, so an ineligible snapshot is never drawn even if a timer is late. A timer is armed for the exact first ineligible millisecond plus a bounded re-check tick; foreground and every action re-check |
| Rejected failures (PM-1, AC3) | `ApiFailure` gains `{ kind: "rejected" }` for `SessionRejectedError`. The load handler purges snapshot files and hides saved data; the session, credentials and machine state are untouched |
| Timeout (T013-D4) | 15 s per API call, enforced inside `createAuthedFetch` (abort plus a race), mapped to the existing `NetworkError`, hence `offline` |
| Offline at launch | Pantry and Shopping tabs render from memory with no API call; Suggestions is switched off; no Account button; "Try to reconnect" dispatches the existing `RETRY_LAUNCH` |
| Hooks | `useResource` gains an options bag (`enabled`, `onFailure`, `onSuccess`) and a user-initiated flag on `reload`; a new `useSavedResource` composes it for Pantry and Shopping. Suggestions keeps plain `useResource` (AC12) |
| Slice fit (T013-S8) | One new storage module (`src/cache/`), the two screens' hooks, the saved-data components, and the Task 012 changes the Specification itself lists. Fits as one change with an ordered commit series and a numeric tripwire (section 11). Not split |
| Founder triggers | None open. The one judgment call (the persisted tag record) is stated for audit, not asked of the founder, because it is not a privacy expansion on the facts in section 3.4 |
| Hosted Verification | N/A (T013-D13), nothing forces S1 |

### 2. Architecture

#### 2.1 Components

```mermaid
flowchart LR
  subgraph UI["Screens and hooks (apps/mobile/src)"]
    PS["PantryScreen / ShoppingScreen"]
    USR["useSavedResource"]
    UR["useResource (options bag)"]
    RV["ResourceView + SavedBanner"]
    NAV["RootNavigator (saved tabs at offline-at-launch)"]
  end
  subgraph CACHE["src/cache (new)"]
    SVC["SavedDataService (memory, generation, subscribe)"]
    POL["policy.ts (pure: age, eligibility, wording)"]
    COD["codec.ts (envelope, validators, size)"]
    STO["snapshot-store.ts (ports: files, cipher, clock)"]
    NAT["native-bindings: expo-file-system, expo-crypto AES"]
  end
  subgraph SESSION["Task 012 session layer"]
    CTL["SessionController (bind, purge)"]
    MAC["session-machine (purgeSnapshots effect)"]
    AUTHP["AuthPort.localIdentity (new)"]
    SS["secure store: sp.auth.v1.* plus binding record"]
  end
  API["AllowedApi (4 procedures, unchanged)"]
  PS --> USR --> UR --> API
  USR --> SVC
  RV --> POL
  NAV --> SVC
  SVC --> STO --> NAT
  SVC --> POL
  STO --> COD
  CTL --> SVC
  CTL --> AUTHP --> SS
  MAC --> CTL
  SVC --> SS
```

#### 2.2 Modules (all new files under `apps/mobile/src/cache/` unless stated)

| File | Role | Pure? |
| --- | --- | --- |
| `policy.ts` | Constants (`MAX_AGE_MS = 604_800_000`, `BACKWARD_TOLERANCE_MS = 300_000`, `MAX_SNAPSHOT_BYTES = 1_048_576`), `classifyAge(savedAt, now)`, `ageLabel(ageMs)`, `nextWakeMs(savedAt, now)`, banner and failure-line text constants (Specification wording, AC4 and AC6) | Yes |
| `codec.ts` | Envelope type (`v`, `view`, `savedAt`, `userTag`, `householdTag`, `payload`), `encodeEnvelope`, `decodeEnvelope`, per-view structural validators `parsePantry` and `parseShopping` (return the typed payload or `null`), `utf8Length` | Yes |
| `snapshot-store.ts` | `createSnapshotStore({ files, cipher, clock })`: `save`, `read`, `remove`, `removeAll`, `sweep`; serial queue so a purge and a save cannot interleave; atomic write (temp file then `move` with `overwrite`) | Ports only |
| `service.ts` | `SavedDataService`: in-memory eligible snapshots, `generation` counter, identity evaluation, `bind`, `beginLoad`, `saveIfCurrent`, `purge(scope)`, `peek`, `subscribe`, `prepareLaunch`, `sweep`, `reevaluate` | Ports only |
| `ports.ts` | `Clock`, `FilesPort`, `CipherPort`, `DigestPort`, `BindingStore`, `IdentitySource` interfaces | Types |
| `native-bindings.ts` | The only importer of `expo-file-system`; builds `FilesPort` over `Paths.cache` and `CipherPort` over `expo-crypto` AES | Native |
| `src/features/use-saved-resource.ts` | Hook for Pantry and Shopping | React |
| `src/features/SavedBanner.tsx` (or in `ui/components.tsx`) | Banner, failure line, reconnect control | React |
| `src/features/use-saved-clock.ts` | Wake scheduling and foreground re-check | React |

Reused unchanged: `AllowedApi`, `mapApiError` (plus one kind), `ViewBoundary`, `Message`, `Button`, `Heading`, `List`, `Row`, `announce`, the view-models `pantryRows` and `shoppingRows` (AC10: a snapshot is rendered by the same functions as a live response), the Task 012 test harness (`test/support/harness.tsx`, `fake-secure-store.ts`), the precedent of a plain keystore item beside the chunk store (`PROVIDER_HINT_KEY`).

### 3. Positive user and household binding (obligation 1; AC16 to AC19)

#### 3.1 Where each identity comes from

| Moment | User id | Household id | How the match is proven | Server call? |
| --- | --- | --- | --- | --- |
| Save time (after a successful live load, state `ready`) | `AuthPort.localIdentity()` | The binding record written at the last `account.bootstrap` success | `userTag(localIdentity) == binding.u`; the snapshot is stamped with `binding.u` and `binding.h` | No |
| `ready` launch that skipped bootstrap (stored, unexpired token; machine goes straight to `ready`) | Same | Same record, persisted by an earlier bootstrap | Same | No |
| `offline-at-launch` (renewal could not reach the server; the local access token may be elapsed; `getSession()` returns no session) | Same: reads the stored record directly, not through the library | Same | Same, plus decryption with the key in the binding record and the snapshot's own tags | No |
| Fresh sign-in or "Try again" or "Set up again" | `localIdentity()` after sign-in | The `account.bootstrap` result `{ householdId }` (server-confirmed) | `bind` compares with any existing record: a different user or household purges all snapshots before the new record is written (AC17, AC18) | Bootstrap already runs |

#### 3.2 `AuthPort.localIdentity()`

`localIdentity(): Promise<{ userId: string } | null>` is added to `AuthPort` (`auth/ports.ts`) and implemented in `createSupabaseAuthPort` (`auth/supabase-port.ts`). It reads `AUTH_STORAGE_KEY` through a new **read-only** `ChunkStore.peekItem(name)` (same finite key space and chunk layout, but it never deletes anything and never changes `chunks.unavailable`; the existing `getItem` is destructive when a chunk is missing, `secure-chunk-store.ts` `getItem` calls `removeAll`, and a read racing auth-js's `setItem` slot switch would otherwise delete a freshly rotated session: review finding TL-1/TL-14), parses the JSON, and returns `user.id` only when it is a non-empty string of at most 64 characters; anything else is `null`. It returns no token, email or other field and never throws. A read that throws, a missing chunk, or a meta/chunk set caught mid-rotation returns `null` (fail closed, no mutation). A concurrency test runs `setItem` (slot switch and old-slot delete) while `peekItem` runs and asserts nothing is deleted and the final stored session is intact.

Why this works offline (Verified): in `@supabase/auth-js` 2.118.0 `__loadSession` returns `session: null` plus the error when a refresh fails, but `_callRefreshToken` removes the stored session only for non-retryable errors (`!isAuthRetryableFetchError`); a retryable failure leaves the record in storage. `restore()` maps that case to `offline`. **Narrowing (review TL-2):** this holds for network errors, 5xx and the 8 s timeout. Task 012's `isRetryable` also counts HTTP 429 as retryable, but auth-js's retryable set does not include 429, so a 429 on refresh with an elapsed access token makes auth-js remove the stored record; `localIdentity()` is then `null` and nothing is shown (fail closed), and the session ends at the next call. AC2/AC3 wording that lists 429 as an offline-like outcome therefore holds for a live API 429 with a valid token but not for a 429 on the refresh path; this is recorded as an implementation note on AC2/AC3, not a criterion change, with a `localIdentity` test for the removed-record case. So in `offline-at-launch` the record is present and readable even though the library will not hand it out. The same reader is used in `ready`, so there is one identity source, not two.

Why not the access-token `sub`: it needs a JWT decode of a token the app must not parse for identity (ADR 0004 spirit) and tells nothing more than `user.id`. Why not `getUser()`/`getSession()`: they call or depend on the server.

Coupling risk (R-013-19): the record format is auth-js's stored `Session` (its `user.id` is part of the documented `Session` type). A test writes a session through the real supabase-js client and the real chunk store with a stub fetch (the pattern of `test/supabase-adapter.test.ts`) and asserts `localIdentity()` returns that user's id, and another asserts it returns `null` for a record without a user. A library upgrade that changes the format fails the first test, and the code fails closed meanwhile.

#### 3.3 The binding record

One plain secure-store item `sp.auth.v1.binding` (letters, digits, dots, hyphens only; same store and options as the provider hint `sp.auth.v1.provider`, so `WHEN_UNLOCKED_THIS_DEVICE_ONLY`): JSON `{ v: 1, u, h, k }` where `u = SHA-256(hex)("sp.cache.v1.user:" + userId)`, `h = SHA-256(hex)("sp.cache.v1.household:" + householdId)` (via `expo-crypto`'s digest, as `crypto-shim.ts` already does) and `k` is the base64 AES-256 key (section 4.3). About 160 characters, far under the historical 2048-byte item limit (Verified: Expo SecureStore page). It is written by the controller only when `account.bootstrap` succeeds and `localIdentity()` returns a user; a failed write only disables caching for this session (nothing is shown or saved without a record) and never fails the bootstrap or the sign-in.

`BindingStore` lives in `auth/` (lint: `expo-secure-store` stays in `src/auth/`). `purgeAll()` in `secure-chunk-store.ts` gains the one key, so every credential purge path (sign-out, `SESSION_ENDED`, expired bootstrap, `ensureFreshInstall` mismatch) also removes the binding; the key space stays finite and purge-complete, and a test extends the existing purge test to prove the new key is deleted and that nothing existing is weakened.

`BindingStore.read()` returns a tri-state: `absent`, `unavailable` (the keystore threw, e.g. a locked device) or a record. `sweep` and `bind` case 1 act only on `absent`; `unavailable` hides and changes nothing (review TL-5, AC19).

`bind(userId, householdId)` (the only writer; it takes the bootstrap effect's epoch and checks `controller.epoch === effect.epoch` and state `setting-up` both before and after the write, deleting the record if the check fails, so a sign-out during bootstrap cannot leave an orphan record and key: review TL-6):

1. No existing record: remove every snapshot file (their owner cannot be proven), generate a new AES key, write the record.
2. Existing record, same tags: keep the key and snapshots, rewrite nothing.
3. Existing record, user or household tag differs: bump the generation, remove all snapshots, generate a new key, write the record. This is the AC17 rule (user B) and the AC18 rule (household H2).

Lifetime of the record: from bootstrap until the next credential purge (`RESTORED expired`, `SESSION_ENDED`, expired bootstrap, sign-out, fresh-install mismatch). A snapshot purge that fails sets a persisted-in-memory `dirty` flag that forces `bind` case 1 (remove files, new key) the next time, so leftover files can never be revived by a later same-user bind (review TL-13). It is deliberately not tied to snapshot expiry: a session can run for weeks without a bootstrap, and a record that vanished at 7 days would turn the cache off for every long-lived session.

#### 3.4 Why the persisted tag record is not a privacy expansion (T013-S9 determination)

The determination below is the Technical Lead's, for the Portfolio PM audit to confirm. If the audit judges it a privacy expansion, it is a founder decision and Gate 3 stays open.

- **No new data class.** The household id already reaches the device in the `account.bootstrap` result (held in memory, then dropped). The user id is already persisted in the keystore session record. `security-privacy.md` classifies inventory and shopping contents as the sensitive data; an identifier of the same household whose full contents the snapshot already holds adds no information about any person.
- **Opaque and one-way.** Only SHA-256 tags are stored, never the raw household id and never an email or name (AC18). 122-bit random ids make the tags non-reversible in practice.
- **Device-local, app-private, never transmitted.** It sits in the platform secure store (this-device-only class) beside the existing session record. It is not logged, not in analytics, not in fixtures with real values, and not exposed to any API (AC25 capture test).
- **Bounded by the session.** ~~Purged on every credential purge and on `READ_DENIED`; it does not outlive the session it describes.~~ **Corrected 2026-10-19 (split closeout, supersedes the struck words; the original is kept for audit):** purged on every credential or session purge (purge scope `all`); on `READ_DENIED` only the snapshot files are purged and the binding and key are kept until a credential/session purge or the next bootstrap comparison (T013-D21, Design 6.2); it does not outlive the session it describes. See "Split closeout record".
- **Stricter than the credentials it sits beside.** It never weakens the existing key space (one added key, deleted by `purgeAll`).
- The same record holds the cache's AES key. This is a new persisted secret, and the record lives as long as the session (weeks) while a snapshot lives at most 7 days; both facts are stated openly (review TL-8). The key is this-device-only, protects only the cache, and deleting the record makes every leftover ciphertext unreadable (section 4.3), so it strengthens purge. It is device-local key material, not a new data class and not shared.
- **Exit condition for Gate 3:** the Portfolio PM audit records an explicit ruling on this section. A durable decision of this kind is also recorded at Implementation as a Proposed ADR (0005, mobile offline cache storage and binding) and as a "Mobile sessions" bullet in `security-privacy.md`; both are in the section 11 doc list.

#### 3.5 Fail-closed table

| Condition | Shown | Purge | Test |
| --- | --- | --- | --- |
| `localIdentity()` is `null` (locked keystore, unreadable or malformed record) | Nothing (existing `OfflineLaunch` at offline launch) | No (a hide, AC19) | identity-proof-fails |
| No binding record (never bootstrapped since install, upgrade from a Task 012 build, record write failed, record deleted) | Nothing; no save | No | no-binding |
| `userTag(localIdentity) != binding.u` (another user is signed in) | Nothing | Yes, snapshots and record (provable mismatch) | two-user |
| Snapshot tags differ from the binding record | Snapshot discarded | Yes, that file | tag-mismatch |
| AES-GCM authentication fails (wrong key, tampering, wrong view or tags in the associated data) | Discarded as corrupt (AC20) | Yes, that file | corruption table |
| Bootstrap returns another household | Nothing | Yes, all | household-change |

Known limits, recorded as R-013-16: the household binding is exactly as fresh as the last bootstrap, because `pantry.list` and `shopping.get` carry no household id (Verified: both use `householdProcedure` and return rows only). A household change that the device never learns about, and that does not produce `FORBIDDEN NO_HOUSEHOLD`, would be saved under the old tags. Phase 2 has one household per user and no invitation or membership flow, so the only server-side change a device can see is `NO_HOUSEHOLD` (purge plus re-bootstrap compare). A device upgraded from a Task 012 build has no binding until its next sign-in or "Set up again", so caching starts then; calling bootstrap on launch to heal it would break Task 012 AC1/AC3 and is S9, so it is not done.

### 4. Storage, encryption at rest, backup exclusion (obligation 2; AC20 to AC23; T013-S4, S6)

#### 4.1 Mechanism and dependency

Choice: files written with `expo-file-system` (the current object API: `Paths.cache`, `Directory`, `File.write`, `File.text`, `File.size`, `File.move` with `overwrite`; Verified in the installed 58.0.9 types and source). `expo-file-system@58.0.9` is in `pnpm-lock.yaml` already as a dependency of `expo`; Implementation runs `expo install expo-file-system` to make it direct (`~58.0.9`). It is an ordinary Expo SDK package, not a third-party one, with no new account, cost or term. Its config plugin (which would add `READ/WRITE_EXTERNAL_STORAGE` and iOS file-sharing keys) is **not** added to `plugins`; the introspected configuration before the change has no file-system permission, and `READ/WRITE_EXTERNAL_STORAGE` are already in `blockedPermissions`. The Task 012 native-configuration gate therefore must pass unchanged (section 4.5). Two checks are Implementation entry conditions because the gate only sees the introspected config (review TL-9, QA-5): (a) show with `expo-modules-autolinking resolve` (or the equivalent) that `expo-file-system` is already autolinked through `expo`, or list the exact native diff; (b) extend the merged-manifest check on a built APK to assert the library's FileProvider and `<queries>` entries (permissions are already covered). Until a build exists these two are Not run.

Rejected alternatives:

| Alternative | Why not |
| --- | --- |
| `expo-secure-store` for the payload | A snapshot may be up to 1 MiB; the Task 012 chunk layout is 512 units with a 12-chunk key space (about 6 KiB). A thousand-chunk layout would multiply keychain items, writes and crash states, and risk the credential key space |
| `expo-sqlite` (with encryption) | Encryption needs SQLCipher, a config-plugin build option: native configuration churn, T013-S6 |
| Community AsyncStorage | Third-party native module, not an Expo SDK package, unencrypted |
| Files under `Paths.document` | Included in iOS backups and Android Auto Backup by default; exclusion needs either an iOS file attribute that `expo-file-system` does not expose (Verified: no backup API in the installed package or on the Expo page) or Android XML rules (config churn) |
| JS-memory only | Survives nothing; defeats the task |

#### 4.2 Location and per-platform backup exclusion

Directory: `Paths.cache` + `/sp-cache-v1/`; files `pantry.snap`, `shopping.snap`, plus `*.tmp` transients. Never `Paths.document` or `Paths.bundle` (a lint selector forbids those member accesses in `apps/mobile`).

| Platform | What the cache directory is | Backup behavior (vendor statement) | Device-to-device |
| --- | --- | --- | --- |
| iOS | The app context's cache directory, which is `Library/Caches` by Expo's documented meaning (the module's Swift source returns `appContext.config.cacheDirectory`; that it is the `NSCachesDirectory` location is **Unverified** until a device inspection) | Not backed up by iTunes or iCloud; the system may delete it on rare low-disk occasions, never while the app runs, and clears it on a restore (Apple File System Programming Guide) | Not documented for direct iPhone-to-iPhone migration: **Unverified** (R-013-14) |
| Android | The app's cache directory (Expo: "can be deleted by the system when the device runs low on storage"); that it is `getCacheDir()` is **Unverified** until a build is inspected | `getCacheDir()` is always excluded from Auto Backup, even against an include rule; D2D uses the same defaults except where `device-transfer` rules say otherwise, and the cache directory is excluded (Android Auto Backup page) | Excluded by the same documented default |

Costs accepted: the OS or the user ("Clear cache") may remove the snapshots. That is indistinguishable from "never saved" (AC7), shows nothing wrong, and never shows stale data. It lowers offline availability only after rare low-storage events or a manual clear, which the 7-day retention makes a reasonable trade for a documented backup exclusion without native configuration.

#### 4.3 Encryption at rest

Two layers, chosen so that backup or file extraction alone reveals nothing and purge can be enforced cryptographically:

1. **Platform layer (Verified).** App files are encrypted by the platform: iOS Data Protection class C (protected until first user authentication) is the default for third-party app data (Apple Platform Security); Android requires file-based encryption on devices launching with Android 10 or later, app storage being credential-encrypted (Android FBE page). This protects a powered-off or locked-and-rebooted device. It is not sufficient alone: after first unlock, any process able to read the app container can read the files, and class C is weaker than the `WHEN_UNLOCKED_THIS_DEVICE_ONLY` class the tokens use.
2. **Application layer (Design).** Each snapshot file holds one AES-256-GCM sealed blob (`expo-crypto` `aesEncryptAsync`, 12-byte IV, 16-byte tag, combined and base64-encoded). The 256-bit key (`AESEncryptionKey.generate`) is created at `bind`, stored only in the binding record in the secure store, and never written to a file. Associated data is `"sp.cache.v1|" + view + "|" + u + "|" + h`, so a ciphertext copied to another view, user or household fails authentication. `expo-crypto` is already a direct dependency (Apple nonce, digest); its AES API is documented for iOS and Android, is included in Expo Go, and needs no config plugin or permission (Expo Crypto page; the AES types were read in the installed 58.0.6). Cost: roughly 37 percent file growth from base64 and one extra async call per read or write at 1 MiB or less.

Effects: (a) a file lifted from a backup, a device copy or a cache dump is unreadable without the this-device-only keystore item; (b) deleting the binding record is a **crypto-shred** of every snapshot, which is what makes a failed file deletion safe (section 6.4); (c) the existing credential key space is untouched apart from one added key.

Residuals (R-013-17): a process that can read both the app container and the keystore (a rooted or jailbroken device, or the unlocked app itself) reads the data; that is the same exposure the displayed screen has. The key's protection class is the keystore's, so the cache is not weaker than the tokens' neighbors. Hermes and native behavior of the AES module is Unverified until a build runs it (Not run); the storage module is tested with a Node-crypto-backed `CipherPort` fake that is real AES-GCM, so tamper, wrong-key and associated-data cases are proven in unit tests, but not the native module.

#### 4.4 Size bound and write discipline

- `snapshot size` is the UTF-8 byte length of the plaintext envelope JSON. At most 1 048 576 bytes is saved; 1 048 577 is not (AC21). On an oversized response the live data is still shown, any older file for that view is removed, and nothing throws.
- The sealed file for a maximum snapshot is `4 * ceil((1 048 576 + 28) / 3) = 1 398 140` bytes of base64 text. Reads first check `File.size`; a file above that, or an unknown size, is deleted as corrupt without being read (bounds memory use on a damaged cache).
- Encode path (review TL-10): UTF-8 JSON string to bytes through a hand-written `utf8Encode`/`utf8Length` (no `Buffer`; Hermes differs), bytes to `aesEncryptAsync` (which takes binary or base64 input), combined sealed bytes to base64 text. Peak memory is about three copies of 1 MiB (string, bytes, sealed), accepted because of the cap.
- Write: seal, write `<view>.tmp`, then `move` to `<view>.snap` with `overwrite: true`. A crash leaves the old file or a stray `.tmp`; a `.tmp` is never read and is removed by `sweep`. A truncated or partial `.snap` fails authentication and is deleted on discovery (AC20).
- At most two `.snap` files; the directory is created on first save.

#### 4.5 What the configuration gate asserts versus the storage-module test

| Property | Asserted by | Evidence type |
| --- | --- | --- |
| No new introspected permission, usage key, entitlement or file-sharing key from adding `expo-file-system` (S6; library-manifest content is covered only by the merged-manifest check on a built APK, Not run until a build) | `scripts/native-config-check.cjs` on the introspected config, unchanged allow-lists (any new key fails); new negative fixtures for `UIFileSharingEnabled`, `LSSupportsOpeningDocumentsInPlace` and `android.allowBackup: true` | Configuration |
| `expo-secure-store` keeps `configureAndroidBackup: true`, so the binding and key are not auto-backed up | New explicit gate assertion on the plugin entry | Configuration |
| `expo-file-system` is not in `plugins` | New gate assertion (its plugin adds Android storage permissions) | Configuration |
| Files go to `Paths.cache` only, never `Paths.document` or `Paths.bundle` | Adapter-wiring unit test of `native-bindings.ts` against a mock `expo-file-system` (proves argument shapes, not native behavior) (directory URI equals the cache path; document and bundle never touched) plus an ESLint selector test in `packages/config` | Unit |
| The directory is removed whole on purge | Storage test with the fake `FilesPort` | Unit |
| The OS exclusion itself (iOS Caches, Android cache dir) | Vendor documentation only; no repository check can show it | Not run on a device (R-013-14) |

### 5. Exact seven-day expiry (obligation 3; AC14, AC21, AC22; T013-D2, D5, D10)

- **Clock port.** `Clock = { now(): number }` (epoch milliseconds, default `Date.now`). All eligibility code takes `now` as a parameter; nothing reads `Date` directly (a lint selector bans `Date.now()` and `new Date()` in `src/cache/` outside the default clock binding).
- **`savedAt`** is `clock.now()` when a live response is accepted for saving, stored inside the sealed envelope.
- **Rule** `classifyAge(savedAt, now)`: `age = now - savedAt`.

| Age | Result |
| --- | --- |
| `age < -300 000` ms | `untrusted`: purge that file (more than 5 minutes backwards, AC22) |
| `-300 000 <= age < 0` | eligible, age shown as zero ("just now") |
| `0 <= age <= 604 800 000` | eligible (7 days exactly is eligible) |
| `age > 604 800 000` | `expired`: purge (7 days plus 1 ms) |

  Far-forward clocks make the age large, so the snapshot expires early (fail closed). No grace period exists in the code or the schedule.
- **Never draw an ineligible snapshot.** `SavedDataService.peek(view, now)` re-classifies on every call and returns `null` for `untrusted` or `expired`; screens call it during render with the injected clock, so a late timer cannot cause a draw past the limit. Purge is then queued as an effect of that `null`.
- **Exact-expiry schedule** (`use-saved-clock.ts`, while a saved view is displayed): `nextWakeMs(savedAt, now) = min(savedAt + MAX_AGE_MS + 1 - now, msUntilNextAgeLabelChange, 300 000)`, floored at 1. At each wake the hook re-reads `clock.now()`, re-classifies, updates the age text, and re-arms. The first term fires at the first millisecond that is ineligible (no grace). The second keeps the age text true; the third (5 minutes, the backward-tolerance window) bounds how long a clock jump can go unnoticed on screen. `setTimeout` limit: the largest delay is 7 days (604 800 001 ms), under the 2^31-1 ms ceiling of the timer API.
- **Delayed timers.** React Native timers do not run while the app is suspended. A late fire executes the same handler with the real `now`; the render-time check already hid the snapshot, and foreground (`AppState` becomes `active`) calls `service.reevaluate()` before the next render. Test: fake clock jumps 8 days with the timer unfired; the view shows No connection on the next render with no timer callback.
- **Checks at every action**: on read, render, foreground, Refresh, Retry, Try to reconnect, pull to refresh and tab focus (each calls `reevaluate()`).
- **Backward clock** while displayed: the next wake or action sees `age < -300 000` and purges; up to 5 minutes backwards keeps the view and reads "just now".
- **Test determinism (review QA-3).** The fake `Clock` is bound to Jest modern fake timers (`jest.setSystemTime`), one time source. `use-saved-clock.ts` takes an injectable `AppStatePort`. Required tests: the pure `nextWakeMs` table; a component test where **only timer advancement** (no re-render trigger) flips the view and deletes the file (proves the timer works); a separate late-timer test (clock jumps 8 days, no timer fires, next render and `reevaluate()` hide it); an assertion that the delay armed at the last wake before expiry is the exact `+1 ms` term. Long runs use targeted `advanceTimersByTime` to the next wake and flush microtasks for async disk reads.
- **Retention independent of sign-in state.** `sweep()` runs at startup (before the session restore) and at foreground: it removes any `.tmp`, any file when the binding store reports `absent` (never when it reports `unavailable`), and any file that is expired, untrusted or unreadable. T013-D2's "after 7 days purge it" therefore holds even when the app is signed out or the session never restores.

### 6. Failure classification, purge, and the epoch guard (obligation 5; AC3, AC15, AC16, AC24; PM-1)

#### 6.1 The rejected failure kind

`ApiFailure` gains `{ kind: "rejected" }` (`api/errors.ts`). `mapApiError` returns it for a bare `SessionRejectedError` and for a `TRPCClientError` whose `cause` is one (the batch link wraps errors thrown by the fetch wrapper, exactly as it does for `NetworkError`). Evidence of the need (Verified): today `SessionRejectedError` falls through to `{ kind: "unknown" }`, and the existing tests assert `unknown` for plain errors but none for `SessionRejectedError`.

Every consumer of `ApiFailure.kind` is handled: `use-resource.ts` (announces the plain error text, no machine event), `ResourceView.tsx` (renders the same plain error with Retry as `unknown`), `bootstrapFailure` in `session-controller.ts` (`rejected` becomes `"failed"`, the same result `unknown` gave, so setup behavior is unchanged). Task 012 credential and session behavior is preserved: no sign-out, no machine event, credentials kept (`createAuthedFetch` is unchanged in this respect).

#### 6.2 Where each outcome purges (the AC3 table, mapped to code)

| Live outcome | Display | Code path | Snapshot effect |
| --- | --- | --- | --- |
| Success | live, no banner | `useSavedResource` load wrapper: `data = await api...`; the view model runs once to prove displayable rows; then `service.saveIfCurrent(view, data, token)` (not awaited before the data is shown) | replaced as a whole (AC5) |
| Malformed response (view model throws) | saved view with the "Couldn't refresh" line if eligible, else the existing error with Retry | the wrapper converts the throw into an `unknown` failure (review QA-2), so it follows the `unknown` row and nothing is saved | kept |
| `offline` (NetworkError, TypeError, 15 s deadline) | saved view if `peek` is non-null, else the existing No connection | `ResourceView` display derivation | kept |
| `unknown` | saved view plus "Couldn't refresh" line if eligible, else the existing error | same | kept |
| `rejected` | plain error with Retry; saved data not shown | `onFailure(failure)` in `useSavedResource` calls `service.purge("snapshots")` before the state is set, and both views are hidden through the service subscription | files and memory purged; binding and key kept (the session and household are not refuted); session untouched |
| `expired`, `signed-out` | existing sign-in screen | existing `SESSION_ENDED` dispatch; the controller's `purge` effect now also runs `service.purge("all")` (and `RESTORED expired` emits `purgeSnapshots` with scope `all`) | all purged |
| `denied` | existing needs-setup screen | existing `READ_DENIED`; the machine now adds the `purgeSnapshots` effect with scope `snapshots` | snapshot files purged; binding kept until the re-bootstrap compares household |

A network failure or timeout never calls `purge` and never dispatches an event.

#### 6.3 Session-machine and controller changes (the only ones; T013-S9 list)

- `SessionEffect` gains `{ type: "purgeSnapshots"; scope: "all" | "snapshots" }`. `reduce` adds it with scope `all` to `RESTORED` with `expired` (today: no effect, credentials already removed by the library; the binding record and key must not outlive the session, review TL-4) and with scope `snapshots` to `READ_DENIED` from `ready` (today: no effect; the session is kept, so the credential `purge` effect is **not** used there). No state, event or transition is added or changed otherwise. `RESTORED` with `none` still emits nothing: `restore()` returns `none` when the keystore is merely unreadable, which is not a confirmed rejection (hide only; `sweep` and `bind` bound the leftovers).
- `SessionController` takes a `SnapshotLifecycle` (`bind`, `purge`) as a constructor argument. Effect handlers: `purge` (used by `SESSION_ENDED` and the expired bootstrap) runs `auth.purge()` then `snapshots.purge("all")`; `purgeSnapshots` runs `snapshots.purge(effect.scope)`; `bootstrap` on success runs `snapshots.bind(...)` before dispatching `BOOTSTRAP_RESULT` ok (errors swallowed, section 3.3); `signOut` starts `snapshots.purge("all")` first, awaits `auth.signOut()`, and sets `purged = authPurged && snapshotsPurged` in `SIGN_OUT_DONE`, so a snapshot purge failure surfaces through the existing `signed-out-incomplete` message (AC15).
- `AuthPort` gains `localIdentity()`. `RestoreResult`, the events and the state shapes are unchanged, so every existing machine test keeps passing; new tests cover the two added effects and the absence of any other change.

#### 6.4 Purge semantics and failure handling

`service.purge(scope)`: (1) bump `generation`, clear memory and set `dirty` synchronously, before any awaited call, so nothing can be drawn from this instant (hide before delete; `dirty` clears only after step 3 succeeds); (2) for scope `all`, delete the binding record, which makes every remaining ciphertext unreadable (crypto-shred); (3) remove the cache directory; steps 2 and 3 each retry once. A residual file after a failed step 3 is unreadable (no key) and removed by the next `sweep`. A failed step 2 is the only unsafe case; it reports `false`, which the sign-out path turns into `signed-out-incomplete`, and on the other paths the session-ending purge of credentials is what ends access. Saved data is hidden regardless of purge success (the hide is step 1, in memory). Test: injected failures at each step and path.

#### 6.5 Epoch and generation guard (AC24)

`beginLoad(view)` captures `{ generation, epoch: controller.epoch, userTag, seq }`, where `seq` is a per-view monotonic sequence number (review TL-3, QA-1). `saveIfCurrent` writes only if, at write time, `seq` is not older than the newest started or saved sequence for that view (a slower, older load can never overwrite a newer snapshot), `generation` is unchanged, `controller.epoch` equals the captured epoch, the session state is still `ready`, and `localIdentity()` still hashes to the captured user tag. A load that completes after a sign-out, a session end, a purge or a user switch writes nothing and its result is not displayed (the `request` counter in `useResource` drops superseded results from display, and `seq` does the same for saving, because the save runs before that check). Tests: sign-out, user switch and purge each racing a pending load; two deferred loads resolved newer-then-older leave the newer rows and `savedAt` stored; a sign-out during `setting-up` leaves no binding record.

### 7. Request timeout, offline at launch, hooks, components, accessibility (obligations 3 and 5; AC1, AC2, AC6, AC9, AC13, AC26)

#### 7.1 Request timeout (T013-D4)

Design value: **15 000 ms**, inside the Specification's 15 to 20 s bound. `createAuthedFetch` (`api/client.ts`) wraps its whole body, token read, first send, any refresh and the retry, in one deadline: an `AbortController` is linked to `init.signal` and aborted at the deadline, and the wrapper also races the work against a timer so a `fetch` that ignores abort still ends. At the deadline it throws the existing `NetworkError`, which `mapApiError` maps to `offline` (timeout is not an auth rejection). Constructor option `requestTimeoutMs` (default 15 000) is the test seam (fake timers). A `settled` flag set at the deadline suppresses a late `onSessionLost` or refresh outcome from that call (a timeout never changes session state, AC3; a real refusal is re-detected by the next call), and the timer is cleared on success. It applies to all four procedures including `account.bootstrap`; that is an intended Task 012 change (a hung bootstrap now ends in `setup-failed` with "offline", whose retry is idempotent), listed in section 11. Verified today: no timeout exists on this path (`createAuthedFetch` has none; only `supabase-port.ts` has `within()` for auth reads).

#### 7.2 `useResource` extension and `useSavedResource`

Decision: **extend `useResource` minimally, then compose.** `useResource(load, loadingText, readyText, options?)` gains `options = { enabled?: boolean; onFailure?: (f: ApiFailure) => void; onSuccess?: (data: T) => void }` and `reload(opts?: { user?: boolean })`. Defaults reproduce today's behavior exactly (Suggestions and every existing test are unaffected). `enabled: false` makes the hook return `{ status: "failed", failure: { kind: "offline" } }` without calling `load`; flipping `enabled` to true triggers the load (used when a reconnect succeeds and the state becomes `ready`). A new hook was rejected because it would duplicate the request-counter, announcement and session-event logic that AC24 and the existing tests rely on.

`useSavedResource(view, load, texts)` (Pantry and Shopping only):

- `mode`: `live` when the session state is `ready`; `saved-only` when it is `offline-at-launch`, or `booting` while a reconnect attempt is in flight (section 7.3). `enabled = mode === "live"`.
- Wraps `load` to take a token, run the validator, and call `saveIfCurrent`; save errors are swallowed (a failed save must not hide live data).
- Exposes `saved = useSnapshot(view)` (a `useSyncExternalStore` over the service, re-classified with the clock at render), `snapshotStatus` (`unknown` until the disk read completes, so a fast offline failure shows the loading state instead of flashing No connection; then `none` or `present`), `stillOfflineLine` and `failureLine`.
- `useSnapshot` returns a referentially stable object per `(savedAt, status)` (a `useSyncExternalStore` requirement); purge of an ineligible snapshot runs in `useEffect`, never in render (review TL-11).
- Display derivation is one pure function `deriveView(state, saved, snapshotStatus, mode, userInitiated, reconnecting)` returning one of `loading | live | saved | saved+offlineLine | saved+errorLine | offline | error`, unit-tested as a table that mirrors AC3 and the Screens-and-states table, including `reconnecting` (shows loading) and malformed response with and without a snapshot.

The failure line appears only after a user-initiated Refresh, pull to refresh, Retry or Try to reconnect (AC6); the automatic first failure shows the saved view and Retry only (AC1).

#### 7.3 Offline-at-launch rendering (obligation 3; AC2, AC13, T013-D12; Specification G2-2)

- When the machine enters `offline-at-launch`, a small `LaunchSaved` coordinator (in `src/cache/`, subscribed to the controller) calls `service.prepareLaunch()`: `localIdentity()`, the binding record, and both snapshot reads, producing `{ status: "preparing" | "none" | "some" }`. `RootNavigator` shows the existing `LaunchScreen` while `preparing`, the existing `OfflineLaunchScreen` when `none` (both views ineligible, AC2), and the same `TabsScreen` component under the `Tabs` route when `some`.
- In `saved-only` mode no API call is made by any tab: Pantry and Shopping have `enabled: false`; Suggestions is given `enabled: false` through the same option (its screen reads the session state), so it renders its existing No connection state. A test installs spies on all four procedures and asserts zero calls while a saved view is shown (G2-2, AC2).
- No Account button (`ResourceView` gets `showAccount={false}` in this mode); no sign-in or account-changing control. Each saved view shows "Try to reconnect" (a button labelled that way) which dispatches the existing `RETRY_LAUNCH`.
- During the retry the machine is in `booting`. `LaunchSaved` records that a reconnect started (transition `offline-at-launch` to `booting`); while `booting` and that flag is set and the preparation result is `some`, the navigator keeps the Tabs route mounted instead of switching to `LaunchScreen`, and the views show the existing loading state (D3). When the machine returns to `offline-at-launch`, the views show the "Still offline. Showing what was saved on this device." status line (AC6) and the existing hint "If this keeps failing, close and reopen the app." (AC13; the cooldown R-012-22 cannot be told apart, so the hint follows every failed reconnect, as `OfflineLaunchScreen` already shows it unconditionally). If restore succeeds the state becomes `ready`, the same `Tabs` screen stays mounted, `enabled` flips to true and the views load live and replace the snapshot; if renewal is refused the machine goes to `signed-out` and the `RESTORED` `expired` effect purges. The sign-in screen replaces the tabs, so nothing cached is shown.
- **Saved-only controls and re-evaluation (review TL-7).** In `saved-only` mode `ResourceView` takes `savedOnly`: Refresh, Retry and pull to refresh all become Try to reconnect (`RETRY_LAUNCH`), so no control is dead (this covers Suggestions and a view without a snapshot). `some` is derived from the service subscription, not computed once: if both snapshots expire or are purged while displayed, `RootNavigator` returns to `OfflineLaunchScreen` (AC2 rule). `prepareLaunch` is idempotent: it keeps the current result while re-evaluating, so re-entering `offline-at-launch` never flashes `LaunchScreen`. The reconnecting flag is derived from the controller's previous state tag (kept in the service, not a second source of machine state).
- Tests with the 012 `renderApp` harness and a fake `AuthPort` returning `offline` then `session`, `offline` again, and `expired`: assert the saved rows are on screen first, then flush effects and advance more than 15 s and assert zero calls on all four procedures and zero `getAccessToken`/`refresh` calls, repeat after a tab switch, with a `ready` negative control that does call the API; assert `LaunchScreen` is never rendered and the same Tabs instance and state persist across `offline` to `booting` to `offline` and to `ready` (review QA-9, QA-10).

#### 7.4 Saved-data components (AC4, AC6, AC8, AC11, AC26)

- `SavedBanner`: a container built on the existing `Message` pattern (a polite live region, no alert role; `announce(text, "polite")` once when it first appears, which is how the 012 views announce on iOS), a leading text mark ("Saved:" so it is never color only), and one accessible text block assembled by `policy.ts`: "Saved on this device", the exact local date and time (an injected formatter), the age in words, the may-be-out-of-date sentence, "Changes need a connection.", and from 24 hours "This is more than a day old". It never uses the forbidden words (AC4); a test scans every generated string.
- Failure lines reuse `Message`: `kind="status"` for still offline, `kind="alert"` for "Couldn't refresh" (announced assertively).
- Controls: Refresh and Retry/Try to reconnect use the existing `Button` (44 pt minimum target from `theme.ts`). Focus order is banner, controls, items by render order; text wraps (no fixed heights; the 012 largest-text test is extended).
- Saved-empty states use the AC8 wording and are distinct from the AC7 No connection state.
- No write control exists in any saved view (AC11); the rendered-tree inventory test lists every pressable and asserts the set.

### 8. Authorization and privacy model, log seam, secret scan (AC8, AC10, AC25)

- **Authorization.** No procedure, table, grant, policy or migration is added (Verified: no file under `packages/` or `apps/web` is in the change list). Every live read is still authorized by the server for the current household; a snapshot is saved only from an authorized response and read only after a local identity match. The cache is never an authorization decision and offline protection is the device plus the bounds (7 days, 1 MiB, the tag match, encryption).
- **Logging.** The cache code never calls `console.*`, never builds an error message from data, and throws only typed errors with constant messages (`SnapshotStorageError`, no path, no payload). Catch blocks return `null` or `false`. Seam: `test/support/log-capture.ts` spies on every `console` method and on `ErrorUtils`/`global.reportError` when present, runs save, read, purge, corruption, oversize, mismatch and failure paths with **synthetic markers** (item names such as `SYNTH-ITEM-9f2c`, ids such as `SYNTH-USER-1`) in both payload and identity fixtures, and fails if any sink received any marker or the key material. Sinks include the mocked `announce` calls, `process` unhandled rejections and the `.message` of every typed error; markers are also fed through the random-bytes, truncated and oversize paths (a native `JSON.parse` error can echo input); the fake cipher exposes the generated key for the check; and an ESLint selector bans `console` in `src/cache/` (review QA-11). A deliberately failing fixture proves the capture fires (the 012 `Q7` pattern).
- **Secret scan.** `node apps/mobile/scripts/secret-scan.mjs` already scans `apps/mobile` through `git ls-files`, so new files are covered once added; Implementation records the run, and a test asserts that `src/cache/` files are in the scanned set. No fixture contains a real identifier (AC25, PM-3).
- **Not logged elsewhere.** Analytics and crash SDKs remain absent (T013-S5).

### 9. Split-trigger check (T013-S1 to S9)

| Trigger | Verdict | Basis |
| --- | --- | --- |
| S1 server, API, schema, RLS, web | Not fired | No change outside `apps/mobile`, `packages/config` (lint), `pnpm-lock.yaml`, docs. The binding needs no server field (it uses the existing bootstrap result) |
| S2 offline writes | Not fired | No write path; AC11 inventory test |
| S3 Suggestions or dietary data | Not fired | `suggestions.list` is not persisted (AC12); only `pantry.list` and `shopping.get` pass through `saveIfCurrent` |
| S4 outlives session, leaves device, new data class, backup, third party | Not fired | Cache directory excluded from backup; encrypted; binding purged at credential purge; no new data class (3.4); no third party |
| S5 paid or external service, vendor SDK | Not fired | `expo-file-system` and `expo-crypto` are Expo SDK packages; no account, cost or term |
| S6 native configuration beyond ordinary dependency addition | Not fired at configuration level | `expo-file-system` plugin not added; introspected config baseline (2026-10-18) shows only `INTERNET` and the seven blocked permissions and the gate must pass unchanged. The gate cannot see library manifests, so the autolink check and merged-manifest extension of section 4.1 are entry conditions; any new key, permission, entitlement, FileProvider or query that is not already covered STOPS Implementation |
| S7 lifecycle unprovable without a real session | Not fired | Every path is driven through fake ports and the real reducer/controller; no injector or bypass. Real-device runs remain Not run, which is an evidence limit, not S7 |
| S8 more than one reviewable change | Not fired, with a tripwire | One new storage module; Pantry and Shopping hooks; the saved-data components; the Task 012 changes the Specification lists (obligations 3 and 5, AC15, AC16). Section 11 has the file list and a numeric tripwire |
| S9 new class of identifier, weakened secure store, or machine change beyond the listed ones | Not fired on the facts; judgment flagged | The only new identifier is the tag record (3.4); the secure store gains one key and loses nothing; the machine change is exactly the `purgeSnapshots` effect on two transitions. `AuthPort.localIdentity`, the rejected kind, and the timeout are the listed or port-level changes |

### 10. Testability: every criterion mapped to a seam and an evidence type

All rows are **unit/component/configuration evidence, not device evidence** (AC27). Proposed test files are under `apps/mobile/test/`; QA owns the final matrix and names exact tests. "Seams" are the ports of section 2.2: `Clock` (fake with `advance`), `FilesPort` (in-memory, with failure and byte-corruption injection), `CipherPort` (Node-crypto AES-GCM), `DigestPort`, `BindingStore` (fake secure store, existing `fake-secure-store.ts`), `AuthPort.localIdentity` (fake), the real `reduce` and `SessionController`, jest fake timers, and `AppState` mock.

| AC | Test seam and fixture | Proposed test file | Type |
| --- | --- | --- | --- |
| AC1 | `renderApp` harness, fake auth `ready`, fake API rejecting with a network error, seeded service; asserts banner, items, Retry; per-view independence (Pantry saved, Shopping not) | `saved-views.test.tsx` | Component |
| AC2 | Fake auth `offline`; seeded snapshots; spies on all four procedures assert zero calls; Suggestions shows No connection; no Account button; both ineligible shows `OfflineLaunch` | `saved-launch.test.tsx` | Component |
| AC3 | One test per table row driven through `useSavedResource`: success, offline, 15 s timeout (fake timers), 500, 429, malformed, `SessionRejectedError` (purge, session state unchanged, no event), `UNAUTHORIZED`, `NO_HOUSEHOLD` | `saved-failure-table.test.tsx`, `api-client.test.ts` | Component, unit |
| AC4 | `policy.ts` age table (0 s, 59 s, 60 s, 59 min, 23 h 59 min, 24 h, 6 d 23 h, 7 d), forbidden-word scan, wording constants | `cache-policy.test.ts` | Unit |
| AC5 | Seeded snapshot, live success with changed rows; snapshot and view replaced; item removed on server disappears; oversize and not-displayable (view model throws) not saved | `saved-views.test.tsx`, `cache-service.test.ts` | Component, unit |
| AC6 | User-initiated reload fails offline and with 500; snapshot and `savedAt` unchanged; status versus alert announcements | `saved-views.test.tsx` | Component |
| AC7, AC8 | No snapshot, empty snapshot states and wording | `saved-views.test.tsx` | Component |
| AC9 | Loading state shown while pending; no banner; `snapshotStatus unknown` shows loading, not No connection | `saved-views.test.tsx` | Component |
| AC10 | Same fixture rendered live and from a snapshot, rows deep-equal; static check that `src/cache/` imports no `@smartpantry/domain` | `saved-views.test.tsx`, `cache-boundaries.test.ts` | Component, unit |
| AC11 | Rendered-tree control inventory; `account.bootstrap` not called from a saved view | `saved-views.test.tsx` | Component |
| AC12 | After a successful Suggestions load, the fake `FilesPort` and binding store contain no Suggestions payload | `saved-views.test.tsx` | Component |
| AC13 | Fake restore sequences `offline` then `session`; `offline` again (hint shown); `expired` (purged, sign-in); tabs stay mounted through `booting` | `saved-launch.test.tsx` | Component |
| AC14 | Fake clock and timers: displayed at 7 d minus 1 ms; at exactly 7 d eligible; +1 ms expired and purged without a restart; late timer (clock jumps 8 d, timer unfired) never drawn; foreground and action re-checks | `saved-expiry.test.tsx`, `cache-policy.test.ts` | Component, unit |
| AC15 | Reducer: `RESTORED expired` and `READ_DENIED` emit `purgeSnapshots`; controller: each path (`SESSION_ENDED`, expired bootstrap, sign-out with and without network, `purged:false`, snapshot purge failure retried once then `signed-out-incomplete`) leaves nothing readable | `session-machine.test.ts`, `cache-lifecycle.test.ts` | Unit |
| AC16 | `READ_DENIED` purge keeps the session; bootstrap with another household purges; stale-snapshot residual is documented not tested as safe | `cache-lifecycle.test.ts` | Unit |
| AC17 | Two fake users: B reads nothing even with purge delayed (tag mismatch); B's first save replaces everything | `cache-service.test.ts` | Unit |
| AC18 | H1 snapshot, bootstrap returns H2: hidden and purged; no key or record contains an email or name (scan of fake store contents) | `cache-service.test.ts` | Unit |
| AC19 | `localIdentity` null, no binding, locked keystore: nothing shown and no purge; provable mismatch purges; a real supabase-js plus chunk-store test proves `localIdentity` returns the id for a stored record after a retryable refresh failure | `cache-identity.test.ts`, `supabase-adapter.test.ts` | Unit |
| AC20 | Random bytes, truncated file, future and old version, other view's file, missing tags, wrong key, tampered ciphertext, wrong associated data, payload failing the validator, oversize file by `File.size`: each discarded and deleted, never thrown to the screen | `cache-store.test.ts`, `cache-codec.test.ts` | Unit |
| AC21 | Exact boundaries: 1 048 576 saved, 1 048 577 not and older file removed; 7 d and 7 d + 1 ms; per-view age not extended by bootstrap, renewal or the other view; two files maximum | `cache-store.test.ts`, `cache-policy.test.ts` | Unit |
| AC22 | -300 001 ms untrusted and purged; -300 000 ms eligible "just now"; far-forward expires | `cache-policy.test.ts` | Unit |
| AC23 | Gate assertions of section 4.5 (permission and plist allow-lists unchanged, `configureAndroidBackup` retained, `expo-file-system` plugin absent, negative fixtures); storage-module test that the directory is `Paths.cache`; lint selector test. Backup exclusion on a device: Not run | `guards.test.ts` (gate tests live there, not in `config.test.ts`), `native-bindings.test.ts`, `@smartpantry/config` test | Configuration, unit |
| AC24 | Load pending while sign-out, user switch, purge; only newest request saved and shown | `cache-lifecycle.test.ts`, `saved-views.test.tsx` | Unit, component |
| AC25 | `log-capture` over every path with synthetic markers; failing-fixture proof; secret scan covers `src/cache/` | `cache-privacy.test.ts`; secret-scan run | Unit |
| AC26 | Role, label, state, 44 pt target and contrast checks via the 012 accessibility harness; announce-call assertions with priority; largest-text wrap test; focus order by tree order. Manual VoiceOver and TalkBack remain R8 | `accessibility.test.tsx` (extended) | Component |
| AC27 | Matrix labeling review at QA; no injector exists (static check that no file under `src/` exports a session setter used outside tests) | QA record | Review |
| AC28 | `pnpm check`, `pnpm test`, `pnpm build` (both mobile gates), web Playwright unchanged; `git diff --name-only` shows no path under `packages/api`, `packages/domain`, `packages/database`, `apps/web`, `packages/database/migrations`; the listed wording or test changes (rejected kind, timeout, machine effects) are recorded | CI, Closure record | Configuration |

Test-seam rules added by the reviews (binding for Implementation and QA):

- **Content scans (QA-4).** Files are ciphertext, so AC12 and AC18 scans spy on the plaintext given to `CipherPort.seal` (or decrypt with the fake key) and assert on the envelope; assert the file set is exactly `pantry.snap` and `shopping.snap`; assert the raw binding record holds only tags and the key, using Suggestions and email markers.
- **Fake `FilesPort` (QA-7).** Supports `failNext(op, n)`, `deferNext(op)`, a call log and byte tampering, to test purge during an in-flight save, sweep during a save, failure at each purge step (hide still holds; `purged:false` gives `signed-out-incomplete`; retry exactly once).
- **Purge rows (QA-15).** Each path is a table row: the effect list from the real `reduce`, then the real `SessionController` outcome on a fake store holding two snapshots and a binding; assert files and binding are deleted, `RESTORED none` purges nothing, `READ_DENIED` keeps the session and the binding.
- **Identity (QA-14).** The real-client test writes a stored session with an elapsed `expires_at` and a retryable refresh failure; assertions that `null` identity, no binding and a locked keystore purge nothing (files and binding still present); a wrong id is a negative control.
- **Timeout (QA-8).** In `api-client.test.ts` with fake timers: 14 999 ms succeeds, 15 000 ms throws `NetworkError`; an abort-ignoring fetch still ends; a slow refresh counts toward the 15 s; the timer is cleared on success; a late refresh or `onSessionLost` does not dispatch. AC1 and AC9 timeout rows are labelled a composite of client unit plus hook component test.
- **Text (QA-12).** The date formatter is injected and asserted against a fixed output; the age table asserts exact strings with the plural rule ("1 minute ago", "2 minutes ago", floor rounding, 6 d 23 h is "6 days ago") defined in `policy.ts`; the forbidden-word scan uses word boundaries and covers every generated string including failure lines.
- **Boundaries (QA-13).** Add the 0 and -1 ms neighbours; a size envelope of exactly 1 048 576 UTF-8 bytes built with multi-byte characters and a pinned `savedAt`; 1 048 577; the read cap of 1 398 140 bytes and +1; per-view age not moved by bootstrap, renewal or the other view's save.
- **Labels (QA-16, QA-17).** AC26 rows are static semantics checks (no `numberOfLines`, no fixed height, tree order, token contrast, 44 pt read from rendered style), not screen-reader evidence; announce priority is asserted (polite for banner and still-offline, assertive for the error alert). The AC27 "no session setter" item is a QA review item, not a test.
- **Native adapters (QA-6).** `native-bindings.test.ts` is labelled "adapter wiring against a mock, not native evidence" and requires `jest.mock('expo-file-system')` because the package is not yet a direct dependency. The validators get a type-level assignability test against `PantryList` and `ShoppingResult` and a read-set test using a recording proxy (TL-12).
- **Hosted Verification N/A (QA-18).** Justified; the closure record notes that the timeout and rejected kind change real transport only checked by stub fetch, and that the 15 s deadline now also covers `account.bootstrap`.

The real signed-in offline run, backup exclusion on a device, native AES and file-system behavior (including Hermes), VoiceOver and TalkBack, the R-012-22 cooldown, and the merged-APK manifest extension until a build exists remain **Not run**.

### 11. Task 012 file changes, implementation order, and the slice tripwire (obligation 5, 6)

Production changes in Task 012 files (all listed here so Implementation and QA can diff against this list):

| File | Change |
| --- | --- |
| `api/errors.ts` | `rejected` kind; `mapApiError` maps `SessionRejectedError` (bare and as `cause`) |
| `api/client.ts` | `requestTimeoutMs` deadline in `createAuthedFetch` |
| `auth/ports.ts`, `auth/supabase-port.ts` | `AuthPort.localIdentity()` and its implementation |
| `auth/secure-chunk-store.ts` | `BINDING_KEY`; `purgeAll()` deletes it; read-only `peekItem` |
| `auth/session-machine.ts` | `purgeSnapshots` effect on `RESTORED expired` and `READ_DENIED` |
| `auth/session-controller.ts` | `SnapshotLifecycle` dependency; bind, purge, sign-out folding; `rejected` in `bootstrapFailure` |
| `app-wiring.ts` | Build the service; startup `sweep` before `controller.start()` |
| `navigation/RootNavigator.tsx`, `navigation/session-context.tsx` | Saved tabs at `offline-at-launch`; provide the service |
| `features/use-resource.ts`, `ResourceView.tsx` | Options bag, user-initiated reload, `showAccount`, saved rendering |
| `features/pantry/PantryScreen.tsx`, `shopping/ShoppingScreen.tsx`, `suggestions/SuggestionsScreen.tsx` | `useSavedResource` (two), `enabled` for Suggestions |
| `package.json`, `pnpm-lock.yaml` | Direct `expo-file-system` |
| `scripts/native-config-check.cjs` (+ `test/config.test.ts`) | Assertions of section 4.5 |
| `packages/config/eslint.mjs` (+ its Node test) | `expo-file-system` only in `src/cache/native-bindings.ts`; ban `Paths.document` and `Paths.bundle`; ban `Date.now()`/`new Date()` in `src/cache/` |
| Existing tests | `api-client.test.ts`, `qa-adversarial.test.tsx` (new kind and timeout), `session-machine.test.ts` (new effects), `supabase-adapter.test.ts`, `chunk-store.test.ts` (binding key purge), `wiring.test.ts`, `accessibility.test.tsx`, harness `fakeAuth.localIdentity` |
| Docs | `apps/mobile/README.md` (cache, purge, Not-run list); Proposed ADR 0005 and a "Mobile sessions" bullet in `architecture/security-privacy.md`; `CLAUDE.md` Commands only if a new command exists and passes (none planned) |

`scripts/check-merged-manifest.mjs` also gains the FileProvider and queries assertion (section 4.1). Nothing under `packages/api`, `packages/domain`, `packages/database`, `apps/web` or `packages/database/migrations` changes.

Implementation order (one change, ordered commits, each green): (1) ports, `policy.ts`, `codec.ts` with their tests; (2) `snapshot-store.ts` and fakes; (3) `service.ts`, `localIdentity`, binding store and purge-key; (4) machine and controller changes with lifecycle tests; (5) rejected kind and timeout; (6) `use-resource` options, `useSavedResource`, components, screens; (7) offline-at-launch navigation; (8) gate and lint changes; (9) docs and the secret-scan record.

**T013-S8 tripwire (numeric; counts production code only, tests excluded; an early checkpoint after commit 4 compares the running totals to these limits):** Implementation stops and returns to the Technical Lead if production code outside tests exceeds about 1 200 added lines, touches more than about 30 files, or needs a second storage module or any file not named above. A split then re-enters Intake as S8 requires.

### 12. Decisions and risks added by Design

Ordinary choices (none expands scope, privacy, cost or an external contract, except where stated):

| ID | Choice | Reasoning |
| --- | --- | --- |
| T013-D14 | The user id comes from `AuthPort.localIdentity()` reading the stored session record, not from the library or a JWT | Works offline with an elapsed token; one source for save and read; no token ever returned |
| T013-D15 | One persisted binding record (user and household SHA-256 tags plus the AES key) in the secure store, written only at bootstrap success, purged at every credential purge | The only source of a server-confirmed household id; the T013-S9 case, judged not a privacy expansion (3.4), pending Portfolio PM audit |
| T013-D16 | Storage is `expo-file-system` in `Paths.cache` | Documented backup exclusion on both platforms without native configuration; eviction is a safe "no snapshot" |
| T013-D17 | AES-256-GCM per snapshot with the key in the binding record; associated data binds view, user and household | Encryption at rest beyond platform defaults, crypto-shred purge, no new dependency (`expo-crypto` is direct) |
| T013-D18 | Eligibility evaluated at render; exact-expiry timer plus 5-minute re-check tick; startup and foreground sweep | No grace period without relying on a timer that the OS may suspend |
| T013-D19 | `useResource` extended with an options bag; `useSavedResource` composes it | Reuses the request-counter and announcement logic; Suggestions unchanged |
| T013-D20 | Request deadline 15 s inside `createAuthedFetch`, applying to all four procedures | One place; timeout is `NetworkError`; bootstrap hang becomes a retryable offline setup failure |
| T013-D21 | Purge scopes: `all` (files plus binding) on every credential-ending path including `RESTORED expired`; `snapshots` (files only) on `rejected` and `READ_DENIED` | A rejection or denial does not refute the session or household, so caching resumes after the next successful bootstrap or load |

New risks (continuing R-013-15):

| ID | Risk | Severity | Disposition |
| --- | --- | --- | --- |
| R-013-16 | The household binding is only as fresh as the last bootstrap; a device upgraded from a Task 012 build has no binding (caching starts at its next sign-in or "Set up again") | Medium | Documented limit (3.5). Phase 2 has one household per user and no membership flow; calling bootstrap on launch would break Task 012 and is S9. Accepted, to be revisited when household membership flows exist |
| R-013-17 | Snapshot confidentiality relies on app-level AES plus platform encryption; a rooted or jailbroken device, or the unlocked app, can read it; native AES behavior unproven on a device | Low to Medium | Accepted with the same exposure as the screen; native AES Not run; unit tests use real AES-GCM through a Node fake |
| R-013-18 | The OS or user may evict the cache directory, shrinking offline availability | Low | Safe failure (no snapshot); the price of documented backup exclusion without native configuration |
| R-013-19 | `localIdentity()` depends on auth-js's stored-session format | Low | Fail closed; pinned by a real-client test that breaks on a format change |
| R-013-21 | A 429 on the auth refresh path removes the stored session in auth-js, so nothing is shown and the session ends at the next call (fail closed) | Low | Documented (3.2); AC2/AC3 429 wording applies to live API calls |
| R-013-20 | Direct iPhone-to-iPhone migration of the cache directory is undocumented (carried inside R-013-14) | Low | Unverified; closes only with a device inspection; mitigated by the encryption key being this-device-only |

### 13. Gate 3 "Ready" check

- Testability approver: the independent QA review (below) found every criterion verifiable after its findings were applied; its sign-off on the corrected text is recorded in "Gate 3 reviews".
- No open founder trigger: T013-S1 to S9 table above; the one judgment (3.4) is flagged for the Portfolio PM audit, not asked of the founder, and becomes a founder decision only if that audit rules it a privacy expansion.
- Criteria: every AC1 to AC28 has a design and a test seam (section 10); none needed an amendment, so the Specification stands.
- Authorization model: none new (section 8). Migration: none; 0011 free and unreserved. API contract owner: none. Hosted Verification: N/A (T013-D13), no change forces S1.
- Locks: unchanged. Non-schema slot stays free until Implementation is authorized; this Design is docs-only.
- Not authorized by this Design: Implementation, any dependency change, a migration, provider setup, a release, or any real signed-in device claim. Real signed-in evidence stays Not run; US-2.5 and journey step 9 stay open.

## Gate 3 reviews (2026-10-18; fresh independent sessions that did not write the design)

Both reviewers were read-only subagents with no part in drafting. One consolidated correction pass applied every finding below in the Design section above.

**Technical Lead design review: PASS WITH CHANGES** (no Critical; reviewed head `c6df5d5fe5d8f42d3ca6fc57a51d01ad784ca4c0` of PR #29). Verified: auth-js 2.118.0 keeps the stored record on retryable refresh failure; the stored record is the full `Session` with `user`; the `ApiFailure.kind` consumers are complete; `expo-file-system` is in the lockfile; `expo-crypto` AES API exists; boundaries and the S9 machine list are consistent.

| ID | Severity | Finding | Disposition |
| --- | --- | --- | --- |
| TL-1, TL-14 | High | `localIdentity()` through the destructive `getItem` could delete a rotating session and flips `unavailable` | Fixed: read-only `peekItem`, race test (3.2, 11) |
| TL-2 | Medium | 429 on refresh removes the record; "retryable" claim too broad | Fixed: claim narrowed, fail closed, R-013-21 (3.2) |
| TL-3 | Medium | Save runs before the newest-request check (AC24) | Fixed: per-view sequence (6.5) |
| TL-4 | Medium | `RESTORED expired` left binding and key | Fixed: effect carries scope `all` (6.3, D21) |
| TL-5 | Medium | Sweep and bind treated unreadable as absent | Fixed: tri-state read (3.3, 5) |
| TL-6 | Medium | Bind could race a sign-out | Fixed: epoch check before and after, delete on failure (3.3) |
| TL-7 | Medium | Saved-only dead controls, `some` computed once, prepare flash, duplicate flag | Fixed (7.3) |
| TL-8 | Medium | AES key and long-lived record are a durable decision; no ADR or security doc update; 3.4 overstated | Fixed: wording, Proposed ADR 0005 and `security-privacy.md` bullet in the Implementation doc list, explicit Portfolio PM ruling as a Gate 3 exit condition (3.4) |
| TL-9 | Low | S6 evidence is configuration-level only | Fixed: autolink check and merged-manifest extension as entry conditions (4.1, 9) |
| TL-10 | Low | Plaintext encode path and memory | Fixed (4.4) |
| TL-11 | Low | Stable snapshot object; purge in effect | Fixed (7.2) |
| TL-12 | Low | Tripwire nearly consumed; validator drift | Fixed: production-only counts, checkpoint, type-level test (10, 11) |
| TL-13 | Low | Upgrade gap; failed purge could be revived by bind | Fixed: dirty flag, synchronous hide (3.3, 6.4); gap stays R-013-16 |

**QA testability review: PASS WITH CHANGES** (every criterion has a seam and an honest label; no Specification amendment needed).

| ID | Severity | Finding | Disposition |
| --- | --- | --- | --- |
| QA-1 | High | AC24 newest-request save not guaranteed | Fixed with TL-3 (6.5) |
| QA-2 | High | AC3 malformed row conflicted with ViewBoundary | Fixed: throw becomes `unknown`, saved view plus line (6.2, 7.2) |
| QA-3 | High | Timer test could pass for the wrong reason | Fixed: one time source, timer-only test, late-timer test, `AppStatePort` (5) |
| QA-4 | High | AC12 and AC18 scans vacuous on ciphertext | Fixed: scan the plaintext given to `seal` (10) |
| QA-5 | High | AC23 and S6 overclaimed; wrong test file | Fixed (4.1, 4.5, 9, 10) |
| QA-6 to QA-17 | Medium and Low | Native adapters, fake `FilesPort` seams, timeout tests, reconnect inputs, no-API-call test, log sinks, text determinism, boundaries, identity fixture, purge rows, labels, AC27 item | Fixed in the test-seam rules (10) and sections 7 and 8 |
| QA-18 | Info | Hosted Verification N/A justified | Kept; closure notes added (10) |

QA testability sign-off on the corrected text: the Portfolio PM audit of head `0ccdb0e9e9273a854983f4d921575df490529ce3` verified that all TL-1 to TL-14 and QA-1 to QA-18 corrections were applied (the reviewers were not re-run after the single correction pass, per the process). Gate 3 is **NOT passed**: it awaits only the Portfolio PM's verification of the audit's PM-1/PM-2 correction pass (see "Gate 3 Portfolio PM audit").

## Delivery record

- Gate 3 (2026-10-18): Design/Architecture drafted by the Technical Lead from `main` `103ed039335b7a3da021a7b8298111f68b740cac` (section "Design/Architecture (Gate 3)"). Independent Technical Lead design review and independent QA testability review: both completed (PASS WITH CHANGES), all corrections applied and Portfolio PM-verified. Portfolio PM audit 2026-10-18 of head `0ccdb0e9e9273a854983f4d921575df490529ce3` (PR run 39119151805 success): PASS WITH CHANGES; explicit ruling on section 3.4 / T013-D15: NOT a privacy expansion, no founder decision required. Gate 3 awaits only verification of the PM-1/PM-2 correction pass; NOT passed yet. Implementation NOT authorized.
- Slice 013a Gate 4 (2026-10-19): Implementation package built on `task-013a-foundation` (draft PR to `main`), measured 18 files / 1,068 lines, all local gates green; independent Technical Lead code review, scoped Independent QA and Portfolio PM audit pending. Base/head/PR/run IDs are in the PR comment. See "Slice 013a Implementation record". Real signed-in device evidence Not run.
- Slice 013b Gate 4 (2026-10-19): Implementation package built on `task-013b-saved-views` (draft PR to `main`), measured 13 files / 455 lines, all local gates green; independent Technical Lead code review, scoped Independent QA, Gate 5 approver and Portfolio PM audit pending. Base/head/PR/run IDs are in the PR comment. See "Slice 013b Implementation record". Real signed-in device evidence Not run; Task 013 is not Done.
- Gate: 3 Design/Architecture PASSED 2026-10-18 and merged (PR #29, merge commit `07a664992c4d057e4c01e40e553aa5946c2a893b`, `main` CI run 39189818120 success; final head `025153b80e7e3c3eff6e52f2bbaf4d068a25cee1`, PR run 39185085913 success; audited head `0ccdb0e` run 39119151805). Gate 4 Implementation AUTHORIZED, not started in this change. Earlier: Gate 2 Specification PASSED and merged (PR #27, merge commit `6fd2be6a0fdd7bcd41575b1daed4f73931fd0483`, `main` run 39116298097). Gate 1 Intake PASSED 2026-10-18 (history below). No schema, API, server or web change; real signed-in device evidence Not run.
- T013-S8 re-entry (2026-10-19): the implementation package (draft PR #31, head `0b1325d77156eed0df664e23ba8596b4b43a6f6d`, base `779838c6ec098420740a831c05908a86944d83aa`) measured 1,523 added lines in 31 production/tooling files against the Design limit of about 1,200 lines and about 30 files; the Portfolio PM rejected the reviewer's waiver and enforced the tripwire. Task 013 is at Intake level for a two-slice split only (013a cache and lifecycle foundation, 013b saved views and offline launch); the Specification and Design are not reopened. PR #31 is kept as a draft, untouched. Proposal: "T013-S8 re-entry and split proposal (Intake)"; its independent Intake review is recorded there. The base, head, PR and run IDs of the split change are in its PR comment.
- Roles held: Delivery Lead (Intake author). Product/UX Designer: this Specification session. Technical Lead Gate 1 approver: a fresh independent session. Technical Lead Gate 2 approver: a fresh independent session that did not write the Specification (PASS WITH CHANGES, "Gate 2 review" below). Gate 3: Technical Lead (design author session); independent Technical Lead design reviewer (fresh session, TL-1..14) and independent QA testability reviewer (fresh session, QA-1..18), neither of which wrote the design. Portfolio PM: Gate 1 audit of PR #26; Gate 2 audit of head `7383bb3` PASS WITH CHANGES; Gate 3 audit of head `0ccdb0e` PASS WITH CHANGES. Engineers, Release Manager: not assigned.
- Locks: migration none (0011 free, not reserved); API contract owner none.
- Migration class and delegation: not applicable (no migration; any migration fires T013-S1). Development migration approval: not delegated and not needed.
- Decisions: T013-D1 and T013-D2 founder-approved 2026-10-18 exactly as recorded in the Specification; T013-D3 to T013-D13 ordinary choices with documented defaults (T013-D9 and T013-D10 as amended by the Portfolio PM audit).
- Gate log: Gate 1 passed 2026-10-18 (`af66d23` merge of PR #26, `main` CI run 39109101129 success). Gate 2 Specification drafted 2026-10-18 on branch `task-013-specification` from `af66d2313befef19a2a5a0cce0f68c36c9f453f3`; authority: the founder's approval of T013-D1/D2 and the standing PM delegation for the Specification phase.
- Traceability: see "Specification (Gate 2)", "Traceability" (planned evidence; QA owns the final matrix). Roadmap Phase 2 P1 and US-2.5 (offline half) map to AC1 to AC10, AC13, AC14; journey step 9 UNSATISFIED until a real signed-in session exists.
- Gate 3 findings: independent Technical Lead review PASS WITH CHANGES (TL-1 to TL-14) and independent QA testability review PASS WITH CHANGES (QA-1 to QA-18), all applied in one consolidated pass; see "Gate 3 reviews". Portfolio PM audit PASS WITH CHANGES including the section 3.4 ruling (not a privacy expansion); Gate 3 not passed until the correction pass is verified. The final head and CI run IDs are in the PR comment.
- Findings: Gate 1 G1-1 to G1-9 fixed in `3fee8ba`. Gate 2 Technical Lead review PASS WITH CHANGES (head `499bd35`): G2-1 to G2-7 (3 Medium, 4 Low), all fixed in one pass, see "Gate 2 review".
- Hosted verification, browser record, and cleanup: N/A at Specification; the task expects N/A (T013-D13) subject to Technical Lead approval. Real signed-in device evidence: Not run.
- Portfolio PM audit: Gate 1 PASS WITH CHANGES (corrections applied, 2026-10-18). Gate 2 audit 2026-10-18 on head `7383bb3`: PASS WITH CHANGES, PM-1 to PM-4 corrected (see "Gate 2 Portfolio PM audit"). Gate 3 audit 2026-10-18 on head `0ccdb0e`: PASS WITH CHANGES, PM-1/PM-2 (Low) corrected (see "Gate 3 Portfolio PM audit").
- CI: Gate 1: PR #26 heads `6154626` run 39107833124 and `3fee8ba` run 39107940421 success; merge commit `af66d23` `main` run 39109101129 success. Gate 2: PR #27 head `499bd35` run 39112633902 success; head `7383bb3` run 39112795215 success; the corrected final head and its run are in the PR comment. Gate 3: PR #29 reviewed head `c6df5d5` run 39118726166 success; audited head `0ccdb0e9e9273a854983f4d921575df490529ce3` run 39119151805 success; the correction-pass head and run are in the PR comment.
- Follow-ups and residual risks: Task 012 residual risks carried unchanged (R1 to R8, `H-R1-3`, L-010-1, L-011-1 to L-011-4, R-012-15 to R-012-24, Deferred-1 to Deferred-3). Intake risks R-013-1 to R-013-8 and Specification risks R-013-9 to R-013-15. Candidate follow-ups, not part of this task: queued offline writes with idempotency keys and conflict review; a user-facing "clear saved data" control (R-013-12).

## Slice 013a Implementation record (Gate 4, Client Engineer, 2026-10-19)

Slice 013a (cache and lifecycle foundation) of the accepted S8 split, built on `task-013a-foundation` from `main` `d6571d063ac827eac9ef442a67d77da9ec948f6f`, reference implementation draft PR #31 (`0b1325d`, untouched). It stores, binds, bounds and purges; **nothing saves a snapshot and no screen shows saved data** (no call to `saveIfCurrent` outside `src/cache/`; saved views and offline launch are slice 013b). All evidence is unit, component or configuration evidence on fake ports and a fake clock, **not device evidence**; a real signed-in offline run, backup exclusion on a device, native file and AES behavior (Hermes) and the merged-APK provider/queries check are **Not run**.

### Commits (each left `pnpm check`, mobile typecheck and the mobile Jest suite green)

| Commit | Content | Source | Mobile suites / tests |
| --- | --- | --- | --- |
| A1 | ports, policy, codec, snapshot store, fakes | cherry-pick `e73742e` | 21 / 287 |
| A2 | service, binding store, `peekItem`, read-only `localIdentity`, purge key | cherry-pick `9ffea2b` | 22 / 314 |
| A3 | `purgeSnapshots` machine effects, controller bind/purge folding, lifecycle tests | cherry-pick `f2b130e` | 23 / 328 |
| A4 | native bindings, `expo-file-system` dependency, wiring, final `service.ts` and `codec.ts` | `git checkout 0b1325d --` the listed paths (harness stays the `9ffea2b` version: no `saved` context field, no `appState` option) | 24 / 337 |
| A5 | native-configuration gate, merged-manifest check, ESLint guards, privacy and gate tests | `git checkout 0b1325d --` the listed paths | 25 / 358 |
| A6 | docs: ADR 0005 (Proposed), `security-privacy.md` bullet, README lines, this record, `status.md` | new | docs only |

### Measurement (section 9 command against `origin/main`)

`git diff --numstat origin/main...HEAD -- . ':(exclude)docs' ':(exclude)apps/mobile/test' ':(exclude)packages/config/test' ':(exclude)apps/mobile/README.md' ':(exclude)pnpm-lock.yaml'` gives **18 files, 1,068 lines** (planned 1,068; stop 1,175 lines / 18 listed files; not exceeded). The 18 paths are exactly the section 4 list, and every one is byte-identical to `0b1325d`.

### Local gates (final code state)

`pnpm check` (lint, typecheck, format) pass; `pnpm test` pass; `pnpm build` pass (mobile bundle-graph and native-configuration gates, "2 source maps, no server-only modules, native config within allow-list"); `pnpm --filter @smartpantry/mobile test` 25 suites / 358 tests; `pnpm --filter @smartpantry/config test` 0 failures; `pnpm --filter @smartpantry/web e2e` 23 passed; `node apps/mobile/scripts/secret-scan.mjs` clean (123 files), and with `docs packages .github .env.example` clean (195 files). No path under `packages/api`, `packages/domain`, `packages/database`, `apps/web` or migrations changed; 0011 free.

### Draft traceability (013a closes AC15 to AC18 and AC20 to AC23 on unit/configuration evidence; display clauses are 013b's)

| AC | Evidence (all unit/component/configuration) |
| --- | --- |
| AC15 sign-out and session end | `cache-lifecycle` "reducer effects" and "controller purge paths, one row each" (`purged:false` folds to signed-out-incomplete, one retry), `session-machine` |
| AC16 denied, household change, deletion | `cache-lifecycle` (`READ_DENIED` emits scope `snapshots` only; session kept; binding and key retained until credential purge or next bootstrap comparison), `cache-service` "binding" |
| AC17 user separation | `cache-service` "binding (AC17, AC18)", `cache-store` |
| AC18 household separation | same |
| AC20 corruption and version | `cache-codec` "envelope", `cache-store` "corruption and tampering" |
| AC21 age and size bounds | `cache-policy`, `cache-store` "age bounds", "size bounds", `cache-service` "eligibility" |
| AC22 clock safety | `cache-policy`, `cache-store`, `guards` "bundle graph gate" |
| AC23 backup exclusion, app-private | `cache-native-bindings`, `guards` native-configuration assertions, `packages/config` lint test; device inspection Not run |
| AC19, AC24, AC25, AC27, AC28 | decision and guard supplied (`localIdentity`, tags, tri-state read, epoch/sequence guard, `cache-privacy` capture and source tests); the claim is 013b's |

### Assumptions

- Ports are faked; the real `reduce`, `SessionController`, codec, policy and store logic run unmodified. Expo SDK `expo-file-system` and `expo-crypto` are the only dependencies (`expo-file-system` added directly).
- `READ_DENIED` purges snapshot files only (T013-D21). ADR 0005 item 7 and the `security-privacy.md` bullet state that the session is kept and the binding and key remain until a credential or session purge or the next bootstrap comparison.
- Review (independent Technical Lead, fresh read-only session): PASS WITH CHANGES, no Critical or High; F1/F2 (Low, present-tense wording of the renewed-token purge trigger, which lands in 013b) fixed in one pass; F3/F4 (Info, `purge("all")` retry via `dirty` and the startup sweep) no change, noted for QA.
- Independent QA (PR #35) PASS with one Low finding QA-F1 (the `src/cache` ESLint guards were bypassable via `Paths["document"]`, destructuring or aliasing `Paths`, `Date["now"]`, `globalThis.Date.now()`, `performance.now()`), closed by the Portfolio PM's directed correction in `packages/config/eslint.mjs` (no new file): the guards now refuse any `Paths` access except the literal `Paths.cache`, any alias or destructuring of `Paths`, and any `Date` or `performance` identifier or string key in `src/cache` (outside `native-bindings.ts`, which keeps `Date.now()` and `Paths.cache`); six negative controls added to `mobile-lint.test.mjs`. Measured after the correction: 18 files, 1,073 lines (stop 1,175; the 1,068 figures above are the pre-correction measurement).
- Observable effects after 013a alone are as listed in section 4 of the split proposal (binding record written at bootstrap with no reader, startup sweep finds nothing, two purge effects, possible binding purge on a provable offline user mismatch, awaited local bind and sweep).

## Slice 013b Implementation record (Gate 4, Client Engineer, 2026-10-19)

Slice 013b (saved views and offline launch) of the accepted S8 split, built on `task-013b-saved-views` from `main` `c48832678ffd9c8179c48c50072e94fcf4f805bf` (013a merged), reference implementation draft PR #31 (`0b1325d`, untouched). It adds the saved-data banner and age wording, the read-only saved views, the failure table including `SessionRejectedError` hide-and-purge (session and credentials unchanged), replacement on success, offline-launch tabs, exact-expiry re-evaluation and the 15 s request deadline. All evidence is unit or component evidence on fake ports and a fake clock, **not device evidence**; a real signed-in offline run, VoiceOver and TalkBack, backup exclusion on a device, native file and AES behavior and the merged-APK check are **Not run**. No session injector or auth bypass was added.

### Commits (each left `pnpm check` and the mobile Jest suite green)

| Commit | Content | Source | Mobile suites / tests |
| --- | --- | --- | --- |
| B1 | `rejected` failure kind and 15 s request deadline | cherry-pick `e3ec9b8` | 26 / 429 (includes the merged 013a QA probe suite) |
| B2 | hooks, banner, screens, offline-launch tabs, session context, `App.tsx`, saved-view tests, full harness | `git checkout 0b1325d --` the 13-file list and the 013b test paths (one commit: the files are mutually dependent) | 32 / 490 |
| B3 | docs: README saved-data section, `security-privacy.md` tense, this record, `status.md` | new (README from `0b1325d`) | docs only |

### Measurement (section 9 command against `origin/main`)

`git diff --numstat origin/main...HEAD -- . ':(exclude)docs' ':(exclude)apps/mobile/test' ':(exclude)packages/config/test' ':(exclude)apps/mobile/README.md' ':(exclude)pnpm-lock.yaml'` gives **13 files, 455 lines** before the review correction and 461 after (planned 455; stop 500 and the 13 listed files; not exceeded). No 013a file is touched; the union with 013a is PR #31's 31 files.

### Tree equality with PR #31 (`git diff 0b1325d HEAD -- . ':(exclude)docs'`)

Differences: after the review pass `use-resource.ts` and `ResourceView.tsx` also differ from PR #31 (TL-1, TL-2 below). Outside the 31-file union, all intended: (1) `packages/config/eslint.mjs` and `packages/config/test/mobile-lint.test.mjs`: the merged 013a QA-F1 guard hardening (stricter than PR #31, kept); (2) `apps/mobile/test/qa-013a-probes.test.ts`: the merged 013a QA probe suite, absent from PR #31. `apps/mobile/README.md` equals PR #31.

### Local gates (final code state)

`pnpm check` pass; `pnpm test` pass; `pnpm build` pass (mobile bundle-graph and native-configuration gates: "2 source maps, no server-only modules, native config within allow-list"); `pnpm --filter @smartpantry/mobile test` 32 suites / 490 tests; `pnpm --filter @smartpantry/config test` 11 of 11; `pnpm --filter @smartpantry/web e2e` 23 passed; `node apps/mobile/scripts/secret-scan.mjs` clean (134 files), with `docs packages .github .env.example` clean (197 files). No path under `packages/api`, `packages/domain`, `packages/database`, `apps/web` or migrations changed; 0011 free.

### Draft traceability (unit/component evidence, not device evidence; QA owns the final matrix)

| AC | Evidence |
| --- | --- |
| AC1, AC2, AC7, AC8, AC13 | `saved-views`, `saved-launch` (live-session offline, offline launch, no snapshot, saved empty, reconnect through `RETRY_LAUNCH`; no API call at an offline launch) |
| AC3, AC19, AC24 | `saved-failure-table` (every failure row, `SessionRejectedError` hides and purges with session and credentials unchanged, binding mismatch fails closed), `saved-launch`, `derive-view` |
| AC4, AC5, AC6, AC9, AC10, AC11, AC12 | `saved-views`, `derive-view` (banner and age wording, replacement as a whole, refresh failure keeps the copy, loading without old data, values preserved, read-only inventory, Suggestions never stored) |
| AC14 | `saved-expiry` (exactly 7 days shown, +1 ms hides and purges, no grace, timer re-evaluation) |
| AC26 | `saved-accessibility` (polite status and alert announcements, labelled 44 pt controls in reading order, no truncation or fixed height, contrast checks; VoiceOver and TalkBack Not run) |
| AC15, AC16, AC18, AC21, AC22 display clauses | `saved-launch`, `saved-failure-table`, `saved-views` |
| AC25, AC27, AC28 | `cache-privacy` capture and source tests, secret scans, this table's labels, the gates above and the boundary check |

### Independent Technical Lead code review (fresh read-only session, 2026-10-19): PASS WITH CHANGES

No Critical or High finding; scope, the AC3 failure table, AC14 exact expiry, AC9, AC11, AC12, AC24, the request deadline, logging and AC26 semantics traced and found correct; tree difference to `0b1325d` confirmed as exactly the three listed files. One consolidated correction pass:

| ID | Sev | Finding | Disposition |
| --- | --- | --- | --- |
| TL-1 | Medium | On Try to reconnect, the first `ready` render could draw the saved view and announce "Still offline" for one commit before the live load starts (AC9, AC26) | Fixed in `use-resource.ts`: when `enabled` turns on, state is set to loading during render (6 lines). The added test is a final-state guard only; it does not fail without the fix because a single commit is not observable through the testing library (disclosed) |
| TL-2 | Low | `ViewBoundary resetKey={saved}` was a new object each render | Fixed: `resetKey={saved.data}` |
| TL-3 to TL-6 | Low/Info | Superseded `rejected` result ignored until next load (safe); `quiet` before first disk read; unremoved abort listener (harmless); double `useSessionContext` | No change, noted for QA |
| TL-7 | Info | `service.reevaluate` remove-after-set window (013a file) | Out of scope (013a untouched); next load self-heals |

After the pass the measurement is **13 files, 461 lines** (stop 500). These two changes (and the added test) are intentional differences from PR #31's tree in `use-resource.ts` and `ResourceView.tsx`.

### Assumptions

- Ports are faked; the real `reduce`, `SessionController`, hooks and components run unmodified. No new dependency.
- 013b changes none of the 18 013a files; the shared `harness.tsx` change is additive.
- The Task 012 session and credential behavior is unchanged: the `rejected` kind only purges snapshot files through the load handler.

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

## Gate 2 review (Technical Lead approver, independent fresh session, 2026-10-18)

Reviewed PR #27 head `499bd353beeb92038aa8c887f3f4d491f3a244aa` (base `af66d23`), read-only, against `phase-gates.md` Gate 2, `security-privacy.md`, `quality-strategy.md`, and the code in `apps/mobile/src`. Verdict: **PASS WITH CHANGES**, no Critical or High finding. Verified OK: T013-D1/D2 recorded verbatim in the task file and `status.md`; every AC given/when/then and all required state classes covered; decisions, delivery record and migration line present; migration 0011 free; no schema, API, server or web change; fences hold; no new founder trigger; real device evidence Not run, journey step 9 and US-2.5 open; session-machine, `mapApiError`, `AllowedApi` and `RootNavigator` claims accurate; D6 defensible; D9 as then written was found by the Portfolio PM audit to contradict D1 (PM-1).

| ID | Severity | Finding | Disposition |
| --- | --- | --- | --- |
| G2-1 | Medium | The Task 012 table and AC15/AC16 said every session-ending path already purges credentials; `RESTORED` `expired` and `READ_DENIED` do not | Fixed: table row corrected; AC15/AC16 add the snapshot purge on those two transitions (credential behavior unchanged); T013-S9 permits exactly those additions |
| G2-2 | Medium | Spec silent on whether saved views call the API in `offline-at-launch`, where the machine ignores `SESSION_ENDED`/`READ_DENIED` | Fixed: no API call in that state; rejection observed only through restore; test row added (AC2, D12) |
| G2-3 | Medium | AC16/AC18 implied a household id in live responses; only `account.bootstrap` returns it and it is not persisted | Fixed: wording limited to bootstrap/server-confirmed identity; Design obligation 1 states the dependency and the S9 case |
| G2-4 | Low | `SessionRejectedError` maps to `unknown`; no request timeout exists | Fixed: Design obligation 5 and S9/AC28 list the rejected failure kind and the timeout |
| G2-5 | Low | Display may overrun 7 days by the timer interval | Fixed in the first pass with a 15-minute allowance; withdrawn by PM-2 (exact expiry, no grace) |
| G2-6 | Low | Repeated unconfirmed rejections hide without purge indefinitely | Superseded by PM-1: `SessionRejectedError` is a confirmed rejection and purges |
| G2-7 | Low | AC23 gate claim too strong for iOS; AC17 "merging" vague | Fixed: AC23 split between configuration gate and storage-module unit test; AC17 reworded |

All findings were applied in one consolidated docs-only pass. The review does not authorize Design/Architecture; the Portfolio PM audit and the Delivery Lead's recorded "go" are still required.

## Gate 2 Portfolio PM audit (2026-10-18)

Audited PR #27 head `7383bb38abe46b8a2a0c31bf3880dd1e480d6799` (CI run 39112795215 success). Verdict: **PASS WITH CHANGES**, one consolidated docs-only correction pass.

| ID | Severity | Finding | Disposition |
| --- | --- | --- | --- |
| PM-1 | Medium | `SessionRejectedError` is a server refusal of a just-renewed token, so it is a confirmed server rejection under T013-D1; the "unconfirmed rejection" hide-only exception was invented | Fixed: exception removed; the path hides and purges the snapshots; Terms, AC3, state table, T013-D9, R-013-9, Design obligation 5 and planned tests updated; Task 012 credential and session behavior preserved, cache purge independent |
| PM-2 | Medium | AC14/T013-D10 allowed up to 15 minutes past 7 days; T013-D2 has no grace period | Fixed: exact-expiry re-evaluation plus foreground and actions; AC21's exactly-7-days eligible and +1 ms expired rule preserved |
| PM-3 | Low | AC25 had to prohibit REAL identifiers and content while allowing synthetic fixtures | Fixed |
| PM-4 | Low | Duplicated T013-D1/D2 self-check bullet; Delivery and status CI and audit fields stale | Fixed: bullet removed; Delivery record and `status.md` updated with this audit; the corrected final head and run are recorded in the PR comment (a record inside the file would change the head) |

## Gate 3 Portfolio PM audit (2026-10-18)

Audited PR #29 head `0ccdb0e9e9273a854983f4d921575df490529ce3` (PR run 39119151805 success). Verdict: **PASS WITH CHANGES**.

**Privacy ruling (section 3.4 / T013-D15):** the binding record is NOT a privacy expansion. It persists only one-way tags of identifiers already present on the device plus device-local AES key material; it is app-private, this-device-only, never logged or transmitted, adds no new external data class or authorization surface, and is purged with the credential/session purge. No founder decision is required.

| ID | Severity | Finding | Disposition |
| --- | --- | --- | --- |
| PM-1 | Low | Stale gate and review state in this file (Status, Gate 3 Delivery record, roles held, QA sign-off paragraph) | Fixed: both independent reviews recorded completed, corrections PM-verified, the 3.4 ruling and audited head and run recorded; Gate 3 awaits only verification of this correction pass |
| PM-2 | Low | `status.md` Current phase still said Gate 2; Latest CI lacked Gate 3 head and run; audit and ruling not recorded | Fixed in `status.md`; Gate 3 not claimed passed |

The technical design is unchanged by this pass. No product, schema, API, server or web change; migration 0011 free; no contract owner; real signed-in device evidence Not run. The correction-pass head and run are recorded in the PR comment.

Gate 3 outcome (2026-10-18): the Portfolio PM verified the PM-1/PM-2 correction pass (head `025153b`, run 39185085913) and PASSED Gate 3. Implementation is authorized under the standing PM delegation with these boundaries: no schema, API, server or web change; no migration (0011 free, no contract owner); no provider setup or release; no real signed-in device evidence claimed; ordered green commits; stop at the T013-S8 tripwire, a failed CI or gate, a privacy, scope, cost, external-term, destructive or release boundary, or a genuine founder decision.

## T013-S8 re-entry and split proposal (Intake)

Technical Lead, fresh session that wrote neither the Design nor the code; 2026-10-19; docs only. Intake-level (Gate 1) for the split only. The approved Specification (AC1 to AC28, T013-D1 to T013-D13) and Design (sections 1 to 13, T013-D14 to T013-D21, the section 3.4 ruling) are **not reopened and nothing in them is weakened or reworded**; the T013-S8 row and the section 11 tripwire stay exactly as approved. Authority: the Portfolio PM rejected the reviewer's waiver of the binding T013-S8 tripwire and ruled that the tripwire is enforced, as a routine gate correction (not a founder decision). **Recorded exception (IR-1):** `phase-gates.md` "Allowed transitions" lets Implementation move back only to Implementation, Design/Architecture or Specification. The move to Intake is made by the binding task-level T013-S8 action ("any slice split by T013-S6 or T013-S8 re-enters Intake"; Design section 11), as ruled by the Portfolio PM, and the Portfolio PM audit is asked to confirm it expressly. The task file Status deliberately stays "In progress" because Specification and Design remain passed; the gate-level state is Implementation held, with Intake review of the split as the unblock evidence. Not authorized here: product code, schema/API/server/web change, a migration (0011 stays free, no contract owner), provider setup, a release, any device-evidence claim, or merging, closing, rewriting or discarding PR #31.

### 1. Facts

- Draft PR #31: branch `task-013-implementation`, head `0b1325d77156eed0df664e23ba8596b4b43a6f6d`, base `main` `779838c6ec098420740a831c05908a86944d83aa`, 11 commits. It stays a draft and untouched.
- Measured (command in section 9): **1,523 added lines in 31 production/tooling files** (1,380 lines in 25 `apps/mobile/src` files; the rest is `App.tsx`, `package.json`, three gate scripts and `packages/config/eslint.mjs`), against the Design limit of about 1,200 lines and about 30 files: 323 lines (27 percent) and one file over. The implementer's 1,181 "code lines" figure excluded comments and blank lines; the limit is applied to added lines as `git diff --numstat` counts them (section 9).
- Under the Design a fired tripwire stops Implementation, returns to the Technical Lead, and a split re-enters Intake. The PR #31 record's own four-way suggestion (cache and lifecycle, rejected kind and deadline, UI and navigation, gate and lint) was considered and is not used (section 3).

### 2. The real dependency graph

Read from the imports and the diffs of `0b1325d`, then proven by building it (section 7).

```mermaid
flowchart LR
  subgraph F["Foundation (no screen)"]
    CORE["cache/ports, policy, codec, snapshot-store, service"]
    NAT["cache/native-bindings (the only expo-file-system importer)"]
    AUTHN["auth: binding-store, localIdentity, peekItem, BINDING_KEY purge"]
    LIFE["auth: session-machine purgeSnapshots, session-controller bind/purge/sign-out"]
    WIRE["app-wiring (build service, startup sweep, controller argument)"]
    GATE["native-config gate, merged-manifest check, ESLint guards, expo-file-system dependency"]
  end
  subgraph U["Screens and transport"]
    API["api/errors rejected kind, api/client 15 s deadline"]
    HOOKS["use-resource options, use-saved-resource, use-saved-clock"]
    VIEWS["ResourceView, SavedBanner, Pantry/Shopping/Suggestions screens"]
    NAVC["RootNavigator, session-context, App.tsx"]
  end
  NAT --> CORE
  AUTHN --> CORE
  LIFE --> CORE
  LIFE --> AUTHN
  WIRE --> NAT
  WIRE --> LIFE
  GATE -. guards .-> NAT
  HOOKS --> CORE
  HOOKS --> API
  VIEWS --> HOOKS
  NAVC --> HOOKS
  NAVC --> WIRE
```

Findings that fix the seam:

1. **No file in `src/cache/` or `src/auth/` imports `src/features/` or `src/navigation/`.** The edges point one way, from screens to the foundation. `src/cache` imports only `api/allowed-api` types; `auth/binding-store` imports `cache/ports`.
2. `api/errors.ts` and `api/client.ts` import nothing from the cache. Their only consumers of the new behavior are `use-saved-resource` (the `rejected` purge trigger, the timeout-as-offline outcome) and `ResourceView` (rendering `rejected`). `session-controller.bootstrapFailure` needs no change for the new kind (a kind it does not name already falls to the same result as `unknown`), so the kind and the deadline are not part of the lifecycle code.
3. `app-wiring.ts` must stay with the foundation because `SessionController` takes the snapshot lifecycle and the startup `sweep()` must run before `controller.start()`. Only `App.tsx` (one line) and `session-context.tsx` (the `saved` and `appState` fields) hand the service to screens, so they go with the screens.
4. The gate and lint files guard the dependency and the storage module (a direct `expo-file-system`, files only in `Paths.cache`, no `console`, `Date.now()` or domain import in `src/cache/`). They must land with the code they guard, which is the foundation.
5. `service.ts` is one file that holds both the storage-facing rules and the offline-launch coordination (`attach`, `prepareLaunch`, `launchView`, `isReconnecting`, `onForeground`). Splitting that file would break the approved "one new storage module" shape (Design section 2.2); it stays whole in the foundation and is unreachable from any screen until the second slice.
6. Tests: the lifecycle, store, codec, policy, service, adapter, privacy and gate suites need only the foundation. The saved-view, launch, expiry, failure-table, accessibility and `derive-view` suites, `api-client` and the two one-line touches in `qa-adversarial` and `corrections` need the screens. `test/support/harness.tsx` is shared: the `localIdentity` fake and the `SessionController`/service wiring belong to the foundation; the `saved` and `appState` context fields belong to the screens.

### 3. Seam chosen and alternatives rejected

**Chosen: foundation (013a) versus saved-view integration (013b).** It is the only seam where the lower slice compiles, passes its whole suite and ships no screen, and the upper slice changes none of the lower slice's 18 files.

| Alternative | Why not |
| --- | --- |
| PR #31's four-way split (cache and lifecycle; rejected kind and deadline; UI and navigation; gate and lint) | Four slices, not two. The rejected-and-deadline slice would be 42 lines with no consumer. A gate-and-lint slice after the code lets the storage module and the new dependency land unguarded for a slice |
| Pure core only (`policy`, `codec`, `snapshot-store`, `service`) versus everything else | Leaves the lifecycle (machine, controller, binding, purge), the most security-critical code, in the same review as all the UI, and the second slice about 880 lines of mixed concerns |
| Move the rejected kind and the deadline into the foundation | Raises the foundation to about 1,110 lines and changes live transport behavior for all four procedures (a 15 s abort) before any screen can use it. Kept in the second slice with its only consumers |
| Move `session-controller` and `session-machine` into the second slice | The controller takes the lifecycle and the binding is written at bootstrap; the lifecycle tests (AC15 to AC18) are exactly what a foundation must prove before any screen reads data |

### 4. Slice 013a: cache and lifecycle foundation

- **Outcome (Gate 1 form):** the device-local, encrypted, user- and household-bound, 7-day-bounded snapshot store exists, is wired into the session lifecycle (bind at bootstrap, startup sweep, purge on every session-ending path) and is proven by unit tests; **nothing saves and nothing displays**. Serves Phase 2 P1 "offline cache of pantry and list" and US-2.5 (offline half) as its enabling half only.
- **Scope and files (18 files; `git diff` of `0b1325d` restricted to exactly these paths):**
  - `apps/mobile/src/cache/`: `codec.ts`, `native-bindings.ts`, `policy.ts`, `ports.ts`, `service.ts`, `snapshot-store.ts`
  - `apps/mobile/src/auth/`: `binding-store.ts`, `ports.ts`, `secure-chunk-store.ts`, `session-controller.ts`, `session-machine.ts`, `supabase-port.ts`
  - `apps/mobile/src/app-wiring.ts`, `apps/mobile/package.json` (direct `expo-file-system`; `pnpm-lock.yaml` gains 3 lines and is not counted)
  - `apps/mobile/scripts/check-merged-manifest.mjs`, `apps/mobile/scripts/gates.d.ts`, `apps/mobile/scripts/native-config-check.cjs`
  - `packages/config/eslint.mjs`
- **Measured:** **1,068 added lines in 18 files** (926 in 13 `src` files, 142 in 5 tooling files), against about 1,200 and about 30. Headroom 132 lines.
- **Tests (excluded from the count):** `cache-codec`, `cache-policy`, `cache-store`, `cache-service`, `cache-lifecycle`, `cache-native-bindings`, `cache-privacy`, `chunk-store`, `supabase-adapter`, `session-machine`, `guards`, `wiring`, `support/cache-fakes`, `support/cache-env`, `support/log-capture`, `support/harness.tsx` (the PR #31 version without the `saved` context field and the `appState` option; the `9ffea2b` version also builds, 25 suites and 358 tests), and `packages/config/test/mobile-lint.test.mjs`.
- **Independently testable boundary:** the ports (`FilesPort`, `CipherPort`, `DigestPort`, `BindingStore`, `Clock`, `IdentitySource`), the real `reduce` and `SessionController` on fake ports. Nothing needs a screen.
- **Docs in this slice:** Proposed ADR 0005, the `security-privacy.md` "Mobile sessions" bullet, the `apps/mobile/README.md` lines for the merged-manifest check and for the stored data, purge and bounds (written as "kept and purged", not as shown), and the 013a subsection of the Implementation record.
- **Can claim (unit and configuration evidence only):** AC15, AC16, AC17, AC18, AC20, AC21, AC22, AC23 (section 6). **Cannot claim:** any criterion whose observation is a screen state (AC1 to AC14, AC19, AC24, AC26), and nothing about US-2.5 or journey step 9. It must not show saved data to a user and must not contain a call to `saveIfCurrent` from any screen or hook.
- **Observable effects on a device after 013a alone (stated so none is hidden):** (1) `account.bootstrap` success writes the binding record (SHA-256 tags and the AES key) described in section 3.4 and ADR 0005; it has no reader yet and is purged by every credential purge. (2) The startup `sweep()` runs and finds no files. (3) The two added purge effects run; a failure to purge reports through the existing "signed out incompletely" path. (4) At an offline launch the service reads the local identity and the binding record and may purge the binding on a provable user mismatch; no screen changes. (5) Sign-in waits for the awaited bind write (a SHA-256 and a secure-store write) and launch waits for the startup sweep; both are local-only latency. No snapshot file is ever created, nothing reads one, and no screen changes.

### 5. Slice 013b: saved views and offline launch

- **Outcome (Gate 1 form):** the Task 013 outcome as approved: a signed-in household member with poor or no connectivity, including at an offline launch, reads the last-loaded pantry and shopping list under the "Saved on this device" banner with its age, read-only, for at most 7 days.
- **Scope and files (13 files):** `api/errors.ts` (`rejected` kind), `api/client.ts` (15 s deadline), `features/ResourceView.tsx`, `features/SavedBanner.tsx`, `features/use-resource.ts`, `features/use-saved-resource.ts`, `features/use-saved-clock.ts`, `features/pantry/PantryScreen.tsx`, `features/shopping/ShoppingScreen.tsx`, `features/suggestions/SuggestionsScreen.tsx`, `navigation/RootNavigator.tsx`, `navigation/session-context.tsx`, `apps/mobile/App.tsx`.
- **Measured:** **455 added lines in 13 files** (every file of `0b1325d` not in the 013a list). 013a plus 013b is exactly the 31 files and 1,523 lines of PR #31.
- **Tests (excluded):** `saved-views`, `saved-launch`, `saved-expiry`, `saved-failure-table`, `saved-accessibility`, `derive-view`, `api-client`, the one-line touches in `qa-adversarial` and `corrections`, `support/saved.ts`, and the additive `saved` and `appState` lines of `support/harness.tsx`.
- **Docs:** the 013b subsection of the Implementation record, the `apps/mobile/README.md` lines on where data is shown, the `status.md` lines for the slice.
- **Can claim (unit/component evidence, not device evidence):** AC1 to AC14, AC19, AC24, AC26, and, with 013a, the cross-cutting criteria at the end (section 6). Real signed-in run Not run; US-2.5 and journey step 9 stay open.
- **Depends on 013a being merged to `main`.** 013b changes none of the 18 files of 013a.

### 6. Acceptance criteria: one owner each

"Closed by" is the one slice that may claim the criterion. "Contribution" is test evidence the other slice supplies without claiming it. Every row is unit/component/configuration evidence, not device evidence (AC27). 013a closes AC15 to AC18 and AC20 to AC23 on the Design's unit and configuration evidence rows only; their display clauses (AC15, AC16 and AC18 "not shown", AC21 "live data is still shown", AC22 "just now") are not claimed by 013a and are re-verified, not re-closed, by 013b QA.

| AC | Closed by | Contribution from the other slice and notes |
| --- | --- | --- |
| AC1 offline with a live session | 013b | 013a supplies the service the hook reads |
| AC2 offline at launch | 013b | 013a: launch coordination in `service.ts`, tested at service level |
| AC3 failure classification | 013b | 013a: `purge(scope)` semantics (scope `snapshots` keeps the binding and the session) |
| AC4 banner, age, wording | 013b | 013a: the wording constants and age buckets in `policy.ts`, table-tested |
| AC5 replacement on success | 013b | 013a: `save`/`read` and the whole-record replace in `cache-store` |
| AC6 refresh failure keeps the copy | 013b | none |
| AC7 no snapshot, offline | 013b | none |
| AC8 saved empty | 013b | none |
| AC9 loading | 013b | none |
| AC10 values preserved exactly | 013b | 013a: static check that `src/cache/` imports no domain |
| AC11 read-only | 013b | none |
| AC12 Suggestions excluded | 013b | none |
| AC13 reconnect from offline launch | 013b | 013a: `RETRY_LAUNCH` path is the existing 012 machine |
| AC14 expiry re-evaluated while open | 013b | 013a: `classifyAge`, `nextWakeMs`, sweep at the exact boundary |
| AC15 sign-out and session end | 013a | Controller and reducer on every path, `purged:false`, one retry. The "never shown again" half is also exercised by 013b's AC1 to AC3 screen tests |
| AC16 denied, household change, deletion | 013a | `READ_DENIED` purge, bootstrap-household compare. The `NO_HOUSEHOLD` screen row is exercised by 013b's failure-table test |
| AC17 user separation | 013a | none |
| AC18 household separation | 013a | none |
| AC19 offline-launch identity proof | 013b | 013a supplies and tests the decision (`localIdentity`, tags, tri-state binding read, hide versus purge); the claim is the offline-launch screen outcome |
| AC20 corruption and version | 013a | none |
| AC21 age and size bounds | 013a | The "live data is still shown" clause on an oversize response is verified in 013b's AC5 test |
| AC22 clock safety | 013a | The "just now" wording is verified in 013b's AC4 test |
| AC23 backup exclusion, app-private | 013a | Configuration gate, adapter test, lint test; device inspection Not run |
| AC24 concurrency with session changes | 013b | 013a: epoch/generation/sequence guard in `saveIfCurrent` |
| AC25 privacy in logs | 013b (final) | Each slice must pass the capture test, secret scan and source scan on its own new paths before its merge (013a: `src/cache`, `src/auth`; 013b: hooks and views); the criterion closes at 013b |
| AC26 accessibility | 013b | none |
| AC27 evidence labeling | 013b (final) | Both slices label every row; the final matrix is one |
| AC28 no regression, no boundary change | 013b (final) | Each slice must pass `pnpm check`, `pnpm test`, `pnpm build` (both mobile gates) and touch no path under `packages/api`, `packages/domain`, `packages/database`, `apps/web` or `packages/database/migrations` before its merge; the criterion closes at 013b |

Count: 013a closes 8 (AC15 to AC18, AC20 to AC23); 013b closes 17 (AC1 to AC14, AC19, AC24, AC26) and the three cross-cutting criteria (AC25, AC27, AC28) at the end: 8 + 17 + 3 = 28. None is orphaned or closed twice.

### 7. Order, work-in-progress and branch strategy

- **Slot.** Task 013 keeps the one non-schema slot. The slices run **one after the other**, never as two concurrent code-writing sessions. Docs-only work has no limit. No schema slot, migration or contract owner is involved.
- **Order.** 013a, then 013b. 013b starts only after 013a is merged to `main` with green CI on the merge commit, so 013b is cut from the real `main` and nothing is stacked or rebased. Each slice has its own Implementation (Gate 4) review with the local `pnpm check`, `pnpm test`, `pnpm build` and Playwright (`pnpm --filter @smartpantry/web e2e`) results recorded, a scoped Independent QA (Gate 5) with a Release Manager completeness check of its package, and a Portfolio PM audit before its merge; the merge authority for 013a (new practice: a Task 013 slice merges before Task 013 Closure) is the Portfolio PM under the standing delegation, recorded in `status.md`; Hosted Verification stays N/A (T013-D13). Because 013b changes none of 013a's 18 files (rule 7 of `phase-gates.md`), 013a's QA is not reopened by 013b; the shared `harness.tsx` edit is additive and 013b's CI re-runs the 013a suites. 013b's QA covers the full AC1 to AC28 matrix at its final head. Task 013 reaches Closure (Gate 7) only after 013b; 013a alone is a merged enabling slice, not a Done task, and nothing is released.
- **Naming (naming precedent only: Task 009's "009a and 009b" and Task 010's "010a/010b"; this is the first split merged as two separate code changes).** Slices **013a** and **013b** of Task 013, both recorded in this one task file and as two rows on the `status.md` task board. Branches `task-013a-foundation` and `task-013b-saved-views`, each cut from `main`, each its own draft PR.
- **Partition of PR #31 without losing work.** Source of truth is the tree of `0b1325d`. Cherry-picks keep authorship and the original messages; path-restricted commits use `git checkout 0b1325d -- <paths>` and say "derived from 0b1325d" in the message.

| Slice | Commit | Source | Suite state when built (scratch worktree, 2026-10-19) |
| --- | --- | --- | --- |
| 013a | A1 ports, policy, codec, snapshot-store, fakes | cherry-pick `e73742e` | typecheck clean, 21 suites / 287 tests |
| 013a | A2 service, binding store, `peekItem`, `localIdentity`, purge key | cherry-pick `9ffea2b` | 22 / 314 |
| 013a | A3 machine effects, controller folding, lifecycle tests | cherry-pick `f2b130e` | 23 / 328 |
| 013a | A4 native bindings, dependency, wiring, final `service.ts` and `codec.ts`, their tests | path-restricted from `0b1325d` (includes the `aacb62c` service corrections; harness as above) | 24 / 337 |
| 013a | A5 gates, lint guards, privacy and gate tests | path-restricted from `0b1325d` | 25 / 358; ESLint clean; `pnpm check` and `pnpm build` (both mobile gates) green; `@smartpantry/config` Node test 10 of 10 |
| 013a | A6 docs | new, from the PR #31 doc texts for ADR 0005, the `security-privacy.md` bullet and the foundation README lines | docs only |
| 013b | B1 rejected kind and 15 s deadline | cherry-pick `e3ec9b8` onto 013a | 25 / 363 |
| 013b | B2 hooks, banner, screens, offline-launch tabs, context, `App.tsx`, tests, full harness | path-restricted from `0b1325d` (one commit: `ResourceView`, the hooks, the context field and the navigator are mutually dependent and do not typecheck apart) | 31 suites / 424 tests, `pnpm check`, `pnpm test`, `pnpm build` green; secret scan clean (133 files) |
| 013b | B3 docs | new | docs only |

  The implementer re-runs `pnpm check`, the mobile typecheck and the mobile Jest suite at **every** commit and records the result (the counts above are a Technical Lead scratch run, not a gate result). Required invariant at the end of 013b: `git diff 0b1325d <013b head> -- . ':(exclude)docs'` is empty, or every difference is listed in the Implementation record with its reason. `5d82fe4`, `4b00489` and `aacb62c` mix both slices; `a3ddf28` is 013b-only but folds away `derive-view.ts`, a file absent from the final tree. None is cherry-picked; their final content is reproduced.
- **CI.** Each draft PR is checked by the repository CI on its final head; the run IDs go in the PR comment, not the file.
- **PR #31 afterwards.** It stays a draft, unmerged and untouched, with its branch and its `pull/31/head` ref, as the integrated reference and the target of the tree-equality check, until 013b has merged. Closing it as superseded is then the Delivery Lead's and the Portfolio PM's recorded act, not part of this change. Nothing in it is deleted or force-pushed, and its commits are not merged as a whole.

### 8. Semantics preserved identically

| Semantics | Where it lives | Slice and how it is kept |
| --- | --- | --- |
| `SessionRejectedError` hides and purges the snapshots, independent of session handling | Kind in `api/errors.ts`; trigger in `use-saved-resource` `onFailure` calling `purge("snapshots")`; primitive and scope in `service.ts` | The primitive and its scope semantics (files only, binding kept) are tested in 013a. The kind, the trigger, the plain error with Retry and the unchanged session are 013b and are claimed at AC3 there. No session-machine event, no sign-out, credentials kept (T013-D9, T013-D21) |
| `RESTORED` `expired` purges all; `READ_DENIED` purges snapshots and keeps the session; sign-out purges and folds `purged:false` into `signed-out-incomplete` | `session-machine.ts`, `session-controller.ts` | 013a, AC15 and AC16, identical code |
| Exactly 7 days: 7 d eligible, +1 ms expired, no grace; more than 5 minutes backwards untrusted | `policy.ts` (`MAX_AGE_MS` 604 800 000), `snapshot-store`, `service.peek`; displayed expiry in `use-saved-clock` | Constants and rules in 013a (AC21, AC22); the render-time guard and the exact +1 ms timer in 013b (AC14). Neither slice adds a grace period or changes the numbers |
| Positive user and household binding; fail closed; only a provable mismatch purges | `binding-store`, `localIdentity`, `peekItem`, `bind`, tri-state read | 013a (AC17 to AC19 decision); the offline-launch display that depends on it is 013b |
| Privacy ruling (section 3.4, T013-D15): the persisted binding record is not a privacy expansion | Same record, same content (tags and key), same purge | Written first by 013a. The ruling is unchanged; nothing new is persisted by either slice, and 013a alone persists it without any reader (section 4). No new data class, no log, no transmission. **Note (IR-2):** Design section 3.4, bullet "Bounded by the session", says the record is purged "on `READ_DENIED`"; T013-D21, section 6.2 and the PR #31 code keep the binding on `READ_DENIED` (scope `snapshots`; the session is kept and the next bootstrap compares the household). 013a implements T013-D21. The Design text is not reworded here; the Portfolio PM audit is asked to confirm that the 3.4 / T013-D15 ruling holds with the record kept on `READ_DENIED`, or to order a separate docs correction to 3.4 |
| Device-evidence labels | Section 10 of the Design, AC27 | Both slices use the same labels. Not run, in both: a real signed-in offline run, backup exclusion on a device, native AES and file-system behavior (Hermes), the merged-APK provider check. Not run, 013b: VoiceOver and TalkBack (R8), R-012-22 cooldown. US-2.5 and journey step 9 open |

### 9. Limits, measurement and per-slice limit

The approved limit (about 1,200 added lines and about 30 files, production and tooling code, tests and docs excluded) is **not loosened and not changed**; it applies to **each slice on its own**. What this section adds is only the measuring rule the Portfolio PM applied: lines are `git diff --numstat` additions, comments and blank lines included, `pnpm-lock.yaml` excluded (3 lines), tooling files included.

```bash
# whole PR #31: expect 31 files, 1523 lines
git diff --numstat 779838c6ec098420740a831c05908a86944d83aa...0b1325d77156eed0df664e23ba8596b4b43a6f6d \
  -- . ':(exclude)docs' ':(exclude)apps/mobile/test' ':(exclude)packages/config/test' \
  ':(exclude)apps/mobile/README.md' ':(exclude)pnpm-lock.yaml' \
  | awk '{a+=$1;n++} END{print n" files, "a" lines"}'
```

For a slice, run the same command against the slice branch (`origin/main...<slice head>`). For the planning numbers above, restricting the PR #31 diff to the 013a path list gives **18 files, 1,068 lines**; excluding that list from the whole gives **13 files, 455 lines** (reproducible from `0b1325d` with `-- <the 18 paths>` and with the 18 paths as `:(exclude)` pathspecs).

| Slice | Planned | Limit | Margin |
| --- | --- | --- | --- |
| 013a | 1,068 lines, 18 files | about 1,200 / about 30 | 132 lines, 12 files |
| 013b | 455 lines, 13 files | about 1,200 / about 30 | 745 lines, 17 files |

Additional per-slice stop (a restatement of the existing tripwire, not a new allowance): a slice stops and returns to the Technical Lead if its measured total exceeds its planned total by more than 10 percent, if it contains a file outside its list, or if the two slices together contain a production or tooling file that PR #31 did not (the union must be the 31 files). The effective stops are therefore 1,175 lines for 013a and 500 lines for 013b, and the two slices together may not exceed PR #31's 31 files: the per-slice application of about 1,200 grants no additional total. The commit-4-style checkpoint is reported to the Technical Lead whenever a running total passes 80 percent of the limit, not only at a fixed commit.

### 10. T013-S1 to S9 re-check per slice

| Trigger | 013a | 013b |
| --- | --- | --- |
| S1 server, API, schema, RLS, web | Not fired: no path outside `apps/mobile`, `packages/config`, lockfile, docs | Not fired: same |
| S2 offline writes | Not fired: nothing writes except the snapshot store and the binding | Not fired: no write control (AC11 inventory test) |
| S3 Suggestions or dietary data | Not fired: no screen exists; the codec has only the pantry and shopping validators | Not fired: `SuggestionsScreen` keeps plain `useResource` with `enabled` only (AC12) |
| S4 outlives session, leaves device, new data class, backup, third party | Not fired: cache directory, AES, binding purged at credential purge; the same record as section 3.4; no reader yet | Not fired: display of the same data class on the same device |
| S5 paid or external service, vendor SDK | Not fired: `expo-file-system` and `expo-crypto` are Expo SDK packages | Not fired |
| S6 native configuration beyond a dependency addition | Not fired at configuration level (gate unchanged allow-lists plus the new assertions); this slice carries the autolink entry condition and the merged-manifest extension, which stay Not run until a build | Not fired: no dependency or native change |
| S7 lifecycle unprovable without a session | Not fired: every path through the real reducer and controller on fake ports | Not fired: no injector or bypass |
| S8 more than one reviewable change | Not fired: 1,068 lines, 18 files (the split itself is this re-entry) | Not fired: 455 lines, 13 files |
| S9 new identifier class, weakened store, machine change beyond the list | Not fired on the facts: the binding record only; the machine change is exactly two `purgeSnapshots` effects | Not fired: `rejected` and the deadline are the listed client changes |

No new trigger is created. The split changes no scope, privacy, cost, external term, schema or API, and no Specification or Design decision.

### 11. Risks added by the split

| ID | Risk | Severity | Disposition |
| --- | --- | --- | --- |
| R-013-22 | After 013a alone, a binding record and AES key are persisted at bootstrap with no reader | Low | Same record and ruling (section 3.4); purged with the credentials; no release is authorized; 013b follows at once |
| R-013-23 | 013a leaves enabling code on `main` that no screen uses | Low | Time-boxed by the order above; the Delivery Lead records both slices on the task board; nothing is released |
| R-013-24 | The path-restricted commits drift from the `0b1325d` tree and lose or alter reviewed behavior | Medium | Tree-equality check at the end of 013b; the cherry-picks keep original commits; per-commit green runs recorded |
| R-013-26 | Design 3.4 says the binding is purged on `READ_DENIED`; T013-D21 and the code keep it (IR-2). **Portfolio PM ruled 2026-10-19:** the retained binding is NOT a privacy expansion; the 3.4 sentence is inaccurate and is superseded by "Superseding clarification (PM audit of PR #32)" below | Low | On `READ_DENIED` only snapshot files are purged (scope `snapshots`); the session is kept and the binding and key remain until a credential/session purge or the next bootstrap comparison. Session-bounded; one-way tags plus the cache key only. The stale 3.4 sentence must be corrected in the split closeout / ADR 0005 record before 013a Implementation starts (not rewritten in the merged Gate 3 history) |
| R-013-25 | Two Independent QA cycles cost more than one | Low | Accepted: 013a's QA is scoped to its eight criteria and gates; 013b's QA does not repeat 013a's mutation work, only the regression suite |

### 12. Decisions and next steps

- **Founder decisions: none.** No scope, privacy, cost or external-contract change; the split is a routine gate correction.
- **Portfolio PM:** audit this proposal. On acceptance, the Delivery Lead records the "go" for 013a Implementation in `status.md`. The existing Gate 3 authorization is re-scoped to the two slices; it does not authorize anything else.
- **Implementation of 013a** (fresh Client Engineer session, `task-013a-foundation` from `main`): build as in section 7, stop at the section 9 stops, report the measured numbers, then Gate 4 code review, scoped Gate 5 and the Portfolio PM audit; **then** 013b.
- Not authorized by this proposal: any product code, merging or closing PR #31, Independent QA on PR #31, a migration, provider setup, a release, any device-evidence claim.
- Intake review of this proposal: see the next section.

### Intake review (independent Technical Lead, fresh read-only session, 2026-10-19)

Reviewed head `7acc6b1b77a931eee208a2b95224a7ab17972338` of PR #32 against `phase-gates.md` Gate 1 and rule 7, the split precedent, the dependency graph, AC coverage, and privacy and scope. The reviewer rebuilt both slices independently from the PR #31 tree: 013a alone typechecks, passes 25 suites and 358 tests and ESLint; 013a plus 013b equals the PR #31 tree, with 31 suites and 424 tests. Verdict **PASS WITH CHANGES**, no Critical or High finding, no founder decision needed, no Specification or Design text reworded. One consolidated correction pass applied all findings.

| ID | Sev | Finding | Disposition |
| --- | --- | --- | --- |
| IR-1 | Medium | "Back at Intake" is not an allowed transition from Implementation in `phase-gates.md` | Fixed: recorded as an exception made by the binding task-level T013-S8 action, PM audit asked to confirm; Status stays "In progress" (section 1 header) |
| IR-2 | Medium | Design 3.4 says the binding is purged on `READ_DENIED`; T013-D21 and the code keep it | Fixed: noted in section 8, risk R-013-26; Design not reworded. Portfolio PM audit ruled the retained-binding behavior is not a privacy expansion and ordered a superseding clarification (below); correction verification pending |
| IR-3 | Low | `a3ddf28` is 013b-only, not mixed | Fixed (section 7) |
| IR-4 | Low | Undisclosed effects of 013a alone (offline-launch reads, possible binding purge, awaited bind and sweep) | Fixed (section 4 items 4 and 5) |
| IR-5 | Low | AC15, AC16, AC18, AC21, AC22 have display clauses 013a cannot show | Fixed: clause under the section 6 header |
| IR-6 | Low | Per-slice limit could read as a doubled total | Fixed: effective stops 1,175 and 500, total capped at the 31 files (section 9) |
| IR-7 | Low | Playwright, Release Manager check and 013a merge authority missing | Fixed (section 7) |
| IR-8 | Low | Review recorded as done before it was | Fixed (Delivery record, gate log) |
| IR-9 | Low | Precedent overstated | Fixed (section 7) |
| IR-10 | Info | Stale `status.md` docs-only row | Fixed |
| IR-11 | Info | 013a harness source unstated | Fixed (sections 4 and 7) |

### Portfolio PM audit of the split proposal (2026-10-19): PASS WITH CHANGES (correction verification pending)

Audited PR #32 head `7c91a9e86ce913639f5873ffe03bb1268e5d269f` (PR run 39206567440 success). The split is technically acceptable: 013a is an 18-file / 1,068-line foundation slice and 013b is 13 files / 455 lines; together they preserve the 31-file / 1,523-line PR #31 tree; all 28 ACs have one closure owner; the order is explicit; the independent review (PASS WITH CHANGES) was applied. The T013-S8 waiver remains rejected. One correction was ordered (below). The audit is not closed until the Portfolio PM verifies this correction; no implementation is authorized until that verification and the Delivery Lead's recorded go.

#### Superseding clarification (PM audit of PR #32; supersedes Design section 3.4 bullet "Bounded by the session" on one point)

The merged Design section 3.4 says the persisted binding record is purged "on `READ_DENIED`". That sentence is inaccurate and conflicts with T013-D21, Design section 6.2 and the PR #31 code. The accurate behavior is:

- On `READ_DENIED` (the session is kept, as in Task 012) only the **snapshot files** are purged (purge scope `snapshots`). The **binding record and the cache key are retained** until a credential or session purge (purge scope `all`) or until the next bootstrap compares the household and finds a different one.
- The Portfolio PM ruling that the binding record is **not a privacy expansion** applies to this accurate, retained-binding behavior, not to the inaccurate sentence. The record is still only device-local, one-way tags of identifiers already on the device plus the cache key: no raw identifiers, no logging, no transmission, no new external data class, no new authorization surface; it is purged with every credential or session purge.
- This clarification is added here and does not rewrite the merged Gate 3 history. The stale 3.4 sentence must be corrected in the split closeout record and in ADR 0005 (and the `security-privacy.md` bullet, if it repeats it) **before slice 013a Implementation starts**; the correction is a docs-only record fix and changes no scope, privacy ruling, cost, or code.

| ID | Severity | Finding | Disposition |
| --- | --- | --- | --- |
| PM-S1 | Low | Design 3.4 wording on `READ_DENIED` is inaccurate; risk R-013-26 needed a ruling | Fixed in this pass: superseding clarification added, R-013-26 updated; the 3.4 text itself is to be corrected in the closeout / ADR 0005 record before 013a Implementation; verification pending |
| PM-S2 | Low | `status.md` must show the audit result as PASS WITH CHANGES with verification pending, not all findings closed | Fixed in `status.md` |

### Split closeout record (2026-10-19)

- **Correction verification:** the Portfolio PM verified the PR #32 correction (head `76d22229255c0197398673e3f09c0b7b65b5b6ce`, PR run 39210085967 success): the superseding `READ_DENIED` clarification, R-013-26, IR-2 and the status audit record are consistent, and the T013-S8 waiver remains rejected. The 013a/013b split is accepted under the standing delegation. PR #32 merged as `3250ab1b7c60c2795e5cbdd7fbfcc99654fe6e3d`; `main` CI run 39214739127 success.
- **Design 3.4 fixed, history auditable:** the inaccurate bullet in Design section 3.4 is now struck through in place with the corrected statement beside it (above); the superseding clarification in the audit subsection stays. Nothing else in the merged Gate 3 text changes.
- **ADR 0005 and `security-privacy.md`:** neither exists on `main` yet (both are drafts inside PR #31, which stays an untouched draft). I checked those drafts: ADR 0005 item 6 already states the accurate scopes (`snapshots` only on a server-refused renewed token and on `NO_HOUSEHOLD`); the `security-privacy.md` bullet lists "a permission denial" among the purge triggers without saying the binding is retained. **Binding requirement for slice 013a** (its docs commit, before or with its first code commit): ADR 0005 and the `security-privacy.md` bullet must say explicitly that on `READ_DENIED` only snapshot files are purged, the session is kept, and the binding record and key remain until a credential/session purge or the next bootstrap household comparison; neither may say the binding is purged on `READ_DENIED`. The Gate 4 reviewer checks this.
- **Go for 013a recorded** by the Delivery Lead under the standing PM delegation: slice 013a (cache and lifecycle foundation, 18 listed files, planned 1,068 lines, effective stop 1,175 lines, shows nothing to users) on branch `task-013a-foundation` from `main`, ordered green commits, independent Gate 4 review, scoped Independent QA and a Portfolio PM audit before merging. 013b starts only after 013a is merged. PR #31 stays a draft, untouched. No schema, API, server or web change; migration 0011 free; no contract owner; no release; real signed-in device evidence Not run.

### 013a closeout record (2026-10-19)

- **013a merged as an enabling slice; Task 013 is NOT Done.** Gate 4 and scoped Gate 5 passed (QA PASS, approver APPROVE, Portfolio PM audit PASS after changes, correction verification PASS). PR #34 (final head `5718df172abc9e11462f014292018397d605b444`, PR run 39223431060) merged as `759631121a9e0caa889d06d73236ed21678eac79`, `main` CI run 39234766816 success. QA PR #35 (head `788fe1fbe3fccb5b5ea61556bbd9e674ac1cec7f`, retargeted to `main`; diff only the QA probe test, the QA record and `status.md`; PR run 39236000069 success on the `main` base) merged as `364a139959195ef5fef7ba1054eecc361d3eb29a`, `main` CI run 39236809925 success. Measured 18 files / 1,073 production and tooling lines (stop 1,175).
- **ADR 0005 ACCEPTED** by the Portfolio PM under the standing delegation, for the already approved semantics only; no founder decision is open on them.
- **Evidence limits unchanged:** unit/component/configuration evidence, NOT device evidence. Real signed-in offline run, device backup exclusion, native file and AES behavior, VoiceOver/TalkBack and the merged-APK check are Not run; US-2.5 and journey step 9 stay open. 013a shows nothing to users; every display clause is 013b's.
- **013b authorized** (go recorded by the Delivery Lead under the standing PM delegation): slice 013b (saved views and offline launch; 13 planned files, 455 lines, effective stop 500 lines, no file outside its list or the original 31-file union), ordered green commits, independent Gate 4 review, scoped Independent QA, Gate 5 approver and a Portfolio PM audit before merging. PR #31 stays an untouched draft. No release.

### 013b merge authority and sequence (founder authorization, 2026-10-20)

- **Authority:** the founder explicitly confirmed the fresh-session Task 013b audit (`013b-pm-seat-audit.md`, PASS WITH CHANGES) and authorized the reviewed merge sequence: PR #37, then QA PR #38 after the PM-1 Release Manager re-check. It does not authorize merging a separate Closure PR, marking Task 013 Done, a release, any change to reference PR #31, starting Task 014, accounts, credentials, terms or fees.
- **PR #37** was verified at exactly the reviewed head `4f0141c46a92db5086e34d06497927d64c5840a9` (PR run 39240680655 success), marked ready and merged as `319ab6275ae609a47d689688d94fc8aeaaa8bc47`; `main` CI run 39379696038 success.
- **PM-2 correction:** audit PR #39 (head `b48258c10ad60f64212c7fb5decb99f1ed606162`, run 39365366760 success; audit record and status rows only) was merged into the QA branch as `10f465eb30143635c91ec62a3f80b7c4bbe98d09`, so the QA package carries it. QA PR #38 is then retargeted to `main`; its diff is only the QA record, the two QA tests, the audit record and `status.md` rows. The PM-1 re-check, the final QA head and the CI and merge results are recorded in the PR #38 comment and the Closure package (a record inside the file would change the head).
- **Not run (unchanged, never a pass):** real signed-in device behavior, VoiceOver/TalkBack, device backup exclusion and native file/AES behavior, the R-012-22 cooldown, the merged-APK check. US-2.5 and Phase 2 journey step 9 remain open.

### Task 013 Done record (2026-10-20)

Founder-authorized Closure (Gate 7) passed: PR #40 (final head `6076d41d0734f812948d258bfdad710ad15ea570`, PR run 39388738336 success; Release Manager completeness COMPLETE WITH GAPS, gaps fixed, see the Closure package section 12) merged as `d065fabdc8eb7ea7754ba2c2bba2ef87c59468e1`; `main` CI run 39389836184 success. Task 013 is Done as the offline read cache implemented and verified on unit/component/configuration evidence. **Open and Not run, never a pass:** US-2.5 (open), Phase 2 journey step 9 (unsatisfied), real signed-in device behavior, VoiceOver/TalkBack (R8), backup exclusion and native file/AES behavior, the R-012-22 cooldown, the merged-APK check. Reference PR #31 stays an untouched draft. Task 014 is named next and not started.
