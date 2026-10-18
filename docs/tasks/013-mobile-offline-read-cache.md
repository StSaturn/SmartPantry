# Task 013: Mobile offline read cache

- Status: **Ready** (Gate 1 Intake passed 2026-10-18; Gate 2 Specification PASSED 2026-10-18: Technical Lead PASS WITH CHANGES and Portfolio PM audit PASS WITH CHANGES, both corrected, Portfolio PM verification PASS; merged by PR #27 as `6fd2be6a0fdd7bcd41575b1daed4f73931fd0483`, `main` CI run 39116298097 success; Design/Architecture authorized under the standing PM delegation, recorded 2026-10-18)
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

## Delivery record

- Gate: 2 Specification PASSED 2026-10-18 and merged (PR #27, merge commit `6fd2be6a0fdd7bcd41575b1daed4f73931fd0483`, `main` CI run 39116298097 success; spec head `f4b2fd7e345d86f5901c5445b6035709bb472990`, PR run 39114604652 success). Task is Ready; Delivery Lead "go" recorded for Design/Architecture (Gate 3) under the standing PM delegation, 2026-10-18. Gate 1 Intake PASSED 2026-10-18 (history below). Implementation NOT authorized.
- Roles held: Delivery Lead (Intake author). Product/UX Designer: this Specification session. Technical Lead Gate 1 approver: a fresh independent session. Technical Lead Gate 2 approver: a fresh independent session that did not write the Specification (PASS WITH CHANGES, "Gate 2 review" below). Portfolio PM: Gate 1 audit of PR #26; Gate 2 audit of head `7383bb3` PASS WITH CHANGES. Engineers, QA, Release Manager: not assigned.
- Locks: migration none (0011 free, not reserved); API contract owner none.
- Migration class and delegation: not applicable (no migration; any migration fires T013-S1). Development migration approval: not delegated and not needed.
- Decisions: T013-D1 and T013-D2 founder-approved 2026-10-18 exactly as recorded in the Specification; T013-D3 to T013-D13 ordinary choices with documented defaults (T013-D9 and T013-D10 as amended by the Portfolio PM audit).
- Gate log: Gate 1 passed 2026-10-18 (`af66d23` merge of PR #26, `main` CI run 39109101129 success). Gate 2 Specification drafted 2026-10-18 on branch `task-013-specification` from `af66d2313befef19a2a5a0cce0f68c36c9f453f3`; authority: the founder's approval of T013-D1/D2 and the standing PM delegation for the Specification phase.
- Traceability: see "Specification (Gate 2)", "Traceability" (planned evidence; QA owns the final matrix). Roadmap Phase 2 P1 and US-2.5 (offline half) map to AC1 to AC10, AC13, AC14; journey step 9 UNSATISFIED until a real signed-in session exists.
- Findings: Gate 1 G1-1 to G1-9 fixed in `3fee8ba`. Gate 2 Technical Lead review PASS WITH CHANGES (head `499bd35`): G2-1 to G2-7 (3 Medium, 4 Low), all fixed in one pass, see "Gate 2 review".
- Hosted verification, browser record, and cleanup: N/A at Specification; the task expects N/A (T013-D13) subject to Technical Lead approval. Real signed-in device evidence: Not run.
- Portfolio PM audit: Gate 1 PASS WITH CHANGES (corrections applied, 2026-10-18). Gate 2 audit 2026-10-18 on head `7383bb3`: PASS WITH CHANGES, PM-1 to PM-4 corrected (see "Gate 2 Portfolio PM audit").
- CI: Gate 1: PR #26 heads `6154626` run 39107833124 and `3fee8ba` run 39107940421 success; merge commit `af66d23` `main` run 39109101129 success. Gate 2: PR #27 head `499bd35` run 39112633902 success; head `7383bb3` run 39112795215 success; the corrected final head and its run are in the PR comment.
- Follow-ups and residual risks: Task 012 residual risks carried unchanged (R1 to R8, `H-R1-3`, L-010-1, L-011-1 to L-011-4, R-012-15 to R-012-24, Deferred-1 to Deferred-3). Intake risks R-013-1 to R-013-8 and Specification risks R-013-9 to R-013-15. Candidate follow-ups, not part of this task: queued offline writes with idempotency keys and conflict review; a user-facing "clear saved data" control (R-013-12).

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
