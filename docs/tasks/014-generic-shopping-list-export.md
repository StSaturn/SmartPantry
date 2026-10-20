# Task 014: Generic shopping-list export

- Status: Draft (Gate 1 Intake PASSED and merged 2026-10-20; not Ready, Specification not started)
- Owner: Delivery Lead (Intake); Product/UX Designer (Specification)
- Related decision/docs: `product/roadmap.md` (Phase 2, P2 "Generic shopping-list export (text/share sheet), no retailer integration"), `product/user-stories.md` US-2.8, `product/mvp.md` ("Shopping", "Not in the first release"), `product/open-questions.md` ("Export a generic shopping list rather than attempting retailer checkout"; pre-beta question 3), `product/user-flows.md` ("Build a shopping list" step 6), `architecture/integrations.md` ("Retailer behavior", "Failure behavior"), `architecture/security-privacy.md` (sensitive data, high-risk confirmations), `delivery/phase-2-plan.md` (Task 014, Q-EXPORT, acceptance-journey step 6), `delivery/quality-strategy.md` ("State and failure requirements"), `tasks/007-shortfall-and-shopping-list.md` (the list it exports), `tasks/013-mobile-offline-read-cache.md` (saved-data states it must coexist with)

This is the one authoritative Task 014 file. It holds the Intake record (Gate 1) now and will hold the Specification, Design/Architecture, and later gate sections, each added by its own gate. **Where a later section differs from this one, the later section wins, except that it may tighten but never loosen a binding boundary or split trigger below.** Nothing here designs the feature: Intake states the outcome, the bounds, and the evidence later gates must produce.

## Intake record (Gate 1, drafted 2026-10-20)

- Outcome (one sentence): a signed-in household member viewing their shopping list, on web or on the phone, can review a plain-text version of it in a preview and then, by an explicit action of their own, copy it or hand it to the device's share facility, so the list leaves the app only when and where the user chooses, with no retailer, account, or Smart Pantry server involved in the hand-off.
- Roadmap item and stories: Phase 2 P2 "Generic shopping-list export (text/share sheet), no retailer integration"; US-2.8 ("export my shopping list as plain text or via the share sheet"); `phase-2-plan.md` Task 014 and decision label Q-EXPORT (recommended default: plain text, copy and share); acceptance-journey step 6 ("The user exports the list as text and sees a preview first"). It also carries out the approved prototype default "Export a generic shopping list rather than attempting retailer checkout" (`open-questions.md`).
- Authority to start Intake: explicit founder authority of 2026-10-20 (founder chat instruction, recorded by the Delivery Lead) to start Task 014, with routine reversible phase-gate work delegated to the Portfolio PM (standing direction of 2026-10-18, recorded in `delivery/status.md`, "Oversight"). It authorizes this docs-only Intake. It does not authorize Specification, Design, Implementation, a migration, a retailer or provider, an account, credential, term, or cost, a release, or any change to draft PR #31.
- Predecessor check: Task 013 is durably Done. Closure PR #40 merged as `d065fabdc8eb7ea7754ba2c2bba2ef87c59468e1` (`main` CI run 39389836184 success) and Done-record PR #41 merged as `bc1b982e230babf81594b1def805fe53a33ca8f9` (`main` CI run 39391953361 success). Task 013 itself is not reopened; its open items (US-2.5, journey step 9, device evidence Not run) are carried unchanged and are not affected by this task.

### Classification

| Question | Answer | Basis |
| --- | --- | --- |
| Schema-spanning | NO | No table, no migration, no RLS or grant change. Migration 0011 stays free and is NOT reserved. If Specification or Design finds one is needed, trigger T014-S1 fires |
| API contract owner | NONE held, none needed | Export reads the list through the existing `shopping.get` (`ShoppingItemDTO`) that web and mobile already consume. The formatter takes the DTO fields as input. A new or changed procedure, input, or output is T014-S1 |
| Shared domain contract | One new pure function in `packages/domain` (formatting only, no I/O, no clock read, no locale global; input is the `shopping.get` result, that is `items: ShoppingItemDTO[]` plus `measurementSystem`, and the generation date and any saved-copy label are caller-supplied parameters) | `CLAUDE.md` ("Keep business rules in `packages/domain`") and `phase-2-plan.md` ("a pure formatting function in `packages/domain` (no API change)"). It reuses the existing quantity description (`describeShoppingQuantity`) so web, mobile, and export show the same words. No existing domain export changes behavior |
| External provider | NO | No retailer, store, affiliate, coupon, price, or catalog service; no new SDK vendor, key, or account. Browser and platform share/copy facilities are the user's own device features, not integrations. A dependency used only for the device share or clipboard is an ordinary dependency to be named at Design, and is limited by T014-S5. Mobile share needs no dependency (React Native core `Share`), but mobile Copy has no existing dependency (`apps/mobile/package.json` has no clipboard module today): adding one is ordinary only if the Task 012 native-configuration and bundle-graph gates still pass, otherwise T014-S5 fires. Design decides this before the Specification freezes the mobile Copy criteria |
| Founder triggers (`team-charter.md`, "Escalation") | None requiring a stop at Intake. One Specification-time confirmation: Privacy | The plan lists "Privacy (user-initiated share)". Intake judges, as it did for the Task 013 on-device copy, that exporting data the user already sees, to a destination the user picks, by an action the user takes, transfers nothing to Smart Pantry or any third party and is not new personal data, retention, or sharing by the product. A privacy expansion is founder-only, so this stays a judgment: the Technical Lead confirms the classification at Gate 1 and the Specification puts the content and format choices (T014-D1 to T014-D3) in its single decision batch, recommended defaults stated, for founder approval. Intake does not pause for it. If the Technical Lead disagrees with the judgment at Gate 1, T014-D1 becomes a founder stop before Specification. Scope: no new capability beyond the roadmap row. Safety: no inventory or list mutation. Cost: $0. External provider, destructive, production, release: none |
| Safety | No mutation, no purchase, no deduction, no substitution | See "Privacy, confirmation, and safety boundaries" |
| Hosted Verification | N/A expected; rationale to be approved by the Technical Lead per `phase-gates.md` rule 6 | Rule 6 forbids N/A only for a task that touches the database or API, and this task adds no API, database, or server change. If any appears, T014-S1 fires and the read-only hosted minimum applies |
| Work-in-progress slot | Non-schema slot (limit 1), claimed at Implementation, not at this docs-only Intake | Free since Task 013 Closure. No other non-schema task is active; PR #31 is a kept draft outside the slot |

### Dependencies

| Dependency | State | Effect |
| --- | --- | --- |
| Task 007 shopping list (`shopping.get`, `ShoppingItemDTO`, `describeShoppingQuantity`) | Done | The only data source. Items carry name, a quantity with its original text and approximate flag, checked state, edited flag, and source recipes |
| Task 012 mobile client foundation (`AllowedApi`, `useResource`, Shopping tab, state matrix) | Done | Mobile hosts the share action; the mobile slice follows the web slice or the shared formatter, as Design chooses |
| Task 013 saved-data views (saved copy with age, offline launch, read-only) | Done | Export may be offered from data the screen is displaying, including a saved copy; the preview must then say it is saved data with its age (T014-D4). Export reads the displayed data, never the cache module, and writes nothing to the cache |
| Task 008 to 011, 009 reconciliation, equipment | Done | Not touched. Export never reads pantry, recipe, equipment, exclusion, or deduction data |
| Real provider sign-in, a real signed-in mobile session | NOT available (Deferred-1, Deferred-2) | Mobile device behavior of the platform share sheet cannot be proven on a real signed-in device. Recorded under "Evidence for later gates", never invented, no session injector (Task 012 Q3 stands) |
| Migration 0011, API contract owner | Free; not reserved | Not needed |
| Any retailer, price, coupon, or checkout capability | NOT available and NOT part of this task | Phase 4 "Commerce pilots", one integration at a time, with its own Intake, ADR, and founder decisions |

### User outcome

The Organizer who has built a shopping list can get it out of Smart Pantry as ordinary text: preview exactly what will leave the app, then copy it or send it through the share facility of their own device to wherever they choose (notes, messages, notes, messages, or email). The user stays in control of what is included and where it goes, and nothing happens until they act.

### In scope (one reviewable change)

- A pure formatting function in `packages/domain` that turns a shopping list (the `shopping.get` result: `ShoppingItemDTO` items plus the household's measurement system; the generation date and any saved-copy label are caller-supplied inputs, never read from a clock or locale) into plain text, deterministically: one line per item with its name and its quantity described the same way the list screens describe it, preserving the user's original text and the approximate marker and never inventing, converting, merging, or rounding an amount; a stable item order that matches the list screen; a documented treatment of checked items (T014-D2); no HTML, markup, or tracking content; and safe output for hostile or odd item names (very long, multi-line, leading list-like characters, control characters, emoji).
- A preview shown before anything leaves the app, containing exactly the text that copy and share will use (the preview and the exported text come from the same function call and cannot differ).
- A user-initiated action to copy the text, and a user-initiated action to open the share facility: the Web Share API where the browser provides it, and the platform share sheet on the phone. Where a facility is unavailable or refused, the preview and the other action still work and the user is told what happened.
- Web and mobile surfaces for the above on the existing Shopping list screens, with the states in the acceptance criteria below.
- Tests: domain unit tests for the formatter (every quantity kind, ordering, checked handling, hostile names, determinism, no network or storage access), component tests for both clients (every state, announcements, keyboard), and the secret and log scans over the new paths.
- Documentation updates in the same change as behavior (`phase-2-plan.md` status line, `integrations.md` note that export is not an integration, `user-flows.md` only if the flow wording changes), and a `CLAUDE.md` Commands entry only if a new command exists and passes.

### Out of scope (each returns to Intake if wanted)

- Selecting, naming, or integrating any retailer, store, delivery service, affiliate program, coupon or loyalty service, price or availability source, or a "supported retailer" send (Phase 4). No retailer deep link, no cart handoff, no retailer-specific format.
- Accounts, credentials, tokens, API keys, terms acceptance, paid services, or any cost.
- Checkout, ordering, payment, unattended or automated purchasing of any kind.
- Any migration, table, RLS or grant change, API procedure change, or server code; any change to an Accepted ADR.
- Server-side export, a server-generated file, an emailed list, a stored or retrievable share link, a public or link-only page, sharing to another Smart Pantry user or household (Phase 3), or any transmission of the list by Smart Pantry itself.
- Export history, saved exports, scheduled or recurring exports, background export, or anything that persists the exported text beyond the screen that shows it (the platform clipboard and the destination app are the user's, outside the product).
- Export of anything other than the shopping list: pantry, recipes, equipment, exclusions, dietary or allergy data, cooking history, household or member names, email addresses, identifiers, and source-recipe names unless the Specification decides otherwise under T014-D1.
- File export (.txt, .csv, .json, PDF), print, QR code, structured formats for third-party apps, and rich or Markdown output, unless the Specification adds one under T014-D3 with a reason; each would also fall under T014-S4.
- Editing the list from the export surface, marking items bought, or any write; moving bought items to the pantry (Task 017, backlog).
- Resolving Task 012/013 residual risks or Deferred items; they stay as recorded. Altering, rebasing, or merging draft PR #31.

### Privacy, confirmation, and safety boundaries (hold at every later gate)

- The exported text contains only what the user can already see on their shopping list screen, for their own household. It must not contain pantry, dietary, allergy, equipment, household, member, email, identifier, token, or analytics content. A list item the user typed (a name or original text) is the user's own content and is exported as written, which is why the preview is mandatory.
- Copy and Share controls exist only inside an opened preview region; there is no Copy or Share control on the list screen outside an open preview. Nothing leaves the app until the user takes an explicit action after seeing the preview. Opening the screen, building the preview, or a refresh never copies, shares, or transmits anything. There is no default, remembered, or one-tap-without-preview path (CLAUDE.md "Require user confirmation before ... sharing private data").
- Smart Pantry makes no network call for export, adds no endpoint, and sends no analytics, log, or crash event containing the list, the exported text, or the choice of share target. Default: nothing is recorded, not even that an export was invoked; adding any new log or analytics event for it is a T014-D1 batch item (founder confirmation). This holds on web and mobile and is covered by the secret scan and a log-review test.
- The clipboard and the share destination are outside the product's control. The preview or its help text says plainly that the list will leave Smart Pantry once copied or shared and that other apps can read it. The product does not read the clipboard or learn which app received the text.
- The export is a proposal-free, read-only transformation. It never changes the list, the pantry, or any quantity; it adds no confirmation prompt that could be mistaken for a purchase; and no wording says or implies an order was placed or items were bought. Checked state is never altered (under the T014-D2 default checked items are omitted, so no checked marker is exported).
- Quantities are exactly those the list holds. The formatter never converts units across dimensions, merges items, rounds, or turns an approximate or text quantity into an exact one; approximate and text-only lines keep their marker. Business rules stay in `packages/domain`; the clients only display, copy, and share the returned string.
- Authorization does not move. The list is read through the existing authorized `shopping.get`; the formatter is given data the screen already holds. A signed-out, expired, or other-household caller cannot reach the export because they cannot load the list.
- No secret, token, personal data, or real household content in source, fixtures, logs, prompts, screenshots, analytics, or this documentation. Test fixtures are synthetic.
- AI is not involved.

### Acceptance criteria (Intake level; measurable; numbered for traceability)

Specification may reword, split, or add criteria, and must keep every one of these observable and testable, but may not loosen or drop one without a recorded decision. QA traces each to evidence at Gate 5.

Output and domain:

- AC1. Given a list with N items, when the formatter runs, then the output has exactly one item line per exportable item (per AC3) in the list screen's order, plus only the header lines permitted by T014-D1 and T014-D4, each line shows the item name and its quantity text exactly as `describeShoppingQuantity` gives it for the household's measurement system, and the output for the same input is byte-identical on repeated calls and on web and mobile for the same input, including the caller-supplied generation date and saved-copy label.
- AC2. Given exact, ranged, approximate, text-only, and no-quantity items, when formatted, then each keeps its own kind: original text is preserved, an approximate quantity keeps its marker, a text-only or missing quantity is not given a number, and no unit is converted, merged, or rounded by the formatter (tested for every `ShoppingQuantity` shape, in US customary and metric).
- AC3. Given checked items, when formatted under the Specification's rule (default T014-D2: unchecked items only, checked items omitted), then the output matches the rule exactly and the preview states what was included.
- AC4. Given hostile item names or text (empty-after-trim, 500-character, multi-line, control characters, leading `-`, `*`, `#`, or numbers, `<script>`, emoji, right-to-left text), when formatted, then the output is plain text with one logical line per item, control characters and line breaks inside a name are neutralized without losing the visible text, and nothing is interpreted as markup anywhere it is displayed.
- AC5. Given the formatter module, when its imports and tests are inspected, then it performs no I/O, reads no clock or locale global (the generation date and saved-copy label arrive as caller-supplied parameters), imports nothing from a client or server package, and is covered by domain tests with the coverage report showing every branch of the new file.

Confirmation and privacy:

- AC6. Given the user opens the Shopping list screen, a refresh runs, or the preview is shown, when no export action is taken, then nothing is copied, shared, written to storage, or sent over the network (asserted with a spy on the clipboard, share, storage, and network seams).
- AC7. Given the preview is visible, when the user activates Copy, then exactly the previewed string is placed on the clipboard and the user sees a status confirming it; and when the user activates Share, then exactly the previewed string is passed to the share facility and no other field is added (title and subject carry no household, user, or recipe data).
- AC8. Given the export code paths, when network, log, analytics, and crash seams are observed in the tests, then no request is made and no event or log line contains list content, the exported text, tokens, or household data; the repeatable secret scan over the web and mobile export files passes; and no new endpoint, procedure, or server file exists (diff check).
- AC9. Given the preview, then it shows the data's scope (what is included and omitted, per AC3) and a plain-words notice that copied or shared text leaves Smart Pantry and can be read by the app it is sent to.

States:

- AC10. Empty: given a list with no exportable items (empty list, or only checked items under the default rule), then the preview shows a clear "nothing to export" message that distinguishes the two cases, Copy and Share are disabled with an explanation, and nothing is copied.
- AC11. Loading: given the list is still loading or refreshing, then export actions are unavailable until a list is present, the loading state is announced, and a refresh that finishes does not silently change a preview the user has already opened (it offers an updated preview instead, T014-D5).
- AC12. Error: given `shopping.get` fails and there is no list in hand, then the existing error state with retry is shown and no export action is offered; given the list is present but copy or share fails or is cancelled, then the user is told in plain words what happened (failed versus cancelled are different messages (cancelled applies to Share only; Copy has no cancel path)), the preview and the other action stay usable, and no partial or empty text is claimed as exported.
- AC13. Offline and saved data (mobile only; web has no saved-copy state): given the device is offline and the screen shows the Task 013 saved copy, then the preview and actions are offered only for the displayed data, the preview states that it is saved data with its age, and copy still works (it needs no network); given no data is displayed, no export is offered. Export never reads the cache module and writes nothing to it; Task 013 tests pass unchanged.
- AC14. Unsupported facility: given the browser or device has no share facility or no clipboard permission, then that action is hidden or disabled with a reason, the other action and the preview remain, and the user can select and copy the preview text by hand.
- AC15. Permission-denied and session: given a signed-out, expired, or other-household caller, then the existing handling applies (sign-in prompt, session message, permission-denied state) and no list text is rendered, copied, or shared; preview text held in component state is cleared on sign-out or unmount (asserted in a component test); the platform clipboard is outside the product (R-014-11).

Accessibility and quality:

- AC16. Given a screen reader and keyboard only, then every export control has a visible and accessible name; the preview is a labelled region the user can reach and read; Copy, Share, close, and retry work from the keyboard with a visible focus order and no focus trap; copied, shared, failed, cancelled, empty, and loading outcomes are announced without moving focus away; touch targets and text scaling follow the Task 012 patterns; axe checks pass on web and the mobile component accessibility assertions pass. A manual VoiceOver/TalkBack pass is recorded as Not run unless performed, never a pass (R8 stands).
- AC17. Given any change, then the existing web unit, integration, and Playwright suites and the Task 012 and 013 mobile suites pass unchanged except intentional, reviewed updates to the Shopping-screen parity goldens and tests (each listed in the Implementation record), the web `shopping.*` behavior is unchanged, the mobile `AllowedApi` allowlist is byte-unchanged (it already contains `shopping.get`; no entry is added), `apps/mobile` still imports no server-only code (bundle-graph and native-configuration gates pass), `pnpm check`, `pnpm test`, and `pnpm build` pass, and CI is green on the exact head.
- AC18. Given the Phase 2 acceptance journey, then step 6 ("The user exports the list as text and sees a preview first") has an automated web journey assertion that previews before any copy or share and shows the exported text equal to the previewed text.

### Decisions

Ordinary choices and founder-confirmation items for the Specification's single batch. No founder decision is open at Intake. Task-scoped IDs per `TEMPLATE.md`. Defaults are recommendations.

| ID | Question | Recommended default | Class |
| --- | --- | --- | --- |
| T014-D1 (Q-EXPORT) | What is included in the text | Item name and quantity text only, plus one short constant header line (the data has no list title) carrying the date the text was generated, and, for saved data only, one saved-copy line (D4); no source-recipe names, no household or user data, no app name or link; recording any log or analytics event for an export is also in this batch, default none | Founder confirmation in the Specification batch (privacy: what leaves the app) |
| T014-D2 | Checked items | Omit checked (already bought) items; the preview says how many were omitted | Ordinary (Portfolio PM) |
| T014-D3 (Q-EXPORT) | Formats | Plain text only; copy and share. No file download, Markdown, CSV, or print | Ordinary; adding any other format returns to Specification and re-checks T014-S4 |
| T014-D4 | Export from saved (offline) data | Allowed from the displayed data, labelled saved with its age in the preview, and in the exported text by an absolute saved timestamp (a relative age is wrong once pasted elsewhere); mobile only | Ordinary, with the Task 013 saved-data rules binding |
| T014-D5 | Preview stability during refresh | A preview already open keeps its text and offers "list updated, refresh preview"; it never changes under the user's finger | Ordinary |
| T014-D6 | Header and footer wording | Short neutral header; no app promotion, no tracking link, no footer | Ordinary for neutral wording; an app name or link in the text is a T014-D1 founder confirmation (and T014-S4) |
| T014-D7 | Platform surfaces | Web and mobile both, formatter first; Design may deliver web then mobile in order if one change would exceed the review bound (T014-S7) | Ordinary |

### Split triggers (binding; any one stops work and returns to Intake or the founder)

| ID | Trigger | Consequence |
| --- | --- | --- |
| T014-S1 | A migration, table, RLS or grant change, server code, API procedure or input/output change, or a change to web `shopping.*` behavior becomes necessary | Stop; re-classify as schema-spanning or an API-contract task and reserve locks |
| T014-S2 | Any retailer, store, price, coupon, delivery, affiliate, or "send to a supported retailer" capability, or a retailer-specific format or deep link | Stop; Phase 4 task with its own Intake, ADR, and founder decisions (external provider, cost, privacy) |
| T014-S3 | An account, credential, token, API key, terms acceptance, or paid service | Founder decision (external provider, cost) |
| T014-S4 | The exported content grows beyond what T014-D1 allows once founder-confirmed (Intake default: per-item name and quantity text, one constant header with the generation date, and the D4 saved-copy line; growth means recipe names, pantry, dietary, household or member data, an app name or link), a file or structured format is added, the text is stored, or Smart Pantry transmits it (server, email, link, history) | Founder privacy decision before any further work |
| T014-S5 | The share or clipboard approach needs a new native permission, native configuration change, a new native module, or a vendor SDK beyond an ordinary dependency; or breaks a Task 012 native-configuration gate | Stop and reassess at Design; may require a founder decision |
| T014-S6 | Any write path, list mutation, mark-as-bought, or pantry change from the export surface | Stop; separate task (Task 017 for bought items) |
| T014-S7 | The change exceeds one reviewable change (more than the formatter plus the two Shopping surfaces and their tests), or cannot be proven by tests without a real session or an injector | Split into slices in order, formatter and web first, then mobile; or escalate the evidence gap. Never add an auth bypass |
| T014-S8 | The formatter needs to convert, merge, or round quantities, or to duplicate a rule that belongs elsewhere in `packages/domain` | Stop; reuse the existing domain function or return to Specification |

### Locks

| Lock | Holder | Note |
| --- | --- | --- |
| Migration | None; 0011 stays free and is not reserved | Reserved only if T014-S1 fires |
| API contract owner | None | The existing `shopping.get` contract is unchanged |
| Non-schema slot | Free at Intake; claimed at Implementation | One non-schema task at a time |
| ADR | None; no Accepted ADR (0001, 0002, 0004, 0005) is changed | A new ADR would be a material architecture decision (founder) |

### Risks

| ID | Risk | Mitigation or owner |
| --- | --- | --- |
| R-014-1 | A user's own free text (an item name or original text) holds something private, and is shared by mistake | Mandatory preview, explicit action, plain notice (AC7, AC9). The product exports only list fields, never other data |
| R-014-2 | Scope creep toward a retailer or "send to store" feature | T014-S2, S3, S4; out-of-scope list; Phase 4 |
| R-014-3 | Preview text differs from copied or shared text | One function call produces both; AC7 asserts equality; AC18 journey assertion |
| R-014-4 | Quantities misrepresented in text (an approximate shown as exact, units converted) | Reuse `describeShoppingQuantity`; AC2; T014-S8 |
| R-014-5 | Exporting stale saved data on mobile is mistaken for current | AC13 and T014-D4 label it with its age; Task 013 rules bind |
| R-014-6 | Platform differences: Web Share is unavailable on many desktop browsers; clipboard permission varies; the iOS and Android share sheets cannot be run on a real signed-in session (Deferred-1, Deferred-2) | AC14 fallbacks; device behavior recorded Not run, never a pass; component tests with fake seams labelled "unit/component evidence, not device evidence" |
| R-014-7 | Hostile or odd item text breaks the output or is interpreted as markup by a destination app | AC4; plain text only; no markup |
| R-014-8 | A log or analytics line leaks list content | AC8; secret scan and log-review test; default of recording nothing |
| R-014-9 | Wording implies a purchase or an order | Boundaries above; copy review at Specification; AC9 |
| R-014-10 | Another household member changes the list while a preview is open | T014-D5; preview states what it was built from |
| R-014-11 | The clipboard and share destinations are outside product control (other apps can read clipboard text) | Disclosed in the preview (AC9); accepted, not mitigable by the product |

### Evidence needed at later gates

| Gate | Evidence this task must produce |
| --- | --- |
| 2 Specification (Product/UX Designer; Technical Lead approves) | Final numbered AC list (AC1 to AC18 kept or tightened), exact preview and notice wording, decisions T014-D1 to T014-D7 with recommended defaults presented once as a batch (T014-D1 for founder confirmation), the delivery record section, a migration delegation line ("not applicable: no migration"), traceability matrix, risks carried and added |
| 3 Design/Architecture (Technical Lead; QA confirms testability) | Design note: formatter signature and module placement in `packages/domain`, how web and mobile obtain the displayed list without a new API, the clipboard and share seams (injectable ports, no direct global use in components), dependency decision under T014-S5, state matrix for both clients, confirmation that no ADR is needed, slice plan if T014-S7 is at risk, test seams and the evidence types per `quality-strategy.md` |
| 4 Implementation (Client Engineer; Domain Engineer for the formatter) | Commit SHAs, passing `pnpm check`, `pnpm test`, `pnpm build` (mobile gates), `pnpm --filter @smartpantry/domain coverage` showing the new file fully covered, `pnpm --filter @smartpantry/mobile test`, web Playwright including the journey step 6 assertion, secret scan output, diff check showing no migration, server, or API change, independent code review result |
| 5 Independent QA | Traceability matrix AC to evidence on a fresh cache-bypassed run, mutation or probe tests of the formatter (quantity kinds, hostile names, checked handling), spies proving no network, storage, log, or analytics activity (AC6, AC8), accessibility results (axe, keyboard, announcements), QA never authored by the implementer, findings with severities |
| 6 Hosted Verification | N/A with rationale approved by the Technical Lead (no database or API change), or a read-only check of `shopping.get` if any server path appears; a signed-in web run of the real preview, copy, and share only if an ephemeral test identity is available (Q-TESTACCT), recorded honestly otherwise; real iOS/Android share sheet behavior, VoiceOver/TalkBack: Not run, never a pass |
| 7 Closure | Closure package, Release Manager completeness check, Portfolio PM audit, CI green on the exact head and on the merge commit, residual-risk list; journey step 6 satisfied for web at least, US-2.8 marked complete only if the evidence limits are accepted by a recorded decision; no release |

### Next gate

Gate 2 (Specification) for Task 014, owned by the Product/UX Designer, on a separate go from the Delivery Lead. Not started. Gate 1 review and audit are recorded below.

## Delivery record

```text
- Gate: 1 Intake PASSED and merged 2026-10-20 (PR #42 merge commit `0452005c2c2fb943897a1d6eb5fe8c6abbc85c9b`, `main` CI run 39402101380 success); Gate 2 Specification not started
- Roles held: Delivery Lead (Intake author); Technical Lead (approver, pending); Portfolio PM (audit under the standing delegation, pending)
- Locks (migration number, API contract owner): none, none (0011 free, not reserved)
- Migration class (A or B) and delegation: not applicable: no migration
- Decisions: none open at Intake; T014-D1 to T014-D7 proposed with defaults for the Specification batch
- Gate log: 2026-10-20 Intake drafted on docs-only branch task-014-intake
- Traceability (AC -> evidence): not yet; Intake-level AC1 to AC18 listed above; matrix is built at Specification and filled at QA
- Findings: none yet
- Hosted verification, browser record, and cleanup: N/A expected (no database or API change); not run
- Portfolio PM audit: PASS WITH CHANGES (fresh-session PM-seat audit, for the Portfolio PM to confirm), changes applied; see the Gate 1 verdict record
- CI: PR #42, exact reviewed heads and runs in the Gate 1 verdict record below
- Follow-ups and residual risks: R-014-1 to R-014-11; Task 013 residuals (US-2.5, journey step 9, device evidence Not run, R-012-22) carried unchanged; PR #31 untouched
```

## Gate 1 verdict record (2026-10-20)

Reviewed package: PR #42 head `4eeb63b3bf2281eb13044f41a344c62c37cb2ed0`, CI run 39398218712 success (docs-only: three files, no migration, API, code, or test file).

| Review | Result | Notes |
| --- | --- | --- |
| Technical Lead approval (fresh independent session; wrote nothing) | APPROVE WITH CHANGES | Classification (non-schema, no provider, no account, cost, or migration), symbol claims (`describeShoppingQuantity`, `ShoppingItemDTO`, `shopping.get`, mobile `AllowedApi`), Task 013 Done facts, PR #31 untouched, ADRs preserved, device and screen-reader evidence honestly Not run: all verified. 9 findings (3 Medium, 6 Low), documentary |
| Portfolio PM-seat audit (fresh independent session, for the Portfolio PM to confirm; not the PM's own act) | PASS WITH CHANGES | No Critical or High. No genuine founder boundary. 9 findings (3 Medium, 6 Low), documentary |

Consolidated corrections applied in one pass (every finding of both reviews, deduplicated): formatter inputs and caller-supplied date and saved label (no clock read, AC1, AC5, D1, D4); exact item-line wording with headers (AC1); T014-S4 reconciled with the D1 default; mobile Copy dependency gap and "new native module" added to T014-S5 and the provider row; mobile-only scope for the saved-data criteria (AC13, D4); AC15 made observable; AC12 cancelled-for-Share-only; AC17 allowlist byte-unchanged and parity goldens named; Copy and Share only inside an opened preview; "store app" example removed; analytics default stated and routed to D1; D6 re-classed; checked-state sentence made non-vacuous; privacy-disagreement path stated; `measurementSystem` source and absence of a list title recorded; founder-authority source recorded; status and plan wording fixed (no circular CI reference; Decisions needed updated).

Coverage statement: the criteria cover output, confirmation, privacy, empty, loading, error, offline (mobile saved data), unsupported facility, permission and session, and accessibility. All device, VoiceOver and TalkBack, and real signed-in share-sheet behavior is Not run; component and unit results with fake seams are not device evidence. Nothing in this record is a pass of Specification or later.

Gate 1 verdict: PASSED. PR #42 (reviewed final head `f4d611bc8537e0c65f611904e1e8c2c54138d2f1`, PR run 39399991696 success) was merged under the standing docs-only Gate 1 authority as `0452005c2c2fb943897a1d6eb5fe8c6abbc85c9b` (parents `bc1b982` and `f4d611b`, no head drift); `main` CI run 39402101380 completed success on that merge commit. The corrected head and run are also in the PR #42 comment. Gate 2 readiness: ready for a Specification go from the Delivery Lead; no founder decision is open (T014-D1 is the one confirmation queued for the Specification batch, with a recommended default; D2 to D7 carry their defaults).
