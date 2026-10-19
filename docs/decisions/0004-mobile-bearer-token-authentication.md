# 0004: Mobile bearer-token authentication for the typed API

- Status: Accepted (2026-10-16, founder; see "Review and acceptance")
- Date: 2026-10-16
- Owners: Technical Lead (author, Task 012 Design/Architecture); Founder (approver; a new ADR is a material architecture decision under `delivery/team-charter.md`)
- Task: `../tasks/012-mobile-client-foundation.md`; full design and test mapping: `../tasks/012-design-architecture.md`
- Number: 0003 stays earmarked for Task 015 (`../delivery/phase-2-plan.md`); this record takes 0004.

## Context

The API (`packages/api`, served from `apps/web` at `/api/trpc`) never sees a credential. `apps/web/lib/trpc-context.ts` builds a `Context` whose `session` is a `SessionState` (`signed-out`, `expired`, or `active` with `authUserId`), resolved from Supabase cookies in `apps/web/lib/auth/server.ts` with `getUser()` (a call to the auth server, not a local decode). Everything downstream trusts that one value: `authedProcedure` calls `withUserScope(db, authUserId, ...)`, which sets the database role `authenticated` and the claim `sub` on a privileged connection, and `householdProcedure` resolves the household from the same id. The correctness of session resolution is therefore the whole identity boundary; a wrong user id here is a cross-household leak.

A native app cannot use those cookies. It needs a way to present its Supabase access token to the same endpoint (Task 012 risk R-012-1, Critical). ADR 0001 already fixed Supabase Auth, tRPC served from `apps/web`, "web and mobile use the same typed client", and Apple and Google sign-in with mobile (D10). Task 012 boundary guards require that `Context`, `SessionState`, every router input and output, the schema, grants, and row security stay unchanged (split trigger S1).

## Decision

1. **Transport.** The mobile client sends `Authorization: Bearer <Supabase access token>` to the existing `/api/trpc` endpoint. No new endpoint, no new procedure, no new credential type.
2. **Resolution lives only in `apps/web` context construction.** The route handler passes the request to context creation. A new pure module (`apps/web/lib/auth/bearer.ts`) turns the header into a `SessionState`; a server-only module builds the vendor verifier. `Context`, `SessionState`, and `packages/api` are untouched.
3. **Verification is by the auth server, never by decode-and-trust.** The token is verified with the Supabase Auth server (`auth.getUser(jwt)` on a stateless client: no persisted session, no refresh, no URL detection), exactly as the cookie path already does. The Auth server loads the user and, when the token carries a `session_id`, the session row on every call and refuses a missing user or session (vendor source `internal/api/auth.go`, `middleware`, and the `/user` route group behind `requireAuthentication`, read 2026-10-16). The id used for `withUserScope` is the id in that response, never a value decoded locally. A local check may only reject (shape, size, expiry claim); it can never grant.
4. **Resolution table** (the only new behavior):

   | Request                                                                                                | Resulting `SessionState`                                                          |
   | ------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------- |
   | No `Authorization` header, or a scheme other than `Bearer`                                             | The cookie path runs exactly as today                                             |
   | `Bearer` with an empty, oversized (over 4096 characters), or non-JWT-shaped token                      | `signed-out`, no vendor call                                                      |
   | `Bearer` with a well-formed token whose `exp` claim is in the past                                     | `expired`, no vendor call (a local reject cannot grant access)                    |
   | `Bearer` with a well-formed, unexpired token the auth server rejects, or the call fails for any reason | `expired` (same as the cookie path, which maps every verifier error to `expired`) |
   | `Bearer` token the auth server accepts                                                                 | `active` with the returned user id                                                |

   When a `Bearer` header is present it is the only credential considered: cookies are neither read nor merged, so a request can never mix identities. The header value is never logged.

5. **Mobile session management.** The app holds one Supabase JS client with `flowType: "pkce"`, one refresh path (deduplicated in the library; auto-refresh only while the app is foregrounded), and tokens only in platform-secure storage (iOS Keychain, Android Keystore-backed storage) in a chunked layout, never in unprotected storage. Details and rationale: design note sections 5 and 6.
6. **Sign-in mechanisms.** Apple: the native sheet (`expo-apple-authentication`) with a nonce, exchanged through `signInWithIdToken`; the server compares the SHA-256 hex of the raw nonce to the token's nonce claim (vendor source `token_oidc.go`, read 2026-10-16). Google: the Supabase authorization-code flow with PKCE in the system browser session (`expo-web-browser`), so the app never handles a Google ID token and no nonce question arises. The free native Google library has no nonce option (its README lists "custom nonce support" as a paid-licence feature); that route would need either a paid licence or Supabase's provider-wide "Skip nonce check", and is rejected.
7. **Sign-out ends only this device's session** (`signOut({ scope: "local" })`), then purges local storage whatever the network result. The default scope would end the user's sessions on every device, including the web.
8. **No server-side procedure allow-list for bearer callers.** A bearer caller is the same user with the same authority as a cookie caller. The read-only first release is enforced in the client (allow-list test, AC9), not by a second authorization table on the server.

## Consequences

- One authorization path. After resolution a bearer request is indistinguishable from a cookie request; all existing household, anonymous-denial, and row-security tests apply unchanged, and the new tests prove the resolver (design note section 8).
- Sign-out (when the sign-out request reaches the server; an offline sign-out only purges the device) and user deletion take effect on the next request, not after the one-hour access-token lifetime, because the auth server checks the session and user each time. The Specification allowed for a residual window (AC5, AC11); this decision is expected to close it. Hosted evidence must show it (H5, H9). If the observed behavior differs, this ADR's claim is wrong and the Technical Lead and Portfolio PM decide before Closure.
- Cost: one auth-server round trip per tRPC request batch from the mobile path (the cookie path already pays it). Availability is coupled to the auth vendor; an outage looks like an expired session and the client's single refresh attempt then reports "No connection", never a forced sign-out.
- The access token carries the user's `user_metadata` claims. Because Google sign-in through Supabase always requests the `profile` scope (vendor source `google.go`), the user's Google name and picture URL are expected to be stored by the auth service and to ride in the token. This is a privacy disclosure (T012-D6 in the task file), not something the app can switch off. The server never logs or stores the header.
- A stolen mobile token has the same power as a stolen web cookie until its session ends or the access token expires (one hour). Accepted (R-012-15); mitigated by secure storage, single-device sign-out, and immediate revocation.
- No database effect: no migration, table, grant, row-security change, or new privileged writer. Migration 0011 stays unreserved. No API contract owner is needed.
- Harder: the mobile client depends on the Expo and React Native toolchain, and the router type graph pulls server source into the mobile type check (needs the Node types, bounded by lint rules).

## Alternatives considered

- **Local JWT verification (`getClaims`, JWKS).** Faster and removes the per-request vendor call, but a token for a signed-out session or a deleted user stays valid until it expires (vendor sessions page). Rejected for Task 012 because it reopens the AC11 window and the hosted project's signing-key mode is not recorded in the repository. Revisit if latency or availability coupling hurts; it would be a change to this ADR.
- **Our own token or API-key issuance and a session table.** A second credential system and a schema change (household boundary neighbourhood, Class B territory). Rejected.
- **A cookie in a webview or a custom cookie header from the app.** Fights the platform keystore requirement and the cookie library's assumptions. Rejected.
- **A separate API gateway or edge function for mobile.** A second deployable and a second authorization implementation. Rejected.
- **A server allow-list of procedures for bearer callers.** A second table to keep in step with every later mobile slice, enforceable only by path and not a substitute for the household boundary. Rejected for now; revisit with the first mobile write slice.
- **Implicit OAuth flow (tokens in the redirect URL) or the native Google library with Skip nonce check.** Tokens through a custom-scheme redirect, or a provider-wide weakening of replay protection. Rejected in favor of PKCE.
- **Paying for the native Google library licence to get a nonce.** A new paid service (founder-only under the cost trigger) for no benefit over PKCE. Rejected.
- **Splitting the token path into a preceding task (S4).** Considered and not required: the server change is small and reuses the existing session shape. The split trigger stays armed; see the S4 determination in the design note.

## Review and acceptance

Proposed 2026-10-16 by the Technical Lead; independent Technical Lead design review and QA testability review passed with changes, all corrected. Accepted 2026-10-16 by the founder, exactly as proposed, together with T012-D6 and T012-D7 (accept as recommended). Recorded in `../delivery/status.md` and `../tasks/012-mobile-client-foundation.md`. Implementation is authorized under the reviewed design; any departure (split trigger S1 to S6, S4 re-arm conditions in the design note section 10, or a hosted result that contradicts decision 3) returns to the Technical Lead and the founder.
