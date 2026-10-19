import { createAllowedApi } from "./api/allowed-api";
import { createApiClient } from "./api/client";
import { NetworkError } from "./api/errors";
import { expoCryptoImpl, installCryptoShim } from "./auth/crypto-shim";
import { apple, appState, google, installTime, secureStore } from "./auth/native-bindings";
import { createBindingStore } from "./auth/binding-store";
import { createChunkStore, ensureFreshInstall } from "./auth/secure-chunk-store";
import { SessionController } from "./auth/session-controller";
import { createSupabaseAuthPort } from "./auth/supabase-port";
import {
  cacheCipher,
  cacheDigest,
  cacheFiles,
  formatWhen,
  systemClock,
} from "./cache/native-bindings";
import { SavedDataService } from "./cache/service";
import { createSnapshotStore } from "./cache/snapshot-store";
import { transportAllowsTokens, type AppConfig } from "./config/env";

export interface Wiring {
  controller: SessionController;
  auth: ReturnType<typeof createSupabaseAuthPort>;
  saved: SavedDataService;
  tokensAllowed: boolean;
}

/** Builds the one client, one refresh path and one controller for the process. Called once, from the app root. */
export async function wire(config: AppConfig): Promise<Wiring> {
  installCryptoShim(globalThis, expoCryptoImpl);
  const chunks = createChunkStore(secureStore);
  await ensureFreshInstall(secureStore, chunks, installTime);
  const auth = createSupabaseAuthPort({
    config,
    chunks,
    store: secureStore,
    apple,
    google,
    appState,
  });
  const tokensAllowed = transportAllowsTokens(config);
  let onSessionLost: () => void = () => undefined;
  const client = createApiClient(
    config.apiBaseUrl,
    {
      getAccessToken: () => auth.getAccessToken(),
      refresh: () => auth.refresh(),
      onSessionLost: () => onSessionLost(),
    },
    (input, init) => (tokensAllowed ? fetch(input, init) : Promise.reject(new NetworkError())),
  );
  const saved = new SavedDataService({
    store: createSnapshotStore({ files: cacheFiles, cipher: cacheCipher, clock: systemClock }),
    binding: createBindingStore(secureStore),
    identity: auth,
    digest: cacheDigest,
    cipher: cacheCipher,
    clock: systemClock,
    formatWhen,
  });
  // Retention does not depend on a sign-in: expired, orphaned and temporary files go before the session restores.
  await saved.sweep().catch(() => undefined);
  const controller = new SessionController(auth, createAllowedApi(client), saved);
  saved.attach({
    tag: () => controller.state.tag,
    epoch: () => controller.epoch,
    isReady: () => controller.state.tag === "ready",
    subscribe: controller.subscribe,
  });
  onSessionLost = () => controller.dispatch({ type: "SESSION_ENDED" });
  return { controller, auth, saved, tokensAllowed };
}
