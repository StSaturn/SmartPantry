import { createAllowedApi } from "./api/allowed-api";
import { createApiClient } from "./api/client";
import { NetworkError } from "./api/errors";
import { expoCryptoImpl, installCryptoShim } from "./auth/crypto-shim";
import { apple, appState, google, installTime, secureStore } from "./auth/native-bindings";
import { createChunkStore, ensureFreshInstall } from "./auth/secure-chunk-store";
import { SessionController } from "./auth/session-controller";
import { createSupabaseAuthPort } from "./auth/supabase-port";
import { transportAllowsTokens, type AppConfig } from "./config/env";

export interface Wiring {
  controller: SessionController;
  auth: ReturnType<typeof createSupabaseAuthPort>;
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
  const controller = new SessionController(auth, createAllowedApi(client));
  onSessionLost = () => controller.dispatch({ type: "SESSION_ENDED" });
  return { controller, auth, tokensAllowed };
}
