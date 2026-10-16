# Task 012: Design/Architecture note (Gate 3)

- Status: Gate 3 package complete and reviewed: independent Technical Lead design review PASS WITH CHANGES and independent QA testability review PASS WITH CHANGES, both corrected in one pass each (recorded in the task file, "Design/Architecture (Gate 3)"). Founder accepted ADR 0004, T012-D6, and T012-D7 as recommended and authorized Implementation on 2026-10-16 (section 14). Companion to `012-mobile-client-foundation.md` (scope, AC1 to AC30, decisions) and `012-test-and-verification-plan.md` (tests, hosted steps, founder setup).
- Owner: Technical Lead (author, 2026-10-16). Approvers: Independent QA Engineer for testability; the founder for the Proposed ADR (`../decisions/0004-mobile-bearer-token-authentication.md`).
- Base: `main` at `41d7b17` (PR #19 merged; merge CI run 38908176777 passed). Docs-only: no product code, provider account, credential, accepted term, enrollment, hosted change, or migration was made. Docs-only PR #20 (merge record) is unmerged and nothing here depends on it.
- Evidence labels used below: **Verified** (read from a primary vendor source or npm on 2026-10-16, or checked in the repository), **Reported** (observed in the throwaway spike in section 15, which was not retained; re-proving it is an exit criterion of Implementation step 2), **Design** (a choice made here), **Unverified** (cannot be proven without a device, an account, or a live token; carried to a named later check).

## 1. Result in one page

| Question | Result |
| --- | --- |
| Bearer-token path | `Authorization: Bearer` on the existing `/api/trpc`; resolved to the unchanged `SessionState` inside `apps/web` context construction; verified by the Supabase Auth server (`getUser(jwt)`), never decoded and trusted. ADR 0004 (Proposed) |
| Shared contracts | Unchanged: no `Context`, `SessionState`, router input or output, `packages/api`, `packages/domain`, or `packages/database` change. S1 not triggered |
| Database effects | None new. No migration (0011 stays free and unreserved), no table, grant, policy, or privileged writer. Every effect is classified in section 4; nothing is Class B and nothing needs Class A |
| S4 determination | The token path fits Task 012 (no split). Binding size and scope limits re-arm S4 (section 10) |
| SecureStore layout | Chunked keystore-only layout, generation-switched writes, no unprotected storage (section 6) |
| Refresh and sign-out | One Supabase client, one deduplicated refresh path (no `lock` option; auth-js 2.118 deprecates it and coordinates refreshes itself), foreground-only auto-refresh; sign-out is `scope: "local"` plus an unconditional local purge |
| Google sign-in | Changed from the native library to the Supabase PKCE authorization-code flow in the system browser (section 9, U3). Reduces founder console setup; removes the nonce problem. Goes to the founder with ADR 0004 and T012-D6 as T012-D7 (below) |
| Navigation and UI | React Navigation (native stack plus bottom tabs, conditional auth screens), no router library with deep links, plain StyleSheet with a token module |
| Tooling | Jest 30 with `jest-expo` and React Native Testing Library 14 under `pnpm test`; bundle-graph and config checks under `pnpm build`; manual recorded simulator runs for end to end |
| **Founder-only boundaries found** | **U7 (new decision T012-D6) and the Google flow and device transport changes (new decision T012-D7).** U7: Google sign-in through Supabase stores the Google account's name and profile-picture URL in the auth service. This exceeds the Specification's identity minimum and was pre-declared as split trigger S5 / unresolved item U7.** It does not change what the app does, collects, or stores, and it does not block Implementation with mocks; it must be answered before any real Google sign-in or the Google console setup (section 9) |
| Prior accepted risks | R1 to R8, `H-R1-3`, L-010-1, L-011-1 to L-011-4 preserved unchanged. R8 (mobile VoiceOver and TalkBack not run) is accepted, not a pass |

## 2. Architecture

### 2.1 Components

```mermaid
flowchart LR
  subgraph Phone["apps/mobile (Expo, React Native)"]
    UI["Screens and view-models"]
    SM["Session machine (reducer)"]
    API["AllowedApi (4 procedures)"]
    AUTH["AuthPort: Supabase JS client, PKCE"]
    STORE["Chunked secure store"]
    UI --> SM
    UI --> API
    SM --> AUTH
    API -->|"bearer token"| AUTH
    AUTH --> STORE
  end
  subgraph Web["apps/web (Next.js, unchanged except context)"]
    RT["/api/trpc route"]
    CTX["createContext(req)"]
    BEARER["lib/auth/bearer.ts (pure)"]
    COOKIE["getSessionState() (cookies, unchanged)"]
    RT --> CTX
    CTX -->|"Authorization: Bearer"| BEARER
    CTX -->|"otherwise"| COOKIE
  end
  subgraph Shared["Unchanged shared code"]
    ROUTERS["packages/api routers (SessionState only)"]
    DOMAIN["packages/domain (pure rules, runtime import by mobile)"]
    DB["packages/database (withUserScope, RLS)"]
  end
  SUPA["Supabase Auth (vendor)"]
  PG[("Postgres")]
  API -->|"HTTPS tRPC"| RT
  AUTH <-->|"sign-in, refresh, sign-out"| SUPA
  BEARER -->|"getUser(jwt)"| SUPA
  CTX --> ROUTERS --> DB --> PG
  UI --> DOMAIN
  Phone -. "import type only" .-> ROUTERS
```

### 2.2 Request sequence (a signed-in read)

```mermaid
sequenceDiagram
  participant S as Screen
  participant A as AllowedApi
  participant L as Auth client
  participant W as /api/trpc
  participant V as Supabase Auth
  participant D as Database
  S->>A: pantry.list()
  A->>L: getSession() (refreshes if the access token is near expiry)
  L-->>A: access token
  A->>W: GET with Authorization Bearer
  W->>W: parse header, shape and exp pre-check (reject only)
  W->>V: getUser(jwt)
  V-->>W: user id, or an error (missing user or session, bad token)
  W->>D: withUserScope(user id) then householdProcedure
  D-->>W: rows (RLS-scoped)
  W-->>A: result, or UNAUTHORIZED SESSION_EXPIRED / SIGNED_OUT, or FORBIDDEN NO_HOUSEHOLD
  alt 401 from the server
    A->>L: refresh once (shared single flight)
    L-->>A: new token, or a retryable network error, or a terminal refusal
    A->>W: retry once with the new token (only on a new token)
  end
  A-->>S: data, or a mapped state (expired, offline, denied, error)
```

## 3. Bearer-token path (server)

### 3.1 Files (all in `apps/web`; nothing in `packages/*`)

| File | Role | Notes |
| --- | --- | --- |
| `lib/auth/bearer.ts` (new, pure, no `server-only`) | `parseBearer(header)`, `precheckToken(token, nowSeconds)`, `resolveBearerSession(header, verify, nowSeconds): Promise<SessionState \| null>`. `null` means "no bearer credential: use the cookie path" | Pure so Vitest can test it without Next. Only imported from server modules |
| `lib/auth/bearer-verifier.ts` (new, no `server-only`) | The verifier logic with injected `fetchUser`, clock, and timers: timeout, failure-only cache, concurrency cap, and mapping of the vendor response (`user: null`, error, abort) to a failure. Module state is resettable for tests | Testable under Vitest |
| `lib/auth/bearer-server.ts` (new, `server-only`, wiring only) | Builds one stateless `@supabase/supabase-js` client (`persistSession: false`, `autoRefreshToken: false`, `detectSessionInUrl: false`) from `publicEnv()` and exposes `verifyAccessToken(jwt) => { userId } or failure` | The publishable key is not a secret. No new secret, no new environment variable |
| `lib/trpc-context.ts` (changed) | `createContext(opts?: { req?: Request })` resolves the session with the bearer resolver first and falls back to `getSessionState()`; the session-resolution logic is in a non-`server-only` module `lib/trpc-context-core.ts` exporting `createContextWith(deps, opts)` (verifier, cookie resolver, database, and catalog as parameters), so Vitest can import it; `trpc-context.ts` stays `server-only` and only wires real dependencies | The optional parameter keeps `app/auth/callback/route.ts` and server components working unchanged |
| `lib/trpc-context-core.ts` (new, no `server-only`) | See the row above | The full-chain two-household test lives in `apps/web/test` and uses `@smartpantry/database/testing` and `@smartpantry/api` (already workspace dependencies of `apps/web`) |
| `lib/trpc-handler.ts` (new, no `server-only`) | `makeTrpcHandler(createContext)` wraps `fetchRequestHandler` with the existing `onError` logging | Lets a test run the real tRPC HTTP framing with a fake context |
| `app/api/trpc/[trpc]/route.ts` (changed) | Becomes `makeTrpcHandler(({ req }) => createContext({ req }))` | The `onError` logging (path and code only) moves with it unchanged |

`proxy.ts` is not changed: it only refreshes cookies when `sb-` cookies exist, and mobile requests carry none. `app/auth/*`, `lib/auth/server.ts`, `lib/auth/browser.ts`, and all pages are untouched. The tRPC client and `toScreenError` in `lib/trpc-client.ts` are web-only and untouched.

### 3.2 Resolution rules (authoritative copy: ADR 0004, decision 4)

- A request carrying a `Bearer` header never reads cookies. No header, or another scheme (for example a hosting-layer `Basic`), runs the cookie path exactly as today.
- The pre-check rejects but never grants: more than 4096 characters, an empty value, anything that is not three base64url segments, or a decodable payload whose `exp` is not in the future gives `signed-out` (shape) or `expired` (expiry) without a vendor call. Junk that fails the shape or expiry check costs no vendor call. A forged three-segment token with a future `exp` still passes the pre-check and costs one vendor call (the vendor `GET /user` route has no rate limiter in the source read), so the verifier adds: a 3-second `AbortSignal` timeout (a timeout is a failure, hence `expired`); a short failure-only cache (60 seconds, at most 1000 entries) keyed by the SHA-256 of the token so repeated junk makes one call; and a cap of 16 concurrent vendor verifications, beyond which a request is answered `expired` without a call. A payload that is not decodable JSON is `signed-out`. `parseBearer` accepts exactly one `Authorization` value of the form `Bearer <token>` (scheme case-insensitive, one space, no other whitespace); anything else with a `Bearer` scheme is malformed (`signed-out`) and any other scheme is treated as absent.
- Success requires the auth server's answer and uses the id it returns. The decoded payload is never used for identity, `aud`, or role.
- Any verifier failure (rejection, timeout, network error) is `expired`, the same mapping `getSessionState()` applies. The mobile client turns that into one refresh attempt (section 5.4), so a vendor outage cannot sign a user out.
- Revocation scope: sign-out ends the server session only when the sign-out request reaches the server. An offline sign-out purges the device but leaves the server session alive until the refresh token is next used or the access token expires (up to the project's access-token lifetime); there is no retry queue. H9 has an offline variant.
- Failure modes: vendor slow or down (every bearer request reports `expired`; client shows No connection after a retryable refresh failure, R-012-17); clock skew between server and token (the pre-check uses the server clock only to reject, so skew can at worst send a nearly expired token to the vendor, which decides); header too large for a proxy (rejected as shape).
- Logging: the header, token, and any decoded claim are never logged, returned, or placed in an error message. `onError` logs only path and code, as today. A unit test spies on every console method across all branches.
- Performance and limits: one vendor call per tRPC request batch (the mobile client uses a batch link, as the web client does), the same exposure the cookie path has. No rate limiter is added; the library and vendor limits apply and general throttling stays the existing Low item L-011-1.

### 3.3 Why `getUser(jwt)` and not a local check (Verified, 2026-10-16)

The Auth server's `requireAuthentication` loads the user on every call and, when the token has a `session_id`, the session row, and answers 403 for a missing user (`user_not_found`) or session (`session_not_found`); the `/user` route group sits behind it; with an explicit token, supabase-js `getUser(jwt)` sends `GET /user` with that token and reads or writes no stored session (`GoTrueClient._getUser`, auth-js as installed with supabase-js 2.118 in the spike). A locally verified token cannot see an ended session or a deleted user (Supabase sessions page, recorded in the Specification). This is what lets the design close the sign-out window the Specification allowed (AC5, AC11, H5, H9). Unverified until Gate 6: that the hosted project behaves as the source reads; the evidence is recorded exactly as observed and a deviation stops Closure for a Technical Lead and Portfolio PM ruling.

## 4. Authorization model and classification of every privileged writer or database effect

No procedure, table, grant, or policy is added. The path after session resolution is the existing chain: `authedProcedure` (signed-in check, one RLS-scoped transaction via `withUserScope`, role `authenticated`, claim `sub` = the resolved id) then `householdProcedure` (`resolveHouseholdAccess`: active owner membership else `FORBIDDEN NO_HOUSEHOLD`). Anonymous and malformed bearer calls stop at `requireActiveSession`. Cross-household reads are impossible because the household id comes from the membership of the resolved user, not from any input.

| # | Effect | New? | Class | Basis |
| --- | --- | --- | --- | --- |
| E1 | HTTPS call from `apps/web` to the auth server (`GET /user`) per bearer batch | New call, no database code | N/A (not a database effect) | The auth server reads its own tables; nothing of ours is written. No migration |
| E2 | `withUserScope` on the privileged connection, identity bound to the resolved id | Existing, unchanged | N/A | Same code for both paths; the whole boundary rests on E1's result, which is why the resolver is verified by the auth server and covered by the new tests |
| E3 | `account.bootstrap` calls `private.provision_account()` (SECURITY DEFINER, migration 0001, idempotent, advisory-locked) | Existing writer, one more caller (mobile) | N/A: pre-existing writer, not modified. Any change to it would be a household-boundary change (Class B, founder only) and would trigger S1 | Idempotency already proven on the web path; AC3 re-proves it through the bearer path |
| E4 | `pantry.list`, `suggestions.list`, `shopping.get` | Existing, read-only, RLS-scoped | N/A | Reads write nothing; hosted verification confirms no writes |
| E5 | `catalog.lookup` and the three private catalog functions (Task 011, Class A) | Existing, unchanged | N/A | Not on the mobile allow-list. A valid bearer user could call it exactly as a signed-in web user can; no new reach |
| E6 | Other mutations (`pantry.*`, `shopping.*`, `recipes.*`, `cooking.*`, `preferences.*`, `equipment.*`) | Existing, reachable by any valid bearer caller | N/A | Server symmetry is deliberate (ADR 0004, decision 8); the client never calls them (AC9). Residual R-012-15 |
| E7 | Auth service writes (users, identities, sessions, refresh tokens) on sign-in, refresh, link, sign-out | Vendor-owned schema | N/A | Not our migrations or grants. Automatic same-email linking is vendor behavior (T012-D3, U4) |
| E8 | Supabase dashboard settings: enable Apple and Google, add the redirect URL | Configuration | N/A (founder act, not a database change) | Section 9 and the plan addendum list the exact steps; agents do not perform them |
| E9 | Device writes: platform-secure storage | Client only | N/A | Section 6 |

Result: no new privileged writer; none is Class B; nothing needs Class A or any migration approval. **Migration number: none reserved (0011 stays free). API contract owner: none (S1 forbids taking it). Non-schema work-in-progress slot: held by Task 012 as already recorded.** One soft ownership rule for Implementation: while Task 012 is active, `apps/web/lib/trpc-context.ts`, `apps/web/app/api/trpc/[trpc]/route.ts`, and the new `lib/auth/bearer*.ts` and `lib/trpc-handler.ts` are changed only by Task 012.

## 5. Mobile client architecture

### 5.1 Packages and boundaries

`apps/mobile` is one Expo SDK 58 app (React Native 0.88, React 19.3.0 pinned to Expo's expected version). Reported from a throwaway pnpm workspace copy of `main` (not retained): isolated pnpm install resolved the tree in 19 s warm; Metro bundled `index.ts` for iOS (649 modules, 4.7 s) and Android (663 modules, 6.5 s) with `@smartpantry/domain` imported at runtime from its TypeScript source (its extensionless imports resolve); jest-expo ran a render test.

| Concern | Choice | Why |
| --- | --- | --- |
| Navigation | `@react-navigation/native` 7, `native-stack`, `bottom-tabs`; `react-native-screens`, `react-native-safe-area-context` | Smallest set that gives tab roles and state to screen readers; conditional screens keep sign-in out of the back stack. No Expo Router: it adds file routing and deep-link plumbing the task forbids |
| Styling | `StyleSheet` plus `src/ui/theme.ts` (light and dark tokens, contrast-tested) | `packages/ui` is an empty placeholder; sharing it is deferred (ordinary choice) |
| API client | `@trpc/client` 11 with `httpBatchLink` and a wrapping `fetch`; `import type { AppRouter }` only | Same typed contract as web; type import is erased at bundle time (Reported) |
| Auth client | `@supabase/supabase-js` 2.118 | `getUser(jwt)`, `signInWithIdToken`, `signInWithOAuth` with PKCE, and `userStorage` present in the installed types (the `lock` option is deprecated in 2.118 and is not used) (Reported) |
| Secure storage | `expo-secure-store` | Keychain and Android Keystore-backed storage (Specification evidence). Works in Expo Go and dev builds |
| Apple | `expo-apple-authentication`, `expo-crypto` (nonce) | iOS only; button only when `isAvailableAsync()` |
| Google | `expo-web-browser` (`openAuthSessionAsync`) | No native Google module, no config plugin, no Android SHA-1 |
| Install marker | `expo-application` (install time) | Drops credentials that survive an iOS reinstall (section 6) |
| Dev build | `expo-dev-client` | Needed for the approved bundle identifier and URL scheme on a device |
| Not added | Any analytics or crash SDK, `@react-native-google-signin`, NetInfo, AsyncStorage, TanStack Query (offline cache is Task 013), `react-native-url-polyfill` | The Expo SDK 58 runtime provides URL; add the polyfill only if the first simulator run proves it is needed. Unverified until then |

All listed packages are MIT-licensed and free (npm license fields checked 2026-10-16). Versions are installed with `expo install` so they match SDK 58.

Source layout (`apps/mobile/src`): `config/env.ts`; `auth/{secure-chunk-store,supabase-client,providers,session-machine,account-info}.ts`; `api/{client,allowed-api,errors}.ts`; `features/{pantry,suggestions,shopping}/{view-model.ts,Screen.tsx}`; `ui/{theme.ts,components}`; `navigation/`; `a11y/announce.ts`. Entry `index.ts` registers `App.tsx`.

### 5.2 Configuration

`app.json`: name `Pantry (internal)`, `scheme` `pantryinternal`, `ios.bundleIdentifier` and `android.package` `io.github.stsaturn.pantry.internal` (T012-D4, exact), `ios.usesAppleSignIn` true, `ios.supportsTablet` false, `orientation` portrait (a recorded lock: landscape is not offered), `userInterfaceStyle` automatic. Runtime values come from `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `EXPO_PUBLIC_API_BASE_URL` (public values, like web's `NEXT_PUBLIC_*`; never a secret key or provider key). A lint rule allows `process.env.EXPO_PUBLIC_*` and nothing else.

API reachability (ordinary choice, default): simulator and emulator use the host machine (`http://localhost:<port>` for iOS, the emulator host alias for Android); a physical device uses the developer machine's address on the same network. That needs cleartext HTTP in debug and development builds only (iOS App Transport Security and Android cleartext settings for those builds are enumerated AC23 exceptions, added through Expo build properties), and iOS may show its one-time Local Network system prompt in development builds. Because `security-privacy.md` requires encrypted transport, the rule is: **no real person's token crosses a LAN in cleartext**. Loopback (simulator and emulator on the developer machine) may carry real sign-ins; a physical device over the LAN carries Q-TESTACCT identities only, or the installation and sign-in screen are shown without a real sign-in. Real-account sign-in on a physical device needs an HTTPS API, which is decision T012-D7(b). An HTTPS deployment of the web app (ADR 0001 names Vercel) would be a separate provider account, a founder act and a cost-trigger question; it is not needed for this task and nothing here creates one, and no tunnel or third-party relay is allowed. Unverified until the first device run: that the development build's network rules allow the LAN address (recorded as an assumption, R-012-19).

### 5.3 Session machine and `account.bootstrap` orchestration

A pure reducer `(state, event) => { state, effects }` with an injected `AuthPort` and `AllowedApi` (no React, no native module), so every branch is a unit test.

```mermaid
stateDiagram-v2
  [*] --> Booting
  Booting --> SignedOut: no stored session, or storage unreadable
  Booting --> Ready: session restored (renewed if needed)
  Booting --> OfflineAtLaunch: renewal failed, retryable
  Booting --> SignedOut: renewal refused (reason expired)
  OfflineAtLaunch --> Booting: Retry
  SignedOut --> SigningIn: choose Apple or Google
  SigningIn --> SignedOut: sheet dismissed (no error, nothing stored)
  SigningIn --> SignedOut: provider or Supabase failed (message)
  SigningIn --> SettingUp: provider sign-in succeeded
  SettingUp --> Ready: account.bootstrap succeeded
  SettingUp --> SetupFailed: bootstrap failed (session kept)
  SetupFailed --> SettingUp: Try again
  SetupFailed --> SigningOut: Sign out
  Ready --> NeedsSetup: a read answers FORBIDDEN NO_HOUSEHOLD
  NeedsSetup --> SettingUp: Set up again
  NeedsSetup --> SigningOut: Sign out
  Ready --> SignedOut: refresh refused (reason expired, credentials cleared)
  Ready --> SigningOut: Sign out
  SigningOut --> SignedOut: local purge done (reason signed out)
```

Bootstrap rules: `account.bootstrap` runs after each fresh provider sign-in and on the explicit "Try again" or "Set up again" actions, never on launch or per request (AC1, AC3, AC8, AC10). It is single-flight per sign-in epoch (a counter that increments on every fresh sign-in); a result that arrives for an older epoch (sign-out or a new sign-in meanwhile) is discarded. A failure keeps the session. A relaunch after a failed setup goes straight to the tabs, the first read returns `FORBIDDEN NO_HOUSEHOLD`, and the AC8 screen offers "Set up again", so no persisted "setup pending" flag is needed. An `UNAUTHORIZED` during setup triggers the same single refresh attempt as any call.

### 5.4 API client and error mapping

- `AllowedApi` is the only thing screens see: `account.bootstrap()`, `pantry.list()`, `suggestions.list()`, `shopping.get()` (inputs fixed to the defaults in AC13 and AC15). The final allow-list is these four: `preferences.get` is not needed because `shopping.get` returns the list's `measurementSystem` (Verified in `packages/api/src/shopping.ts`), which resolves the Specification's conditional. Only `src/api/client.ts` may import `@trpc/client`.
- Link: `headers()` supplies `Authorization: Bearer <access token>` from the auth client; the wrapping `fetch` acts on an `UNAUTHORIZED` result (the tRPC error code in the body, not only HTTP 401, because a batch can answer 207): it asks for one shared forced `refreshSession()` and retries once only if a new token was issued. A refusal is terminal (`expired`); a retryable network failure throws a network error, which maps to No connection and never signs the user out.
- Mapping (pure `mapApiError`, tested against real tRPC error shapes from the API test harness): `UNAUTHORIZED` + `SIGNED_OUT` or `SESSION_EXPIRED` to the sign-in states of AC5; `FORBIDDEN` + `NO_HOUSEHOLD` to AC8; a failed request with no HTTP response to AC20; anything else to AC19 with no technical text.

### 5.5 Views, wording, and parity (AC13 to AC17, AC24)

Rows are built by pure view-model functions from API results using domain exports only: `describeStoredQuantity`, `describeUncertainty`, `describeShoppingQuantity`, `describeEquipment`, `hiddenCountLabel`, `DIETARY_TAG_LABELS`, and the equipment and catalog wording constants the web uses. No ranking, filtering, matching, or arithmetic exists in `apps/mobile`. Composition glue that the web keeps inside React components (for example "You entered:", "Package size:", "For {title} ({n} servings)") is duplicated in the view-models; the parity test feeds one fixture to the web's exported pure helpers where they exist and to the mobile view-models and compares the domain-derived strings, and QA lists the remaining deliberate differences (AC24). Moving that glue into `packages/domain` would change web files and is a follow-up candidate, not part of this task (R-012-21).

### 5.6 Accessibility design (AC26 to AC28)

Tokens carry the thresholds: a `touchTarget` of 48 (dp on Android, at least 44 pt on iOS) used as `minHeight` and `minWidth` of every control; text and boundary colors in light and dark are checked by a contrast function in tests (4.5:1 text, 3:1 large text and boundaries); state is never color-only (text plus icon or shape). Components set `accessibilityRole` (`header`, `button`, `alert`, `list`, tab roles from the tab navigator), names, and `selected`, `busy`, and `checked` state; list rows are one accessible element whose label is built by the view-model. Text scaling is the platform default (`allowFontScaling` is never turned off and no maximum multiplier is set; a test fails the build on either). Headings take focus on screen change through a small `focusHeading` helper; loading and error text goes through `announce` (polite for loading, assertive for blocking errors). Reduced motion: no custom animations are added. Manual VoiceOver and TalkBack passes are not run (R8); automated evidence is compensating only and is never reported as a pass of AC28.

## 6. Token storage layout (U5, U6; R-012-11, R-012-12)

Verified: expo-secure-store states no enforced size limit and a historical iOS limit near 2048 bytes; keys may use letters, digits, `.`, `-`, `_`; iOS keychain data can survive uninstall; Android data is in Keystore-encrypted shared preferences, not kept on uninstall, with auto-backup excluded by default.

| Item | Design |
| --- | --- |
| Client | One module-level Supabase client: `storageKey: "sp.auth.v1"`, `flowType: "pkce"`, `autoRefreshToken: true`, `persistSession: true`, `detectSessionInUrl: false` |
| Storage adapter | Implements the three-method storage interface over `expo-secure-store`; every value (the session record and the PKCE verifier) is written in chunks |
| Keys | A finite key space, because the store cannot enumerate keys: `sp.auth.v1.<name>.meta` holds `{ slot, count }` with `slot` 0 or 1; chunks are `sp.auth.v1.<name>.<slot>.<index>` with `index` below 12; `<name>` is the library's own key (`sp.auth.v1`, `sp.auth.v1-code-verifier`). A value above 12 chunks (6144 UTF-16 units) is a write failure that fails the sign-in with a message; it never falls back to another store. All keys use only allowed characters |
| Chunk size | 512 UTF-16 code units (at most 1536 bytes in UTF-8, under the historical 2048) |
| Write order | Write all chunks into the other slot, then the `meta` record, then delete the previous slot's chunks. A crash leaves either the old or the new complete value and at most chunks inside the fixed key space, which purge deletes. A crash-injection test proves it |
| Read | Read `meta`, then its chunks; a missing or unparsable chunk means "absent" and the partial set is deleted. A read that throws (for example the device is locked) is reported as unavailable and nothing is deleted |
| Accessibility option | `WHEN_UNLOCKED_THIS_DEVICE_ONLY`: refresh only happens in the foreground, and tokens must not migrate through device backups |
| User object | Stored with the session (default). The alternative `userStorage` split is documented and not used: a single store keeps Account offline-capable (provider and email come from the session user, never sent to the API). The Google name and picture claims, if present, sit inside this keystore-protected record and are never read by the app |
| Install marker | `sp.auth.v1.install` stores the app's install time; on launch a mismatch (a reinstall that left Keychain data) purges the fixed key space before the library starts. If the install time is unavailable the check is skipped. The semantics of the install-time value on both platforms are Unverified until the first device run |
| Provider hint | `sp.auth.v1.provider` (apple or google), written at sign-in, used only to word the Account screen; removed at sign-out |
| Never | A token, email, or claim in any other store, log, route parameter, analytics event, or fixture. No AsyncStorage, no unencrypted file, no `userStorage` in unprotected storage. A fallback to unprotected storage is a stop (R-012-11) |
| Refresh (U6) | The library deduplicates concurrent refreshes within the client; auto-refresh is started when the app becomes active and stopped when it goes to the background; the only other refresh call is the single-flight one in section 5.4. A normal relaunch renews silently; a retryable failure keeps the session |
| Sign-out | Capture state, call `signOut({ scope: "local" })` with a short timeout (ends this device's session only; the default scope would end the user's web session too), then unconditionally delete every key in the fixed space (both slots times 12 chunks plus `meta`, for each library key, plus the install marker and provider hint), stop auto-refresh, and bump the epoch. Offline: the purge still happens and the app says "Signed out on this device" (AC11) |

## 7. Bundle and server-only separation (AC22, AC23, R-012-5)

Reported from the spike (copy of `main`, not retained): the runtime bundle contains no `drizzle-orm`, `postgres`, `@smartpantry/database`, `@smartpantry/api`, `server-only`, or `node:` module (source-map scan of both platforms); a deliberate runtime import of `@smartpantry/api` makes Metro fail ("node:crypto" from `packages/api/src/cooking.ts`), proving the guard bites; typecheck passes only with the Node types added, because the router type graph reaches server source (errors seen without them: `node:crypto`, `node:fs`, `import.meta.url`, `RequestInit.cache`).

Layers, strongest first, all to be implemented and tested:

1. Lint (`no-restricted-imports`, new `apps/mobile/**` block in `packages/config/eslint.mjs`): `@smartpantry/api` and `@smartpantry/database` may be imported with `import type` only; `drizzle-orm`, `postgres`, `pg`, `server-only`, `next`, `@supabase/ssr`, and `node:*` are forbidden; `@trpc/client` only in `src/api/`, `@supabase/supabase-js` and `expo-secure-store` only in `src/auth/`; `process.env` only for `EXPO_PUBLIC_*`; `allowFontScaling={false}` and `maxFontSizeMultiplier` are forbidden. A fixture file per rule proves the rule fires.
2. TypeScript: `verbatimModuleSyntax` (already in the base config) makes a type-only import explicit; `types` includes `node` only so the router type graph compiles. The lint block bounds that widening.
3. Build gate: the mobile `build` script runs `expo export` for both platforms with a source map, then `scripts/check-bundle.mjs` fails if any module path matches the deny list or if the expected domain sources are absent (so an empty scan cannot pass). It runs in `pnpm build`, hence in CI. A test feeds the checker a fixture map containing a denied path to prove it fails.
4. Native configuration (AC23): `expo config --type introspect` (Reported to run without a native build) is parsed for usage-description keys, Android permissions, and entitlements against an explicit allow-list. The spike shows the base Expo config adds Android storage and overlay permissions, and the secure-store and dev-client plugins add `NSFaceIDUsageDescription` and `NSLocalNetworkUsageDescription`. Implementation sets the plugin options and `blockedPermissions` to remove what is not needed, and anything left that only development builds need (`NSLocalNetworkUsageDescription`, the overlay permission) is listed as an enumerated build-tooling exception in the traceability record, never silently allowed. None of camera, location, contacts, notifications, tracking, or microphone may appear.

## 8. Test tooling, seams, and acceptance-criterion mapping

Tooling (Design): **Jest 30 with `jest-expo` 58** and **`@testing-library/react-native` 14** for everything in `apps/mobile` (Reported: a render test passed; RNTL 14 `render` is asynchronous, so tests `await` it; pnpm reports an unmet `jest@^30` peer from a `jest-expo` dependency (`jest-watch-typeahead`) while `expo install --check` suggests Jest 29.7; both versions ran the spike test, so Implementation pins Jest 30 and records the vendor check exception). Vitest stays for web, domain, API, and database. Vitest for React Native was not evaluated: it needs transforms and mocks Expo does not maintain. No device is needed for any test under `pnpm test`. Simulator and emulator journeys are recorded manual step logs (Maestro was not evaluated and is not required). Commands enter `CLAUDE.md` only after they exist and pass.

Seams: `AuthPort` and `AllowedApi` ports (fakes in tests); a fake secure-store with an injectable failure; an injectable clock; the bearer verifier parameter; `createContextWith` and `makeTrpcHandler` on the server; pure `mapApiError`, view-models, reducer, and token-checker functions.

| AC | Layer and tool | Seam or fixture | Notes |
| --- | --- | --- | --- |
| AC1, AC2, AC3 | Reducer and component tests (Jest); API test (Vitest) | Fake `AuthPort` returning a provider success; fake `AllowedApi`; two real `account.bootstrap` calls through the bearer handler on the test database | Native sheets are not exercised; real runs per the plan (Apple needs paid enrollment, U1) |
| AC4 | Unit test of `account-info` (provider, email, relay, no email); real run recorded | Session-user fixtures including `is_private_email` and a relay address | The web-email link case is vendor behavior, proved only by the real run |
| AC5 | Vitest on `bearer.ts` and the handler; hosted H5, H6 | Unsigned JWT-shaped fixtures (no signing key needed): empty, oversized, malformed, expired-claim; fake verifier for accepted, rejected, deleted-user, session-ended | Replaces "a throwaway signing key": the verifier is the auth server, so CI fakes the verifier, and real expiry is a hosted fact |
| AC6 | Reducer and `api/client` tests; hosted H6 | Fake `fetch` returning 401 then 200; refresh success, retryable failure, terminal refusal | Relaunch-does-not-sign-out is the retryable case |
| AC7 | Vitest through the real handler with PGlite, two households | Bearer tokens mapped to user A and B; the four allowed procedures plus `account.bootstrap` | The existing boundary suite is not re-run per path; the new test proves the resolver feeds it the right id |
| AC8 | Reducer and component test; hosted H8 | `FORBIDDEN NO_HOUSEHOLD` fixture | |
| AC9 | Jest: fetch spy enumerates procedure paths during a full scripted session; static check that `AllowedApi` has exactly four members and that `.mutate(` appears only for `account.bootstrap` | `AllowedApi` | The server stays symmetric by design (ADR 0004, decision 8) |
| AC10 | Component tests per branch | Fake `AuthPort` outcomes: dismissed, provider failure, bootstrap failure | |
| AC11 | Storage and reducer tests; hosted H9 | Fake secure store; fake `signOut` that fails or times out | The ADR expects the old access token to be refused at once; hosted evidence is authoritative |
| AC12 | Jest: storage adapter writes only to the fake secure store; console spy over every flow for token-shaped strings; `package.json` scan for analytics or crash SDKs; repository secret scan | | |
| AC13 to AC17, AC15a | Component and view-model tests with fixtures (zero and non-zero exclusion and equipment-hidden counts, empty pantry, empty list) | Fixtures built from real API return shapes | |
| AC18 to AC21 | Component tests per state; simulator run with a slow server and airplane mode | Controllable fake `AllowedApi` | |
| AC22, AC23 | Build gate and config check (section 7) | | |
| AC24 | Parity test (section 5.5) | Shared fixture | |
| AC25 | Existing web suites unchanged; the cookie path is proved by a test that the cookie resolver runs when no bearer header exists and does not run when one does; hosted H10 | | |
| AC26, AC27 | Component accessibility assertions (roles, names, state), token contrast and target-size tests, no font-scaling opt-out lint; simulator run at the largest text size and dark appearance | Theme tokens | Automated half only; the manual half is R8 |
| AC28 | Recorded as "Not run, risk accepted" | | Never Pass |
| AC29, AC30 | Final diff review, secret scan, `pnpm check`, `pnpm test`, `pnpm build`; simulator and emulator runs; internal install record | | iPhone installation and the Apple real run depend on enrollment (D1) |

### 8.1 QA testability additions (independent QA review, 2026-10-16; binding for Implementation and QA)

| ID | Requirement |
| --- | --- |
| Q1 | Resolver and boundary tests must include: an unsigned fixture whose payload `sub` is B while the fake verifier returns A, expecting only A's data (proves the verifier id is used, never a decoded claim); a bearer user created with `createAuthUser` but never bootstrapped, expecting `FORBIDDEN NO_HOUSEHOLD` and zero rows; household and profile counts unchanged after no-token, malformed, and expired calls; a spy proving the cookie resolver is never called when any `Bearer` header exists; one by-id probe (A's bearer with B's identifier) through the handler. Missing or non-numeric `exp` is `signed-out`; `exp` equal to now is `expired`; multiple or odd `Authorization` values follow the `parseBearer` rules |
| Q2 | Verifier rows: a cache hit makes one call; entries expire at 60 s; eviction at 1000; the 17th concurrent call gets `expired` with no call; a 3 s timeout gives `expired`; a success is never cached |
| Q3 | Sign-in evidence for simulator and emulator runs: a throwaway Google account (and, when enrolled, an Apple identity) supplied by the founder or a designee, with a household seeded through the web by a named person, or the dependent criteria carry the disposition "Not run" in the matrix. No dev-only session injector or auth bypass. Record the commands used to set the largest text size (iOS `xcrun simctl ui <device> content_size accessibility-extra-extra-extra-large`; Android `adb shell settings put system font_scale 2.0`) and dark appearance |
| Q4 | A CI probe against the real route (Playwright request against `next start`, as the existing e2e does): an unsigned expired-claim `Bearer` token expects `UNAUTHORIZED` `SESSION_EXPIRED` (proves `req` plumbing with no vendor call); a junk `Bearer` expects `SIGNED_OUT`; no header and no cookie expects `SIGNED_OUT` |
| Q5 | Adapter-level tests with mocked `expo-*` modules and a stubbed supabase fetch: Apple nonce using a Node-crypto-backed digest asserting hash(raw) is sent to Apple and raw to Supabase; PKCE callback parsing with cancel, failure, and network classes; real supabase-js plus the chunk store plus stub fetch where two concurrent `getSession` calls make one refresh and `signOut` requests `scope=local`; the fake secure store rejects illegal key characters and values over 2048 bytes; AC2 component test that no Apple button renders when unavailable or on Android |
| Q6 | AC24 parity: one shared fixture file plus golden strings produced by rendering the web components in Vitest (existing `vi.mock("@/lib/trpc-client")` pattern) and asserted by the Jest view-model tests; QA lists deliberate differences |
| Q7 | Guard tests: lint rules proved with `ESLint.lintText` on virtual paths in a plain Node test (so no violating fixture file fails `pnpm check`); core `no-restricted-imports` cannot allow type-only imports, so the typed rule `@typescript-eslint/no-restricted-imports` with `allowTypeImports` is used; `process.env` and font-scaling bans use `no-restricted-syntax` selectors; the bundle deny list is enumerated (`drizzle-orm`, `postgres`, `pg`, `server-only`, `@smartpantry/database`, `@smartpantry/api` runtime modules, `packages/database/`, `packages/api/`, `node:` shims, `@supabase/ssr`, `next/`) and matches pnpm virtual-store paths; each of the no-log spy, the allow-list test (a five-member `AllowedApi` must fail), and the native-config checker (a permission-bearing config must fail) has a deliberately failing fixture; AC22's no-business-rule half has an order-preservation test (reversed-score fixture keeps the API order) and a ban on `decimal.js` imports in view-models |
| Q8 | AC23 and AC30: besides the introspected config, record `aapt2 dump permissions` on the emulator APK and `plutil -p` on the simulator `.app` Info.plist; an exact-equality test on bundle identifier, package, scheme, and display name |
| Q9 | AC5 and AC11 pass wording is amended in the task file (see its Gate 3 section): the expected hosted result is rejection at once when sign-out reached the server; acceptance of an ended session's token is a deviation for the Technical Lead and Portfolio PM, not a pass |
| Q10 | Hosted order and scope: H13 first (read the project setting; if `signInAnonymously` is used, count and delete the created user); users A and B (households), C (deleted-user probe), D (signed in, never bootstrapped); H10 runs before H9 ends A's session; the exact before and after counts cover auth users, identities, sessions, `user_profiles`, `households`, `household_members`, `preference_profiles`, `storage_locations`, and every table the probes seed; H6(b) starts first and finishes after the other probes but before H11, recording `exp` minus `iat`; the offline H9 variant is observational (the script cannot block the app's network) and the app code is covered by the Q5 adapter test; H12 expected keys, Google: `iss, sub, name, full_name, picture, avatar_url, provider_id, email, email_verified`; Apple: `iss, sub, provider_id, email, email_verified, is_private_email`, plus `auth_time` or `transfer_sub` when present, run by the Release Manager with the service credential from its own secret store, and any other key is reported to the founder; real-sign-in identities and their households get their own cleanup record (deleted by the Release Manager only with the identity owner's agreement, otherwise listed as retained); H3 seeding adds one equipment-gated recipe so `equipmentHiddenCount` is non-zero; H2 and H3 token acquisition follows the existing Q-TESTACCT method |
| Q11 | Disposition table below |
| Q13, Q14 | Component rows for AC5 and AC6 app messages (credential removed, no content shown after terminal refusal); the log spy also seeds a sentinel email and sentinel item names; a named repeatable secret-scan command and pattern set is recorded at Implementation; lint bans AsyncStorage and hard-coded colors outside the theme; a rendered-tree assertion that no write control exists; target-size and contrast tests enumerate every interactive node and every color pair in use; announcement tests assert the `announce` helper call with its priority (a live region is Android only); AC15a fixtures cover `exclusionCount` above zero with `hiddenCount` of zero and above zero |

Disposition when evidence cannot be produced (Q11):

| Item | Owner and gate | If not run |
| --- | --- | --- |
| Real Google sign-in, the AC4 web-email link case, H12 | Founder or designee, Gate 6, after T012-D6 and T012-D7 | AC1, AC4 recorded "Not run"; Closure blocked unless the founder accepts the risk in writing as a numbered risk. The AC4 case needs a web account whose verified email equals a Google account someone controls; the founder or designee names it |
| Real Apple sign-in, iPhone install (AC2, AC30) | Founder enrollment (D1, U1), Gate 6 | Split to 012b per S2, or founder-accepted numbered risk; never a pass |
| Install-time semantics, URL polyfill need, Hermes storage behavior, Face ID plugin option, LAN reachability (R-012-19), Apple nonce claim | Client Engineer at first simulator or device run, Gate 4; QA reviews at Gate 5 | Recorded Unverified with the reason; Closure blocked for any that affects an AC |
| Reported spike results (Jest peer, Jest importing `@smartpantry/domain`, `tsc` needing Node types, Metro bundle, introspect) | Client Engineer, exit criterion of Implementation step 2 | Step 2 does not close until re-proved |

CI impact: `pnpm install` gains the Expo dependency tree (a 19 s warm install in the spike; a cold CI install will be longer); `pnpm build` gains about 12 s for the two-platform export (warm); Playwright is unchanged. The workflow sets `EXPO_NO_TELEMETRY=1` and `CI=1`; the job has a 15-minute limit with Playwright included, so Implementation measures cold install plus export and raises the limit only with the Technical Lead's note; the turbo `build` outputs gain the mobile export directory.

Hosted verification (plan section 3, amended): run through HTTP against a local server process of `apps/web` connected to hosted development (the same arrangement Task 011 used), with Q-TESTACCT identities. The expired-token step has two parts: a token whose session was ended by sign-out (immediate), and a held token that is allowed to expire naturally (the project's access-token lifetime, one hour by default, started early and recorded). New step H13 confirms anonymous sign-ins are disabled in the hosted development project (an anonymous token would resolve to `active` on both paths). New step H12 records the auth service's stored metadata keys for the test identity (names only, never values) so U7 is observed rather than assumed.

## 9. Unresolved vendor constraints U1 to U7 (and new items)

| ID | Resolution | Status |
| --- | --- | --- |
| U1 Apple capability and paid membership | Unchanged: assumed paid; the founder's enrollment (D1 b) is the confirming act. Until then Apple code is built and tested with fakes and no real Apple run is claimed. Supabase's page, as recorded in the Specification, also lists an Expo Go exception for Apple sign-in; it may speed development loops but never counts as evidence for AC2 or AC30, which need the approved bundle identifier | Open by design; S2 stays available |
| U2 Google publishing verification | Unchanged: internal use stays in Testing status; revisit at any public release (D12) | Open, not in scope |
| U3 Nonce handling | **Apple:** a random raw nonce is generated, its SHA-256 hex goes to Apple, the raw value to `signInWithIdToken`; the Auth server compares the hash with the token claim (vendor source `token_oidc.go`; if neither side sends a nonce the check passes, so the client must always send one). **Google:** the Supabase PKCE authorization-code flow (system browser, `pantryinternal://auth-callback`), so the app handles no Google ID token and the nonce check is not involved; PKCE binds the code to the app instance that started the flow (code valid 5 minutes, single use, Supabase PKCE page). The free native Google library has no nonce option (paid licence feature) and "Skip nonce check" is provider-wide, so both were rejected. Skipping a nonce check is never used. Unverified until the first real runs: that the Apple token carries the nonce claim as read | Resolved in design; confirmed at the first real sign-in |
| U4 Disabling automatic linking | Not possible as far as the sources show; D3 option (a) matches vendor behavior: same verified email links. Apple's token path marks the email verified unconditionally (vendor source `apple.go`/`oidc.go`); a relay address never equals a web email, so it yields a separate account, as D3 says. The Account screen derives the "separate account" note from relay or missing email | Resolved in design; the web-email link case is confirmed at the first real run (AC4). If observed behavior differs, stop and escalate once (D3) |
| U5 Value size | Chunked layout (section 6) | Resolved in design |
| U6 Refresh reuse | One client, deduplicated refresh by the library, foreground-only auto-refresh, one single-flight 401 handler (section 6) | Resolved in design; relaunch test |
| **U7 Vendor-side identity metadata** | **Determined from vendor source (read 2026-10-16), not yet observed on a live token.** Google: Supabase always requests the `email` and `profile` scopes in its authorization-code flow and cannot remove them; with an ID token it copies `name`, `full_name`, `picture`, and `avatar_url` into user metadata, and these ride in the access token's `user_metadata` claim. The native Google library also defaults to email plus profile. So with Google, the auth service will hold the name and profile-picture URL. Apple (ID-token path): no name or picture from the token; email, the private-email flag, `auth_time`, and a transfer subject are stored; Apple's name arrives only through a separate first-authorization payload the app does not request or send. The app never reads, shows, copies, logs, or forwards any of it; the application database still stores only the auth user id | **Founder boundary: new decision T012-D6** |
| U8 (new, also in the task file and plan by reference) API reachability from a physical device | Default: same-network development build over cleartext to the developer machine; HTTPS deployment is a separate founder act and not required here (section 5.2) | Unverified until the first device run (R-012-19) |

### T012-D6 (new, founder decision; recommended: accept)

| Field | Content |
| --- | --- |
| Why it needs the founder | The Specification set the identity minimum to the user id and email and stated that if the auth vendor stores more than email, that is disclosed to the founder before any real sign-in run (S5, Privacy: new personal data at a third party). The vendor source shows it will for Google |
| Facts | The auth service (Supabase, already the approved auth vendor) will store the Google account's display name and profile-picture URL, the same data any Supabase Google sign-in stores. It cannot be reduced by app configuration. Nothing is added to the application database or API, and nothing is shown or logged by the app. The web (magic link only) stores email only today |
| Options | (a) Accept vendor-side storage for Google; correct the sign-in wording to say so; verify the stored metadata keys on the first real run (H12). (b) Defer Google sign-in: a first release with Apple only (needs the paid enrollment first; effectively S2 with Apple first). (c) Accept (a) and add a later follow-up to evaluate clearing the stored fields (no mechanism exists in the sources read; not promised) |
| Recommended | (a). US$0, reversible (deleting the auth user removes the record), no application-data change, consistent with the approved vendor |
| What waits | Only the Google console setup and any real Google sign-in. Implementation, mocks, Apple work, tests, and the bearer path do not wait. The Portfolio PM may still choose to hold Implementation authorization until the founder answers |
| Wording correction proposed | Sign-in text from "This app does not request or keep your name." to "Signing in shares your email with our sign-in service. With Google, your name and profile photo link are also shared with that service; this app never shows, copies, or stores them." The privacy table row for name and photo in the Specification is amended the same way once D6 is answered |

### T012-D7 (new, founder decision, with ADR 0004 and T012-D6; recommended: (a))

| Field | Content |
| --- | --- |
| Why it needs the founder | (1) Google sign-in moves from the native multi-client flow in the founder-approved D2 checklist to the Supabase PKCE browser flow (T012-A3): different console steps (one Web client, Supabase callback registered at Google, one Supabase redirect entry), no new provider, cost, or term. (2) Physical-device runs need either cleartext LAN transport for test identities only or an HTTPS deployment, which is a provider account and a cost-trigger question (ADR 0001 names Vercel) |
| Options | (a) Approve the PKCE browser flow and the reduced checklist; physical-device runs use cleartext LAN with test identities only, real sign-ins run on simulator and emulator; no deployment. (b) As (a), plus authorize a separate decision to deploy an HTTPS development web app later (not decided here). (c) Keep the native Google library: needs a paid licence for a nonce or a provider-wide Skip nonce check, and the three-client checklist |
| Recommended | (a). US$0, no new account, smaller founder setup |
| What waits | Google console setup and any physical-device real sign-in. Not Implementation with mocks |

## 10. S4 determination, split triggers, locks

- **S4 determination: the bearer-token path and ADR 0004 fit Task 012; no preceding task.** Reasons: the server change is small and local (about five files in `apps/web`, no shared package, no schema, no new procedure), it reuses the session shape and the existing authorization chain, its hosted profile is a probe script over a local server, and it is reviewable on its own because Implementation lands it as the first, separately reviewed commit series (server path, its tests, and the hosted probe script) before any client code. The ADR carries the founder's review. S4 re-arms and the token path becomes a preceding Task 012a if any of these happens: the server diff needs any file under `packages/api`, `packages/domain`, or `packages/database`, any `Context` or `SessionState` change, any database read or write, a new environment secret, or an Auth project setting that the server code depends on or that an agent (not the founder's dashboard steps) must change; the server-side production code exceeds roughly 250 lines excluding tests; the founder rejects ADR 0004 and asks for a different mechanism; or the client grows beyond the three destinations, any write flow, offline storage, or push.
- S1: not triggered (section 4). S2: armed by D1 (b) until enrollment. S3: not triggered (the four reads return what AC13 to AC17 need; per-ingredient detail stays on the web by AC15). S5: fires for U7 as the disclosure above. S6: unchanged.
- Locks: see section 4. No lock row is added to `delivery/status.md`.

## 11. Risks (new and carried)

New (numbering continues from R-012-14):

| ID | Risk | Impact | Mitigation |
| --- | --- | --- | --- |
| R-012-15 | A stolen mobile access token has the full power of a signed-in web session for its remaining life | Medium | Secure storage, this-device-only keychain class, `scope: "local"` sign-out, session check at every request (revocation is immediate only when the sign-out request reached the server; to be proved at H9 with an offline variant), no server allow-list yet (revisit at the first write slice) |
| R-012-16 | Google name and picture URL stored by the auth service (U7) | Medium | T012-D6; the app never reads them; H12 records the stored keys |
| R-012-17 | Auth vendor outage or latency makes bearer requests report `expired` | Medium | Client single refresh then No connection, never a forced sign-out; web path has the same dependency |
| R-012-18 | Expo SDK and React Native toolchain churn (SDK 58 pinned; Jest peer mismatch; larger install and CI time) | Low to Medium | Pin with `expo install`; record the Jest exception; bundle check in CI |
| R-012-19 | A physical device may not reach the developer machine's HTTP API under the build's network rules; iOS Local Network prompt in development builds | Medium | Simulator and emulator runs first; documented assumption; HTTPS deployment is a separate founder decision if needed |
| R-012-20 | The router type graph forces Node types into the mobile type check | Low | Lint bans `node:*` and non-public env; bundle gate |
| R-012-21 | Wording glue is duplicated between web components and mobile view-models | Low to Medium | Parity test on domain-derived strings; deliberate-difference list; follow-up to move glue into `packages/domain` |

Carried unchanged: R-012-1 to R-012-14, R1 to R8 (R6 and R8: manual VoiceOver and TalkBack not run, accepted, not passes; R7: transaction-mode pooler untested), `H-R1-3`, L-010-1, L-011-1 to L-011-4. R-012-1 is reduced by this design but not closed: it closes only with the hosted bearer evidence.

## 12. Amendments to the approved Specification (recorded here; none changes scope, cost, or the founder's approved decisions)

| # | Amendment | Where applied |
| --- | --- | --- |
| T012-A1 | Allow-list is exactly four procedures; `preferences.get` is not used (`shopping.get` carries `measurementSystem`) | This note; AC9 evidence |
| T012-A2 | The AC5 and AC11 residual access-token window is expected to close (session check at the auth server); hosted evidence decides | ADR 0004; plan section 3 |
| T012-A3 | Google uses the PKCE browser flow; the plan section 6 Google steps are reduced and one Supabase redirect step is added (plan addendum 6a). No new provider, cost, or term; needs the Portfolio PM's acknowledgement because the founder-approved checklist text changes | Plan addendum |
| T012-A4 | Sign-in wording and the privacy row for name and photo, pending T012-D6 | Section 9 |
| T012-A5 | Plan section 1 "throwaway signing key" replaced by a fake verifier and unsigned fixtures; plan H3 seeding and H6 method refined; new H12 | Plan addendum |
| T012-A6 | AC23 evidence is the introspected native configuration with enumerated development-tooling exceptions | Section 7 |
| T012-A7 | Portrait is locked and recorded | Section 5.2 |
| T012-A8 | An install marker purges credentials that survive an iOS reinstall | Section 6 |

## 13. Implementation order (for the authorization package)

1. Server slice (first, separately reviewed): `bearer.ts`, `bearer-server.ts`, `trpc-context.ts`, `trpc-handler.ts`, the route change, tests (resolver table, no-log spy, full-chain with PGlite for A and B, cookie path unchanged), and the hosted probe script. Technical Lead review of this slice before any client code is merged into the branch.
2. Mobile scaffold: workspace package, Expo config, lint block, `pnpm check` and `pnpm build` green with the bundle gate, an empty shell. Exit criterion: re-prove the Reported spike results (section 8.1, Q11).
3. Auth: secure chunk store, client, providers, session machine, with fakes.
4. API client and the three read screens with all states; accessibility tokens and tests.
5. Docs, `CLAUDE.md` commands (after they exist and pass), README sentence, traceability.

## 14. Implementation authorization package (exact)

**Recorded 2026-10-16: authorized.** The founder explicitly accepted ADR 0004 exactly as proposed, approved T012-D6 and T012-D7 exactly as recommended (option (a) each), and authorized Task 012 Implementation under this reviewed design, the Portfolio PM's relay recording it. Prerequisites 1 and 3 below are met; prerequisite 2 (acknowledgement of T012-A1 to T012-A8) is covered by the same instruction. Everything below stays binding. The text that follows is the package as authorized.

The Portfolio PM is asked to authorize Implementation of Task 012 on these terms. Nothing here is authorized until the PM and, for the ADR, the founder record it.

- **Prerequisites to record first:** (1) founder review and explicit acceptance of ADR 0004 (status Accepted); (2) the PM's acknowledgement of amendments T012-A1 to T012-A8, in particular T012-A3; (3) T012-D6 and T012-D7 answered by the founder (Technical Lead review recommends the Portfolio PM not authorize Implementation before they are; if the Portfolio PM chooses to authorize earlier, both stay conditions on real Google sign-in and physical-device runs, and D6 option (b) or D7 option (c) would restructure the task).
- **Scope:** `apps/mobile` (new), `apps/web` bearer path and tests (files in section 3.1), `packages/config` ESLint block, `turbo.json` outputs, `.github/workflows/ci.yml` (environment variables and the timeout note), the mobile Jest config, CI environment variables, `pnpm-lock.yaml`, `CLAUDE.md` commands after they pass, `apps/mobile/README.md`, docs. Nothing else.
- **Locks:** migration none (0011 unreserved); API contract owner none; non-schema slot held by Task 012.
- **Classification:** no migration; no new privileged writer; every effect in section 4 is N/A, none Class A or B. Any migration, table, grant, policy, or change under `packages/api`, `packages/domain`, or `packages/database` stops the work (S1) and returns to the founder.
- **Stop conditions:** S1 to S6 as written, plus the S4 re-arm list in section 10; a hosted result that contradicts ADR 0004 (for example a signed-out token still accepted); a fallback to unprotected token storage; any new paid service, provider account, or accepted term; a real person's token over cleartext, or any tunnel or relay; any observed identity data beyond U7's recorded keys; a failed gate or red CI.
- **Evidence required:** local `pnpm check`, `pnpm test`, `pnpm build`, and the web Playwright run unchanged; the AC matrix in section 8 with test names; the server slice reviewed first; the two Independent reviews (Technical Lead on code, QA on evidence) by sessions that did not write the code; the hosted bearer probes H1 to H13 with exact cleanup counts; simulator and emulator step logs; secret scan; the Closure items of `delivery/phase-gates.md`.
- **Founder-only acts that follow (not agent tasks):** enrolling in the Apple Developer Program and accepting its terms; creating the Google Cloud project, the Apple identifiers, and the Supabase provider and redirect settings per the plan checklist; the first real Apple and Google sign-ins or designating who runs them.
- **Not authorized:** store submission, public build, push or analytics, any write flow, camera scanning, offline cache (Task 013), HTTPS deployment, or a hosted migration.

## 15. Spike record (throwaway, not committed)

A copy of `packages/{domain,api,database,config}` from `main` plus a new `apps/mobile` was created outside the repository on 2026-10-16 and discarded with the scratch area. Facts relied on: package versions at that date (expo 58.0.12, react-native 0.88.0, react 19.3.0 expected, jest-expo 58.0.11, RNTL 14.1.0, supabase-js 2.118.0, @trpc/client 11.19.0, React Navigation 7.x); `expo export` for both platforms succeeded; the source-map scan found zero denied modules and the domain sources present; the negative import failed the bundle; `tsc` passed with Node types and failed without them; one Jest render test passed; `expo config --type introspect` ran headlessly. Not exercised: any native build, simulator run, real sign-in, `react-native-url-polyfill` need, Hermes behavior of the storage adapter, or the secure-store plugin's Face ID option. Those are Implementation checks, each named above.
