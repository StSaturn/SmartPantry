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
- `node apps/mobile/scripts/secret-scan.mjs`: the named, repeatable secret scan (patterns in `scripts/secret-patterns.cjs`)

## Configuration

Copy the three `EXPO_PUBLIC_*` names from `.env.example` into a local, git-ignored environment. They are public values.
The app refuses to send a token to an `http` address that is not the developer machine itself; a real person's
sign-in must never cross a LAN in cleartext.

## Running on a simulator or emulator

Needs the iOS Simulator runtime or the Android SDK (neither is installed by this repository), then a development build
(`expo run:ios` or `expo run:android`) against a local `apps/web` server. Real Apple and Google sign-in additionally need
the founder's provider setup (`docs/tasks/012-test-and-verification-plan.md`, sections 6 and 7.3). No auth bypass or
session injector exists.
