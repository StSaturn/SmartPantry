# 0005: Mobile offline cache storage and user/household binding

- Status: **Accepted** 2026-10-19 by the Portfolio PM under the standing delegation, for the already approved semantics (founder decisions T013-D1 and T013-D2; Portfolio PM privacy ruling that the persisted binding record is not a privacy expansion, including its retention on `READ_DENIED`). Proposed 2026-10-18; slice 013a merged 2026-10-19 (PR #34, `759631121a9e0caa889d06d73236ed21678eac79`). Acceptance is of this decision record only: it does not close Task 013, authorize 013b beyond its own go, or authorize any release.
- Date: 2026-10-18
- Owners: Technical Lead (Task 013 Design author); Client Engineer (implementation)
- Task: `../tasks/013-mobile-offline-read-cache.md` (Design sections 3, 4, 5; decisions T013-D14 to T013-D21). Privacy ruling: the Portfolio PM audit of Gate 3 judged the persisted binding record not a privacy expansion.

## Context

Founder decisions T013-D1 and T013-D2 allow a read-only copy of the last pantry and shopping list to be shown when the app cannot reach the server, for at most 7 days, only for a matching user and household. `pantry.list` and `shopping.get` carry no household id, `account.bootstrap` is the only server-confirmed source of it and does not run on a launch from a stored session, and an offline launch cannot ask the server who the user is.

## Decision

1. **Storage.** One sealed file per view (`pantry.snap`, `shopping.snap`) in `Paths.cache/sp-cache-v1/` through `expo-file-system` (an Expo SDK package, direct dependency). The cache directory is documented as excluded from backup on iOS and Android; the OS may evict it, which is indistinguishable from "never saved".
2. **Encryption.** Each file is one AES-256-GCM blob (`expo-crypto`), associated data `sp.cache.v1|view|userTag|householdTag`. The 256-bit key exists only in the binding record.
3. **Binding record.** One plain secure-store item `sp.auth.v1.binding` holding SHA-256 tags of the user id and household id and the base64 key. Written only when `account.bootstrap` succeeds (the household id is server-confirmed), by `SavedDataService.bind`, which compares with any earlier record: a different user or household removes every snapshot and rotates the key. Deleted by every credential purge (`purgeAll`), which crypto-shreds any leftover ciphertext.
4. **User identity offline.** `AuthPort.localIdentity()` reads `user.id` from the auth library's stored session record with a read-only chunk peek (no token, no email, no deletion, no server call). Any problem returns `null` and the cache shows nothing without purging; only a provable tag mismatch purges.
5. **Bounds.** 7 days exactly (an injected clock; 7 d eligible, +1 ms expired; more than 5 minutes backwards is untrusted), 1 MiB per snapshot, two snapshots per device.
6. **Purge scopes.** `all` (snapshot files, the binding record and the key) on every credential-ending path including a refused restore (`RESTORED` expired) and sign-out; `snapshots` (snapshot files only) on a server-refused renewed token and on `NO_HOUSEHOLD`.
7. **`READ_DENIED` (T013-D21; Portfolio PM superseding clarification of Design section 3.4).** The session is kept (Task 012). Only the snapshot files are purged (scope `snapshots`). The binding record and the cache key are **retained** until a credential or session purge (scope `all`) or until the next `account.bootstrap` compares the household and finds a different one. The binding is not purged on `READ_DENIED`. The Portfolio PM ruled this retained, session-bounded record (one-way tags of identifiers already on the device plus the cache key) is not a privacy expansion: no raw identifiers, no logging, no transmission, no new authorization surface.
8. **Slice scope (updated at Closure).** Slice 013a (merged as `759631121a9e0caa889d06d73236ed21678eac79`) built and unit-tested the store, the binding and the lifecycle only. Slice 013b (merged as `319ab6275ae609a47d689688d94fc8aeaaa8bc47`) saves a snapshot after each displayable success and shows saved views and the offline-launch tabs read-only. No semantic change to this decision; Status stays Accepted.

## Consequences

- Better: no server, schema or API change; offline reading works for a matched user for at most a week; purge is enforceable cryptographically.
- Harder: a persisted secret (the key) now lives as long as the session, not the 7-day snapshots; a device upgraded from a Task 012 build has no binding until its next sign-in (R-013-16); rooted or jailbroken devices and the unlocked app can read the data (R-013-17); native AES, file behavior and backup exclusion are unproven on a device (Not run).
- Must follow: a device inspection of backup exclusion and a real signed-in offline run when provider setup exists; the merged-manifest provider/queries check on the first built APK.

## Alternatives considered

- `expo-secure-store` for the payload: 1 MiB payloads against a 12-chunk key space; rejected.
- `expo-sqlite` with encryption: SQLCipher needs a config plugin build option (native configuration churn, T013-S6); rejected.
- Community AsyncStorage: third-party native module, unencrypted, lint-forbidden; rejected.
- Files in the document directory: included in backups by default; rejected.
- Decoding the access token for the user id: parses a token the app must not parse for identity (ADR 0004 spirit) and tells nothing more than `user.id`; rejected.
