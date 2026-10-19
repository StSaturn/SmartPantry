# Mobile application

Expo SDK 58 (React Native 0.88) client for Smart Pantry: sign in with Apple or Google, then read-only
Pantry, Suggestions, and Shopping list through the same typed API as the web. Internal builds only
(`Pantry (internal)`, `io.github.stsaturn.pantry.internal`, scheme `pantryinternal`).

Design: `docs/tasks/012-design-architecture.md`. Token path: `docs/decisions/0004-mobile-bearer-token-authentication.md`.
Business rules stay in `packages/domain`; this app imports the router type only (`import type`), never server code.

## Commands (from the repository root)

- `pnpm --filter @smartpantry/mobile test`: Jest (jest-expo, React Native Testing Library); no device needed
- `pnpm --filter @smartpantry/mobile typecheck`
- `pnpm --filter @smartpantry/mobile build`: two-platform `expo export` with source maps, then the bundle-graph gate
  (no server-only module may reach the bundle) and the native-configuration gate (permissions, entitlements, identifiers)
- `node apps/mobile/scripts/check-merged-manifest.mjs <app-release.apk>`: release step for a built Android APK (needs the
  Android SDK, so it is not part of `pnpm build`): fails if the merged manifest, which includes library manifests, holds any
  permission other than `INTERNET` and the app's own `DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`
- `node apps/mobile/scripts/check-merged-manifest.mjs <app-release.apk>` also checks the merged manifest's providers and
  `<queries>` (Task 013; Not run until a build exists)
- `node apps/mobile/scripts/secret-scan.mjs`: the named, repeatable secret scan (patterns in `scripts/secret-patterns.cjs`)

## Saved data (Task 013)

The last successful Pantry and Shopping list loads are kept on this device, read-only, and shown only when a live load
fails or at an offline launch, always under a "Saved on this device" banner with its age. Rules, in short:

- At most 7 days from that view's last successful load (exactly 7 days is still shown, 7 days plus 1 ms is purged), at
  most 1 MiB per view; Suggestions and every write are never saved or queued.
- Files are AES-256-GCM sealed in `Paths.cache/sp-cache-v1/` (excluded from backup by the platforms); the key and
  one-way user and household tags live in one secure-store item (`sp.auth.v1.binding`) written at `account.bootstrap` only.
- Purged on sign-out, a session ending, a refused renewal, `NO_HOUSEHOLD`, a server-refused renewed token
  (`SessionRejectedError`; the session itself is kept), another user or household, and after 7 days. Nothing is shown unless
  the stored user and the binding match; an unreadable identity hides but purges nothing.
- Code: `src/cache/` (ports, pure policy, codec, sealed store, service), `src/features/use-saved-resource.ts`.
  `expo-file-system` is imported only by `src/cache/native-bindings.ts`.
- Not run (needs a real signed-in session, a device or a build): an offline relaunch on a device, backup exclusion on a
  device, native file and AES behavior, VoiceOver and TalkBack, the merged-manifest provider/queries check on a built APK.
  All automated evidence uses fake ports and a fake clock and is unit/component/configuration evidence, not device evidence.

## Configuration

Copy the three `EXPO_PUBLIC_*` names from `.env.example` into a local, git-ignored environment. They are public values.
The app refuses to send a token to an `http` address that is not the developer machine itself; a real person's
sign-in must never cross a LAN in cleartext.

## Running on a simulator or emulator

Needs the iOS Simulator runtime or the Android SDK (neither is installed by this repository), then a development build
(`expo run:ios` or `expo run:android`) against a local `apps/web` server. Real Apple and Google sign-in additionally need
the founder's provider setup (`docs/tasks/012-test-and-verification-plan.md`, sections 6 and 7.3). No auth bypass or
session injector exists.
