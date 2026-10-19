import { createContext, useContext, useSyncExternalStore, type ReactNode } from "react";
import type { AllowedApi } from "../api/allowed-api";
import type { AccountInfo, AuthPort } from "../auth/ports";
import type { SessionController } from "../auth/session-controller";
import type { AppStateLike } from "../auth/supabase-port";
import type { SavedDataService } from "../cache/service";
import type { SessionEvent, SessionState } from "../auth/session-machine";

interface SessionContextValue {
  controller: SessionController;
  api: AllowedApi;
  auth: Pick<AuthPort, "accountInfo" | "appleAvailable">;
  /** False when the API address would send a token over a cleartext LAN: sign-in and calls are blocked. */
  tokensAllowed: boolean;
  appVersion: string;
  /** Saved-data cache (Task 013). */
  saved: SavedDataService;
  /** Test seam for foreground events; defaults to the platform AppState. */
  appState?: AppStateLike;
}

const Ctx = createContext<SessionContextValue | null>(null);

export function SessionProvider({
  value,
  children,
}: {
  value: SessionContextValue;
  children: ReactNode;
}) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSessionContext(): SessionContextValue {
  const v = useContext(Ctx);
  if (!v) throw new Error("SessionProvider missing");
  return v;
}

export function useSessionState(): SessionState {
  const { controller } = useSessionContext();
  return useSyncExternalStore(controller.subscribe, () => controller.state);
}

export function useDispatch(): (event: SessionEvent) => void {
  return useSessionContext().controller.dispatch;
}

export type { AccountInfo };
