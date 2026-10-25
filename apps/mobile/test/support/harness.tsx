import { render } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import type { AllowedApi } from "../../src/api/allowed-api";
import type { AppStateLike } from "../../src/auth/supabase-port";
import type { AuthPort } from "../../src/auth/ports";
import { cacheEnv, type CacheEnv } from "./cache-env";
import { SessionController } from "../../src/auth/session-controller";
import { RootNavigator } from "../../src/navigation/RootNavigator";
import { SessionProvider } from "../../src/navigation/session-context";
import { unavailablePorts, type ExportPorts } from "../../src/export/ports";
import { ExportPortsContext } from "../../src/export/ports-context";
import { pantryFixture, shoppingFixtures, suggestionsFixtures } from "../fixtures/parity";

export function fakeAuth(over: Partial<AuthPort> = {}): AuthPort {
  return {
    restore: async () => ({ kind: "none" }),
    signIn: async () => ({ kind: "success" }),
    signOut: async () => ({ reachedServer: true }),
    purge: async () => undefined,
    getAccessToken: async () => "token",
    refresh: async () => ({ kind: "refused" }),
    accountInfo: async () => ({
      provider: "google",
      email: "person@example.test",
      privateEmail: false,
      separateAccount: false,
    }),
    appleAvailable: async () => false,
    localIdentity: async () => ({ userId: "synth-user-1" }),
    ...over,
  };
}

export type Api = {
  bootstrap: jest.Mock;
  pantry: jest.Mock;
  suggestions: jest.Mock;
  shopping: jest.Mock;
};

type Over = { [K in keyof Api]?: () => Promise<unknown> };

export function fakeApi(over: Over = {}): { api: AllowedApi; mocks: Api } {
  const mocks: Api = {
    bootstrap: jest.fn(over.bootstrap ?? (async () => ({ householdId: "h" }))),
    pantry: jest.fn(over.pantry ?? (async () => pantryFixture)),
    suggestions: jest.fn(over.suggestions ?? (async () => suggestionsFixtures.base)),
    shopping: jest.fn(over.shopping ?? (async () => shoppingFixtures.us)),
  };
  const api: AllowedApi = {
    account: { bootstrap: () => mocks.bootstrap() },
    pantry: { list: () => mocks.pantry() },
    suggestions: { list: () => mocks.suggestions() },
    shopping: { get: () => mocks.shopping() },
  };
  return { api, mocks };
}

export async function renderApp(
  opts: {
    auth?: Partial<AuthPort>;
    api?: Over;
    tokensAllowed?: boolean;
    insets?: { top: number; left: number; right: number; bottom: number };
    /** Pre-built saved-data stack; defaults to an empty one on fakes. */
    cache?: CacheEnv;
    appState?: AppStateLike;
    /** Task 014: fake clipboard, share and clock for the export block; defaults to "unavailable". */
    exportPorts?: ExportPorts;
  } = {},
) {
  const auth = fakeAuth(opts.auth);
  const { api, mocks } = fakeApi(opts.api);
  const cache = opts.cache ?? cacheEnv();
  const controller = new SessionController(auth, api, cache.service);
  cache.service.attach({
    tag: () => controller.state.tag,
    epoch: () => controller.epoch,
    isReady: () => controller.state.tag === "ready",
    subscribe: controller.subscribe,
  });
  const utils = await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: opts.insets ?? { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <SessionProvider
        value={{
          controller,
          api,
          auth,
          tokensAllowed: opts.tokensAllowed ?? true,
          appVersion: "0.0.0",
          saved: cache.service,
          ...(opts.appState ? { appState: opts.appState } : {}),
        }}
      >
        <ExportPortsContext.Provider value={opts.exportPorts ?? unavailablePorts}>
          <RootNavigator />
        </ExportPortsContext.Provider>
      </SessionProvider>
    </SafeAreaProvider>,
  );
  controller.start();
  return { ...utils, controller, auth, mocks, cache };
}
