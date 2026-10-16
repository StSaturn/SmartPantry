# Task 012: Test, accessibility, and hosted-verification plan

- Status: Draft (Specification, Gate 2, 2026-10-15). Companion to `012-mobile-client-foundation.md`; the numbered acceptance criteria (AC1 onward) are defined there.
- Owner: Product/UX Designer (Specification). QA refines the scripts at Gate 5; the Release Manager runs Gate 6.
- Scope: what evidence each criterion needs, the mobile accessibility baseline, the VoiceOver and TalkBack checklist, the hosted-verification script outline, and the founder setup checklist. No tool or library is chosen here; Design/Architecture chooses tooling and records it.

## 1. Evidence layers

| Layer | What | Criteria | Notes |
| --- | --- | --- | --- |
| Domain | Existing suites unchanged and passing | AC24, AC25 | `pnpm test`; no new domain rule is expected. A domain change means a rule moved: stop and ask |
| Unit (mobile) | View-model mapping of API results to display text; API error to screen-state mapping; the procedure allow-list; the secure-storage adapter against a fake store; sign-out clearing; no token in any log call | AC12, AC13 to AC20, AC9 | Must run under `pnpm test` in CI without a device |
| Component (mobile) | Each screen in each state of the state matrix; accessible name, role, and state of every control; focus target after a state change | AC10, AC13 to AC21, AC26, AC27 | Automated label checks where the tooling allows (Task 012 Intake, "Test plan") |
| API integration (bearer path) | Anonymous, malformed, expired, revoked, unprovisioned, and cross-household probes through the real tRPC handler with the bearer token; the same cases through the cookie path still pass unchanged | AC5, AC6, AC7, AC8, AC25 | Expired tokens in CI come from a throwaway test signing key, never a real one |
| Static / bundle | `pnpm check`, `pnpm test`, `pnpm build` with `apps/mobile` present; an automated check that the mobile bundle graph imports no server-only package; secret scan; built native configuration check (permissions list, identifiers) | AC22, AC23, AC29, AC30 | |
| Web regression | Existing unit, integration, Playwright, and axe suites unchanged | AC25 | `pnpm --filter @smartpantry/web e2e` |
| Simulator / emulator run | The scripted journey in section 4 on one iOS simulator and one Android emulator; screenshots must contain no personal data | AC1 to AC4, AC10, AC13 to AC21 | Free, reliable automation is optional; the default evidence is a recorded step log (Intake: "Ordinary choices") |
| Native sign-in on a real account | One Apple and one Google real sign-in, run by the founder or a designated person after the founder setup (section 5) | AC1, AC2, AC3, AC4 | Agents cannot complete interactive consent (R-012-9); recorded as date, device, OS, provider, result; no email, token, or screenshot of the account chooser |
| Hosted verification | Bearer-token path through the real API code against hosted development (section 3) | AC5 to AC9, AC11, AC15a | Release Manager; QA reviews |
| Manual screen reader | Section 2 checklist on iOS and Android | AC28 (and the manual half of AC27) | Per T012-D5 |
| Internal install | Founder or designee installs an internal build on one iPhone and one Android device | AC30 | Per T012-D1 |

## 2. Mobile accessibility baseline (defines what AC26 to AC28 require)

These are project thresholds chosen for Task 012, consistent with common platform and WCAG guidance. They are not vendor claims: the Apple and Android pages fetched during this Specification did not state the numbers (see "Official-source evidence" in the task file), so Design confirms them against the vendors' current pages before locking.

| Topic | Threshold |
| --- | --- |
| Accessible name and role | Every interactive and every informative element has a name that says its purpose, the correct role (button, header, list, tab, alert), and a state (selected tab, busy, checked item). Decorative elements are hidden from screen readers |
| Lists | Pantry, suggestions, and shopping rows are one grouped, announced element each (name, amount, and uncertainty or reason in one reading), inside a list that announces its size where the platform does |
| Touch targets | At least 44 by 44 points on iOS and 48 by 48 density-independent pixels on Android, for every control including tabs and the account button |
| Contrast | Text 4.5:1 against its background, large text and UI component boundaries 3:1, in light and dark appearance |
| Not by color alone | Uncertainty, checked state, errors, and selected tab each have a text or shape cue in addition to color |
| Text size | The app honors the system text size. At the largest accessibility size the platform offers, and at least 200 percent, no text is clipped or overlaps, nothing needs horizontal scrolling, and every control stays reachable |
| Motion | No essential information is conveyed only by animation; reduced-motion is honored |
| Focus and order | Reading order follows visual order. On every screen change, focus moves to that screen's heading. After a retry or refresh, focus stays on the control that was used or moves to the new content, never lost |
| Announcements | Loading start and finish, refresh finish, and errors are announced (polite for loading, assertive for errors that block); the session-expired message is announced and its action is reachable |
| Orientation | Portrait is required. Landscape must not break or hide content; if the build locks portrait, that is recorded rather than silent |
| Keyboard / switch | Where an external keyboard or platform switch access applies, every control is reachable and activatable in order |

## 3. Hosted-verification outline (Gate 6, Release Manager; QA writes the final script at Gate 5)

All steps use the Q-TESTACCT ephemeral, non-personal development test identity. The founder's real household is never used. Everything carries a unique run label (`qa-012-<date>-<random>`). No token, link, password, or service credential is printed, stored, or screenshotted.

Preconditions: Independent QA passed on the exact commit; the completeness check is recorded; the bearer path exists at that commit.

| Step | Probe | Expected | Criteria |
| --- | --- | --- | --- |
| H1 | Record before-counts of auth users, households, and the tables the probes touch, plus the run label | Recorded | cleanup |
| H2 | Create two temporary users A and B with the supported admin test tooling; call the real `account.bootstrap` for each with its own bearer token | Two households, one each; a second `account.bootstrap` call returns the same household id | AC3 |
| H3 | Seed a few pantry, shopping, and suggestion-relevant rows (including one dietary exclusion so `exclusionCount` and `hiddenCount` are non-zero) in each household under the run label, through the existing API on whichever path Design records (the mobile allow-list limits the client, not seeding) | Present | AC15a |
| H4 | A calls `pantry.list`, `suggestions.list`, `shopping.get` with the bearer token | Only A's data; same shape as the cookie path | AC13, AC15, AC15a, AC17, AC24 |
| H5 | No token and a malformed token call each of the three read procedures and `account.bootstrap`; separately, a still-valid token of a deleted user calls them | No token or malformed: rejected as signed-out or expired, no data, no household created. Deleted user: result recorded as observed (rejected, or accepted until expiry with no data and no household created) | AC5, AC6 |
| H6 | An expired token: use the cheapest legitimate method Design records (waiting out the access-token lifetime on a test user; vendor default is one hour, recorded below; or a token whose session was ended by sign-out) | Rejected as expired with the same message mapping as the cookie path | AC6 |
| H7 | A calls every by-id read or procedure the mobile client can reach with B's identifiers (the mobile allow-list has no by-id reads, so this is mostly confirming the allow-list) and `pantry.list` as B | No cross-household data | AC7 |
| H8 | A user who signed in but never called `account.bootstrap` calls the three reads | Forbidden, zero rows | AC8 |
| H9 | Sign A out (revoke the session), then reuse A's last refresh token, and call a read with A's previous access token | Refresh refused; the old access token may keep working until its expiry (vendor: sign-out does not invalidate it) unless Design adds a session check; the result is recorded exactly as observed and the window stated | AC11 |
| H10 | Confirm the bearer path does not weaken the cookie path: the cookie-based reads still work and a cookie-less, token-less call is still denied | Unchanged | AC25 |
| H11 | Cleanup: delete A and B, their households and rows; recount | Counts equal H1 exactly; founder data and the 12 curated recipes untouched | cleanup |

Signed-in Chrome verification (quality-strategy.md) is run for the web regression only (web behavior unchanged). It is not the mobile sign-in evidence.

Recorded vendor fact used by H6: the Supabase access token default lifetime is one hour (official Supabase sessions page, 2026-10-15). Design may change the project setting only with the Technical Lead's approval; this Specification does not.

## 4. Simulator and emulator journey (QA script input)

1. Fresh install, no network: launch shows the "No connection" sign-in state; enable network, retry works.
2. Sign in (Google on Android; Apple and Google on iOS; the interactive step is the founder/designee run in section 1; the simulator step uses the already-signed-in test state only where the vendor flow allows, otherwise it is not claimed).
3. First launch after sign-in shows "Setting up your account" then the Pantry tab; an empty household shows the pantry empty state.
4. With a seeded household: Pantry, Suggestions, Shopping list show the seeded data; text matches the web for the same household (AC24).
5. Force each state: loading (slow response), error (server fails), offline (airplane mode), expired (token ended), denied (unprovisioned user).
6. Pull to refresh and the visible Refresh control both reload.
7. Account sheet: signed-in provider shown; sign out clears the session; relaunch shows sign-in; no data visible.
8. Largest text size and dark appearance on all three tabs.

## 5. VoiceOver and TalkBack checklist (about 30 minutes per platform)

Run by the person designated under T012-D5 (only if the founder chooses option (a); under option (b) this checklist is not run and AC28 is "Not run, risk accepted"), on a real device if possible (a simulator does not reproduce TalkBack or VoiceOver gestures fully). Record: date, device model, OS version, app build identifier, tester role (not name or email), and Pass, Fail, or Not run for every line, with one note per Fail. Do not photograph the account chooser or paste any email or token.

Setup: turn on VoiceOver (iOS) or TalkBack (Android). Use a test or throwaway household if one exists; otherwise a real one, and say so in the record without describing its contents.

| # | Step | Pass means |
| --- | --- | --- |
| 1 | Launch signed out | Screen heading is read first; the sign-in explanation is read |
| 2 | Move through the sign-in controls | "Continue with Google" (and, on iOS, "Continue with Apple") are announced as buttons, in order; nothing unlabeled |
| 3 | Activate a sign-in button and complete the provider sheet | You can complete the provider's own sheet; focus returns to the app on success |
| 4 | Cancel the provider sheet once | Returns to sign-in; no scary error; focus is on the sign-in heading or the button used |
| 5 | After sign-in, wait for setup | "Setting up your account" is announced; completion moves focus to the Pantry heading |
| 6 | Pantry: swipe through the list | Each row reads as one item: name, amount, uncertainty hint when present; list size is available |
| 7 | Switch tabs (Suggestions, Shopping list) | Each tab is a tab with a selected state; heading is read after switching |
| 8 | Suggestions: read a row and the exclusions notice | Name, match summary, time, tags ("author-supplied"), and notes are read in a sensible order; the hidden-recipes notice and its not-a-safety-guarantee sentence are read |
| 9 | Shopping list: read a row | Name, amount, and checked state are readable; there is no control that appears to change it |
| 10 | Trigger refresh (Refresh control) | Loading and completion are announced; focus is not lost |
| 11 | Turn on airplane mode, refresh | The "No connection" message is announced and the Retry action is reachable |
| 12 | Open Account, find the signed-in provider text | Read clearly; Sign out is a button |
| 13 | Increase text size to the largest and revisit all three tabs | No clipped text; every control reachable |
| 14 | Sign out | Confirmation or sign-in screen is announced; no private data remains reachable |
| 15 | Expired-session message (if a test session can be ended) | Message is announced; "Sign in" action reachable |

Not required by this checklist: any write flow (there is none).

## 6. Founder setup checklist (only after T012-D1 and T012-D2 are approved)

Agents do not do these steps, hold the secrets, or accept terms. Nothing below puts a secret in chat, source, a fixture, or a log; secrets go only into the provider consoles and the Supabase dashboard.

Apple (needs T012-D1 approval; the enrollment and its terms are the founder's act):

1. Enroll in the Apple Developer Program as an individual (or the account type the founder chooses), pay the fee, and accept Apple's terms yourself.
2. In Certificates, Identifiers & Profiles, register an App ID for the identifier approved in T012-D4 and enable the Sign in with Apple capability as a primary App ID.
3. In the Supabase dashboard (Authentication, Providers, Apple), enable Apple and add the bundle identifier under Client IDs. A native-only app does not need the Services ID, team ID, or signing key (and so no six-month key rotation), per Supabase's documentation; if Design introduces a web-based Apple flow, this changes and returns to the founder.

Google (needs T012-D2 approval):

4. In Google Cloud, create a project (no billing is needed for sign-in as far as the pages read show; decline any billing prompt and tell the Delivery Lead if one cannot be skipped).
5. Configure the OAuth consent screen as External, status Testing, requesting only the basic sign-in scopes (openid, email, profile). Under Google's published rules, testing-status apps that use only those scopes need no test-user list and do not expire after seven days.
6. Create OAuth clients: Web application, iOS (bundle identifier from T012-D4), and Android (package name from T012-D4 and the SHA-1 certificate fingerprint of the internal-build signing key; the fingerprint is not a secret).
7. In Supabase (Authentication, Providers, Google), enable Google; list the client IDs comma-separated with the Web client ID first; enter the Web client secret in the dashboard only. The "Skip nonce check" setting is decided at Design (see unresolved vendor constraint U3); leave the default until then.

Then: tell the Delivery Lead only "setup done" and the fingerprints and bundle identifiers used (all non-secret). The first real sign-in run (section 1) is the verification.
