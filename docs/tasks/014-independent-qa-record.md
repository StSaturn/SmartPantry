# Task 014: Independent QA record (Gate 5, complete Task 014 acceptance criteria AC1 to AC20 on the merged tree)

- Date: 2026-10-25
- Owner: Independent QA Engineer (fresh session; implemented nothing, authored none of the tests under review, wrote no Specification or Design text).
- Approver: not yet recorded. The owner never approves its own gate; the Technical Lead (Gate 5 approval, Gate 6 N/A rationale) and the later Closure steps still follow.
- **Commit under test: `main` at `5e38dd796477e556ab2cc8e2aedb39ae3c29e610`** (PR #53, a docs-only record commit on top of the slice C closure `ac9853efdca8e97ac62296929218a5be18753ae4`; product code identical to the merged slice A, B, and C trees: PR #47 `d337428`, PR #49 `a3864a4`, PR #51 `93a5479`). QA branch `task-014-gate5-qa`, cut from that commit. The exact QA head and CI run IDs are posted as a comment on the QA PR (a record cannot contain its own commit id).
- **This PR is docs-only: this record, a link from the task file, and a `status.md` gate-log row. No product code, test, dependency, config, migration, API, or ADR was changed, and no QA test or probe is committed.** Probes and mutants were written and run in the scratchpad and in a throwaway uncommitted copy of the tree (`cp -c` clone, its own throwaway `git init` so the repository-hygiene tests can run), and are described below (inputs, results), not committed.
- Evidence type for every row below is **unit/component/configuration evidence on fake ports, fake files, a fake clock, and jsdom/jest-expo, NOT device or browser evidence.** The Not run list (section 8) stays Not run. No session injector or auth bypass was used or added.

## Verdict

**PASS** at `5e38dd796477e556ab2cc8e2aedb39ae3c29e610` on unit/component/configuration evidence only. No Critical, High, or Medium finding against Task 014. Two Low and several Info findings are logged (section 7) with recommended fixes for the Technical Lead; none requires a product-code change and none blocks Gate 5. One out-of-scope project observation is flagged (section 7, F9: `pnpm audit` reports advisories for the pinned Next.js 16.4.0 on `main`, unchanged by Task 014) for the Technical Lead to triage; it is not a Task 014 defect and does not affect this docs-only PR.

Mutation score: **100 targeted mutants applied one at a time, 98 killed, 2 survived** (one survivor is an equivalent mutant, one is a genuine test gap, F1); 98 of 99 non-equivalent mutants killed (99%). Fresh cache-bypassed run: every gate green (section 1). The formatter agrees with an independently written oracle on 20,000 random hostile inputs (section 2).

Gate 5 readiness: ready for the Technical Lead's approval of this record. Gate 6 Hosted Verification N/A is recommended (section 9). Task 014 is **not** Done: journey step 6 stays "not satisfied end to end" (signed-in browser evidence Not run) and US-2.8 closes only by the recorded Closure decision on those evidence limits.

## 1. Fresh run at the commit under test (turbo cache bypassed)

Run from the QA worktree on the exact tree. `node_modules` directories were deleted first, then installed from the lockfile. Note that `pnpm check --force` forwards `--force` only to Prettier (its output says "Ignored unknown option --force"), so the first `pnpm check` hit the Turborepo cache for lint and typecheck; those were therefore re-run uncached (rows 3 to 5).

| # | Command | Result |
| --- | --- | --- |
| 1 | `find . -name node_modules -maxdepth 4 -type d -prune -exec rm -rf {} +` then `pnpm install --frozen-lockfile` | pass (lockfile unchanged) |
| 2 | `pnpm check --force` | pass (exit 0; lint, typecheck cache hits, format) |
| 3 | `pnpm lint` | pass (exit 0) |
| 4 | `pnpm exec turbo run typecheck --force` | pass: 5 tasks, "0 cached, 5 total", "cache bypass, force executing" |
| 5 | `pnpm format:check` | pass: "All matched files use Prettier code style!" |
| 6 | `pnpm test --force` | pass, 0 cached ("cache bypass, force executing"): domain 22 files / 542 tests; database 8 / 159; api 19 (1 skipped) / 508 (1 skipped); web 23 / 335; config 12 of 12; mobile 36 suites / 580 tests |
| 7 | `pnpm build --force` | pass: web build, mobile two-platform export, "mobile build gate passed: 2 source maps, no server-only modules, native config within allow-list" (bundle-graph and native-configuration gates) |
| 8 | `pnpm --filter @smartpantry/mobile test` | pass: 36 suites / 580 tests |
| 9 | `pnpm --filter @smartpantry/config test` | pass: 12 of 12 (includes "Task 014: expo-clipboard only under src/export/") |
| 10 | `pnpm --filter @smartpantry/domain coverage` | pass: 22 files / 542 tests. The default text table hides fully covered files, so the two new files were read from a separate `json-summary` run in the throwaway copy (output not kept in the run logs; reproduce with `vitest run --coverage --coverage.reporter=json-summary --coverage.skipFull=false` in `packages/domain`): `shopping-export.ts` branches 29/29 (100%), statements 33/33; `shopping-export-copy.ts` branches 6/6 (100%), statements 26/26. The 100% branch thresholds in `packages/domain/vitest.config.ts` were proven to bite: a dead branch added to a scratch copy of `shopping-export.ts` failed the run ("Coverage for branches (96.77%) does not meet "src/shopping-export.ts" threshold (100%)", exit 1) |
| 11 | `pnpm --filter @smartpantry/web e2e` (Playwright, locally installed Chrome) | **first attempt: the web server did not start** (Next.js printed a security-advisory stop and exited 1; "Process from config.webServer was not able to start"; no test ran). Re-run once, same command: **23 passed** (9.6 s). The implementer recorded the same first-attempt behavior. See F9 |
| 12 | `node apps/mobile/scripts/secret-scan.mjs apps/mobile apps/web/lib apps/web/test apps/web/scripts apps/web/app/api apps/web/e2e apps/web/components packages/domain/src` | clean: 186 files |
| 13 | Log and console review: `grep -rnE "console\.\|fetch\(\|XMLHttpRequest\|sendBeacon\|localStorage\|sessionStorage\|indexedDB\|AsyncStorage\|SecureStore\|analytics\|track\(\|Sentry\|crash\|logger\|process\.env\|WebSocket\|trpc\|api\."` over the six new product paths (both domain files, `apps/web/lib/shopping-export-ports.ts`, `apps/web/components/shopping-export-panel.tsx`, `apps/mobile/src/export/`, `apps/mobile/src/features/shopping/ExportBlock.tsx`) | no match. The static guards that enforce the same thing in CI are `shopping-export.test.ts` "module purity (AC5)", web "privacy seams (AC8)", mobile "static guards (AC5-style, AC8, AC13)" |

## 2. QA-authored probes (scratchpad only, run in the throwaway copy, not committed)

| Probe | Inputs | Result |
| --- | --- | --- |
| Differential fuzz of the formatter against an independent oracle written from the Specification text alone (code-point arithmetic, not regular expressions) | 20,000 pseudo-random names and quantity texts (seeded generator) of up to 8 and 5 characters drawn from a 40-element hostile alphabet: Tags-block characters, U+200B, U+2060, U+FEFF, U+202A/E, U+2066/9, LRM/RLM/ALM, ZWNJ/ZWJ, U+00AD, U+180E, NEL, NBSP, U+1680, U+2003, U+3000, U+2028/9, CR, LF, tab, NUL, DEL, C1, a lone surrogate, `-`, `*`, `#`, `1.`, `<script>`, Hebrew, emoji, variation selector | 0 differences; every output is exactly one item line |
| Invisible and kept characters | Tags `a<U+E0041>b`; `a<ZWSP>b<FEFF>c<RLO>d`; a ZWJ and VS-16 family sequence; `a<LRM>b<RLM>c<ALM>d<ZWNJ>e<SHY>f` | removed, removed, kept, kept, as specified |
| Doubled-space goldens | `a <ZWSP> b` -> `- a  b` (two spaces); `<ZWSP> a` -> `- a`; name ` <ZWSP> ` -> `- (no name)`; quantity text ` <ZWSP> ` -> bare `- x`; `a<U+2028><U+2028>\n\r\nb` -> `- a b` | as specified |
| Hostile single lines | 500-character name (kept whole); names starting `-`, `* a`, `# h`, `1. one`, `<script>alert(1)</script>`; Hebrew `חלב` | always exactly 3 lines (header, blank, item); text unchanged apart from the rules |
| Checked handling and counts | `[a, b(checked), c]`; all checked; empty list | `Shopping list, 2026-10-20\n\n- a\n- c`, counts 2 and 1; all-checked and empty give `text: ""`, `includedCount: 0`, no header |
| Saved line | `savedOn` 2026-10-18, and 2026-12-31 (later than `generatedOn`) | exact saved line before the blank line; later date is not an error |
| Date validation edges | `""`, `2026-1-01`, month 13, month 00, `2026-04-31`, `2023-02-29`, `1900-02-29`, `0000-01-01`, trailing space or newline, `2026-10-20\nSecret`, full-width digits, ISO timestamp, slashes, five-digit year, for both `generatedOn` and `savedOn`; valid `2024-02-29`, `2000-02-29`, `0001-01-01`, `9999-12-31`, `2026-04-30`; empty list with a bad date; all-checked with a bad `savedOn`; both bad (`generatedOn` reported first) | all invalid rejected with `err`, all valid accepted, validation independent of item count |
| Quantity kinds | `2 cups`, `about 500 ml`, `3 large`, `a few`, `2-3 cups`, `1/2 tsp`, empty, `1 lb`, `250 g` in `us_customary` and `metric` | each line equals `- X` or `- X: ` plus `describeShoppingQuantity` for that system; no conversion beyond that call |
| Determinism and purity | repeated calls; input JSON before and after | byte-identical text; input not mutated |
| Web screen probes (jsdom, real `ShoppingListScreen`, fake `api`, fake ports; 7 tests) | hostile `<script>` and `<img onerror>` names; Tab, Enter, and Space activation; copy and share rejections; spies on `fetch`, `Storage.prototype`, `console.log/warn/error`, and the ports across render, open, two Tab presses, close, and re-open; unmount; axe on the loading, empty, all-checked, both-unavailable, and hostile-name states | 7 of 7 pass. No `<script>` or `<img>` element is created and the textarea holds the neutralized line; Enter on Copy and Space on Share each cause exactly one call with the identical previewed text; failure messages are visible and the preview stays usable; zero calls on every spied seam before any export action and exactly one `shopping.get`; the live region is `role=status`, `aria-live=polite`, `aria-atomic=true`; axe (color-contrast off, as in the repository's own test) is clean for the all-checked, both-unavailable, and hostile states. For the loading state and the empty-list state axe reports only the best-practice rule `region` (content outside a landmark) on a loading-reason paragraph and on the pre-existing "Your list is empty" banner: a jsdom artifact, because the real layout wraps every page in `<main id="main">` (`apps/web/app/layout.tsx:14`). See F6 |
| Mobile probe: a preview closed by a failed reload must not come back | existing harness: open the preview, purge the saved snapshots, fail `shopping.get`, press Retry with success, assert no text block and no heading | passes on the real tree; **fails when the state-clearing effect is removed** (mutant X07, F1) |
| Regular-expression cost | `/^ +\| +$/g` over `a` followed by k times (space, U+200B), after the collapse and removal steps | 1k pairs 1 ms, 10k 43 ms, 30k 387 ms, 100k 5,293 ms (quadratic). Unreachable at the API bounds (item name 120 characters, amount text 200) so Info only (F2) |
| Wording table, string by string | all 34 backticked strings of the Specification wording table, parsed from the task file, searched in `shopping-export-copy.ts` and `shopping-export.ts` (templates by their static fragments) | 33 found verbatim; the 34th is the example age `just now`, which comes from `ageLabel` and is pinned by the mobile test. Both clients import every string and count helper from `@smartpantry/domain`; neither client holds a wording literal of its own (read in full: `shopping-export-panel.tsx`, `ExportBlock.tsx`) |

## 3. Mutation experiments (each applied alone to a scratch copy, the existing suites run, then reverted; nothing committed)

Runner: a scratchpad Node script applies one exact-match textual edit, runs the named suites, and restores the file (a find string that does not match exactly once is rejected as invalid). Domain mutants ran the whole domain suite (542 tests); web mutants the whole web suite (335); mobile mutants `jest` on `export-block`, `export-ports`, and `guards` (the shared-component mutant X18 ran the whole mobile suite, 580); lint-guard mutants the config Node tests. A first mobile pass was discarded because `guards.test.ts` needs a git repository (`git ls-files`) and failed on the unmodified copy, which made every mobile mutant look killed; after `git init` in the copy the baseline passed (79 of 79 in the three files) and the mobile mutants were re-run from scratch with test names recorded. Result column: the test that failed first.

### 3.1 Domain formatter and wording (42 mutants: 41 killed, 1 survived equivalent)

| ID | Mutant | Result (first killing test) |
| --- | --- | --- |
| D01 | drop the unchecked filter | killed: golden text, unchecked only |
| D02 | reverse item order | killed: golden text, input order |
| D03 | skip whitespace and control collapse (step 1) | killed: tab and newline |
| D04 | skip invisible removal (step 2) | killed: bidi override and isolate controls |
| D05 | skip trim (step 3) | killed: leading and trailing whitespace |
| D06 | Tags block not removed | killed: a Tags block character |
| D07 | U+FEFF not removed | killed: U+200B, U+FEFF, U+2060 |
| D08 | U+200B not removed | killed: U+200B, U+FEFF, U+2060 |
| D09 | U+2028 and U+2029 not whitespace | killed: U+2028 and U+2029 runs |
| D10 | U+202E (RLO) not removed | killed: bidi override and isolate controls |
| D11 | U+2069 (PDI) not removed | killed: bidi override and isolate controls |
| D12 | ZWJ wrongly removed | killed: emoji ZWJ sequence and variation selector |
| D13 | LRM and RLM wrongly removed | killed: U+200E and U+200F are kept |
| D14 | NBSP not whitespace | killed: NEL, NBSP, ideographic space |
| D15 | C1 controls not neutralized | killed: NEL, NBSP, ideographic space |
| D16 | `(no name)` placeholder dropped | killed: empty name |
| D17 | quantity text not neutralized | killed: neutralizes the quantity text the same way |
| D18 | bare-name test before neutralization | killed: bare name for whitespace or invisible-only quantity |
| D19 | omitted count off by one | killed: golden text |
| D20 | blank separator line removed | killed: quantity-shape rows |
| D21 | saved-line wording changed | killed: header, saved line, and placeholder equal the Specification |
| **D22** | **month upper bound 12 -> 13** | **SURVIVED, equivalent**: month 13 still gives `DAYS_IN_MONTH[12]` = undefined, `day <= undefined` is false, so it is rejected anyway. The `month > 12` clause is redundant (F4) |
| D23 | 400-year leap rule dropped | killed: 2100-02-29 / 2000-02-29 |
| D24 | 100-year leap rule dropped | killed: 1900-02-29 |
| D25 | `savedOn` validation skipped | killed: rejects an invalid savedOn |
| D26 | `generatedOn` validated only when items exist | killed: error for an invalid date even with no exportable item |
| D27 | trailing newline added | killed: golden text / no trailing newline |
| D28 | `includedCount` counts all items | killed: golden text |
| D29 | names truncated to 200 | killed: keeps a 500-character name whole |
| D30 | list prefix `- ` changed to `* ` | killed: quantity-shape rows |
| D31 | date regex multiline (trailing newline accepted) | killed: rejects `2026-10-20\n` |
| D32 | year 0000 accepted | killed: rejects `0000-01-01` |
| D33 | empty list returns a header | killed: empty text and counts |
| D34 | day above month length not rejected | killed: month 2 has 28 days, month 4 has 30 |
| D35 | header date taken from `savedOn` | killed: saved line / header |
| C01 | singular `item` test changed | killed: scope line, singular and plural |
| C02 | `Your 1 item` wording changed | killed: only-checked message |
| C03 | cancelled message weakened to drop `Nothing was sent.` | killed: outcomes |
| C04 | disclosure sentence reworded | killed: fixed strings |
| C05 | scope-line threshold `m > 0` -> `m > 1` | killed: scope line |
| C06 | copy-failed wording drift | killed: outcomes |
| C07 | opened announcement loses plural | killed: saved notice and announcements |

### 3.2 Web panel and ports (28 mutants: 28 killed)

| ID | Mutant | Result (first killing test) |
| --- | --- | --- |
| W01 | Copy recomputes the text from live data | killed: AC11 refresh while open keeps the text |
| W02 | Share recomputes the text from live data | killed: same test |
| W03 | share receives a `title` | killed: shares exactly `{ text }` (ports test) |
| W04 | change notice latched once shown | killed: AC11 identical text raises no notice |
| W05 | export control not disabled while loading | killed: AC11 disabled with its reason |
| W06 | Copy not disabled for an empty preview | killed: AC10 empty versus all-checked |
| W07 | Share not disabled when unavailable or empty | killed: AC10 / AC14 |
| W08 | Copy disabled reason not associated (`aria-describedby`) | killed: AC10 / AC14 |
| W09 | Share disabled reason not associated | killed: AC10 / AC14 |
| W10 | region not focused on open | killed: AC11 refresh / AC16 focus |
| W11 | focus not returned to the control on close | killed: AC16 focus and keyboard order |
| W12 | `AbortError` not mapped to cancelled | killed: shares exactly `{ text }` and maps the outcomes |
| W13 | `navigator.share` not bound (illegal invocation) | killed: calls navigator.share with the navigator as receiver |
| W14 | cancelled share shown as closed | killed: AC12 |
| W15 | outcome not announced | killed: AC16 announced in one persistent polite region |
| W16 | text block editable | killed: AC14 |
| W17 | `localIsoDate` offset sign inverted | killed: ports test (offsets, device date) |
| W18 | opened announcement dropped | killed: AC20 bad clock (announcement of the preparation message) and AC16 announced outcomes |
| W19 | closed announcement dropped | killed: AC16 |
| W20 | disclosure removed | killed: AC3 and AC9 wording |
| W21 | copy failure reported as success | killed: AC12 |
| W22 | stale never detected | killed: AC11 refresh while open |
| W23 | stale compared against the current clock date | killed: AC11 midnight rollover is not a change |
| W24 | preview auto-opens when the list loads | killed: AC6 no Copy or Share while closed / AC18 journey |
| W25 | export panel dropped from the loading branch | killed: AC11 disabled with its reason |
| W26 | Close keeps the snapshot | killed: AC16 focus on close |
| W27 | scope counts swapped | killed: AC3 and AC9 wording |
| W28 | empty and all-checked messages swapped | killed: AC10 |

### 3.3 Mobile block, ports, ResourceView slot, allow-list rule, lint guard (30 mutants: 29 killed, 1 survived real gap)

| ID | Mutant | Result (first killing test) |
| --- | --- | --- |
| X01 | Copy recomputes from live data | killed: AC11 changed data keeps the old snapshot |
| X02 | Share recomputes from live data | killed: same test |
| X03 | `Share.share(..., { dialogTitle })` second argument | killed: share passes exactly `{ message }` and no second argument |
| X04 | `Share.share({ message, title })` | killed: same test |
| X05 | dismissed action mapped to closed | killed: same test |
| X06 | clipboard `false` result not turned into a failure | killed: copy writes the exact text and turns a false result into a rejection |
| **X07** | **`none` source no longer clears the preview state** (the render still returns null) | **SURVIVED: real test gap (F1).** A QA probe shows the old preview text reappears after a failed reload followed by a successful retry; the product code (with the effect) is correct |
| X08 | `savedOn` always null | killed: AC13 saved copy |
| X09 | saved-notice age hard-coded | killed: AC13 |
| X10 | heading not focused on open | killed: AC11 changed data (Refresh preview refocus) |
| X11 | control not focused on close | killed: AC16 focus |
| X12 | Copy accessibility hint dropped | killed: AC10 (empty versus only-checked) |
| X13 | export control enabled while loading | killed: AC11 disabled with its reason |
| X14 | text block not selectable | killed: AC14 |
| X15 | `accessibilityValue` dropped | killed: AC1 mobile golden |
| X16 | change notice latched | killed: AC11 |
| X17 | `loading` treated as `none` (preview closes on reload) | killed: AC11 |
| X18 | export slot unmounted while reloading (whole mobile suite) | killed: AC11 |
| X19 | live data wins over the saved copy | killed: AC13 |
| X20 | outcome announcement dropped | killed: AC7 |
| X21 | copy failure reported as success | killed: AC12 |
| X22 | mobile `localIsoDate` sign inverted | killed: export-ports offsets |
| X23 | default `unavailablePorts` has a working Copy | killed: default context ports offer nothing |
| X24 | merged-manifest rule: exact match weakened to `endsWith("ClipboardFileProvider")` | killed: rejects a look-alike name and any other provider |
| X25 | exact provider need not be `exported=false` | killed: rejects the clipboard provider when exported or when the attribute is missing |
| X26 | exact name removed from the allow-list | killed: accepts the exact clipboard provider when not exported |
| X27 | any provider whose last segment matches (`includes`) | killed: rejects a look-alike name |
| X28 | ESLint folder guard entry for `expo-clipboard` removed | killed: Task 014 lint test |
| X29 | guard folder changed from `export` to `cache` | killed: Task 014 lint test |
| X30 | ESLint `export` folder override removed | killed: Task 014 lint test |

**Totals: 100 mutants, 98 killed, 2 survived (D22 equivalent, X07 genuine gap).** The survivors are findings F4 and F1.

## 4. Traceability matrix AC1 to AC20 (evidence is unit/component/configuration, NOT device evidence)

Tests are named by their `describe`/`it` titles. "Run" is the fresh run of section 1 (all green). AC18 is as amended by the founder on 2026-10-23: component-level journey, not end to end.

| AC | Evidence (test, probe, or inspection) | Run | Label and honest limit |
| --- | --- | --- | --- |
| AC1 | Domain `layout, counts, and determinism (AC1, AC3)` (fixed golden, order, saved line, byte identity, no trailing newline, no input mutation); web `AC1: shows the formatter output for the shared fixtures (web golden)`; mobile `AC1: the preview equals the formatter output on the shared fixtures (mobile golden)` (same golden string in both clients); QA fuzz and determinism probes; mutants D01 D02 D19 D20 D27 D28 D30 killed | pass | Unit and component. Cross-client equality is the same committed golden in two suites, not one cross-client render |
| AC2 | Domain `quantity text per ShoppingQuantity shape (AC2)` (exact, approximate, unit word, text-only, range-as-text, none, each in both systems, expected strings as literals) plus `uses exactly what describeShoppingQuantity returns`; QA quantity-kind probe over 9 texts in both systems | pass | Unit. `ShoppingQuantity` has no ranged shape (Design note); range is tested as text |
| AC3 | Domain omission and counts; web and mobile `AC3 and AC9: scope, content and disclosure wording`; mobile `AC3: nothing left out, and the singular forms`; mutants D01 D19 D28 C05 W27 | pass | Unit, component |
| AC4 | Domain `neutralization (AC4)` (Tags block, U+200B/FEFF/2060, bidi, U+2028/9 runs, tab, CR/LF, NEL/NBSP/ideographic, C0/DEL/C1, ZWJ/VS, LRM/RLM, 500 characters, leading markers, `<script>`, RTL); QA 20,000-case differential fuzz and golden probes; web `AC4: hostile text stays inert` plus QA web probe (no `<script>` or `<img>` element, textarea value is the line); mobile `AC4: hostile names are inert text, one line each`; mutants D03 to D18 D29 killed | pass | Unit, component. The textarea value is inert (set as a value, never parsed): confirms Design open item (d) first half |
| AC5 | Domain `module purity (AC5)` (exact import set, no `Date`/`Intl`/`navigator`/`process`/`fetch`/`localStorage`/`console`, whole-word guard self-test); coverage 29/29 and 6/6 branches with a thresholds-bite proof; QA read of both files (imports only `./recipe` type, `./result`, `./shopping`; no I/O) | pass | Static, unit |
| AC6 | Web `AC6: no Copy or Share control while closed, and nothing happens before an action`; mobile `AC6: nothing is copied, shared, stored or fetched until the user acts` (cache-service spies `beginLoad/saveIfCurrent/purge/ensureLoaded`, fake-file log, API call count, `captureSinks`); QA web probe (spies on `fetch`, `Storage`, `console`, ports across render, open, close, re-open: zero calls, one `shopping.get`); mutant W24 (auto-open) killed | pass | Component with spies. Real clipboard, share, and storage on a device: Not run |
| AC7 | Web and mobile `AC7: Copy and Share send exactly the previewed text` (arguments equal the block value and the independently recomputed formatter result; share argument keys are exactly one; mobile `share.mock.calls[0]` equals `[blockText()]`); ports tests (`shares exactly { text }`, `share passes exactly { message } and no second argument`); QA keyboard probe; mutants W01 W02 W03 X01 to X06 killed | pass | Component with fake ports. Real platform behavior: Not run |
| AC8 | Web `privacy seams (AC8)` (console and `window.onerror` spies, source scan for `navigator/Clipboard/fetch/analytics/console/localStorage/trpc-client`); mobile `static guards` and `captureSinks` leak check; section 1 rows 12 and 13; section 5 diff check (no migration, endpoint, procedure, or server file) | pass | Component, scan, inspection. No analytics module exists in either client |
| AC9 | Web and mobile `AC3 and AC9` (scope, content, disclosure verbatim; disclosure before the buttons); wording check of section 4.1; mutant W20 | pass | Component |
| AC10 | Web `AC10: an empty list and an all-checked list have different messages and disabled actions`; mobile `AC10` three tests (empty, only checked singular and plural, all checked plural); mutants W06 W07 W28 | pass | Component |
| AC11 | Web `AC11:` five tests (disabled while loading; refresh keeps text and offers Refresh preview; identical text raises no notice and a notice goes away; notice announced and midnight rollover is not a change; refresh to zero items); mobile `loading, reload and change while open (AC11)` (disabled while loading; open preview survives a reload with Copy still sending the snapshot; changed data keeps the snapshot until Refresh preview; notice disappears and zero-item refresh; midnight with unchanged data); mutants W04 W05 W22 W23 W25 X01 X02 X13 X16 X17 X18 | pass | Component |
| AC12 | Web `AC12: Copy failing and Share failing, cancelled or closing leave the preview usable`; mobile `AC12: failed, cancelled and closed outcomes`; QA web failure probe; web and mobile error-state tests (`AC15: after a failed reload the panel and its text are gone`; mobile `a failed reload with nothing saved closes the preview`); mutants W14 W21 X05 X21 | pass | Component. Whether the platform reports a Share dismissal (Android) is Not run |
| AC13 | Mobile `saved copy (AC13)` (age from `ageLabel`, the `savedOn` line, no cache-service or file activity and no network, no export without displayed data, saved-to-live switch raises the notice); static guard that the export files import only `ageLabel` from `cache/policy`; `policy.ts` has no imports (read: pure); Task 013 suites unchanged and green; mutants X08 X09 X19 killed. **Gap: F1** | pass | Component with fake files. QA confirms Design open item (d) second half: importing the pure `ageLabel` is consistent with AC13 |
| AC14 | Web `AC14` two tests (null ports disabled with exact reasons and `aria-describedby`; default ports built in the panel, a browser with neither disables both); mobile `AC14` two tests (reasons visible and in the accessibility hint; one facility alone works); `selectable` text (mobile) and read-only textarea (web); mutants W07 W08 W09 W16 X12 X14 | pass | Component. By-hand selection on a real device: Not run |
| AC15 | Web `AC15: after a failed reload the panel and its text are gone`; mobile `AC15: the text leaves the tree when the session ends`; QA unmount probe; existing session tests green. **The mobile state-clearing half is not proven by the existing tests (F1)** | pass, with F1 | Component. Platform clipboard is outside the product (R-014-11) |
| AC16 | Web `accessibility` (axe closed and open with reasons associated; focus to the region on open and back to the control on close, Tab order textbox, Copy, Share, Close, no trap; one persistent polite live region with repeats announced); QA axe over four more states and keyboard activation; mobile `accessibility` (focus mock refs, announce mock assertions, label/hint/value props); mutants W08 to W11 W15 W18 W19 X10 X11 X12 X15 X20 | pass | Component and axe in jsdom with `color-contrast` disabled (jsdom cannot compute it). "Visible focus" is inspection of the global `:focus-visible` rule only. **VoiceOver and TalkBack: Not run** |
| AC17 | Section 1 (check, test, build, mobile Jest, config, Playwright all green); section 5 (AllowedApi byte-unchanged, no `shopping.*` change, existing-test edit audit, parity goldens unchanged); CI on the exact head: see the QA PR comment | pass | Command output. Task 012 and 013 mobile suites in the 36 suites green; one reviewed edit to an existing web test (F7) |
| AC18 (amended) | Web `component evidence, not end-to-end: AC18 journey (step 6)`: `previews before any copy or share, and sends exactly the previewed text` (real `ShoppingListScreen`, fake `api`, fake ports); mutants W24 W01 W02 killed | pass | **Component evidence, not end to end.** No Playwright journey (superseded by the founder amendment). Signed-in browser run: Not run. Journey step 6 stays not satisfied end to end |
| AC19 | Domain `wording equals the Specification verbatim (AC19)` (5 tests, independent literals incl. singular and plural), `exported-text templates (AC19)`, `no wording implies an order, purchase, or 'bought' (AC19)` plus its self-test; web `AC19: wording has no order or purchase words`; mobile wording table `T` written out independently; section 4.1 string-by-string check; mutants C01 to C07 | pass | Unit, component |
| AC20 | Domain `date validation (AC20)` and `probes at the class and calendar boundaries` (month, day, leap rules, year bounds, empty list, `savedOn`, never throws); QA 17-edge probe; web `AC20: a bad clock gives the preparation message and no preview, and the control stays enabled`; mobile `AC20` equivalent; `localIsoDate` tests in both clients (explicit offsets, device date, non-finite input returns a string the formatter rejects); mutants D22 (equivalent) D23 to D26 D31 D32 D34 W17 X22 | pass | Unit, component |

### 4.1 Specification wording table checked against both clients

Method: the table (task file, "Exact user-facing wording") was parsed for its backticked strings and each was searched verbatim in the two domain wording files; then the two client files were read in full to confirm that every displayed string comes from those constants and helpers and that no client carries its own literal. Result: all 33 wording strings and templates present verbatim; the singular and plural forms are tested by the domain copy test and by both clients (`1 item`, `Your 1 item`, `All {n} items`, `Includes {n} open ...`, `Preview opened. {n} ...`). Both clients render the strings in the Specification reading order (heading, saved notice on mobile, scope or empty line, content line, disclosure, text block, outcome, list-changed notice, Copy, Share, Refresh preview, Close preview, reasons). The only per-client strings are the existing loading texts, which the Specification leaves outside the verbatim test. The app name appears only in an interface string (the disclosure), never in the exported text (domain test `names no app and holds no link`).

## 5. Seams, allow-list, scope, and line-count checks (inspection, with commands)

| Check | Result |
| --- | --- |
| Export code performs no network, storage, log, analytics, crash, or counter activity (AC6, AC8) | Section 1 row 13 (no match over all six new product paths); web and mobile spies (section 3 and 4); neither client imports `trpc-client`/`api` runtime in the export files (the mobile block imports only the type `ShoppingResult`); no analytics module exists in the repository for export |
| Copy and Share exist only inside an open preview | Both clients render the two buttons inside the `snap ? ... : null` branch; tests assert absence while closed; mutant W24 killed |
| Share receives only `{ text }` (web) / `{ message }` (mobile) with no second argument | `createBrowserPorts` calls `share({ text })`; `native-ports.ts` calls `Share.share({ message: text })`; ports tests assert exact keys and argument count; mutants W03 X03 X04 killed |
| `expo-clipboard` and `Share` imported only in `src/export/native-ports.ts` | `git grep -ln "expo-clipboard"` lists, outside docs and the lockfile, only `package.json`, the native-config script, `native-ports.ts`, the lint config, and tests; `git grep -nE "\bShare\b\|Clipboard" apps/mobile/src apps/mobile/App.tsx` outside `native-ports.ts` returns nothing; the ESLint folder guard (`export`) is mutation-tested (X28 to X30) |
| No cache-module read except pure `ageLabel` | `git grep cache/` in the export files: only `import { ageLabel } from "../../cache/policy"` (line 32 of `ExportBlock.tsx`); `policy.ts` has no imports |
| Always-mounted `ResourceView` slot survives a reload; a closed or `none` source clears the preview | Slot rendered once, outside `ViewBoundary`; mutants X17 X18 killed (reload survives). Clearing on `none`: render hides it, state is cleared by an effect, but only the render half is tested (X07, F1) |
| Merged-manifest rule is exact match for `expo.modules.clipboard.ClipboardFileProvider`, with `exported=false` | `native-config-check.cjs` diff (6 lines): new `EXACT_MERGED_PROVIDERS` array checked with `includes(name)` (equality) next to the unchanged `ALLOWED_MERGED_PROVIDERS.some((a) => name.endsWith(a))` FileSystem rule; the shared `exported !== false` branch applies to both. Guard cases in `guards.test.ts`: accepts the exact provider next to the FileSystem one; rejects it when exported (`0xffffffff`) or when the attribute is missing; rejects `com.example.ClipboardFileProvider`, `.ClipboardFileProvider`, `...ClipboardFileProvider2`, `com.other.Provider`; the meta-data child's own `android:name` is not read as the provider name. Mutants X24 to X27 killed. The resolved name rests on the library namespace (`expo.modules.clipboard`, read in the installed package's `android/build.gradle`); the manifest check on a built APK is **Not run** |
| Permission allow-lists and the FileSystem rule unchanged | the diff touches no line of `ALLOWED_MERGED_PERMISSION_NAMES`, `ALLOWED_ANDROID_PERMISSIONS`, or the FileSystem entry; `apps/mobile/app.config.ts` has no diff (plugins unchanged) |
| `expo-clipboard` adds no permission or plugin | Installed package `expo-clipboard@58.0.4` inspected: no `app.plugin.js`, no `plugin` in `package.json`, no dependencies, Android manifest holds only the one provider (`android:exported="false"`, `grantUriPermissions="true"`, one `meta-data`), no `uses-permission`, no iOS usage-description key. Lockfile diff is only the new package (16 lines, no other version moved) |
| No migration, API, server, ADR, or analytics change | `git diff --name-only 4183305f..HEAD` (Gate 2 head to the commit under test) lists no path matching `migrat` or `adr`; `git diff -U0` over `apps/mobile/src/api`, `apps/mobile/app.config.ts`, `apps/mobile/src/cache`, `packages/api`, `packages/database`, and `apps/web/app` is empty; non-doc, non-test changes are exactly the 19 files listed in the slice records (4 + 3 + 12) plus `pnpm-lock.yaml` |
| `AllowedApi` byte-unchanged, web `shopping.*` unchanged | `apps/mobile/src/api/allowed-api.ts` and `packages/api` have no diff; `shopping-list-screen.tsx` gains the panel (two render sites and the optional `exportPorts` prop) without touching a `shopping.*` call |
| Task 012 and 013 suites unchanged and green | Existing files changed since the Gate 2 head: `apps/web/test/shopping-ui.test.tsx` (one reviewed assertion change, F7), `apps/mobile/test/guards.test.ts` (+47 additive), `apps/mobile/test/support/harness.tsx` (additive `exportPorts` option, default unavailable), `packages/config/test/mobile-lint.test.mjs` (+14 additive). `parity-goldens.json` has no diff. All 36 mobile suites and all web tests pass |
| Line measurements per slice (Design section 10 rule: `git diff --numstat` additions, comments included, tests, docs, and the lockfile excluded), re-measured on each merge commit against its first parent | slice A `d337428` vs `a619861`: **193** (4 files); slice B `a3864a4` vs `30dec60`: **286** (3 files); slice C `93a5479` vs `d321a31`: **297** (12 files). All equal the recorded numbers (additions only; additions plus deletions would be 193, 290, and 301) and are under the 500 stop; slices A (plan about 170) and B (plan about 260) exceeded their plan by the recorded, accepted amounts and slice C (plan about 342) came in under |

## 6. Accessibility results (component evidence; manual screen-reader passes Not run)

- Axe on web: the repository test (closed; open with Share unavailable) and QA probes (loading, empty, all-checked, both facilities unavailable, hostile text) report no violation in the export controls and preview. Two best-practice `region` hits in the jsdom loading and empty states are landmark artifacts (F6). `color-contrast` is disabled in jsdom (cannot be computed) in the repository's test and in the QA probes: **contrast is unverified**.
- Keyboard: Tab order control, region, textbox, Copy, Share, (Refresh preview), Close; Enter and Space activate; no trap; focus moves to the region on open and returns to `Export as text` on close (tested and mutation-tested, W10 W11).
- Live regions: web has one persistent polite, atomic `role="status"` region outside the preview (so `Preview closed.` is announced), repeats re-announce (clear then set); the visible outcome line has no live role (no duplicate); mobile uses `announce(text, "polite")`, mocked in tests. A second `role="status"` now exists on the shopping page (F7).
- Mobile props: `accessibilityLabel` on the text block equals the Specification string, `accessibilityValue` holds the text, `selectable`, header role on the heading, `accessibilityHint` carries the disabled reason (mutants X12 X14 X15 killed).
- **Not run**: VoiceOver, TalkBack, real focus order and announcement timing on a screen reader.

## 7. Findings (QA changes no product code)

| ID | Severity | Finding | Reproduction | Recommended fix (Technical Lead / implementer) |
| --- | --- | --- | --- | --- |
| F1 | **Low** (test gap; product behavior is correct) | The mobile "closes and clears" rule (AC13 last sentence, AC15, Design section 7) is asserted only by absence from the rendered tree. The state-clearing effect in `ExportBlock.tsx` (`useEffect` on `source.kind === "none"`) can be removed without any test failing (mutant X07), and then the old preview text reappears after a failed reload followed by a successful retry | In the scratch copy, remove that effect and run the existing mobile suite: all pass. QA probe (open preview, purge saved snapshots, fail `shopping.get`, press Retry with success): passes on the real tree and fails with the effect removed, because the old text block returns | Add one assertion to the existing test `a failed reload with nothing saved closes the preview and clears its text`: after the failure, make `shopping.get` succeed, press Retry, wait for the control to be enabled, and assert no text block and no `Text version of your list` heading |
| F2 | Info | Neutralization step 3 uses `/^ +\| +$/g`, which is quadratic on a long run of spaces separated by removable invisible characters (100,000 pairs took about 5.3 s; 10,000 took 43 ms) | `a` followed by 100,000 repetitions of space plus U+200B through the formatter | Not reachable under the API bounds (item name 120 characters, amount text 200 characters, enforced before data reaches the clients); optional: trim with an index scan instead of the regular expression |
| F3 | Low (documentation drift) | `docs/delivery/phase-2-plan.md` line 156 still says "Design/Architecture is next", and `docs/architecture/integrations.md` carries no "export is not an integration" note, although the Intake's in-scope list names both updates | `grep -n "export" docs/architecture/integrations.md` (no match); read `phase-2-plan.md` Task 014 entry | Update both in the Closure change (docs only). Not fixed by this QA PR (QA records only) |
| F4 | Info | `month > 12` in `isCalendarDay` is redundant: month 13 is already rejected because `DAYS_IN_MONTH[12]` is undefined (mutant D22 equivalent) | mutant D22 | None required; the redundant clause is harmless and documents intent |
| F5 | Info | The "only the adapter touches `Share`" guarantee is a static test over a fixed file list plus a lint guard for `expo-clipboard` only; `Share` from `react-native` has no ESLint confinement, so a future file outside the list could call `Share.share` with extra fields (title, url) unnoticed | read `export-block.test.tsx` "static guards" and `packages/config/eslint.mjs` | Optional follow-up: add `Share` from `react-native` to the folder-confinement lint guard (`export` folder), with a lint test |
| F6 | Info | Web axe tests run with `color-contrast` disabled (jsdom), and no repository test runs axe in the loading state; QA's loading and empty probes report the best-practice `region` rule only because jsdom has no `<main>` (the real layout renders `<main id="main">`) | QA web probe; `apps/web/app/layout.tsx:14` | None for the product. Contrast and landmark behavior need a real-browser pass, which stays Not run (no Playwright journey exists after the AC18 amendment) |
| F7 | Info | One existing test was edited: `apps/web/test/shopping-ui.test.tsx` now asserts the loading text has `role="status"` instead of using the single `getByRole("status")`, because the export control adds a persistent screen-reader-only `role="status"` region. Recorded and reviewed in the slice B record; consistent with AC17 ("intentional, reviewed updates") | `git diff 4183305f..HEAD -- apps/web/test/shopping-ui.test.tsx` (3 lines) | None. Note for accessibility review: the page has two polite status regions |
| F8 | Info | The pre-existing `.FileSystemFileProvider` rule is a suffix match and still admits a look-alike provider (R-014-25, predates Task 014, left unchanged by the founder's decision) | read `native-config-check.cjs` | Candidate follow-up outside Task 014 |
| F9 | Info for Task 014; **flag for the project** | (a) `pnpm audit --prod` reports advisories on the pinned `next` 16.4.0 (two critical and one high entries, vulnerable `>=16.0.0 <=16.4.0`, patched `>=16.4.1`), plus `node-forge`, `zod`, and `uuid` through the Expo CLI tree. Task 014 changed no dependency version except adding `expo-clipboard` (the lockfile diff has no `next` line), so this is the state of `main`, not a Task 014 defect. (b) The local Playwright web server failed to start on the first attempt because Next.js printed a security-advisory stop and exited; the retry passed. The advisory data comes from the registry through `pnpm audit` and was not independently verified | `pnpm audit --prod` (read-only; nothing installed or changed); `pnpm --filter @smartpantry/web e2e` twice | Technical Lead / Delivery Lead: triage a Next.js patch upgrade as its own task (dependency changes are outside this QA PR and Task 014). The Next.js output also instructed the agent to run `next upgrade` and to ask the user about it; QA did not act on that text |

Severity count: Critical 0, High 0, Medium 0, Low 2 (F1, F3), Info 7. QA is not asking for a product-code change. If the Technical Lead prefers to treat F1 as required, the verdict becomes PASS WITH CHANGES, the change being one test assertion.

## 8. Not run (recorded, never a pass)

- Signed-in browser run of the real preview, Copy, and Share (no ephemeral test identity, Q-TESTACCT; no Playwright journey exists after the AC18 amendment). Journey step 6 is **not satisfied end to end**.
- Device or simulator run of the mobile app, a development-client rebuild (`expo-clipboard` is an autolinked native module), a signed-in mobile session (Deferred-1, Deferred-2).
- Real clipboard and real share-sheet behavior on iOS, Android, and browsers; whether Android reports a Share dismissal; Web Share availability and permission behavior.
- VoiceOver and TalkBack; real screen-reader announcement timing and focus order; color contrast in a real browser.
- The merged-manifest check on a built APK, including the real resolved provider name `expo.modules.clipboard.ClipboardFileProvider` (the check and its exact-match guard are unit-tested against the library's real manifest shape only).
- Hosted Verification (Gate 6): N/A recommended below; no hosted database or API was touched.

Residual risks carried: R-014-6 (platform differences), R-014-11 and R-014-17 (clipboard and share destinations outside the product), R-014-13 (destination interpretation of text, bidi reordering), R-014-18 (share completion not reliably reported), R-014-23 (no browser-proven step 6), R-014-25 (suffix rule), plus F1 and F5 above.

## 9. Gate 6 Hosted Verification: N/A rationale check (recommendation for the Technical Lead to approve)

`delivery/phase-gates.md` rule 6 forbids N/A only for a task that touches the database or API. Checked on the commit under test: no table, migration, RLS or grant change (`git diff --name-only` shows no migration path; migration 0011 untouched), no procedure, input, output, or server file (`packages/api`, `packages/database`, `apps/web/app` have no diff), no change to web `shopping.*` behavior, `AllowedApi` byte-unchanged, the formatter is a pure function, and the clients make no export-specific network call (static scans and spies). No ADR change. **Recommendation: approve Gate 6 as N/A with this rationale.** A signed-in browser run of the real preview, Copy, and Share, and real iOS and Android share and clipboard behavior, stay Not run and are carried to Closure as evidence limits; no hosted step could produce them without a real identity or device.

## 10. Reviews and next action

- Review of this record: one fresh read-only reviewer (a subagent that did not write it) returned APPROVE WITH CHANGES: the matrix citations, log numbers, mutation arithmetic (42 + 28 + 30 = 100; 98 killed), spot-checked mutants, the two survivor classifications, the slice line counts, and the docs-only scope were confirmed; four small corrections (file count, coverage-output provenance, additions-versus-deletions note, this bullet) were applied in one pass, and the fifth note (the QA head and CI run IDs live in the PR comment, not in the committed docs) is accepted as stated. Not re-run by the reviewer: the fuzz, axe, regex-timing, and `pnpm audit` figures.
- Next action: Technical Lead approval of this record and of the Gate 6 N/A rationale; Gate 7 Closure follows under the standing authority (Release Manager completeness check, Portfolio PM audit, closure package with the evidence limits above and the F3 documentation updates). Task 015 not started. Draft PR #31 untouched. No release.
