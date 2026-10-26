# Task 014: Generic shopping-list export

- Status: **Done 2026-10-25** (Gate 7 Closure PASSED: PR #55 merged as `24ddb70bcb4978647b4fe05889a4b17c24f903fc` at reviewed head `1d231bfac648506ca56593560077c11f99dd6a62` (PR run 40247090698 success), merge-commit `main` run 40247820429 success; consolidated report `014-closure-package.md`; Independent QA record `014-independent-qa-record.md`). Gates passed: 1 Intake (PR #42), 2 Specification (PR #44), 3 Design/Architecture (PR #45), 4 Implementation (slices A PR #47, B PR #49, C PR #51), 5 Independent QA PASS (PR #54, `fc7978e3725f47d77814c2cca5f9a19f16d9ce3e`); Gate 6 Hosted Verification N/A. **US-2.8 is implemented on web and mobile with component evidence only and is not end-to-end complete; journey step 6 is not satisfied end to end** (AC18 amendment). Exact SHAs and CI runs for every gate: the closure package section 8 and the sections below.
- Owner: Delivery Lead (Intake, done); Product/UX Designer (Specification, passed); Technical Lead (Design/Architecture, passed); Domain Engineer (Gate 4 slice A)
- Related decision/docs: `product/roadmap.md` (Phase 2, P2 "Generic shopping-list export (text/share sheet), no retailer integration"), `product/user-stories.md` US-2.8, `product/mvp.md` ("Shopping", "Not in the first release"), `product/open-questions.md` ("Export a generic shopping list rather than attempting retailer checkout"; pre-beta question 3), `product/user-flows.md` ("Build a shopping list" step 6), `architecture/integrations.md` ("Retailer behavior", "Failure behavior"), `architecture/security-privacy.md` (sensitive data, high-risk confirmations), `delivery/phase-2-plan.md` (Task 014, Q-EXPORT, acceptance-journey step 6), `delivery/quality-strategy.md` ("State and failure requirements"), `tasks/007-shortfall-and-shopping-list.md` (the list it exports), `tasks/013-mobile-offline-read-cache.md` (saved-data states it must coexist with)

This is the one authoritative Task 014 file. It holds the Intake record (Gate 1) and the Specification (Gate 2, the last section of this file, binding where it differs), and will hold the Design/Architecture and later gate sections, each added by its own gate. **Where a later section differs from this one, the later section wins, except that it may tighten but never loosen a binding boundary or split trigger below.** Nothing here designs the feature: Intake states the outcome, the bounds, and the evidence later gates must produce.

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
- AC18. Given the Phase 2 acceptance journey, then step 6 ("The user exports the list as text and sees a preview first") has an automated web journey assertion that previews before any copy or share and shows the exported text equal to the previewed text. **Amended by founder decision 2026-10-23 (see "AC18 amendment"); the Playwright requirement here is superseded.**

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
| R-014-3 | Preview text differs from copied or shared text | One function call produces both; AC7 asserts equality; AC18 component-level journey assertion (as amended) |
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
| 4 Implementation (Client Engineer; Domain Engineer for the formatter) | Commit SHAs, passing `pnpm check`, `pnpm test`, `pnpm build` (mobile gates), `pnpm --filter @smartpantry/domain coverage` showing the new file fully covered, `pnpm --filter @smartpantry/mobile test`, the web component-level journey test for step 6 (AC18 as amended 2026-10-23; the Playwright journey of the Intake is superseded) and the existing Playwright suite unchanged, secret scan output, diff check showing no migration, server, or API change, independent code review result |
| 5 Independent QA | Traceability matrix AC to evidence on a fresh cache-bypassed run, mutation or probe tests of the formatter (quantity kinds, hostile names, checked handling), spies proving no network, storage, log, or analytics activity (AC6, AC8), accessibility results (axe, keyboard, announcements), QA never authored by the implementer, findings with severities |
| 6 Hosted Verification | N/A with rationale approved by the Technical Lead (no database or API change), or a read-only check of `shopping.get` if any server path appears; a signed-in web run of the real preview, copy, and share only if an ephemeral test identity is available (Q-TESTACCT), recorded honestly otherwise; real iOS/Android share sheet behavior, VoiceOver/TalkBack: Not run, never a pass |
| 7 Closure | Closure package, Release Manager completeness check, Portfolio PM audit, CI green on the exact head and on the merge commit, residual-risk list; journey step 6 recorded as NOT satisfied end to end (superseded by the AC18 amendment of 2026-10-23: component evidence only, signed-in browser evidence Not run), and US-2.8 marked complete only if those evidence limits are accepted by a recorded decision; no release |

### Next gate

Gate 2 (Specification) for Task 014, owned by the Product/UX Designer: drafted 2026-10-20, see "Specification (Gate 2)" at the end of this file. Gate 1 review and audit are recorded below.

## Delivery record

```text
- Gate: 7 Closure prepared 2026-10-25 (Gates 1 to 5 passed, Gate 6 N/A); history: 3 Design/Architecture PASSED 2026-10-23 (PR #45 merged as `e19b4823004d97a79ba6e6226f82d6b3e6a0a1ac`, `main` CI run 40007821993 success; confirmed head `81ac3faea0ed073976a1cd1d63f5daced581073f`, PR run 39977879598 attempt 3 success, base `main` `4183305f385e90b9ea835693fbdc9429d358311e` unmoved); AC18 amended and T014-S5 decided by the founder 2026-10-23; the founder approved the four-item authorization packet 2026-10-23; Gate 4 slice A authorized (slices B and C each need their own later go)
- Roles held: Delivery Lead (Intake author, Gate 2 go); Product/UX Designer (Specification author); Technical Lead (approver; exact-head approval in the PR #44 comment); Portfolio PM (PM-seat confirmation under the standing delegation; in the PR #44 comment); Engineers, QA, Release Manager: not assigned
- Locks (migration number, API contract owner): none, none (0011 free, not reserved)
- Migration class (A or B) and delegation: not applicable: no migration is expected and any migration fires T014-S1. No development migration approval is delegated or needed; if one appears, the founder approves
- Decisions: T014-D1 APPROVED by the founder as recommended, 2026-10-22 (D1a dated header kept, D1b saved-copy export allowed with its exact dated line, D1c no export analytics, log, crash event, or counter); T014-D2 to D7 ordinary defaults recorded; approved by the Technical Lead and Portfolio PM-seat at Gate 2 (exact-head approvals in the PR #44 comment; the merge conditions in "Gate 2 status" held)
- Gate log: 2026-10-20 Intake drafted (branch task-014-intake); Gate 1 PASSED and merged 2026-10-20; 2026-10-20 Specification drafted by the Product/UX Designer (branch task-014-specification, base fe70442); 2026-10-20 fresh Technical Lead review and PM-seat audit, one correction pass, delta reviews and a touch-up (verdict record below); 2026-10-22 founder approved T014-D1 as recommended; 2026-10-22 touch-up recording it, then final exact-head reviews (PR #44 comment)
- Traceability (AC -> evidence): planned matrix AC1 to AC20 in the Specification section; results filled at Gates 4 and 5
- Findings: Gate 2 reviews found no Critical; Technical Lead 1 High, 8 Medium, Low and Info; PM-seat 3 Medium, Low and Info; all documentary, all dispositioned in one correction pass (see the Gate 2 verdict record)
- Hosted verification, browser record, and cleanup: N/A expected (no database or API change; rationale for the Technical Lead to approve per `phase-gates.md` rule 6); not run
- Portfolio PM audit: Gate 1 PASS WITH CHANGES; Gate 2 PM-seat audit PASS WITH CHANGES (for the Portfolio PM to confirm), changes applied; final exact-head confirmation in the PR #44 comment; see the Gate 2 verdict record
- CI: Gate 1 as above; Gate 2: reviewed head `87667542634332099c8ed95957d9dd304bc07007` PR run 39863435636 success, merge commit `4183305f385e90b9ea835693fbdc9429d358311e` `main` run 39865401851 success
- Follow-ups and residual risks: R-014-1 to R-014-25 (R-014-19 to R-014-25 added by Design); Task 013 residuals (US-2.5, journey step 9, device evidence Not run, R-012-22) carried unchanged; device share sheet, VoiceOver, and TalkBack Not run; PR #31 untouched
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

## Specification (Gate 2, drafted and reviewed 2026-10-20)

Owner: Product/UX Designer. Approver: Technical Lead; the Portfolio PM audits routine decisions D2 to D7; the founder confirms T014-D1 only (privacy: what leaves the app). **This section is the binding specification. Where it differs from the Intake record above, this section wins, and it only tightens or adds; no Intake acceptance criterion, boundary, or split trigger is loosened or dropped.** The Intake text above is kept unchanged as history.

Authority: the Delivery Lead's Gate 2 go of 2026-10-20 under the founder's standing delegation for routine reversible phase work (`delivery/status.md`, "Oversight"). It authorizes this docs-only Specification. It does not authorize Design, Implementation, a dependency, a release, or any change to draft PR #31.

### Specification summary

- User outcome: unchanged from Intake.
- Classification: unchanged (non-schema, no provider, no account or cost, no migration, no API change, no ADR).
- Development migration delegation: **not applicable: no migration.** Migration 0011 stays free and is not reserved. If any migration, table, grant, or API change appears, T014-S1 fires and this line is void.
- Data and API impact: none to the database or API. One new pure domain function (below). The mobile `AllowedApi` allowlist is byte-unchanged.

### Exported text (T014-D1, D2, D4, D6 defaults made exact)

The domain function takes the `shopping.get` result (`items: ShoppingItemDTO[]`, `measurementSystem`) plus two caller-supplied strings and returns `{ text, includedCount, omittedCheckedCount }`. Design fixes the exact TypeScript signature and module name; the behavior below is binding.

- `generatedOn`: a calendar date string `YYYY-MM-DD` that the client derives from the device's local date. The formatter never reads a clock or locale.
- `savedOn`: `null` for live data; for a mobile saved copy, the device-local `YYYY-MM-DD` of the saved view's `savedAt` instant. The mobile screen takes `savedAt` from the saved view it is already displaying (the `useSavedResource` result the Task 013 banner uses), never from the cache module; the view or its callback may be extended to pass it to the export surface, and Design decides how. Date only, no time of day.
- Return on bad input: the formatter returns the repo's `Result` (`ok`/`err`, `packages/domain/src/result.ts`), never throws; Design fixes the exact signature and error shape (AC20).
- Layout, lines joined with `\n`, no trailing newline, no footer, no app name, no link:

```text
Shopping list, 2026-10-20
Saved copy from 2026-10-18. It may be out of date.      <- only when savedOn is set

- Milk: about 500 ml
- Flour: 2 cups
- Salt
```

- Item line: `- ` + name, then `: ` + quantity text when the quantity text is not empty (emptiness is tested after neutralization, so whitespace-only text gives a bare `- name`). Quantity text is exactly `describeShoppingQuantity(item.quantity, measurementSystem)`; for text-only or no-number items that function already returns the user's original text, and an empty result gives a line with no `: `.
- Item set and order: unchecked items only (T014-D2), in the order `shopping.get` returns them, which is the list screen's open-items order. `omittedCheckedCount` counts the checked items left out. Checked state is never written into the text.
- A single empty line always separates the header block (header line, plus the saved line when present) from the first item line.
- When `includedCount` is 0, `text` is the empty string (no header either), so there is nothing to copy or share.
- Neutralization (AC4), applied to every name and quantity text, in this order: (1) each run of the explicit whitespace set (U+0009 to U+000D, U+0020, U+0085, U+00A0, U+1680, U+2000 to U+200A, U+2028, U+2029, U+202F, U+205F, U+3000) and of control characters (C0, C1, DEL) becomes one space; (2) these invisible or direction-forcing characters are removed: bidirectional override, embedding, and isolate controls (U+202A to U+202E, U+2066 to U+2069), U+FEFF, U+200B, U+2060, and the Unicode Tags block (U+E0000 to U+E007F); (3) leading and trailing spaces are trimmed. Nothing else is altered: visible characters, emoji sequences (U+200D and variation selectors U+FE00 to U+FE0F are kept), the bidirectional marks U+200E, U+200F, and U+061C (kept), and right-to-left letters stay as written. Names are not truncated, escaped, or quoted. A name that is empty after this becomes `(no name)` so the item count stays exact (defensive: the API already requires a name). Because every item line starts with `- `, a name that begins with `-`, `*`, `#`, or a number cannot change the line structure of the text; the product displays the text only as plain text. A right-to-left name may still reorder visually next to the Latin `- ` and `: ` in a destination; that is accepted (R-014-13). What another app does with that text is outside the product (R-014-7, R-014-11).

### Exact user-facing wording

All strings below are binding (AC19) and tested verbatim; `{n}` and `{m}` are counts, singular when 1 (`item`, `items`). Wording never says or implies an order, purchase, or "bought".

| Place | Exact text |
| --- | --- |
| List-screen control (the only export control outside an open preview) | Button label `Export as text`. Disabled with `Export is available once your list has loaded.` while loading |
| Preview region | Labelled by heading `Text version of your list`; read-only, selectable text block with accessible name `Exact text that Copy and Share will use` |
| Scope line (shown when at least one item is exportable; the empty messages below replace it otherwise) | `Includes {n} open {item/items}. Left out: {m} checked {item/items}.` when m > 0; `Includes {n} open {item/items}. Nothing is left out.` when m = 0 |
| Content line (always shown) | `Only item names and amounts are included. Nothing from recipes, your pantry, or your household is added. Anything you typed into an item is included as you wrote it.` |
| Disclosure notice (AC9, always shown, above the buttons) | `Once you copy or share this text, it leaves Smart Pantry. Other apps can read copied text, and your device may keep or sync its clipboard. Smart Pantry does not see where it goes.` |
| Buttons | `Copy text`, `Share`, `Close preview` |
| Saved data (mobile, T014-D4), shown in the preview above the text block | `Saved copy from {age}. It may be out of date.` where `{age}` is the Task 013 banner's age label (for example `3 hours ago`, `just now`). The exported text carries its own absolute-date saved line, so the saved fact appears once as this sentence and once inside the text block; that is accepted |
| Copy succeeded | `Copied to the clipboard.` |
| Copy failed | `Couldn't copy. You can select the text above and copy it yourself.` |
| Share menu closed without a reported cancel | `Share menu closed. Smart Pantry can't see whether or where it was shared.` |
| Share cancelled (Share only) | `Sharing cancelled. Nothing was sent.` |
| Share failed | `Couldn't open sharing. You can still copy the text.` |
| Text could not be prepared (formatter returned `err`, AC20) | `Couldn't prepare the text version of your list.` (no preview, no Copy or Share; the rest of the screen is unchanged) |
| Exported placeholder for an empty name (inside the text) | `(no name)` |
| Copy unavailable | `Copying isn't available here. Select the text above and copy it yourself.` (Copy disabled with this reason) |
| Share unavailable | `Sharing isn't available on this device or browser. You can copy the text instead.` (Share disabled with this reason) |
| Empty list | `Your shopping list is empty. There is nothing to export.` |
| Only checked items | `All {n} items are checked off, so there is nothing left to export.` (singular: `Your 1 item is checked off, so there is nothing left to export.`) |
| Empty, controls | Copy and Share disabled with `Copy and Share are unavailable until there is something to export.` |
| List loading | Each client's existing loading wording and announcement are kept exactly as they are (web and mobile strings may differ; for example the mobile constant carries an ellipsis) and are outside the AC19 verbatim test; export is unavailable as above |
| List changed while preview open (T014-D5; "changed" means the formatter on the newly displayed data returns different `text` from the open preview) | `Your list changed. Refresh the preview to see the update.` with button `Refresh preview`; the shown text and what Copy and Share send stay unchanged until the user activates it |
| Preview opened / closed (live region) | `Preview opened. {n} {item/items} included.` and `Preview closed.` |
| Error, permission, session | The existing Shopping error, retry, sign-in, session, and permission-denied wording and behavior, unchanged; no export control, no preview, no list text |

Share outcome mapping (binding): web `AbortError` and React Native `dismissedAction` map to `Sharing cancelled. Nothing was sent.`; any other rejection or thrown error maps to `Couldn't open sharing. You can still copy the text.`; any other resolved result maps to `Share menu closed. Smart Pantry can't see whether or where it was shared.`. No message claims that the text was delivered. Platforms differ in whether a dismissal is reported (Android may not report it), so the cancelled message is shown only when the platform reports it; real device outcomes are Not run (R-014-6).

The Share facility receives the text only: on web `navigator.share({ text })`, on mobile React Native `Share.share({ message })`. No `title`, `subject`, or `url` field is set (AC7). Design may not add one without returning to Specification.

### Acceptance criteria (final; AC1 to AC18 carried from Intake unchanged in force, tightened where stated, plus AC19 and AC20)

Each is given/when/then, observable, and testable by someone who did not write it. Unless marked, a criterion applies to web and mobile.

- AC1. Given a list of N items of which K are unchecked, when the formatter runs, then `text` has exactly K item lines (each `- name` or `- name: quantity` as specified above, quantity text exactly `describeShoppingQuantity` for the household measurement system, then neutralized), in the order of the input, preceded only by the header line, for saved data the saved line, and one empty line; `includedCount` is K and `omittedCheckedCount` is N minus K; and the same input (including `generatedOn` and `savedOn`) gives byte-identical `text` on repeated calls and in both clients.
- AC2. Given exact, ranged, approximate, text-only, and no-quantity items, when formatted in US customary and in metric, then each keeps its own kind: a text-only or no-number quantity keeps the user's original text as `describeShoppingQuantity` returns it, a numeric amount is exactly the words `describeShoppingQuantity` returns for the household system (the same words the list screens show), an approximate amount keeps its `about` marker, a text-only or missing quantity gets no number, and the formatter itself performs no conversion, merge, or rounding beyond that call (a test per `ShoppingQuantity` shape and per system).
- AC3. Given checked items, when formatted under T014-D2, then checked items are absent from `text`, `omittedCheckedCount` is correct, and the preview shows the exact scope line from the wording table.
- AC4. Given hostile names or quantity text (empty after trim, 500 characters, multi-line, tab and other control characters, U+2028, bidirectional override characters, leading `-`, `*`, `#`, or `1.`, `<script>`, emoji with U+200D, right-to-left text, U+200E and U+200F, a Tags-block character, U+200B, U+FEFF, a whitespace-only quantity text), when formatted, then the output follows the neutralization rules exactly, has one line per item, loses no visible text apart from the removed controls, and the clients show it as inert text (a text node, never HTML; asserted by rendering `<script>` text and finding no element).
- AC5. Given the formatter module, when its imports and tests are inspected, then it performs no I/O, reads no clock or locale global (`generatedOn` and `savedOn` are parameters), imports nothing from a client or server package, and the domain coverage report shows every branch of the new file covered.
- AC6. Given the user opens the Shopping screen, a refresh runs, or the preview is shown, when no Copy or Share action is taken, then nothing is copied, shared, written to storage, or sent over the network (spies on the clipboard, share, storage, and network seams). Copy and Share controls are rendered only inside an open preview (a test asserts none exists while the preview is closed).
- AC7. Given the preview is visible, when the user activates Copy, then exactly the previewed `text` is placed on the clipboard and `Copied to the clipboard.` is shown as visible text in the preview and announced; when the user activates Share, then exactly that `text` is passed as the only field (web `{ text }`, mobile `{ message }`; no title, subject, or url) and the outcome message from the mapping is shown as visible text and announced. The string in the preview, on the clipboard, and passed to share is one value from one formatter call (asserted by identity of value across the three).
- AC8. Given the export code paths, when network, log, analytics, and crash seams are observed, then no request is made and no event or log line contains list content, the exported text, tokens, or household data, and no event of any kind records that an export was opened, copied, or shared (T014-D1 default); the repeatable secret scan over the new web and mobile files passes; and a diff check shows no migration, endpoint, procedure, or server file.
- AC9. Given the preview, then it shows the scope line, the content line, and the disclosure notice exactly as in the wording table, and the disclosure notice is above the Copy and Share buttons in reading order.
- AC10. Given no exportable items, then the preview shows the matching empty message (empty list versus only checked items; the two messages differ), Copy and Share are disabled with the stated reason, and nothing is copied or shared.
- AC11. Given the list is loading or refreshing and no list is held, then `Export as text` is disabled with its reason and the loading state is announced; given a preview is already open and a refresh delivers different data, then the shown text, Copy, and Share are unchanged and, only if the formatter on the new data returns different `text`, `Your list changed. Refresh the preview to see the update.` appears (an update with identical `text` shows nothing); and only `Refresh preview` replaces the text (T014-D5).
- AC12. Given `shopping.get` fails with no list in hand, then the existing error state with retry is shown and no export control or preview exists; given the list is present and Copy or Share fails, then the matching failed message is shown as visible text and announced, the preview and the other action stay usable, and nothing is claimed as exported; given Share is dismissed by the user, then `Sharing cancelled. Nothing was sent.` is shown and announced where the platform reports the dismissal, and otherwise the neutral closed-menu message is shown and no cancelled claim is made (Copy has no cancel path).
- AC13. Mobile only (web has no saved-copy state). Given the device is offline and the screen shows the Task 013 saved copy, then the preview and actions are offered for the displayed data only, the preview shows `Saved copy from {age}. It may be out of date.`, the text carries the `savedOn` line, and Copy and Share work with no network; given no data is displayed, no export is offered. Export never reads or writes the cache module (`savedOn` comes from the displayed saved view), and the Task 013 tests pass unchanged. A preview that is open closes, and its text is cleared, when the data it was built from stops being displayed (the saved copy expires, the session ends, or the screen unmounts); if the displayed data switches between saved and live while it is open, the T014-D5 rule applies.
- AC14. Given no share facility, or a refused or missing clipboard, then that action is disabled with its exact reason text, the other action and the preview remain, and the preview text can be selected by hand on web and on mobile (on mobile the text block is selectable).
- AC15. Given a signed-out, expired, or other-household caller, then the existing handling applies and no list text is rendered, copied, or shared; preview text held in component state is cleared on sign-out and on unmount (asserted in a component test); the platform clipboard is outside the product (R-014-11).
- AC16. Given a screen reader and keyboard only, then every export control has a visible and accessible name; the preview is a labelled region (heading and accessible name as in the wording table) that receives focus on open and returns focus to `Export as text` on close; Copy, Share, Refresh preview, and Close preview work by keyboard with a visible focus order and no trap; every outcome and state message in the wording table is announced through a polite live region without moving focus; the disabled-reason text is programmatically associated with its control (web: `aria-describedby`; mobile: visible adjacent text also carried in the control's accessibility hint); touch targets and text scaling follow the Task 012 patterns; axe passes on web and the mobile component accessibility assertions pass. A manual VoiceOver/TalkBack pass is recorded Not run unless actually performed; it is never recorded as a pass (R8 stands).
- AC17. Given any change, then the existing web unit, integration, and Playwright suites and the Task 012 and 013 mobile suites pass unchanged except intentional, reviewed updates to the Shopping-screen parity goldens and tests (each listed in the Implementation record); web `shopping.*` behavior and the mobile `AllowedApi` allowlist are byte-unchanged; `apps/mobile` imports no server-only code (bundle-graph and native-configuration gates pass); `pnpm check`, `pnpm test`, and `pnpm build` pass; and CI is green on the exact head.
- AC18. Given the Phase 2 acceptance journey, then step 6 has an automated web Playwright assertion that the preview is shown before any copy or share, that nothing was copied or shared before the user acted, and that the text passed to Copy (and to Share where the browser provides it) equals the previewed text. Chromium in CI usually provides no Web Share, so the Share clause is not counted as CI evidence unless it actually runs. **Amended by founder decision 2026-10-23: see "AC18 amendment" below; the amendment replaces this criterion's end-to-end Playwright requirement.**
- AC19 (added). Given the strings in the wording table and the header, saved-line, and `(no name)` templates of the exported text, then each user-facing string in both clients and each template equals the specification verbatim (a test per string, singular and plural forms included), no exported-text template contains an app name or a link, and no string anywhere contains a word implying an order, purchase, or "bought". (Interface strings may name Smart Pantry, as the disclosure notice does; the exported text never does.)
- AC20 (added). Given a date-bearing header, when `generatedOn` or `savedOn` is not a valid `YYYY-MM-DD` calendar date, then the formatter returns `err` (a `Result`, never a throw) rather than emitting it (so a caller cannot inject free text through the date parameters), the clients show `Couldn't prepare the text version of your list.` and no preview, and the clients derive both strings from the device's local date without any new storage.

### Decisions (single batch, presented once; defaults are recommendations)

| ID | Decision | Recommended default | Who decides | Status |
| --- | --- | --- | --- | --- |
| T014-D1 (Q-EXPORT) | What may leave the app, and whether any export or share event exists | **Approve:** per item, name and quantity text only; one header `Shopping list, {YYYY-MM-DD}` carrying the generation date; for mobile saved data only, one `Saved copy from {YYYY-MM-DD}. It may be out of date.` line; nothing else (no source recipes, pantry, dietary, household, member, email, identifier, app name, or link). **No analytics, log, or crash event of any kind for export, not even a counter**: privacy-minimal and removes any export-specific path to a vendor (the clipboard and share destination remain outside the product); cost: no usage signal for export at Phase 2 closure or beta review. Item names and original text are user-typed and exported as written, protected by the mandatory preview and the disclosure notice. Confirmation also covers exporting the displayed Task 013 saved copy on mobile, a use beyond the read-only display approved in T013-D2. Answerable in three parts: D1a header date (keep, or option B drop it), D1b exporting the displayed saved copy on mobile with its dated saved line (keep, or option C no export from saved data), D1c no export event (keep); "approve" means all three as recommended | Founder (privacy: what leaves the app) | **APPROVED by the founder exactly as recommended, recorded 2026-10-22: D1a keep the dated header `Shopping list, YYYY-MM-DD`; D1b allow export of the displayed mobile saved copy with the exact line `Saved copy from {YYYY-MM-DD}. It may be out of date.`; D1c record no export analytics, log, crash event, or counter.** Options B and C were not chosen |
| T014-D2 | Checked items | Omit them; the preview states how many were left out | Portfolio PM (ordinary) | Default recorded; takes effect if Gate 2 passes |
| T014-D3 (Q-EXPORT) | Formats | Plain text only, Copy and Share. No file, Markdown, CSV, or print | Ordinary | Default recorded; takes effect if Gate 2 passes |
| T014-D4 | Export from saved (offline) data | Allowed on mobile from displayed data; preview states the saved age; exported text carries the absolute saved date | Ordinary, Task 013 rules binding (whether saved data may be exported at all is covered by the T014-D1 confirmation) | Default recorded; takes effect if Gate 2 passes |
| T014-D5 | Preview stability during refresh | Open preview never changes on its own; offers `Refresh preview` | Ordinary | Default recorded; takes effect if Gate 2 passes |
| T014-D6 | Header and footer wording | Neutral header as above; no footer, app name, or link | Ordinary (an app name or link would be a D1 founder change and T014-S4) | Default recorded; takes effect if Gate 2 passes |
| T014-D7 | Platform surfaces | Web and mobile; formatter first; web then mobile only if one change would exceed the T014-S7 bound | Ordinary | Default recorded; takes effect if Gate 2 passes |

**Remaining founder-level privacy choices.** Only T014-D1, and only as a confirmation of the default above. Three sub-choices are inside it, each with a stated more-private alternative:

1. D1a, the dated header. Default keeps the generation date so a pasted list is not mistaken for current. More private alternative (option B): no date line (the saved-copy line stays, since it prevents mistaking old data for current). Cost: undated pasted lists. Dropping it also removes the `generatedOn` input, half of AC20, and R-014-16, so it is the smaller choice, not just the more private one. Recommended: keep the date; it is a calendar date only, no time, no identity.
2. D1b, exporting the displayed saved copy on mobile, with its line `Saved copy from {YYYY-MM-DD}. It may be out of date.` Alternative (option C): no export from saved data, so cached data never leaves the device through export. The saved line cannot be dropped while saved data is exported, because it prevents mistaking old data for current. Cost: Task 014 would not work offline, and AC13 and T014-D4 would be removed by amendment. Recommended: allow it, labelled saved and dated; the user already sees that data and chooses the destination.
3. D1c, the analytics default. Recommended: no event at all (the smallest choice). Cost: no usage signal for export. Any counter, usage event, or "export invoked" log would be a founder decision and would trigger T014-S4.

No other privacy, cost, provider, or scope choice exists in this task. Scope is not broadened; nothing here adds a retailer, account, credential, server call, cost, or checkout.

### Test plan

Evidence labels follow `delivery/quality-strategy.md`. Component results with fake clipboard and share seams are "unit/component evidence, not device evidence".

- Unit (`packages/domain`): formatter tests per AC1 to AC5, AC20: every `ShoppingQuantity` shape in both measurement systems; determinism (repeat calls and a fixed golden string); checked omission and counts; empty and all-checked results; the hostile-input table; invalid dates; static test that the module imports no client, server, I/O, or clock API; coverage report with every branch of the new file covered.
- Component (web, Vitest and Testing Library; mobile, jest-expo): states and wording per AC6 to AC16 and AC19: closed preview has no Copy or Share; open preview shows scope, content, and disclosure lines in reading order; spies on clipboard, share, storage, and network record nothing until an action; Copy and Share receive exactly the previewed text and only that field; failed and cancelled outcomes; unsupported facility reasons; empty versus only-checked; loading; refresh-while-open; sign-out and unmount clear the text; focus and live-region announcements; mobile saved-copy state with no cache read or write; log and analytics seam asserts no event; axe on web.
- Integration: `pnpm check`, `pnpm test`, `pnpm build` (mobile bundle-graph and native-configuration gates), mobile Jest, config tests, the repeatable secret scan over the new files, and a diff check proving no migration, server, or API file changed and `AllowedApi` is byte-unchanged (AC8, AC17).
- End-to-end (amended 2026-10-23, see "AC18 amendment"): no Playwright journey; a component-level journey test (web, jsdom, real `ShoppingListScreen`, fake `api`, fake ports) replaces it. Signed-in browser evidence is Not run.
- QA (Gate 5) probes the implementer did not write: formatter mutations (quantity kinds, checked handling, neutralization), spies for AC6 and AC8, keyboard and announcement checks.
- Not run, never a pass: real iOS and Android share-sheet and clipboard behavior on a device, VoiceOver and TalkBack passes, a real signed-in mobile session (Deferred-1, Deferred-2, R8).

### Design notes carried from Gate 2 reviews (Info; recorded, not verified)

- `ShoppingQuantity` has no ranged shape, only `approximate`; AC2's "ranged" is an Intake carry-over, so tests are per actual shape.
- Neutralization leaves U+200C (ZWNJ) and U+00AD unaltered ("nothing else is altered"); Design should state this in the test table. Removing invisibles in step 2 can leave a doubled inner space; a golden test should pin the exact behavior.
- When a "list changed" notice is showing and the data later returns to identical text, or a refresh yields zero exportable items, the notice and empty-state behavior is not specified; AC10 and T014-D5 arguably cover it and Design pins it.
- Whether `ageLabel` yields exactly `just now` and `3 hours ago` was not verified.

### Design handoff constraints (Gate 3 must satisfy or return here)

- Mobile Copy: no clipboard module exists in `apps/mobile` today. Design either shows an ordinary dependency that keeps the Task 012 native-configuration and bundle-graph gates passing (naming it, with no new permission), or, if it cannot, records a Specification amendment before Implementation. Under no outcome may AC7 and AC14 be silently dropped for mobile, and a new native permission, module, or configuration change fires T014-S5.
- Clipboard and share go through injectable ports; components do not touch `navigator` or the platform modules directly (needed for the AC6 and AC8 spies).
- Mobile `savedOn` comes from the already-displayed saved view (`savedAt`), never the cache module; Design decides how the export surface receives it. Mobile text selection and the disabled-reason association need mobile equivalents (selectable text, accessibility hint).
- Share outcome messages follow the mapping in the wording section; no message may claim delivery.
- The clients read the displayed list state only; no cache module use, no new API.

### Traceability matrix (planned evidence; filled with results at Gates 4 and 5)

| AC | Planned evidence | Type |
| --- | --- | --- |
| AC1 | Domain formatter tests (order, counts, determinism golden); cross-client equality test | Unit |
| AC2 | Domain tests per quantity shape and measurement system | Unit |
| AC3 | Domain test (omission, count); component scope-line assertion | Unit, component |
| AC4 | Domain hostile-input tests; component inert-text render | Unit, component |
| AC5 | Import-boundary test; coverage report; code inspection | Unit, inspection |
| AC6 | Component spy tests (clipboard, share, storage, network); closed-preview control absence | Component |
| AC7 | Component tests: Copy and Share arguments equal the preview text; no extra fields | Component |
| AC8 | Network and log and analytics seam tests; secret scan output; diff check | Component, scan, inspection |
| AC9 | Component wording and reading-order assertions | Component |
| AC10 | Component tests for both empty cases | Component |
| AC11 | Component loading and refresh-while-open tests | Component |
| AC12 | Component tests for error, failed, cancelled | Component |
| AC13 | Mobile component tests with a saved copy; cache-module spy; Task 013 suite unchanged | Component (fake seams) |
| AC14 | Component tests with seams removed or refusing | Component |
| AC15 | Component sign-out and unmount clearing test; existing session tests | Component |
| AC16 | axe, keyboard, focus and live-region tests; VoiceOver/TalkBack **Not run** | Component, axe; manual Not run |
| AC17 | `pnpm check`, `pnpm test`, `pnpm build`, mobile Jest, Playwright, CI on the exact head; allowlist byte diff | Command output, CI |
| AC18 (amended) | Component-level journey test (web, jsdom, fake `api` and fake ports); signed-in browser run Not run | Component (not end-to-end); manual Not run |
| AC19 | Per-string verbatim component tests | Component |
| AC20 | Domain invalid-date tests; client derivation test | Unit, component |

Device share-sheet and clipboard behavior, VoiceOver, and TalkBack have no row because they are Not run by design.

### Risks carried and added

R-014-1 to R-014-11 are carried unchanged. Added:

| ID | Risk | Mitigation or owner |
| --- | --- | --- |
| R-014-12 | Web Share needs a secure context and user activation, and the Clipboard API needs permission, so behavior differs by browser | AC14 disabled reasons and by-hand selection; tests use fake clipboard and share ports (no Playwright journey after the AC18 amendment of 2026-10-23) |
| R-014-13 | A destination app interprets pasted text as markup, or a bidirectional character misleads the reader | AC4 neutralization and the `- ` line prefix; plain text only; destination behavior is outside the product (R-014-7, R-014-11) |
| R-014-14 | A user copies from a preview that is out of date after another member changed the list | T014-D5 notice and `Refresh preview`; the preview never changes silently |
| R-014-15 | No admissible mobile clipboard dependency, so mobile Copy cannot ship as specified | Design handoff constraint; Specification amendment recorded before Implementation; Share still works. Not a silent drop |
| R-014-16 | The caller's device date is wrong, so the header date is wrong | The date is informational and caller-supplied by design; AC20 validates the format only |
| R-014-17 | Device clipboard history or cross-device sync spreads copied text | Disclosed in the notice (`your device may keep or sync its clipboard`); outside the product |
| R-014-18 | Share completion and cancel are not reliably reported by every platform, so a message could overclaim | Outcome mapping makes no delivery claim and shows cancelled only when reported; device behavior Not run |

### Gate 2 verdict record (2026-10-20)

Reviewed package: PR #44 head `e4a6bfb435d26f4d84bfb03fa7ef11e501b9a038`, CI run 39405988795 success (docs-only: three files).

| Review | Result | Notes |
| --- | --- | --- |
| Technical Lead review (fresh independent session; wrote nothing; read-only) | APPROVE WITH CHANGES | Verified against `origin/main` code: `describeShoppingQuantity`, `ShoppingItemDTO`, `shopping.get` returning `{ measurementSystem, items }` ordered open first, web and mobile list order, mobile `AllowedApi` containing `shopping.get`, no mobile clipboard module, saved-view plumbing, the `Result` pattern, the diff touching docs only. No Critical; 1 High (share outcome wording claims more than platform APIs guarantee), 8 Medium, Low and Info. Not verified by this review: web screen rendering beyond search, mobile Jest and accessibility tests, `security-privacy.md`, `integrations.md`, `mvp.md`, `TEMPLATE.md`, `phase-gates.md`, and any runtime share or clipboard behavior; no device or test run |
| Portfolio PM-seat audit (fresh independent session, for the Portfolio PM to confirm; not the PM's own act; read-only) | PASS WITH CHANGES | No Critical or High; no hidden founder decision; additions judged ordinary except those already in D1. Verified: three docs files only, base and run facts, no loosened Intake criterion, no provider or cost, D1 pending. Not verified: screens; list-order claim was verified by the Technical Lead review instead. 3 Medium, Low and Info |

Consolidated corrections applied in one pass (every finding of both reviews, deduplicated): share outcome mapping and neutral closed-menu message, no delivery claim (High); AC1 and AC2 aligned with what `describeShoppingQuantity` actually returns; explicit whitespace set, extra invisible characters removed, kept bidi marks and ZWJ stated, emptiness tested after neutralization, RTL reordering accepted, AC4 test cases added; `savedOn` taken from the displayed saved view, two saved lines accepted; open preview closes when its data stops being displayed; outcomes shown as visible text as well as announced; AC20 uses the repo `Result` with a wording string for the failure; "changed" for the refresh notice defined as different `text`; AC19 extended to the header, saved-line, and `(no name)` templates; scope line hidden when nothing is exportable; mobile selectable text and hint-based reason association; blank separator line fixed in the layout and AC1; D2 to D7 no longer described as approved; D1 now covers exporting the saved copy, can be answered as D1a, D1b, D1c, and states the cost of each smaller choice; analytics claim narrowed to export-specific paths; migration delegation line reworded; stale status text fixed; AC18 notes that a Share clause that does not run in CI is not evidence.

Coverage statement: reviews covered AC1 to AC20, wording, neutralization, decisions, traceability, risks, and the status and plan edits, against repository code on `origin/main`. All device, VoiceOver, TalkBack, real signed-in share-sheet, and platform share or clipboard runtime behavior is Not run. This record, as written at the time of those reviews, is not an approval of the corrected head; the exact-head approvals and the founder decision follow below and in the PR #44 comment. At that time T014-D1 was pending and not inferred; it is now decided (see the founder decision record). Design has not started.

Delta reviews of the corrected head `17b82eaf772aef089ad9306747890157f16208f0` (PR run 39407260678 success; fresh read-only sessions, no device or runtime testing): Technical Lead delta review APPROVE WITH CHANGES (every prior High and Medium resolved except stale status text, which was partial; one new Medium, an AC19 contradiction with the wording table); Portfolio PM-seat confirmation PASS WITH CHANGES (no hidden founder decision, no loosened criterion; earlier PM Low findings L1 to L9 could not be checked one by one). One touch-up commit then fixed: AC19 scope (the exported text never names the app; interface strings may), D1 labels and counts (D1a, D1b, D1c, three sub-choices) with the exact saved-copy line, stale review wording across the three documents, the loading-string clause (existing client wording kept, outside the AC19 verbatim test), and recorded the Info items under "Design notes carried from Gate 2 reviews" without verifying them. No recommended choice of T014-D1 and no acceptance criterion was changed. The scoped spot-check of that touch-up is recorded in the PR #44 comment (a commit cannot record its own head or run).

### Founder decision record (2026-10-22)

The founder approved T014-D1 exactly as recommended, with no amendment: D1a keep the dated header `Shopping list, YYYY-MM-DD`; D1b allow export of the displayed mobile saved copy with the exact line `Saved copy from {YYYY-MM-DD}. It may be out of date.`; D1c record no export analytics, log, crash event, or counter. The approved choices are those in the Decisions table above and are unchanged by this record. Options B (no date line) and C (no export from saved data) were not chosen. Any later change to what leaves the app, or any export event, is a new founder decision and fires T014-S4.

### Gate 2 status

Gate 2 outcome: PASSED when, and only when, all hold at the merged head: Technical Lead exact-head approval and Portfolio PM-seat confirmation of the full Gate 2 package with no open required change; PR CI green on that exact head; no head drift between review and merge. The Delivery Lead verifies these at merge and posts the reviewed head, runs, and approvals in the PR #44 comment; the merge commit and its `main` CI are recorded in the next gate record. On that merge the task becomes Ready, and the Delivery Lead's "go" for Gate 3 Design/Architecture takes effect under the standing delegation. Gate 3 scope and stop points: the Design note must satisfy the Design handoff constraints above and the evidence in "Evidence needed at later gates"; stop points are T014-S1 to S8, the mobile Copy dependency and native-module boundary (T014-S5), the 500-line implementation stop (T014-S7), one active task (non-schema slot, claimed at Implementation), no migration, API, database, or ADR change, no dependency without a Design decision, no change to PR #31, no release, and no Task 015. Device, VoiceOver, and TalkBack evidence stays Not run, never a pass.

Gate 2 outcome record (2026-10-22): PASSED. The conditions above held and the Delivery Lead merged PR #44 as `4183305f385e90b9ea835693fbdc9429d358311e` (reviewed head `87667542634332099c8ed95957d9dd304bc07007`, PR run 39863435636 success; `main` CI run 39865401851 success on the merge commit). The task is Ready and the Gate 3 go is in force. This record replaces the earlier "passes on merge" wording wherever it survives in older review text above, which is kept as history.

## Design/Architecture (Gate 3, Technical Lead, 2026-10-22)

Drafted from `main` at `4183305f385e90b9ea835693fbdc9429d358311e` (Gate 2 PASSED, PR #44) on branch `task-014-design`. Docs only: no product code, test, dependency, native module, migration, API, database, server, or ADR change; no retailer, account, credential, cost, analytics, or server call; draft PR #31 untouched; Implementation and Task 015 not started. Authority: the Delivery Lead's Gate 3 go under the standing delegation. Where this section differs from the Specification it only adds design; **it changes no acceptance criterion and no wording string**, with one exception: the founder's AC18 amendment of 2026-10-23 (section 13). Both boundaries that stopped this gate, AC18 and the mobile Copy dependency under T014-S5 (section 6), were decided by the founder on 2026-10-23.

Evidence labels: **Verified** (read in repository code on 2026-10-22, or npm registry metadata read the same day; nothing was installed or run), **Design** (a choice made here), **Unverified** (needs an install, a build, a device, or a real session; carried to a named later check).

### 1. Result in one page

| Question | Result |
| --- | --- |
| Formatter | New pure module `packages/domain/src/shopping-export.ts`: `formatShoppingListText(input): Result<ShoppingExportText, ShoppingExportError>`; exported from `packages/domain/src/index.ts`. Reuses `describeShoppingQuantity`; adds no unit, conversion, or merge logic (S8 clear). Section 2 |
| Wording | One new pure module `packages/domain/src/shopping-export-copy.ts` holds every binding string and the count-sensitive helpers, so web and mobile cannot drift (AC19). Section 3 |
| Displayed list, no new API | Both clients build the preview from the list their screen already holds. Mobile takes the list and `savedAt` from the displayed `SavedView` (`useSavedResource`), never the cache module. `AllowedApi` and `packages/api` are byte-unchanged. Section 4 |
| Clipboard and share | Injectable `ExportPorts` in each client; the only files that touch `navigator`, React Native `Share`, or the clipboard module are the two small adapter files. Sections 5 and 11 |
| Mobile Copy (T014-S5) | `expo-clipboard` (npm `58.0.4` for SDK 58; no dependencies), confined to one adapter file, **not added in this gate**. **T014-S5 fired** (verified from the tarball: a non-exported Android `ClipboardFileProvider`, no permission, no config plugin) and **the founder decided option 1 on 2026-10-23**: admit that provider with one exact allow-list entry and an exact guard test in slice C, preserving mobile Copy. Section 6 |
| Mobile preview must outlive a reload | **Design finding.** `ResourceView` unmounts its children while a reload is `loading`, so a preview kept in the children would vanish on every Refresh, contradicting T014-D5 and AC11. The export block therefore renders through one new optional `ResourceView` slot that is always mounted (Task 012/013 behavior and tests unchanged). Section 7 |
| Slices | Planned production code is about 760 added lines, above the 500-line stop, so T014-S7 applies as written and the sanctioned remedy is the slice plan: A formatter and wording (domain), B web, C mobile, each under 500. Section 10 |
| ADR | None needed. Section 12 |
| Hosted Verification | N/A, rationale for the Technical Lead to approve. Section 12 |
| **AC18 could not be proven as written (resolved by founder amendment)** | **Verified.** AC18 requires a Playwright journey "against the local app". Every existing Playwright test is signed-out (`apps/web/e2e/signed-out.spec.ts`); `/shopping` calls `requireSession()` on the server, which asks the Supabase auth host (an unreachable `.invalid` placeholder in `playwright.config.ts`), so a signed-in page cannot render in CI, and the browser cannot mock a server-side call. The only ways to render it are a real session (none: Deferred-1, Deferred-2, Q-TESTACCT) or a session injector or test-only route, which `T014-S7` and Task 012 Q3 forbid ("never add an auth bypass"). This is the T014-S7 evidence-gap clause and also a needed Specification change. **Resolved 2026-10-23 by the founder: option 1 (amend AC18 to a component-level journey), see section 13.** (Originally not decided here.) The option text is in section 13 |

Every other criterion (AC1 to AC17, AC19, AC20) has a design and a seam in sections 2 to 11.

### 2. Formatter: module, signature, behavior pins (AC1 to AC5, AC20)

File `packages/domain/src/shopping-export.ts`. Imports allowed: `./shopping` (`describeShoppingQuantity`, `ShoppingQuantity`), `./recipe` (type `MeasurementSystem`), `./result` (`ok`, `err`, `Result`). Nothing else (a static test enforces this, section 11).

```ts
/** The fields of a shopping item the export reads. `ShoppingItemDTO` satisfies this structurally;
 *  the domain package never imports an API type. */
export interface ShoppingExportItem {
  readonly name: string;
  readonly quantity: ShoppingQuantity;
  readonly checked: boolean;
}

export interface ShoppingExportInput {
  /** The `shopping.get` items, in the order the API returned them. */
  readonly items: readonly ShoppingExportItem[];
  readonly measurementSystem: MeasurementSystem;
  /** `YYYY-MM-DD`, device-local date, caller-supplied. */
  readonly generatedOn: string;
  /** `YYYY-MM-DD` of a displayed saved copy, or null for live data. */
  readonly savedOn: string | null;
}

export interface ShoppingExportText {
  readonly text: string;
  readonly includedCount: number;
  readonly omittedCheckedCount: number;
}

export type ShoppingExportError =
  | { readonly code: "invalid_generated_on" }
  | { readonly code: "invalid_saved_on" };

export function formatShoppingListText(
  input: ShoppingExportInput,
): Result<ShoppingExportText, ShoppingExportError>;
```

Pins (each is a test row):

- Validation runs first and always, including when no item is exportable, so an invalid date never depends on item count. `generatedOn` is checked before `savedOn`; `savedOn` is checked only when not null. A valid date is `^\d{4}-\d{2}-\d{2}$` with year 0001 to 9999, month 01 to 12, and day within the month using Gregorian leap-year arithmetic written out in the module (no `Date`, no `Intl`, no clock). `savedOn` later than `generatedOn` (device clock skew) is **not** an error.
- Then: partition items by `checked`; `includedCount` is the unchecked count; `omittedCheckedCount` the checked count. If `includedCount` is 0, `text` is `""` (no header). Otherwise `text` is the header, the saved line when `savedOn` is set, one empty line, then one `- name` or `- name: quantity` line per unchecked item in input order, joined with `\n`, no trailing newline, exactly as the Specification layout.
- Neutralization is one internal `neutralize(s: string): string` applied to the name and to `describeShoppingQuantity(item.quantity, system)`, in the Specification order: (1) replace each run of `[\u0000- \u007F-   -     　]` with one U+0020; (2) delete `[‪-‮⁦-⁩﻿​⁠]` and the Tags block `[\u{E0000}-\u{E007F}]` (`u` flag); (3) trim U+0020 from both ends. The two ranges in step 1 cover exactly the whitespace set plus C0, C1, and DEL named in the Specification (U+00A0 closes the second range; U+00AD is outside it). Empty name after neutralization becomes `(no name)`; emptiness of the quantity text is tested after neutralization, so a whitespace-only quantity yields a bare `- name`.
- `ShoppingQuantity` has no ranged shape (only `approximate`), so the quantity tests are per real shape: exact, approximate, `unitWord`, text-only (`value` null, `originalText` set), no quantity (`NO_QUANTITY`), each in `us_customary` and `metric`. Expected strings are written as literals in the test, not recomputed with `describeShoppingQuantity`, plus one test that asserts the formatter's quantity text equals `describeShoppingQuantity` output for every shape.
- The module has no branch for conversion, rounding, or merging; if Implementation finds it needs one, T014-S8 fires.

Domain index addition (one block): `export { formatShoppingListText, type ShoppingExportInput, type ShoppingExportItem, type ShoppingExportText, type ShoppingExportError } from "./shopping-export";` and the wording exports of section 3. No existing export changes.

### 3. Wording module (AC9, AC19)

File `packages/domain/src/shopping-export-copy.ts`: constants and pure functions only, no I/O. It exports the strings of the Specification wording table verbatim, the helpers that are count-sensitive (`scopeLine(n, m)`, `allCheckedMessage(n)`, `previewOpenedAnnouncement(n)`, `savedCopyNotice(age)`), and one outcome type:

```ts
export type ExportOutcome =
  "copied" | "copy-failed" | "share-closed" | "share-cancelled" | "share-failed";
export const EXPORT_OUTCOME_TEXT: Record<ExportOutcome, string>;
```

Why in the domain: web and mobile must show identical words (AC19 asks for a verbatim test per string, and two copies would be two chances to drift); the domain already owns `describeShoppingQuantity`, the words both list screens share. The rejected alternative is a copy of the table in each client with a shared test fixture; it doubles the verbatim tests and invites drift. The strings that stay per client, as the Specification says, are each client's existing loading wording. The domain test holds the Specification text as an independent literal table, so the constants are checked against the document and not against themselves; a second test scans every string for order, purchase, or "bought" words (AC19) and for an app name or link in the exported-text templates.

### 4. Where the list and `savedOn` come from (no new API; AC13, AC17)

Both clients pass a display-time value to the export block; nothing is fetched for export.

- **Web.** `ShoppingListScreen` already holds `items: ShoppingItemDTO[] | null` and `system` (`apps/web/components/shopping-list-screen.tsx`). It passes `{ items, measurementSystem: system }` and `savedOn: null` to the export panel. Every successful `load()` replaces `items`, which is the "refresh" the preview must survive; the panel sits above the early `return` for `items === null` only in the sense that it is also rendered, disabled, in the loading branch (section 7). On a `loadError` the screen already returns only the error and retry, which unmounts the panel and clears its state.
- **Mobile.** `ShoppingScreen` already holds `r = useSavedResource(...)`. It derives one value:

```ts
type ExportSource =
  | { kind: "loading" }                               // loading, no data in hand: control disabled, open preview kept
  | { kind: "list"; list: ShoppingResult; savedAt: number | null; now: number }  // r.saved ? saved view : ready live data
  | { kind: "none" };                                 // failed, offline with nothing saved, session ended: no control, preview closed
```

`list` is `r.saved.data` when `r.saved` is set (with `savedAt: r.saved.savedAt`, `now: r.saved.now`), else `r.state.data` when `r.state.status === "ready"` (`savedAt: null`). `loading` is `r.state.status === "loading"` with no `r.saved`; every other state is `none`. This reads the `SavedView` the screen already renders. It never imports or calls anything in `src/cache/` for data; the only cache-folder import is the pure `ageLabel(savedAt, now)` from `cache/policy.ts` (Verified: a pure function of two numbers, strings `just now`, `N minute(s) ago`, `N hour(s) ago`, `N day(s) ago`; a negative age clamps to `just now`), used so the preview's age matches the banner's. QA is asked to confirm that importing this pure helper is consistent with AC13's "never reads or writes the cache module"; the cache-module spy (section 11) targets `cache/service` and `cache/snapshot-store`, not `policy`.
- `savedOn` is `localIsoDate(savedAt)`; `generatedOn` is `localIsoDate(ports.now())`. `localIsoDate(ms, offsetMinutes)` is a small helper per client: it computes `new Date(ms - offsetMinutes * 60000)` and formats its UTC parts, zero-padded (`offsetMinutes` follows `getTimezoneOffset()`: positive west of UTC); for a non-finite `ms` it returns a string that fails the formatter's date validation and never throws (no `toISOString()`), kept out of the domain because the default offset is the device time zone, which AC5 forbids the formatter to read. Tests do not depend on the machine zone or on `process.env.TZ` (which mobile Jest does not reliably apply): they pass explicit offsets, covering a date just before and after local midnight for a negative and a positive offset, one test asserts the default equals `new Date(ms).getTimezoneOffset()`, and one machine-zone-independent test asserts `localIsoDate(ms)` equals the `getFullYear`, `getMonth`, and `getDate` parts of `new Date(ms)` for several values (this catches an inverted offset sign). Cross-client equality is two tests with the same committed golden string, one web (Vitest) and one mobile (Jest), over the shared `shoppingFixtures`, not one test rendering both. The two copies are the accepted cost of keeping the formatter clock-free.

### 5. Ports and test seams (AC6, AC7, AC8, AC14)

Same shape in each client (declared once per client; the types are three lines):

```ts
export type ShareResult = "closed" | "cancelled";   // a rejected promise is "failed"
export interface ExportPorts {
  /** null = this environment has no clipboard write: Copy is disabled with its reason. */
  copy: ((text: string) => Promise<void>) | null;
  /** null = no share facility: Share is disabled with its reason. */
  share: ((text: string) => Promise<ShareResult>) | null;
  /** Epoch ms; the only clock the export code reads. */
  now: () => number;
}
```

The panel maps a settled port call to an `ExportOutcome`: `copy` resolves → `copied`, rejects → `copy-failed`; `share` resolves `closed` → `share-closed`, resolves `cancelled` → `share-cancelled`, rejects → `share-failed`. The platform-specific mapping lives in the adapter, so it is unit-tested once per client with a fake platform object:

- **Web** `apps/web/lib/shopping-export-ports.ts`: `createBrowserPorts(env)` takes `{ clipboard?, share?, now }` (the `navigator` members, passed in) and returns `ExportPorts`. `copy` is null when `env.clipboard?.writeText` is missing; `share` is null when `env.share` is missing. `share` calls `env.share({ text })` (the default binds the receiver: `share: navigator.share?.bind(navigator)`, because an unbound `navigator.share` throws "Illegal invocation" in real browsers; an adapter test with a fake that checks `this` pins it) with that single field (never `title`, `subject`, `url`), maps `AbortError` to `"cancelled"`, any other rejection to a rejection, resolution to `"closed"`. Only the one-line default `browserPorts()` reads `navigator`. It is called inside the export panel, which mounts only after the list has loaded (never in `ShoppingListScreen`'s own render, which also runs on the server), so there is no server-render access; `ShoppingListScreen` only passes the optional `exportPorts` prop through. `localIsoDate(ms, offsetMinutes = new Date(ms).getTimezoneOffset())` lives in this file.
- **Mobile** `apps/mobile/src/export/native-ports.ts`: `Share.share({ message: text })` from `react-native` (no second argument, so no dialog title), `dismissedAction` → `"cancelled"`, `sharedAction` or any other resolved result → `"closed"`, a throw → rejection; `copy` is `setStringAsync(text)` from `expo-clipboard` with a `false` result turned into a rejection. `apps/mobile/src/export/ports.ts` holds the types and `unavailablePorts` (both null, `now: Date.now`), and `ports-context.tsx` an `ExportPortsContext` whose default is `unavailablePorts`. `App.tsx` provides the native ports. Components read the context; **nothing under `src/features/` imports `expo-clipboard` or `Share`**. Because the default context value is `unavailablePorts`, the Shopping screen and its tests never import the native adapter; but `apps/mobile/test/corrections.test.tsx` requires the real `App`, which would, so the slice C entry proof (section 6) covers it. `localIsoDate(ms, offsetMinutes)` lives in `src/export/ports.ts`; `useAnnounce` for the web live region lives in the web panel file.

Injection into the components: web `ShoppingListScreen` takes an optional prop `exportPorts?: ExportPorts` (the panel falls back to `browserPorts()` when the prop is absent; `app/shopping/page.tsx` is unchanged); mobile tests wrap the screen in `<ExportPortsContext.Provider value={fakePorts}>` (the screen is rendered by the navigator, so a prop is not available). A static test (section 11) fails if a component file mentions `navigator`, `Clipboard`, `Share.share`, or `expo-clipboard`, so the seam cannot be bypassed.

### 6. Mobile Copy decision (T014-S5, AC7, AC14, R-014-15): FIRED, decided by the founder 2026-10-23 (option 1)

**Candidate: `expo-clipboard`.** Verified on 2026-10-23 from the npm registry and from the published tarball of `expo-clipboard@58.0.4`, downloaded to a scratch directory and read, never installed or added to the repo: it is the current release for Expo SDK 58 (`latest`; `58.0.3` is `next`), MIT licensed, no runtime dependencies, peers `expo`, `react`, `react-native`; the repo already uses the same family at `~58.x`, so the line at Implementation would be `"expo-clipboard": "~58.0.4"`. React Native core has no clipboard, and Share needs no dependency (core `Share`). What the package contains (Verified from the tarball):

- **No config plugin** (no `app.plugin.js`, no plugin in `package.json`), **no Android permission** and no `<uses-permission>`, no iOS usage-description key. It is used write-only here (`setStringAsync`); its iOS paste button and read paths are unused.
- **One Android provider** in its manifest: `.ClipboardFileProvider`, `android:exported="false"`, `android:grantUriPermissions="true"`, with `<meta-data>` paths. It is autolinked into the merged release manifest.
- It is an autolinked native module (the development client must be rebuilt), in the same category as the accepted `expo-crypto`, `expo-secure-store`, and `expo-file-system`.

**Why T014-S5 fires, not "judged clear".** The binding Gate 2 handoff says "a new native permission, module, or configuration change fires T014-S5", and T014-S5 includes "breaks a Task 012 native-configuration gate". Both hold: it is a new native module, and `checkMergedManifestEntries` in `apps/mobile/scripts/native-config-check.cjs` allows only `ALLOWED_MERGED_PROVIDERS = [".FileSystemFileProvider"]`, so the release-step merged-manifest check (`scripts/check-merged-manifest.mjs`, run on a built APK; not part of `pnpm build`) would reject `.ClipboardFileProvider` as it stands. The two gates that `pnpm build` runs (introspected config and bundle graph) would not object (no plugin, no permission, no server package), but the merged-manifest allow-list is a Task 012/013 native-configuration gate and loosening it is a change to a security boundary that this gate may not make. T014-S5's consequence is "stop and reassess at Design; may require a founder decision". This Design reassessed and did not decide it; it recorded the facts and options, and **the founder decided on 2026-10-23: option 1** (below).

**Founder decision, 2026-10-23 (recorded by the Delivery Lead): option 1. Approved: admit `expo-clipboard`'s Android `ClipboardFileProvider` with one narrowly scoped native allow-list entry and an exact guard test, preserving mobile Copy.** Option 2 was not chosen. The decision covers exactly that entry and nothing else: no permission, config plugin, other provider, or other allow-list change is approved, and this docs-only gate adds neither the dependency nor the entry.

**Binding shape of the entry (slice C; the test is the exact guard):** in `apps/mobile/scripts/native-config-check.cjs`, `checkMergedManifestEntries` keeps its existing `.FileSystemFileProvider` rule unchanged and gains one exact-match rule, the fully resolved class name `expo.modules.clipboard.ClipboardFileProvider` (equality, not `endsWith`, so a look-alike such as `com.example.ClipboardFileProvider` or a second provider named like it is still rejected), which must also be `android:exported=false` like the existing provider. (The existing `endsWith(".FileSystemFileProvider")` rule is itself a suffix match and still admits a look-alike; it predates this task, is kept unchanged as decided, and is recorded as residual risk R-014-25.) `apps/mobile/test/guards.test.ts` (the describe "merged manifest providers and queries on a built APK", whose existing cases stay unchanged; `config.test.ts` tests `readConfig` and is not the file) gains the guard test. Its `tree()` helper always emits an `exported` attribute and one provider, so the test adds a helper variant with an optional `exported` value and a tree with two providers, and builds the sample `aapt2 dump xmltree` text from the package's real manifest (authorities, `grantUriPermissions`, and a `meta-data` child, proving the child's `android:name` is not read as the provider's name). It accepts the exact provider when not exported; rejects it when exported or when the exported attribute is missing; rejects a look-alike name; rejects any other provider name (an exact duplicate cannot be told apart and the manifest merger would merge it anyway); the existing FileSystem provider cases and the permissions allow-lists (`ALLOWED_MERGED_PERMISSION_NAMES`, `ALLOWED_ANDROID_PERMISSIONS`) stay byte-unchanged. The exact resolved name that `aapt2` prints is Unverified until a build exists (the merged-manifest check is Not run, as for Task 013); the entry proof below records the library's Gradle `namespace` (verified in the tarball's `android/build.gradle`: `expo.modules.clipboard`; the manifest merger expands the manifest's relative `.ClipboardFileProvider` with it) and the guard test pins the resulting name, and a mismatch at a later real build is a defect to fix, never a reason to widen the match. Anything else the package or a later version adds (a permission, plugin, second provider, required configuration) is a new T014-S5 stop.

**Options as put to the founder (a recommendation, not a decision):**

1. **Admit the provider** (as put to the founder; **implemented only as the "Binding shape" above says, an exact match, never the `endsWith` suffix form**). Add the provider to the merged-manifest check (with the existing `exported=false` assertion, and a matching test in `apps/mobile/test/guards.test.ts`) in slice C, with no permission and no plugin. Cost: a deliberate, reviewed widening of the native-configuration allow-list by one non-exported provider that grants no outside access; a development-client rebuild; real clipboard behavior on iOS and Android stays Not run. It adds no cost, no provider, no account, and no new data leaving the app beyond T014-D1. **Recommended; CHOSEN by the founder 2026-10-23.** Who decides: the loosening of a Task 012/013 security gate is a boundary change, so it was routed to the founder.
2. **Drop mobile Copy.** Mobile ships Share and select-by-hand only. This removes an accepted capability and is a scope change, so **it is the founder's decision**; **not chosen**. It would have needed a recorded Specification amendment (AC7 and AC14 re-scoped for mobile, the wording rows `Copy text`, `Copied to the clipboard.`, and the mobile copy-unavailable reason reviewed, R-014-15 closed as realized, never a silent drop). Web and the formatter are unaffected.
3. No other clipboard route exists in React Native without a native module.

Slice C's first commit adds the dependency with nothing else changed and proves: `pnpm install`; `pnpm --filter @smartpantry/mobile build` (both gates) green; the existing mobile Jest suite green unchanged (`apps/mobile/test/corrections.test.tsx` requires the real `App`, which would import the native adapter under jest-expo; if jest-expo does not mock `ExpoClipboard`, load the native ports lazily with a `require` inside the factory so the suite needs no change, or add the package's shipped `mocks`); and the merged-manifest check on a built APK stays Not run until a build exists (as for Task 013). `packages/config/eslint.mjs` (a folder-confinement lint guard that only tightens where `expo-clipboard` may be imported; it is not a native allow-list and is not covered by the founder's allow-list decision) needs both the `mobileFolderPackages` entry (`expo-clipboard`, folder `export`) and a matching `files: ["apps/mobile/src/export/**"]` override using `mobileImports("export")`, because the folder guard otherwise blocks the package everywhere, including its own adapter; its Node test proves the guard fires. If anything beyond the provider appears (a permission, plugin, or required configuration), stop again.

Slices A and B and the formatter do not depend on this decision. The mobile slice (C) starts with that first commit once Gate 3 has passed and Implementation is authorized; nothing in this gate adds the dependency or the entry.

### 7. State matrix (both clients)

Preview state per client (same logic, written once here): `closed`, or `open` holding an immutable `snapshot = { text, includedCount, omittedCheckedCount, generatedOn, savedOn, emptyKind }` taken when it was opened or refreshed, plus the last `ExportOutcome` or null. **Staleness is derived on every render, never stored:** `stale = current.ok && current.value.text !== snapshot.text`, where `current = formatShoppingListText({ items, measurementSystem, generatedOn: snapshot.generatedOn, savedOn: <currently displayed savedOn> })`. Using the snapshot's own `generatedOn` stops a midnight rollover from raising a false "list changed"; using the current `savedOn` makes a saved-to-live or live-to-saved switch a real change, as AC13 says. Because it is derived, a notice that is showing disappears by itself when later data yields identical text (pinned by a test). The scope line and counts always describe the snapshot (what the preview was built from); a change that only alters the checked-item count (clearing checked items) leaves `text` identical, so no notice appears, and the preview stays internally consistent (accepted, Info R-014-21). The opened or refreshed snapshot is also what Copy and Share send; they never recompute from live data. Interpretation recorded for QA (open item d): on mobile, a reload in flight (`loading` with no list in hand) is **not** "data stops being displayed" in the sense of AC13; the open preview is kept (AC11, T014-D5), no notice shows while loading (there is no newer list to compare), and Copy and Share keep sending the snapshot. The preview closes only on the `none` source (failure with nothing to show, expiry, session end, unmount). A preview is kept through a web reload but a failed web reload replaces the whole screen with the existing error, so the open preview is gone (existing behavior, pinned by one test). An invalid date input yields the AC20 error even when nothing is exportable (validation runs first), so an empty list with a bad date shows the preparation message and not the empty message.

| State | Web | Mobile |
| --- | --- | --- |
| First load, no list | Existing `Loading your list…` plus `Export as text` disabled with `Export is available once your list has loaded.` (rendered in the loading branch too) | `r.state` loading: existing loading message; export block shows the control disabled with the same reason (source `loading`) |
| Loaded, preview closed | `Export as text` enabled; no Copy or Share in the DOM | Same; no Copy or Share in the tree |
| Open, items to export | Region heading, saved notice (mobile only), scope line, content line, disclosure notice, text block, `Copy text`, `Share`, `Close preview`, in that reading order, disclosure above buttons (AC9) | Same order |
| Open, empty list | Empty-list message instead of scope line; Copy and Share disabled with `Copy and Share are unavailable until there is something to export.`; `text` is `""`, nothing copyable | Same |
| Open, all items checked | `All {n} items are checked off…` (singular form for 1), Copy and Share disabled as above | Same |
| Copy ok, failed | `Copied to the clipboard.` or the failed message as visible text in the preview and announced; preview and Share stay usable | Same, plus `announce(…, "polite")` |
| Copy unavailable | `copy` null: Copy disabled; `Copying isn't available here. Select the text above and copy it yourself.` linked by `aria-describedby` | Same text visible next to the control and carried in its accessibility hint |
| Share closed, cancelled, failed | Mapped messages, visible and announced; cancelled only when the platform reports it | Same |
| Share unavailable | `share` null: disabled with `Sharing isn't available on this device or browser. You can copy the text instead.` | Same wording (domain constant) |
| Refresh or edit while open, different text | Text, Copy, Share unchanged; `Your list changed. Refresh the preview to see the update.` plus `Refresh preview`; only that button replaces the snapshot | Same; the open block survives the reload because it is rendered in the always-mounted slot |
| Data returns to identical text | Notice disappears (derived) | Same |
| Refresh yields zero exportable items | Notice appears (text differs from the open snapshot); `Refresh preview` rebuilds into the empty-list or all-checked message with Copy and Share disabled | Same |
| Refresh in flight, preview open | Web has no loading state after the first load (the screen keeps `items`); nothing changes | `loading` with no data in hand: the open preview stays exactly as it was and Copy and Share keep working on the snapshot |
| `shopping.get` fails, no list in hand | Existing error plus `Try again` replaces the screen; panel unmounts, text cleared; no export control | `none`: existing error or offline message and `Retry`; open preview closes and clears; no export control |
| Offline with the Task 013 saved copy (mobile only) | Not applicable (no saved state on web) | Control offered for the displayed saved data; preview shows `Saved copy from {age}. It may be out of date.` (age from `ageLabel`), text carries the `savedOn` line; Copy and Share need no network |
| Saved copy expires, session ends, denied, or unmount while open | Not applicable beyond unmount | Source becomes `none`; preview closes and its state is cleared (AC13, AC15) |
| Saved and live switch while open | Not applicable | Text differs by the saved line, so the notice appears (AC13 first sentence of the D5 clause) |
| Formatter returns `err` (AC20) | `Couldn't prepare the text version of your list.` shown in place, no preview, no Copy or Share, control stays enabled, message announced | Same |
| Signed-out, expired, other household | Existing session handling (redirect or message); no list, no panel | Existing session handling (`SESSION_ENDED`, `READ_DENIED`); no list, no panel |

Forced closes (data gone, unmount) do not announce `Preview closed.`; the screen's own existing error, offline, or session announcement carries the change, so nothing is announced twice. A user's own close announces `Preview closed.` (Design, ordinary).

### 8. Focus and live regions, with mobile equivalents (AC16)

**Web.**

- The control is a `<button>` with the label `Export as text`; when disabled its reason is a visible `<p>` referenced by `aria-describedby`.
- The preview is `<section aria-labelledby={headingId} tabIndex={-1}>` containing `<h2 id={headingId}>Text version of your list</h2>`. On open the section is focused (`ref.focus()` in an effect keyed on the open transition), so the region receives focus as AC16 states, and the global `:focus-visible` outline in `apps/web/app/globals.css` applies. On user close, focus returns to the `Export as text` button through a ref. After `Refresh preview` the button disappears, so focus is moved to the section again (no dedicated "updated" announcement string exists; none is added, Info R-014-22).
- The text block is a read-only `<textarea readOnly aria-label="Exact text that Copy and Share will use" value={text} rows={Math.min(lineCount + 1, 14)}>`: it is selectable, scrollable, and reachable by keyboard, and `Ctrl+A` inside it selects only the text, which gives the AC14 by-hand fallback to keyboard users (a `<pre>` would not). It is inert: its content is a value and never parsed, so `<script>` text creates no element (AC4 test: `container.querySelector("script") === null` and the textarea value equals the string). QA is asked to confirm that a textarea value meets the Specification's "text node, never HTML" intent; if a reviewer requires literal text nodes, a `<pre tabIndex={0}>` is the drop-in alternative and the only cost is the keyboard-selection fallback.
- Announcements use one persistent `<div className="sr-only" role="status" aria-live="polite" aria-atomic="true">` rendered with the export control from the first render (not inside the preview, because `Preview closed.` is announced after the preview unmounts, and a live region inserted together with its text is not reliably announced). The visible outcome line inside the preview is plain text (no live role) so nothing is announced twice. To make a repeated identical outcome announce again (Copy pressed twice), a small `useAnnounce` hook clears the region and sets the text in the next task; tests use fake timers. The existing `<p role="status" id="shopping-status">` for list actions is untouched.
- Keyboard: Tab order is control, then (when open) region, text block, Copy, Share, Refresh preview when shown, Close preview; no trap, no key handler beyond the buttons' defaults.

**Mobile equivalents.**

- Button: the existing `Button` component gains an optional `hint` prop (`accessibilityHint`) and passes through an optional `ref`; the disabled reason is shown as an adjacent visible `Body` text and also set as the control's accessibility hint (AC16).
- Region: the heading is a `Text accessibilityRole="header"` ("Text version of your list") and, on open, its ref is passed to `focusHeading` (existing `src/a11y/announce.ts`), which moves screen-reader focus. `announce.ts` gains `focusNode(ref)` (the body of `focusHeading`, which then calls it) so closing can move focus to the `Export as text` button ref without a misleading name.
- Text block: `<Text selectable accessibilityLabel="Exact text that Copy and Share will use" accessibilityValue={{ text }}>{text}</Text>`: `selectable` gives long-press selection on both platforms (the AC14 by-hand fallback), the accessible name is exactly the wording string, and the text is exposed as the accessibility value so a screen reader can read it. Tests assert the label and the value (component evidence; VoiceOver and TalkBack behavior is Not run, R8).
- Announcements: the existing `announce(text, "polite")` for every outcome and state, plus the visible `Message kind="status"` for outcome text, exactly the pattern `SavedBanner` already uses. Touch targets and text scaling come from the existing `Button` and theme (no `allowFontScaling` override; the config lint guard forbids one).
- Placement: a new optional `ResourceView` prop `exportSlot?: ReactNode`, rendered after the Refresh and Retry buttons and before the data, always mounted, outside `ViewBoundary`. This is the one change to a Task 012/013 shared component; it renders nothing when absent, so Pantry and Suggestions and every existing test are unchanged.

### 9. Design Info items from the Gate 2 reviews, pinned

| Item | Pin (each a test row) |
| --- | --- |
| `ShoppingQuantity` has no ranged shape | Tests are per real shape (section 2); "ranged" is not tested as a shape |
| U+200C (ZWNJ) and U+00AD kept | Input `"a‌b­c"` returns unchanged; the same for U+034F and U+180E to show "nothing else is altered" |
| Doubled inner space after invisibles are removed | Golden: `"a ​ b"` becomes `"a  b"` (two spaces, not collapsed); `"​ a"` becomes `"a"`; `"a  b"` becomes `"a b"` but `"a ​ b"` becomes `"a  b"` (the invisible splits the whitespace runs, then is removed); `" ​ "` as a name becomes `(no name)` and as a quantity yields a bare `- name` |
| "List changed" notice reverting, or a refresh to zero items | Section 7: derived, never latched; a notice shows only while the formatter on current data differs from the snapshot text, vanishes when it matches again, and a zero-item refresh raises it and `Refresh preview` then shows the empty message |
| `ageLabel` strings | Verified by reading `apps/mobile/src/cache/policy.ts` (not run): under 1 minute `just now`; then `{n} minute(s) ago`, `{n} hour(s) ago`, `{n} day(s) ago`, singular for 1 (`1 hour ago`); `3 hours ago` is produced for ages of 3 to under 4 hours; a negative age clamps to `just now`; ages over seven days are never shown (expired). The preview test pins `just now` and `3 hours ago` from an injected `now` |

### 10. Slice plan against the 500-line stop (T014-S7, T014-D7)

Measuring rule: the Task 013 rule, `git diff --numstat` additions of production and tooling code, comments and blank lines included, tests, docs, and `pnpm-lock.yaml` excluded (`git diff --numstat origin/main...HEAD -- . ':(exclude)docs' ':(exclude)**/test/**' ':(exclude)pnpm-lock.yaml'`; the Implementation record states the exact command it ran). Estimates are Design planning numbers, not a measurement.

| Slice | Contents (production) | Planned | Order |
| --- | --- | --- | --- |
| A, formatter and wording (domain; Domain Engineer) | `packages/domain/src/shopping-export.ts` (about 105), `shopping-export-copy.ts` (about 50), `index.ts` (about 12), `packages/domain/vitest.config.ts` coverage thresholds for the two files (about 8); domain tests and the 100 percent branch coverage of both files | about 170, 3 files | First; mergeable alone; no client change |
| B, web (Client Engineer) | `apps/web/lib/shopping-export-ports.ts` (about 40), `apps/web/components/shopping-export-panel.tsx` (about 190), `shopping-list-screen.tsx` (about 30: panel, disabled control in the loading branch, `exportPorts` prop); web component tests, axe, the parity-golden update if the Shopping golden captures the new control (reviewed, listed) | about 260, 3 files | After A |
| C, mobile (Client Engineer) | `src/export/ports.ts` (about 25), `native-ports.ts` (about 30), `ports-context.tsx` (about 15), `features/shopping/ExportBlock.tsx` (about 200), `ShoppingScreen.tsx` (about 30), `ResourceView.tsx` (about 8), `ui/components.tsx` (about 8), `a11y/announce.ts` (about 4), `App.tsx` (about 5), `packages/config/eslint.mjs` (about 8: the entry and the `export` override), `apps/mobile/scripts/native-config-check.cjs` (about 8: the exact-match rule, option 1 of section 6), `apps/mobile/package.json` (1); mobile component tests; the lint-guard Node test and the `guards.test.ts` guard test (tests, not counted) | about 342, 12 files (the 10 percent tripwire is 376) | After B; entry proof for `expo-clipboard` is its first commit |

The three slices total about 760, so one change would exceed 500 and T014-S7 applies; the Specification's own remedy (T014-D7: formatter and web first, then mobile) is the plan, and **the 500-line stop applies to each slice on its own**, as it did per slice for Task 013. This reading is confirmed (section 13, open item b). Tripwires per slice: report to the Technical Lead at 80 percent of the stop (400 lines); stop and return if a slice's measured total exceeds its plan by more than 10 percent, includes a file not listed above, or if any slice needs a second storage module, a server file, or an API change (T014-S1). Web ships and can merge without mobile; the AC18 and T014-S5 decisions are made, and slice B's evidence is the component journey of the AC18 amendment (section 13). One active task, non-schema slot (limit 1) claimed at the first Implementation commit and held through C; migration, API contract owner, and ADR locks stay none.

### 11. Test seams and evidence types (`quality-strategy.md`)

Evidence labels: component and unit results with fake ports are "unit/component evidence, not device evidence". Layers (from "Evidence required by layer"): Domain, Component, Accessibility, Playwright, Static checks, Regression; Database, Migration, Rollback, API, Hosted database: N/A with the reason in section 12.

| AC | Seam | Evidence type |
| --- | --- | --- |
| AC1, AC2 | Domain: table-driven Vitest; expected strings are literals; fixed golden text; repeat-call byte equality; two client tests, one web (Vitest) and one mobile (Jest), each feed the shared `shoppingFixtures` (`apps/mobile/test/fixtures/parity.ts`) with fixed `generatedOn` and `savedOn` and assert the displayed text equals the same committed golden string | Unit; component |
| AC3 | Domain omission and counts; component asserts `scopeLine` | Unit; component |
| AC4 | Domain hostile-input table (section 9 plus the Specification list); component renders `<script>` text and finds no element, and asserts the textarea value (web) or `Text` content (mobile) | Unit; component |
| AC5 | A Vitest test reads `shopping-export.ts` and `shopping-export-copy.ts` source, strips comments, and asserts the import specifiers are exactly the allowed set and that `new Date`, `Date.now`, `Date` as an identifier, `Intl`, `toLocale`, `navigator`, `process`, `fetch`, `localStorage`, and `console` do not appear (matched as whole words, so a helper named `isValidDate` does not trip it); `pnpm --filter @smartpantry/domain coverage` runs with a 100 percent branch threshold configured for those two files, so the run fails rather than depending on someone reading the report | Static; coverage |
| AC6 | Web: `exportPorts` with `vi.fn()` copy and share, `vi.spyOn(Storage.prototype, "setItem" \| "getItem")`, `vi.spyOn(globalThis, "fetch")`, and the existing mocked `api` whose only allowed call is `shopping.get` (calls counted); render, wait, refresh, open preview, assert zero calls; assert no Copy or Share in the DOM while closed. Mobile: `renderApp` in `test/support/harness.tsx` gains an `exportPorts` option that wraps the screen in the context provider (a named harness change); the `fakeApi` of `harness.tsx` (only `shopping.get` called), the cache fakes in `test/support/cache-fakes.ts`, and `captureSinks`. Counts are taken after the initial load and compared after open, Copy, and Share, and only for `beginLoad`, `saveIfCurrent`, `purge`, `ensureLoaded` and the fake files' reads and writes (`peek`, `get`, `now`, and `isReconnecting` run on every render and every clock tick and are not counted) | Component |
| AC7 | `copy` and `share` mock arguments, the visible text block value, and an independently recomputed `formatShoppingListText` result are compared by value; `share` is asserted with `toHaveBeenCalledWith({ text })` (web) and `{ message }` (mobile) and the argument's own keys equal exactly that one key. In the AC11 test the data changes while the preview is open and Copy and Share are then activated: both must send the old snapshot text (this catches "recompute on Copy from live data") | Component |
| AC8 | `captureSinks` (mobile) and `console` and `window.onerror` spies (web) show no list content, text, or token after every path; no analytics module exists and the static guard (AC5-style, over the client export files) asserts no import of one; secret scan `node apps/mobile/scripts/secret-scan.mjs apps/mobile apps/web/lib apps/web/test apps/web/scripts apps/web/app/api apps/web/e2e apps/web/components packages/domain/src` (the six default roots written out, plus the two new roots) passes, with the new files committed first because the scan reads only `git ls-files`; a diff check shows no migration, endpoint, procedure, or server file | Component; scan; inspection |
| AC9, AC19 | Per-string verbatim tests in each client against the domain constants, and the domain test against the Specification literals; reading-order assertion (disclosure before buttons) | Component; unit |
| AC10, AC11, AC12, AC14, AC15 | Fake ports configured null, rejecting, resolving `cancelled`; fake `api` loading and failing; session fakes from `harness.tsx`; clearing is asserted by presence: on mobile the text leaves the rendered tree when the source becomes `none` while the slot stays mounted, and on web the panel is absent after `loadError` or sign-out (a re-mount test proves nothing and is not used); no notice and a working Copy while mobile `loading` | Component |
| AC13 | Mobile harness with a saved copy (`test/support/saved.ts`); spies on the injected cache service instance (`beginLoad`, `saveIfCurrent`, `purge`) and on the fake files' reads and writes, with counts compared after load versus after open, Copy, and Share; a static guard that the export files import from `src/cache/` only `ageLabel` from `cache/policy`; Task 013 suites run unchanged | Component |
| AC16 | axe on web (`axe-core`, the pattern in `shopping-ui.test.tsx`); focus assertions (`toHaveFocus`) and live-region text assertions (fake-timer setting stated in the test so async waits do not hang); mobile: the ref passed to the mocked `focusNode` points at the heading on open and at the `Export as text` button on close, `announce` mock assertions, and accessibility-prop assertions (`accessibilityLabel`, `accessibilityHint`, `accessibilityValue`); "visible focus" is inspection evidence (jsdom cannot show an outline); VoiceOver and TalkBack Not run | Component; axe; inspection; manual Not run |
| AC17 | `pnpm check`, `pnpm test`, `pnpm build`, mobile Jest, config test, `allow-list.test.ts` unchanged, CI on the exact head; byte diff of `allowed-api.ts` and `packages/api` | Command output; CI |
| AC18 (amended) | One jsdom journey test renders the real `ShoppingListScreen` with the fake `api` and fake `ExportPorts`: open the preview, assert scope, content, and disclosure text and that `copy` and `share` have zero calls and no Copy or Share control existed before opening; activate Copy and Share (fake) and assert each argument equals the previewed text and an independently recomputed formatter result. Labelled "component evidence, not end-to-end"; signed-in browser run Not run | Component; manual Not run |
| AC20 | Domain invalid-date table (month 00, 13, day 00, 31 in a 30-day month, 29 February in a leap and a non-leap year, year 0000, empty, injected free text); client path: a fake `now: () => NaN` (web and mobile) or (an invalid `savedAt` cannot reach the screen through the harness because the cache codec rejects it, so it is not a seam; `localIsoDate(NaN)` returns a string that fails validation and never throws) makes the formatter return `err`, and the test asserts the message, no preview, and the control still enabled; derivation tests with explicit offsets (section 4) | Unit; component |

Static guard over the components (new test in each client): the component source files do not contain `navigator`, `Clipboard`, `Share.share`, `expo-clipboard`, or `fetch`; they import ports only through the context or prop. Mutation probes for QA at Gate 5: drop the unchecked filter, reorder items, skip a neutralization step, let `share` receive `title`, recompute the text on Copy from live data, latch the notice.

### 12. ADR, authorization, locks, Hosted Verification

- **No ADR needed.** No schema, API, authentication, integration, or AI decision changes; no Accepted ADR (0001, 0002, 0004, 0005) is touched; the dependency is an ordinary package of an already-used family, not a durable architecture decision. A Proposed ADR would be a founder-reviewed act, which nothing here warrants. If the T014-S5 entry proof fails, that is a stop, and any ADR need would arise then.
- **Authorization model: none new.** No procedure, table, or route is added. The list is read through the existing `householdProcedure` `shopping.get`; signed-out, expired, and other-household callers cannot load a list, so no export surface renders (AC15). The formatter is given data the screen holds; the boundary tests of `quality-strategy.md` that apply to new procedures do not apply, and "Privacy in logs" is covered by AC8.
- **Locks.** Migration none (0011 free, not reserved); API contract owner none; non-schema slot claimed at Implementation.
- **Hosted Verification: N/A, rationale for the Technical Lead to approve under `phase-gates.md` rule 6.** Rule 6 forbids N/A only for a task that touches the database or API; this task adds no table, migration, procedure, input, output, or server file, changes no web `shopping.*` behavior, and the formatter is a pure function. Hosted development databases and ephemeral test identities therefore add nothing; if any server path appears, T014-S1 fires and the read-only hosted minimum applies. A signed-in browser run of the real preview, Copy, and Share is recorded Not run unless an ephemeral test identity exists (Q-TESTACCT); real iOS and Android share and clipboard behavior, VoiceOver, and TalkBack are Not run, never a pass.

### 13. Split-trigger check, decisions, open items, and Gate 3 readiness

| Trigger | Result |
| --- | --- |
| T014-S1 (migration, API, server, `shopping.*`) | Clear: nothing added or changed; `AllowedApi` byte-unchanged |
| T014-S2, S3 (retailer, account, credential, cost) | Clear |
| T014-S4 (content growth, storage, transmission) | Clear: the text is exactly the D1-approved set; nothing is stored or sent; no export event of any kind |
| T014-S5 (native permission or configuration, new native module beyond ordinary) | **FIRED** by `expo-clipboard` (an autolinked native module with a non-exported Android provider the merged-manifest gate did not admit); **resolved by the founder 2026-10-23: option 1, one exact allow-list entry plus an exact guard test** (section 6); any further native addition is a new stop |
| T014-S6 (write path) | Clear: read-only |
| T014-S7 (more than one reviewable change; unprovable without a session or injector) | **Fired in two parts.** Size: planned about 760 lines above 500, resolved by the slice plan this trigger prescribes (section 10), per-slice reading confirmed (open item b). Evidence: AC18 could not be proven by Playwright without a session or injector (section 1); resolved by the founder's AC18 amendment of 2026-10-23 (section 13), with no injector |
| T014-S8 (convert, merge, round, duplicate a domain rule) | Clear: one call to `describeShoppingQuantity`; the two client `localIsoDate` helpers are presentation of a device date, not a domain rule |

**Decisions: T014-D8 mobile Copy via `expo-clipboard` was decided by the founder (T014-S5 fired; option 1, 2026-10-23, section 6). Decisions added by Design (ordinary, recorded for the approvers):** T014-D9 wording lives in `packages/domain/src/shopping-export-copy.ts`; T014-D10 staleness is derived against the snapshot's `generatedOn`; T014-D11 the mobile export block renders in a new always-mounted `ResourceView` slot; T014-D12 forced closes do not announce `Preview closed.`; T014-D13 web text block is a read-only textarea; T014-D14 the three-slice plan with a per-slice 500-line stop.

**Risks added:** R-014-19 a client re-implements a port mapping differently from its twin (mitigation: the mapping is in one adapter per client, tested with the same case table); R-014-20 `expo-clipboard` fails its entry proof (section 6); R-014-21 the scope line can differ from the live checked count while the text is identical (accepted; derived from the snapshot); R-014-22 no dedicated announcement exists for `Refresh preview` (accepted; focus returns to the region); R-014-23 AC18 has no CI-provable web journey (below); R-014-25 the existing `.FileSystemFileProvider` merged-manifest rule is a suffix match and still admits a look-alike provider (predates this task; unchanged as decided; a candidate follow-up, not part of Task 014); R-014-24 the ShoppingScreen change touches the shared `ResourceView` and `Button`, so a Task 012/013 regression is possible (mitigation: the new props are optional and render nothing when absent, and the existing suites must pass unchanged, AC17).

**AC18: DECIDED by the founder, 2026-10-23: option 1, amend AC18.** The three options put to the founder were: (1) amend AC18 to a component-level journey (recommended; chosen); (2) keep AC18 and first add a signed-in Playwright harness as a separate task with its own Intake (new scope and a possible auth-adjacent design); (3) mocking in the browser or a test-only route or session injector, which is not possible or forbidden. The full text is in this PR's earlier commit `a0dd3803e65188be935aa056d0d291eb70975b22`. Founder instruction (recorded by the Delivery Lead): replace the unachievable signed-in Playwright requirement with a component-level journey, keeping real signed-in browser evidence honestly Not run. Options 2 and 3 were not chosen; no injector, test-only route, or auth bypass is permitted.

#### AC18 amendment (binding; supersedes the AC18 text in the Specification and the Intake AC18)

- AC18 (amended). Given the Phase 2 acceptance journey step 6 ("The user exports the list as text and sees a preview first"), then an automated component-level journey test (web, jsdom, the real `ShoppingListScreen` with the fake `api` and fake `ExportPorts` of section 5) asserts, in order: no Copy or Share control exists and the ports have zero calls before the preview is opened; the preview shows the scope, content, and disclosure text; nothing is copied or shared until the user activates Copy or Share; and the text passed to `copy` (and to the fake `share`) equals the previewed text and an independently recomputed `formatShoppingListText` result. The test is labelled "component evidence, not end-to-end". It is not a Playwright test and is not claimed as browser evidence.
- Signed-in browser evidence: Not run. A real signed-in web run of preview, Copy, and Share is a Gate 6 item only if an ephemeral test identity exists (Q-TESTACCT) and is otherwise recorded Not run, never a pass. Phase 2 journey step 6 is recorded as **not satisfied end to end** until such a run exists, in the way Task 013 left step 9, and US-2.8 closes only if the Closure evidence limits are accepted by a recorded decision (Intake Gate 7 row).
- Unchanged by the amendment: AC1 to AC17, AC19, AC20, the wording, privacy, scope, D1 to D7, the dependency and native-module limits, PR #31, and the no-release rule. AC17 still requires the existing Playwright suite to pass unchanged. R-014-23 is the residual risk (no browser-proven step 6).

**Open items for the approvers (Technical Lead, Independent QA, Portfolio PM):** (a) closed: AC18 amended by the founder; (b) closed: the 500-line stop is per slice, endorsed by the PM-seat audit (F10) and confirmed in the Delivery Lead exact-head confirmation of `7a96bb16ff7b3d425f0b5c80bba5015529bed8e2` as an ordinary decision (T014-D14, section 10); (c) closed: the founder decided the T014-S5 firing for `expo-clipboard` (option 1, section 6); (d) QA to confirm that a textarea value meets the "text node, never HTML" intent of AC4 and that importing the pure `ageLabel` is consistent with AC13; (e) the `ResourceView` slot, a small change to a Task 012/013 shared component (D11).

**Open item (a) is closed by the founder's AC18 amendment above.** **Gate 3 readiness:** the design is complete, every criterion has a seam, and the two boundaries (AC18, T014-S5) are decided by the founder; Gate 3 passes only after the exact-head reviews of the corrected design are recorded and CI is green on that head. Implementation is not authorized by this section.

### Design delivery record

```text
- Gate: 3 Design/Architecture drafted 2026-10-22 on branch task-014-design from main 4183305f385e90b9ea835693fbdc9429d358311e (docs-only); AC18 amended by the founder 2026-10-23 (component-level journey; signed-in browser evidence Not run); reviews in progress, not yet passed
- Roles held: Technical Lead (Design author, this session); reviewers (Independent QA for testability, a separate fresh Technical Lead review, Portfolio PM-seat audit): round 1 on head `8790527`, round 2 on head `9e4d1d199035d80baa3c5cc92705d782d5f19d47`, each APPROVE or PASS WITH CHANGES, corrected
- Locks (migration number, API contract owner): none, none (0011 free, not reserved); non-schema slot claimed at Implementation
- Migration class and delegation: not applicable: no migration
- Decisions: T014-D8 mobile Copy via `expo-clipboard`: T014-S5 fired, founder decided option 1 on 2026-10-23 (section 6); T014-D9 to T014-D14 (ordinary, Design); T014-D1 unchanged (founder-approved 2026-10-22); AC18 amendment (founder, 2026-10-23, option 1)
- Findings: Design finding (mobile preview must survive reload; ResourceView slot); AC18 and T014-S5 stops, both resolved by founder decisions 2026-10-23; no Critical
- Hosted verification, browser record, and cleanup: N/A, rationale in section 12 for the Technical Lead to approve; not run
- CI: recorded in the PR comment (a commit cannot record its own run)
- Follow-ups and residual risks: R-014-1 to R-014-25; Task 013 residuals unchanged; device share sheet, clipboard, VoiceOver, TalkBack Not run; PR #31 untouched
```

### Gate 3 reviews (2026-10-23; fresh read-only sessions that did not write the design)

Reviewed head `8790527cc19f75e8257f3a061e2085f1fecbdfd4` of draft PR #45 (docs-only: two files). All three reviewers read only; none ran code, installed, or tested.

| Review | Result | Notes |
| --- | --- | --- |
| Independent QA (testability) | APPROVE WITH CHANGES | No Critical or High. Medium: time-zone tests (Q1), cache-spy baseline (Q2), cross-client test shape (Q3), AC20 `err` seam (Q4), loading versus AC13 (Q5). Low and Info: Q6 to Q13 (vacuous re-mount test, snapshot-versus-live Copy test, harness file reference, secret-scan roots, coverage threshold, focus evidence, stale AC18 text, failed-reload pin). Open items d: textarea acceptable if the test asserts no `script` element and the exact value; importing pure `ageLabel` acceptable with a static guard |
| Technical Lead (separate fresh session; the author owns the gate) | APPROVE WITH CHANGES | No Critical. High H1: the `expo-clipboard` gate claim was incomplete (merged-manifest provider allow-list). Medium: M1 `corrections.test.tsx` loads the real `App`; M2 unbound `navigator.share`; M3 SSR wording; M4 stale AC18 text. Low: L1 eslint override, L2 helper file names, L3 loading interpretation, L4 status date. Info I1 to I4. Recorded facts, neutralization pins, signature, and the always-mounted slot finding verified |
| Portfolio PM-seat audit (for the Portfolio PM to confirm; not the PM's own act) | PASS WITH CHANGES | No Critical. High F1: the design called the native module "not a firing" against the binding handoff; F2 dropping mobile Copy is a founder scope choice; F3 to F8 stale Intake evidence rows, stale AC18 wording, deleted option text, status date, owner line. Info F9 (AC18 amendment text for reviewers to confirm), F10 (per-slice 500 reading reasonable, ordinary) |

One consolidated correction pass (this head) applied every finding: T014-S5 recorded as **fired**, with the tarball facts (non-exported `ClipboardFileProvider`, no permission, no plugin), the two options, and who decides (section 6, H1, F1, F2, L1, M1); `navigator.share` bound and tested (M2); the SSR wording and port creation moved into the panel (M3); stale AC18 text and the Intake Gate 4 and Gate 7 evidence rows, R-014-3 and R-014-12 marked superseded by the amendment (M4, F3, F4, Q12); option text for AC18 restored by summary and by commit reference (F5, F7); time-zone helper takes explicit offsets (Q1); cache-spy baseline and static guard (Q2); two client tests with one golden (Q3); AC20 `err` seam (Q4); loading interpretation recorded (Q5, L3); re-mount test dropped, snapshot-versus-live test added, harness reference fixed, secret-scan roots, coverage threshold, focus evidence (Q6 to Q11); helper file locations (L2); status date and owner line (L4, F6, F8); empty-list-with-bad-date behavior stated (I1).

Coverage statement: reviews covered AC1 to AC20 (AC18 as amended), the design sections, the wording, the slice plan, the recorded facts, and the process constraints, against repository code on `main`. Not verified by any reviewer: a build, test, or install; jest-expo's handling of `ExpoClipboard`; device, VoiceOver, and TalkBack behavior (Not run). The Technical Lead and PM-seat disagreed with the first draft on T014-S5; the tarball read by the author after the reviews confirmed their concern.

**Round 1 outcome: NOT PASSED at that head.** The one genuine authority boundary, T014-S5 for mobile Copy, was then decided by the founder on 2026-10-23 (option 1, section 6). Round 2 (fresh exact-head reviews of the head that records the decision) is recorded below. Nothing in this record authorizes Implementation.

#### Round 2 (2026-10-23; fresh read-only sessions; head `9e4d1d199035d80baa3c5cc92705d782d5f19d47`, which records both founder decisions)

| Review | Result | Notes |
| --- | --- | --- |
| Independent QA | APPROVE WITH CHANGES | No Critical or High. Round-1 Q2, Q3, Q5 to Q8, Q10, Q12, Q13 resolved; Q1, Q4, Q9, Q11 partly. The S5 guard is testable as specified. N1 wrong test file (`guards.test.ts`, not `config.test.ts`) and helper variants; N2 offset sign unstated; N3 secret-scan roots; N4 to N9 Low and Info |
| Technical Lead (separate fresh session) | APPROVE WITH CHANGES | No Critical or High. Round-1 findings resolved. The binding shape is implementable against the real `checkMergedManifestEntries` (missing and exported attributes already reject). R2-1 wrong test file, R2-2 option text still said the suffix form, R2-3 stale preamble, R2-4 namespace source, R2-5 slice C count (12 files, about 342), R2-6 the FileSystem rule is a suffix match (residual risk) |
| Portfolio PM-seat audit (for the PM to confirm) | PASS WITH CHANGES | Both founder decisions recorded faithfully and narrowly; no hidden founder boundary; R2-1 stale preamble, R2-2 suffix text, R2-3 delivery-record staleness, R2-4 D8 label, R2-5 the eslint guard is a lint confinement and not a native allow-list |

One bounded correction pass applied every finding (named files, helper variants, offset sign and a zone-independent test, scan roots, AC6 counted methods, AC16 and AC20 rows, the NaN seam, the static-scan matching, stale text, the namespace source, slice C numbers, the D8 label, R-014-25, the eslint-guard sentence). During the pass I also found and repaired my own round-1 mistake: several Design test-seam edits had landed in the traceability matrix rows instead of the Design section 11 rows; the traceability rows are restored to their Gate 2 text and the Design rows carry the seams. No decision, acceptance criterion, wording string, or scope changed. Reviewers were not re-run after this pass, per the one-pass process; the changes are text and named-file corrections.

**Gate 3 status:** reviews complete, one bounded correction pass applied each round, both founder boundaries decided. Gate 3 passes only on the Delivery Lead's exact-head confirmation with green CI on the final head and no head drift; the merge is not mine and no authority to merge is recorded. Implementation (slices A, B, C), the dependency, and the allow-list entry are not authorized by this record.

### Gate 3 outcome record (2026-10-23)

Delivery Lead exact-head confirmation (fresh read-only session that wrote and reviewed none of the design; for the Delivery Lead to adopt): **CONFIRM WITH CHANGES** at PR #45 head `7a96bb16ff7b3d425f0b5c80bba5015529bed8e2`. Verified from `gh` and `git`: PR #45 open and draft, base `main` at `4183305f385e90b9ea835693fbdc9429d358311e` (main had not moved; merge-base equal), head equal to `origin/task-014-design`, no head drift; PR CI run 39974993854 (`pull_request`, workflow CI) completed `success` on exactly that head; the diff from the base touches only `docs/delivery/status.md` and this file (no `package.json`, lockfile, code, test, migration, API, ADR, or allow-list change; `apps/mobile/package.json` has no `expo-clipboard`; `ALLOWED_MERGED_PROVIDERS` unchanged); draft PR #31 untouched (head `0b1325d`, last updated 2026-10-19). Both founder decisions (AC18 option 1; T014-S5 option 1) are recorded faithfully and narrowly; no acceptance criterion, wording string, or D1 to D7 changed beyond the AC18 amendment; every round-1 and round-2 finding is dispositioned; the absence of a re-review after the round-2 pass is acceptable under the recorded one-pass process (Task 012 Gate 1 and Task 013 Gate 2 passed the same way) and is stated in the record. The `phase-gates.md` Gate 3 pass conditions are met: every criterion has a seam, rules stay in `packages/domain`, QA found each criterion verifiable (round 2 APPROVE WITH CHANGES, corrected), no new authorization model, no ADR, and no open founder trigger.

Four Low documentary findings were applied in the commit that records this outcome: G3-DL-1 the stale `config.test.ts` reference in section 6 option 1; G3-DL-2 stale status lines and residual-risk ranges; G3-DL-3 the Intake AC18 now carries its superseded note; G3-DL-4 the per-slice 500-line reading recorded as closed (ordinary, T014-D14).

**Gate 3 outcome: PASSED when, and only when, all hold at the merged head:** the head differs from the confirmed head `7a96bb16ff7b3d425f0b5c80bba5015529bed8e2` only by the docs-only commit(s) that record this outcome (the Delivery Lead verifies the diff between them is documentation text only); PR CI is green on the merged head; no other head drift; and merge authority is recorded by the founder (no merge authority exists in this record). The merge commit and its `main` CI are recorded in the next gate record. Gate 4 Implementation is **not authorized** by this record; its entry needs a separate go.

**Recommended authorization packet for the founder (a recommendation, not a decision):** (1) authorize the merge of PR #45 once CI is green on its final head and the delta from `7a96bb16ff7b3d425f0b5c80bba5015529bed8e2` is verified docs-only; (2) on that merge, authorize the Delivery Lead's Gate 4 go for slice A only (formatter and wording in `packages/domain`, no dependency, no native change, Domain Engineer, own branch and draft PR, per-slice 500-line stop with the 80 percent checkpoint), with slices B and C each released by a later go after the previous slice's Technical Lead code review and CI; (3) confirm that the `expo-clipboard` dependency and the exact allow-list entry land only in slice C, as approved, with its entry proof; (4) confirm the evidence limits stay: AC18 is component evidence, journey step 6 not satisfied end to end, real signed-in browser, device share and clipboard, VoiceOver, TalkBack, and the merged-manifest check Not run. No Task 015, release, migration, API, ADR, or PR #31 change is part of this packet.

### Gate 3 closure record (2026-10-23)

The founder approved all four items of the recommended authorization packet on 2026-10-23: (1) the merge of PR #45 after green CI on its final head with a docs-only delta; (2) a Gate 4 go for **slice A only** (the formatter and centralized wording in `packages/domain`, with tests and the recorded 100 percent branch threshold, per-slice 500-line stop with the 80 percent checkpoint), slices B and C each released by a later go after the previous slice's code review and CI; (3) the `expo-clipboard` dependency and the exact allow-list entry land only in slice C, with its entry proof; (4) the evidence limits stay (AC18 is component evidence, journey step 6 not satisfied end to end, real signed-in browser, device share and clipboard, VoiceOver, TalkBack, and the merged-manifest check Not run).

Verified before the merge: PR #45 open at head `81ac3faea0ed073976a1cd1d63f5daced581073f` (no drift), CI run 39977879598 attempt 3 success on that head (attempts 1 and 2 hit the 15-minute runner limit; attempt 3 took 8m23s), `main` still `4183305f385e90b9ea835693fbdc9429d358311e`, the delta from the Delivery Lead-confirmed head `7a96bb16ff7b3d425f0b5c80bba5015529bed8e2` was two docs files only, draft PR #31 untouched.

**Gate 3 PASSED.** PR #45 was marked ready and merged with a merge commit as `e19b4823004d97a79ba6e6226f82d6b3e6a0a1ac`; `main` CI run 40007821993 completed `success` on that commit. The task stays Ready; the non-schema slot is claimed by the first slice A Implementation commit. Slice A must not add `expo-clipboard`, the Android provider allow-list entry, any native change, or any client code; it makes no API, migration, or ADR change; PR #31, releases, and Task 015 stay out of scope. Slices B and C are not authorized.

## Slice A Implementation record (Gate 4, Domain Engineer, 2026-10-23)

Authority: founder approval of Gate 4 for slice A only (Gate 3 closure record). Branch `task-014-slice-a` from `main` at `a619861b400bb6eef9dab88ad4b3aea3794725e8`; draft PR, never merged by the implementer. Slice A touches `packages/domain` only: no client, dependency, `package.json`, lockfile, migration, API, database, ADR, allow-list, or native change; `expo-clipboard` not added; PR #31 untouched; slices B and C not started. The non-schema slot is claimed by this slice's first commit.

### Built

- `packages/domain/src/shopping-export.ts`: `formatShoppingListText(input): Result<ShoppingExportText, ShoppingExportError>` and its types exactly as Design section 2. Imports only `./shopping`, `./recipe` (type), `./result`. Validation first (`generatedOn`, then `savedOn` when not null), pure Gregorian arithmetic, year 0001 to 9999, no `Date`, `Intl`, or clock. Neutralization in the Specification order (two-range whitespace, C0, DEL, C1 class; invisible and Tags-block removal with the `u` flag; trim spaces; `(no name)`); emptiness of the quantity is tested after neutralization. `includedCount` 0 gives `""`.
- `packages/domain/src/shopping-export-copy.ts`: every binding string of the Specification wording table, the count-sensitive helpers (`scopeLine`, `allCheckedMessage`, `previewOpenedAnnouncement`, `savedCopyNotice`), `ExportOutcome` and `EXPORT_OUTCOME_TEXT`, `NO_NAME_PLACEHOLDER`. No imports. The header and saved-line templates stay inside the formatter because the formatter may import nothing else; tests pin them and the placeholder constant against the formatter's output.
- `packages/domain/src/index.ts`: named exports of both modules (existing named-export style kept; no existing export changed).
- `packages/domain/vitest.config.ts`: 100 percent branch thresholds for the two new files. Verified to bite: a temporarily added uncovered branch made `coverage` exit 1 with "does not meet src/shopping-export.ts threshold (100%)"; reverted.
- Tests (`packages/domain/test/shopping-export.test.ts`, `shopping-export-copy.test.ts`): quantity table per real shape in both systems with literal expected strings plus an equality-with-`describeShoppingQuantity` test; fixed golden, saved-line layout, determinism, no input mutation, savedOn later than generatedOn accepted; empty and all-checked; full hostile table (doubled-space goldens, ZWNJ, U+00AD, U+034F, U+180E kept, 500 characters, `<script>`, leading `-`, `*`, `#`, `1.`, RTL, U+200E/F, Tags character, U+200B, U+FEFF, U+2028 runs, whitespace-only quantity); invalid-date table (month 00 and 13, day 00, 31 in a 30-day month, 29 February leap and non-leap, 1900, year 0000, empty, injected text, generatedOn before savedOn, zero items still errors, no throw); static import and banned-identifier test over both sources (comments stripped, whole-word matching); wording test with the Specification strings as independent literals, singular and plural, an order/purchase/"bought" word scan, and an app-name and link scan of the exported templates.

### Measurement (Design section 10 rule)

Command: `git diff --numstat origin/main...HEAD -- . ':(exclude)docs' ':(exclude)**/test/**' ':(exclude)pnpm-lock.yaml'`

| File | Added | Plan |
| --- | --- | --- |
| `packages/domain/src/shopping-export.ts` | 92 | about 105 |
| `packages/domain/src/shopping-export-copy.ts` | 64 | about 50 |
| `packages/domain/src/index.ts` | 33 | about 12 |
| `packages/domain/vitest.config.ts` | 4 | about 8 |
| Total (4 files) | 193 | about 170 |

Variance: +23 lines, +13.5 percent, above the 10 percent tripwire (187), below the 500-line stop and the 400-line checkpoint. The implementer stopped and reported; the Portfolio PM decided under the standing routine/reversible delegation (2026-10-23) to accept it as an ordinary recorded variance and to keep the named-export style (no `export *`), and the Technical Lead independently accepted the same deviation as ordinary (option 1, same cause, same named-export instruction). Rationale: the overage is formatting (prettier puts the 22 wording names one per line in `index.ts`, 21 lines over its estimate), one `eslint-disable-next-line no-control-regex` line, and a slightly larger wording module; no file outside the four designed ones changed and no scope grew.

### Local gates (all on this branch)

`pnpm check` pass; `pnpm test` pass (domain 522 tests, mobile 544); `pnpm --filter @smartpantry/domain coverage` pass with the thresholds (both new files fully covered, so absent from the text report's partial rows); `node apps/mobile/scripts/secret-scan.mjs packages/domain` clean (51 files); default secret scan clean (136 files); `pnpm build` pass (both mobile gates included).

### Draft traceability (slice A, unit evidence only)

| AC (domain part) | Evidence |
| --- | --- |
| AC1 | Layout, golden, order, counts, determinism tests |
| AC2 | Quantity table per shape and system; equality with `describeShoppingQuantity` |
| AC3 | Checked omission, `omittedCheckedCount`, empty and all-checked tests |
| AC4 | Hostile-input table (formatter side); the client inert-text clause belongs to slices B and C |
| AC5 | Static import and banned-identifier test; 100 percent branch threshold |
| AC19 | Wording test with independent literals, plural and singular forms, word and link scans (domain side; client verbatim tests belong to B and C) |
| AC20 | Invalid-date table (domain side; client derivation and message belong to B and C) |

AC6 to AC18 are not part of slice A and have no evidence here. Everything here is unit evidence; device, VoiceOver, TalkBack, merged-manifest, and real signed-in evidence stay Not run, and AC18 stays component evidence only (amended 2026-10-23).

### Assumptions and notes

- The copy module exports constants named by the implementer (Design fixes only the helper and type names); slices B and C import these names.
- A copy of the Specification neutralization character classes is written with explicit `\u` escapes, so no invisible character sits in the source.
- The regex class for step 1 is `[\u0000- \u007F-  ...]`; U+00AD stays outside it, as Design states.

### Slice A independent code review (2026-10-23)

One fresh read-only reviewer subagent that did not write the code reviewed head `c48a0358fa03527887959bd5db352cf81ef50062` of draft PR #47 (formatter against the Specification and Design pins, character classes, mutation-style probes by reasoning, purity guard, wording against the Specification table, coverage threshold, line budget, changed-file list; it ran the new test files, 95 tests, and the full domain coverage run, 522 tests). Verdict: **PASS**. No Critical, High, or Medium finding. Four Low (test strength: only April and December month lengths and the Tags upper bound probed; step 1 and step 2 range edges U+00A1, U+2001/2002, U+2065, U+202B/D, U+E0080 not probed; `n === 1` versus `n <= 1` survives because no test calls the count helpers with 0) and two Info (the static guard does not ban `Math.random`, `require`, or dynamic `import()`, accepted for the pin; the `(no name)` literal is duplicated in the copy module by design and pinned by a test).

One consolidated correction pass, tests only (no production line changed, the measured 193 lines are unchanged): all twelve month lengths at their boundaries, 2100-02-29 rejected and 2400-02-29 accepted, the seven class-edge rows above, and `scopeLine(0, 0)` and `previewOpenedAnnouncement(0)` literals. Domain tests now 542. The exact final head and CI run are in the PR #47 comment (a commit cannot record its own head).

### Slice A closure record (2026-10-23)

Slice A (the `packages/domain` formatter and centralized wording, Gate 4) is merged. Draft PR #47 was merged at the reviewed head `86bb4358b9012c4a7994aa6efcffbe539fe0e660` (PR run 40029711442 success on exactly that head; earlier tests-only correction head `5cd1cf22fcc3264d8fa5a1dd97e9c87a68c7bc05`, run 40029684792 success) as merge commit `d33742844af5b06d7fa1a69b60a54a2e0c26c6b7`; the merge-commit `main` CI run 40032911325 completed `success` (check, tests, build, and web e2e). Founder and Delivery Lead merge authority was recorded 2026-10-23. The independent review (PASS: no Critical, High, or Medium; four Low test-strength and two Info; one tests-only correction pass) and the +13.5 percent size variance (193 production lines against about 170 planned, accepted as ordinary: the Portfolio PM decided under the standing delegation in the slice A session before the PR was created, and the Technical Lead independently concurred; the 500-line per-slice stop was never near) are recorded in the Slice A Implementation record above and are preserved here unchanged. Slice A touched only `packages/domain` (formatter, wording, `index.ts`, `vitest.config.ts` coverage threshold), its tests, this file, and `docs/delivery/status.md`: no client, dependency, `package.json`, native, migration, API, ADR, or PR #31 change. The 100 percent branch threshold on the two new files is enforced by `pnpm --filter @smartpantry/domain coverage`.

**Slice B (web) is authorized by the founder and Delivery Lead on 2026-10-23, slice B only,** from `main` at `d33742844af5b06d7fa1a69b60a54a2e0c26c6b7`: the web export surface assigned by Design sections 4, 5, 7, 8, 10, and 11 (`apps/web/lib/shopping-export-ports.ts`, `apps/web/components/shopping-export-panel.tsx`, the `shopping-list-screen.tsx` change, web component, axe, and journey tests, and any reviewed Shopping parity-golden update), per-slice 500-line stop with the 80 percent checkpoint, draft PR, fresh affected checks and exact-head CI, one independent review, one correction pass, and a stop before merge. Slice C (mobile, `expo-clipboard`, the exact allow-list entry) is not authorized and not started. The AC18 component-level journey is a slice B deliverable (component evidence, not end-to-end); signed-in browser, device clipboard and share, VoiceOver, TalkBack, and the merged-manifest check stay Not run.

## Slice B Implementation record (Gate 4, Client Engineer, 2026-10-23)

Authority: founder and Delivery Lead authorization of Gate 4 slice B only (web), 2026-10-23. Branch `task-014-slice-b` from `main` at `30dec6068d92c2cf26390c40b58e2e367ae9d401`; draft PR, never merged by the implementer. Slice B touches `apps/web` only: no `apps/mobile` or native change, no `expo-clipboard`, no allow-list change, no dependency, `package.json`, lockfile, migration, API, database, or ADR change; PR #31 untouched; slice C and Task 015 not started. No storage, no new API call, no analytics, log, or console use, no export event of any kind.

### Built

- `apps/web/lib/shopping-export-ports.ts`: `ExportPorts`, `ShareResult`, `createBrowserPorts(env)` with the Design mapping (`AbortError` to `cancelled`, other rejection rethrown, resolve to `closed`; `copy` null without `clipboard.writeText`; `share` null without `share`; `env.share({ text })` with that single key), `browserPorts()` (the only `navigator` read; binds `navigator.share`; called when a preview opens, never during render), and `localIsoDate(ms, offsetMinutes)` (UTC parts of `ms - offset`, no `toISOString`; a non-finite time returns `invalid`, which the formatter rejects; never throws).
- `apps/web/components/shopping-export-panel.tsx`: the `Export as text` control (disabled with its reason while the list loads, rendered in the loading branch too), the preview (all wording from `@smartpantry/domain`; heading, scope or empty message, content line, disclosure, read-only textarea, outcome text, change notice, Copy, Share, Refresh preview, Close preview), an immutable snapshot that Copy and Share send, staleness derived on every render against the snapshot's `generatedOn`, the AC20 preparation message, a persistent `sr-only` polite live region with a clear-then-set `useAnnounce` (the clear is committed with `flushSync` so React cannot batch it away), and focus: region on open and after Refresh preview, `Export as text` on user close. Ports are created inside the panel; the `exportPorts` prop overrides them.
- `apps/web/components/shopping-list-screen.tsx`: renders the panel with `{ items, measurementSystem }` and `savedOn` null, once in the loading branch (`items` null) and once above the open-items section, and passes the optional `exportPorts` prop. Nothing else changed.
- Tests: `apps/web/test/shopping-export-ui.test.tsx` (22 tests: AC1 web golden on `shoppingFixtures`, AC3, AC4, AC6, AC7, AC9, AC10, AC11 loading, refresh-while-open, identical text, revert and zero-item, AC12, AC14 including default ports, AC15, AC16 axe, focus, keyboard order and live-region repeats under fake timers, AC19 word scan, AC20, AC8 console and `onerror` spies and a static guard, and the AC18 component journey labelled "component evidence, not end-to-end") and `apps/web/test/shopping-export-ports.test.ts` (8 tests: adapter mapping, receiver check, `localIsoDate` with explicit offsets, device-date equality, non-finite input).

### Measurement (Design section 10 rule)

Command: `git diff --numstat origin/main...HEAD -- . ':(exclude)docs' ':(exclude)**/test/**' ':(exclude)pnpm-lock.yaml'`

| File | Added | Plan |
| --- | --- | --- |
| `apps/web/components/shopping-export-panel.tsx` | 210 | about 190 |
| `apps/web/lib/shopping-export-ports.ts` | 55 | about 40 |
| `apps/web/components/shopping-list-screen.tsx` | 21 (4 removed) | about 30 |
| Total (3 files) | 286 | about 260 |

286 lines is +10 percent against the plan, at (not over) the 286-line tripwire, below the 400-line checkpoint and the 500-line stop. Tests (626 added lines in three test files) and docs are counted separately and are not production. No unlisted production file changed.

### Existing tests and goldens

- The Shopping parity golden (`apps/mobile/test/fixtures/parity-goldens.json`) is unchanged: the web parity test reads only `li.banner` rows, which the panel does not add.
- One intentional, reviewed update to an existing test: `apps/web/test/shopping-ui.test.tsx` "shows loading, then open items..." used `screen.getByRole("status")`, which now matches two regions because Design section 8 adds a persistent screen-reader-only `role="status"` region. It now asserts that the `Loading your list…` text has `role="status"`. No other existing test changed.

### Draft traceability (slice B, component and unit evidence with fake ports; not device or browser evidence)

| AC | Evidence |
| --- | --- |
| AC1 | Web golden `Shopping list, 2026-10-20 ...` on the shared fixtures equals the formatter output |
| AC3, AC9 | Scope, content, disclosure wording and reading order; disclosure before Copy |
| AC4 | `<script>` and `<img onerror>` names render no element; textarea value equals the string |
| AC6 | Spies on ports, `Storage.prototype`, `fetch`, and `api` (only `shopping.get`, once); no Copy or Share while closed |
| AC7 | Copy and Share arguments equal the preview text and an independent formatter result; share adapter called with exactly `{ text }` |
| AC8 | Console and `window` error spies; static guard (no navigator, Clipboard, fetch, analytics, console, storage in the panel and screen); secret scan |
| AC10, AC11, AC12, AC14, AC15, AC20 | State tests listed above |
| AC16 | axe closed and open, focus on open and close, keyboard order, live-region announcements, `aria-describedby` reasons |
| AC18 (amended) | One jsdom journey test on the real `ShoppingListScreen`: component evidence, not end-to-end |
| AC19 | Verbatim strings in the scenario tests and an order/purchase word scan (domain holds the Specification literals) |

### Assumptions and Not run

- The live region is created by the panel; the panel remounts once when the first load finishes (loading and loaded branches differ), so the region node changes once at that point. Not a defect for the announcements, and no extra lines were spent on a stable position.
- Refresh preview announces nothing new (Design R-014-22); focus returns to the region.
- Not run, never a pass: a signed-in browser run, device clipboard and share, VoiceOver, TalkBack, the merged-manifest check. AC13 and the mobile rows belong to slice C.

### Slice B independent code review (2026-10-23)

One fresh read-only reviewer subagent that did not write the code reviewed head `9eef6db7ffc53df6f895abf7b3fbe5a0d37ebd60` of draft PR #49 (Specification, Design sections 5, 7, 8, 10, 11, wording, ports, AC4/AC6/AC7/AC8 seams by mutation-style reasoning, line budget, changed-file list; it ran the four affected web test files, 51 tests, `tsc`, and eslint on the production files). Verdict: **PASS WITH CHANGES**. No Critical or High. One Medium: the "Your list changed" notice was visible but not announced (AC16 asks for state messages to be announced). Low: the midnight-rollover pin (snapshot `generatedOn`) was untested; a failed Refresh preview (formatter `err`) drops focus to the body (unreachable with current ports); Refresh preview announces "Preview opened. N items included." Info: one live-region remount at first load; AC15 clearing is by unmount. Probes: dropping the unchecked filter, adding a share title, recomputing on Copy, latching the notice, dropping `flushSync`, and an unbound `navigator.share` all fail a test; the midnight mutation was not caught.

One consolidated correction pass: the notice is now announced through the live region when it appears (one effect; the extra lines were offset by inlining the heading id and dropping two comment lines, so production stays 286 lines in the same 3 files); a test pins the announcement and that a clock moved past local midnight with unchanged data raises no notice (tests only otherwise); the two visible-text queries ignore the live region. The focus-on-failed-refresh and the Refresh announcement wording are accepted as recorded (unreachable with current ports; no new string per R-014-22). Web tests now 335. The exact final head and CI run are in the PR #49 comment.

### Slice B closure record (2026-10-23)

Slice B (the web export surface, Gate 4) is merged. Draft PR #49 was marked ready and merged at the reviewed head `95dd57873a658fc87cd6e7ef5d95e74f973c886c` (PR run 40039182822 success on exactly that head; earlier head `9eef6db`, run 40038892116 success, superseded by the review correction pass) as merge commit `a3864a4610eb93f74da8282ab3cff268a1084f0e`; the merge-commit `main` CI run 40044282548 completed `success`. The founder authorized the merge at that exact head on 2026-10-23; the Technical Lead re-confirmed before merging that the head had not drifted, `main` was unmoved at `30dec6068d92c2cf26390c40b58e2e367ae9d401`, the CI run was green on that head, and draft PR #31 was untouched. The independent review (PASS WITH CHANGES, one correction pass) and the measured 286 production lines in the three planned web files against a plan of about 260 (at the 10 percent tripwire, far below the 500-line stop) are recorded in the Slice B Implementation record and review record above and preserved here unchanged. Slice B changed only the web client (`apps/web/lib/shopping-export-ports.ts`, `apps/web/components/shopping-export-panel.tsx`, `apps/web/components/shopping-list-screen.tsx`), its tests, this file, and `docs/delivery/status.md`: no mobile or native, dependency, `package.json`, migration, API, ADR, or PR #31 change. The AC18 component-level journey is component evidence, not end-to-end; signed-in browser, device clipboard and share, VoiceOver, TalkBack, and the merged-manifest check stay Not run.

**Slice C (mobile, `expo-clipboard`, the exact `ClipboardFileProvider` allow-list entry and guard test) was NOT authorized at this record; it was authorized later by the founder on 2026-10-25 (see the Slice C Implementation record below).**

## Slice C Implementation record (Gate 4, Client Engineer, 2026-10-25)

Authority: founder authorization of Gate 4 slice C only (mobile), 2026-10-25, including the T014-S5 decision of 2026-10-23 (option 1: `expo-clipboard` and its non-exported Android `ClipboardFileProvider`, one exact-match merged-manifest allow-list entry plus an exact guard test, no permission, plugin, or other provider). Branch `task-014-slice-c-mobile` from `main` at `d321a310d8a0f65c659d999aaaf9200f79689481`; draft PR, never merged by the implementer. Slice C touches `apps/mobile`, `packages/config/eslint.mjs`, `pnpm-lock.yaml`, and docs: no web change, no migration, API, database, or ADR change, `AllowedApi` byte-unchanged, PR #31 untouched, Gate 5 and Task 015 not started. No analytics, log, crash event, or counter for export.

### Entry proof (commit 1, `61def3d`, the dependency alone)

- `pnpm install` ok: `apps/mobile/package.json` gains `"expo-clipboard": "~58.0.4"` (installed 58.0.4, no runtime dependencies); the lockfile gains 16 lines.
- `pnpm --filter @smartpantry/mobile build`: `mobile build gate passed: 2 source maps, no server-only modules, native config within allow-list` and `development-tooling exceptions: 7 enumerated` (the bundle-graph and introspected native-configuration gates, both API variants), exit 0.
- `pnpm --filter @smartpantry/mobile test` with no test change: 34 suites, 544 tests passed (including `corrections.test.tsx`, which requires the real `App`; jest-expo handled the package without a lazy `require` or the shipped mocks, and the later `App.tsx` import of the native adapter kept the suite green).
- Package inspection of `apps/mobile/node_modules/expo-clipboard` (58.0.4): no `app.plugin.js` and no plugin entry in `package.json`; `android/src/main/AndroidManifest.xml` has no `<uses-permission>`; exactly one `<provider android:name=".ClipboardFileProvider" android:exported="false" android:grantUriPermissions="true">` with one `<meta-data>` child; no `.plist` file or iOS usage-description key; `dependencies` is `{}`; `android/build.gradle` namespace `expo.modules.clipboard`, so the manifest merger resolves the provider to `expo.modules.clipboard.ClipboardFileProvider`.
- Result: nothing beyond the one non-exported provider appeared and no gate failed, so T014-S5 produced no further stop. The merged-manifest check on a built APK stays **Not run** (no build exists); the exact resolved name that `aapt2` prints is Unverified until a build, and a mismatch then is a defect to fix, never a reason to widen the match.

### Built (commits `61def3d` dependency, `f229210` allow-list entry and guard, `4ebe085` lint confinement, `1fa5774` ports and UI, `8b5f83c` tests; the PR comment records the final head)

- Allow-list entry (commit 2): `apps/mobile/scripts/native-config-check.cjs` keeps the `.FileSystemFileProvider` suffix rule unchanged and adds `EXACT_MERGED_PROVIDERS = ["expo.modules.clipboard.ClipboardFileProvider"]` matched by equality (and still required `android:exported=false`); `ALLOWED_MERGED_PERMISSION_NAMES` and `ALLOWED_ANDROID_PERMISSIONS` are byte-unchanged. `apps/mobile/test/guards.test.ts` (existing cases unchanged) gains three cases on a sample `aapt2 dump xmltree` text built from the package's real manifest (authorities, `grantUriPermissions`, a `meta-data` child with its own `android:name`): accepts the exact provider when not exported next to the file provider; rejects it when exported or when the attribute is missing; rejects `com.example.ClipboardFileProvider`, the relative `.ClipboardFileProvider`, a name with a suffix, and another provider.
- Lint confinement (commit 3): `packages/config/eslint.mjs` gains `{ name: "expo-clipboard", folder: "export" }` and a `files: ["apps/mobile/src/export/**/*.{ts,tsx}"]` override using `mobileImports("export")`; the config Node test proves the import fires in `src/features`, `src/cache`, `src/auth`, `src/api` and is clean in `src/export`, where the other bans still apply.
- `src/export/ports.ts` (types, `unavailablePorts`, `localIsoDate`), `native-ports.ts` (the only file importing `expo-clipboard` and `Share`: `Share.share({ message })` with no second argument; `dismissedAction` to `cancelled`, other results to `closed`, a throw rejects; `setStringAsync` with a `false` result turned into a rejection), `ports-context.tsx`; `App.tsx` provides the native ports.
- `features/shopping/ExportBlock.tsx`: the web panel's state machine and wording on the mobile pattern (immutable snapshot, derived staleness against the snapshot's `generatedOn` and the currently displayed `savedOn`, preview kept through a reload, closed and cleared on `none` without announcing `Preview closed.`, notice announced when it appears, `Message` status plus `announce(text, "polite")` for outcomes, selectable `Text` with `accessibilityLabel` and `accessibilityValue`, reasons visible and in the `accessibilityHint`, focus to the heading on open and to the control on close via `focusNode`, AC20 message). `ShoppingScreen.tsx` derives the `ExportSource` from the `useSavedResource` result; `ResourceView.tsx` gains the optional always-mounted `exportSlot`; `ui/components.tsx` `Button` gains optional `hint` and `ref`; `a11y/announce.ts` gains `focusNode`, `focusHeading` is now the same function.
- Tests (not counted in the line budget): `test/export-block.test.tsx` (the mobile AC rows below), `test/export-ports.test.ts` (adapter, `localIsoDate` with explicit offsets, device-date equality, non-finite input), the three `guards.test.ts` cases, the `mobile-lint.test.mjs` case, and the `renderApp` `exportPorts` harness option (a named harness change, `test/support/harness.tsx`).

### Measurement (Design section 10 rule)

Command: `git diff --numstat origin/main...HEAD -- . ':(exclude)docs' ':(exclude)**/test/**' ':(exclude)pnpm-lock.yaml'`

| File | Added | Plan |
| --- | --- | --- |
| `apps/mobile/src/features/shopping/ExportBlock.tsx` | 212 | about 200 |
| `apps/mobile/src/export/ports.ts` | 23 | about 25 |
| `apps/mobile/src/export/native-ports.ts` | 16 | about 30 |
| `apps/mobile/src/export/ports-context.tsx` | 5 | about 15 |
| `apps/mobile/src/features/shopping/ShoppingScreen.tsx` | 9 | about 30 |
| `apps/mobile/src/features/ResourceView.tsx` | 4 | about 8 |
| `apps/mobile/src/ui/components.tsx` | 6 | about 8 |
| `apps/mobile/src/a11y/announce.ts` | 5 (2 removed) | about 4 |
| `apps/mobile/App.tsx` | 5 (1 removed) | about 5 |
| `packages/config/eslint.mjs` | 5 | about 8 |
| `apps/mobile/scripts/native-config-check.cjs` | 6 (1 removed) | about 8 |
| `apps/mobile/package.json` | 1 | 1 |
| Total (12 files) | 297 | about 342 |

297 lines is 13 percent under the plan, below the 376 tripwire, the 400-line checkpoint, and the 500-line stop; exactly the 12 planned files; no unlisted production file.

### Existing tests and goldens

No existing mobile test or golden changed: the Shopping parity golden and the Task 012/013 suites pass unchanged (the existing `a11y/announce` mocks export only `announce` and `focusHeading`; they stay valid because `ExportBlock` calls `focusNode` only after a user action, which no existing test performs). The only edit to a shared test file is the additive `exportPorts` option in `test/support/harness.tsx` (the default is the "unavailable" ports, so every existing test is unchanged), and the three additive cases in `test/guards.test.ts`. Mobile Jest: 36 suites, 580 tests.

### Local gates

`pnpm check` pass; `pnpm test` pass (domain 542, database 159, api 508, web 335, mobile 580); `pnpm build` pass with both mobile gates; `pnpm --filter @smartpantry/config test` 12 of 12; secret scan with the Design roots clean (186 files) and the default scan clean (145 files); `pnpm --filter @smartpantry/web e2e` 23 of 23 passed (the first local attempt could not start the web server because Next.js printed a security-advisory stop and exited; the same command passed on retry; no product change). Log and console review: the new paths contain no `console`, logger, analytics, or crash call (static guard in `export-block.test.tsx`); `captureSinks` saw no list content across open, Copy, and Share.

### Draft traceability (slice C, component and unit evidence with fake ports and fake files; not device evidence)

| AC | Evidence (`test/export-block.test.tsx` unless noted) |
| --- | --- |
| AC1 | Mobile golden `Shopping list, 2026-10-20 ...` on the shared fixtures equals the formatter output and the web golden |
| AC3, AC9 | Scope, content, disclosure wording; reading order heading, scope, content, disclosure, Copy, Share, Close |
| AC4 | `<script>` and control-character names render as `Text`; `accessibilityValue` equals the string |
| AC6 | Ports, the injected cache service (`beginLoad`, `saveIfCurrent`, `purge`, `ensureLoaded`), the fake files' log, and `shopping.get` counts unchanged after open, close, reopen, Copy, Share; no Copy or Share while closed |
| AC7 | Copy and Share receive the previewed text; `native-ports` calls `Share.share` with exactly `{ message }` and one argument (`export-ports.test.ts`) |
| AC8 | `captureSinks` sees no list content; static guards (no `console`, analytics, `fetch`, `navigator`, `expo-clipboard`, `Share.share` outside the adapter; only `ageLabel` imported from `cache/`); secret scan |
| AC10, AC11, AC12 | Empty versus only-checked (singular and plural), disabled reasons; loading, reload-with-preview, notice, Refresh preview, old-snapshot Copy and Share, identical-text and zero-item cases, midnight rollover; failed, cancelled, closed outcomes |
| AC13 | Saved copy: age notice, `savedOn` line, Copy and Share offline, cache-service and file spies unchanged, none-source closes and clears, saved to live raises the notice |
| AC14, AC15, AC20 | Null ports with visible reasons and hints, selectable text; sign-out clears the text; `now: () => NaN` message and enabled control |
| AC16 | `focusNode` ref points at the heading on open and the control on close; `announce` calls; label, hint, value props. Visible focus is inspection evidence; VoiceOver and TalkBack Not run |
| AC17 | `AllowedApi` untouched; existing suites unchanged; `pnpm check`, `pnpm test`, `pnpm build` |
| AC19 | Every wording string asserted verbatim from a literal table in the test (the domain test holds the Specification literals) |

### Assumptions and Not run

- `ExportSource` carries `saved: { at, now } | null` for the list kind instead of Design's `savedAt: number | null; now: number`, because a live list has no meaningful `now`; the information is the same.
- The saved notice's age is taken from the snapshot (`ageLabel(savedAt, now)` at open or refresh) and does not tick while the preview stays open; the text carries the absolute date, so nothing stale is exported.
- `focusHeading` is now an alias of `focusNode` (same function), so the existing mocks that omit `focusNode` stay valid.
- Not run, never a pass: the merged-manifest check on a built APK (and the real resolved provider name), a development-client rebuild and a signed-in device or simulator run, real clipboard and share-sheet behavior on iOS and Android, VoiceOver, TalkBack.

### Slice C independent code review (2026-10-25)

One fresh read-only reviewer subagent that did not write the code reviewed head `55c4f014281bbd6733951d8371b914ba1750f177` of draft PR #51 (entry proof, exact-match entry and guard cases, lint confinement, `ExportBlock` against the web panel and Design sections 4 to 8, mobile test seams by mutation-style reasoning, Task 012/013 unchanged, line budget, changed-file list; it ran the mobile suite, 580 tests, the config test, 12, and `pnpm check`). Verdict: **PASS**. No Critical, High, or Medium finding. Low: the static cache-import guard would miss a `require(` or `import(` form (fixed: the regex now matches `from`, `require(`, and `import(`); a Copy or Share result that settles after Close still announces its outcome, identical to the merged web panel and invisible while closed (accepted, no change). Info: the saved-notice age is frozen at open (documented); the resolved provider name and `aapt2` attribute order are Unverified until a build; the AC4 tests prove inert plain `Text` and the accessibility value, while neutralization is the domain formatter's behavior. Probes by reasoning that the tests catch: `endsWith` or `includes` instead of equality, dropping the exported requirement, reading the `meta-data` name, recomputing Copy text from live data, a Share title or second argument, a latched notice, a midnight false notice, a cache-module read, and `console` or `fetch` use. The one correction pass is test-only (no production line changed; the measured 297 lines are unchanged). The exact final head and CI run are in the PR #51 comment (a commit cannot record its own head).

### Slice C closure record (2026-10-25)

Slice C (the mobile export surface, Gate 4) is merged. Draft PR #51 was marked ready and merged at the reviewed head `447fe1c4534f9ae1799531df52bd6f3d5f3f30c3` (PR run 40239329589 success on exactly that head; earlier reviewed head `55c4f014281bbd6733951d8371b914ba1750f177`, run 40238589709 success, superseded only by the test-only guard hardening and review record) as merge commit `93a54791ac2da49b3a1479a551d8338fbf90f289`; the merge-commit `main` CI run 40240749188 completed `success`. The founder authorized the merge at that exact head on 2026-10-25; before merging, the head was verified unchanged, the run green on that head, and `main` unmoved at `d321a310d8a0f65c659d999aaaf9200f79689481`. The independent review (PASS, no Critical, High, or Medium) and the measured 297 production lines in the 12 planned files against about 342 planned are recorded above and preserved unchanged. Slice C changed only `apps/mobile` (`expo-clipboard ~58.0.4`, the exact `expo.modules.clipboard.ClipboardFileProvider` allow-list entry and guard test, export ports, `ExportBlock`, the `ResourceView` slot), `packages/config/eslint.mjs`, `pnpm-lock.yaml`, tests, and docs: no web, migration, API, ADR, or PR #31 change. Slices A, B, and C are all merged. Not run, never a pass: the merged-manifest check on a built APK, a signed-in device or simulator run, real clipboard and share-sheet behavior, VoiceOver, TalkBack, a signed-in browser run (AC18 is component evidence; journey step 6 not satisfied end to end). **Gate 5 Independent QA, Task 015, any release, migration, and PR #31 are not authorized by this record.**

### Gate 4 complete and Gate 5 go (2026-10-25)

Gate 4 Implementation is complete: slices A (PR #47), B (PR #49), and C (PR #51) are merged, each at its exact reviewed head with green PR CI and a green merge-commit `main` CI, and the closure records are merged (PR #52 as `ac9853efdca8e97ac62296929218a5be18753ae4`). The founder's standing authority update of 2026-10-25 (keep the single active task moving automatically through routine, reversible phase work, merging reviewed-green delivery, evidence, record, and closure PRs at exact-head green CI with no head drift) authorizes the next gate: **Gate 5 Independent QA is authorized**, to be run by a fresh session that implemented nothing and authored none of the tests under review, against `main` at `ac9853efdca8e97ac62296929218a5be18753ae4` (or its successor if only docs-only record commits follow). Scope: the AC1 to AC20 traceability matrix (AC18 as amended: component evidence) on a fresh, cache-bypassed install, check, test, build (both mobile gates), mobile Jest, config test, domain coverage with its threshold, and the existing Playwright suite; formatter mutation and probe tests; the no-network, no-storage, no-log, no-analytics spies (AC6, AC8); accessibility results (axe, keyboard, focus, announcements); the guard test and exact-match allow-list entry; findings with severities; QA records in its own QA file and PR. Not run stays Not run (signed-in browser, device or simulator, real clipboard and share, VoiceOver, TalkBack, the merged-manifest check on a built APK). Escalation stops stand: a failed gate or CI, head drift, an unbounded defect, a secret or privacy issue, a line-stop breach, scope expansion, cost or external terms, an account or credential, a provider or retailer, a destructive or hosted migration, release risk, or another founder-only decision. Gate 6 Hosted Verification stays N/A (rationale in section 12, for the Technical Lead to approve) and Gate 7 Closure follows Gate 5 under the same authority. Task 015 is not started until Task 014 is durably closed and the authoritative plan selects it; its provider, model, cost, privacy, retention or training, and ADR choices remain founder boundaries. PR #31 untouched.

### Gate 5 Independent QA record (2026-10-25)

The Independent QA record is `014-independent-qa-record.md` (a separate file; fresh session that implemented nothing and authored none of the tests under review; commit under test `main` at `5e38dd796477e556ab2cc8e2aedb39ae3c29e610`). Verdict **PASS** on unit/component/configuration evidence only: a fresh cache-bypassed run of every gate green, the AC1 to AC20 traceability matrix (AC18 as amended: component evidence), a 20,000-case differential fuzz of the formatter, and 100 mutants (98 killed; one equivalent survivor and one genuine test gap, F1). No Critical, High, or Medium finding; Low F1 (mobile preview-clearing asserted by absence only) and F3 (stale `phase-2-plan.md` entry and missing `integrations.md` note); Info F2 and F4 to F9. Not run, never a pass: signed-in browser, device or simulator, real clipboard and share, VoiceOver, TalkBack, the merged-manifest check on a built APK. Gate 6 Hosted Verification N/A rationale is recommended there (section 9) for the Technical Lead to approve. Gate 5 approval, Gate 6, and Gate 7 Closure follow; no product code changed.

### Closure record (Gate 7, prepared 2026-10-25)

- **Final status: Done** (PR #55 merged as `24ddb70bcb4978647b4fe05889a4b17c24f903fc` at reviewed head `1d231bfac648506ca56593560077c11f99dd6a62` (PR run 40247090698 success), merge-commit `main` run 40247820429 success). The consolidated report is `014-closure-package.md`.
- **Implementation status:** slices A, B, and C merged (PRs #47, #49, #51; 193, 286, and 297 production lines against the 500 stop). Independent QA PASS: no Critical, High, or Medium; Low F1 and F3; Info F2 and F4 to F9; 100 mutants, 98 killed (`014-independent-qa-record.md`).
- **Hosted and browser results:** Gate 6 N/A (no database or API change; Technical Lead-seat approval and QA-seat concurrence in the closure package section 12; not hosted evidence). Signed-in browser verification: Not run (no ephemeral test identity, Q-TESTACCT).
- **Evidence limits (never a pass):** signed-in browser run, device or simulator run, real clipboard and share, VoiceOver, TalkBack, and the merged-manifest check on a built APK are Not run. US-2.8 and journey step 6 stay open until a signed-in run exists or the founder records an accepted limit; the founder is asked to acknowledge these limits (closure package section 10).
- **Follow-ups (none started):** F1 (test-only assertion for mobile preview clearing; Client Engineer under the Technical Lead); F5 (confine `Share` with the `export` lint guard; Client Engineer); F2 (optional index-scan trim); F8 and R-014-25 (the pre-existing `.FileSystemFileProvider` suffix rule; Technical Lead, outside Task 014); F9 (Next.js advisories on `main`; Technical Lead and Delivery Lead dependency triage); F3 was fixed in the Closure change (`phase-2-plan.md`, `integrations.md`).
- Docs updated: `phase-2-plan.md`, `integrations.md`, `status.md`; `user-flows.md` and `CLAUDE.md` Commands unchanged (no wording or command change). Locks: none held; non-schema slot released; migration 0011 free. Task 015 not started; PR #31 untouched; no release.
