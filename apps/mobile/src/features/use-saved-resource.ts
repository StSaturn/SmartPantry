import { useCallback, useEffect, useSyncExternalStore } from "react";
import type { PantryList, ShoppingResult } from "../api/allowed-api";
import type { ViewName } from "../cache/ports";
import { useSessionContext, useSessionState } from "../navigation/session-context";
import { deriveView, type Display } from "./derive-view";
import type { SavedLine } from "./SavedBanner";
import { useResource, type ResourceState } from "./use-resource";
import { useSavedClock } from "./use-saved-clock";

class MalformedResponse extends Error {
  constructor() {
    super("malformed");
    this.name = "MalformedResponse";
  }
}

export interface SavedView<T> {
  data: T;
  savedAt: number;
  now: number;
  line: SavedLine;
}

/**
 * Pantry and Shopping loading with a saved copy behind it. Saved data appears only after a live load
 * fails (or in saved-only mode at offline launch), never while a load is pending, and a snapshot is
 * written only from a response that produced displayable rows. Suggestions never uses this.
 */
export function useSavedResource<T extends PantryList | ShoppingResult>(
  view: ViewName,
  load: () => Promise<T>,
  loadingText: string,
  readyText: (d: T) => string,
  probe: (d: T) => unknown,
) {
  const { saved, controller, appState } = useSessionContext();
  const session = useSessionState();
  const mode = session.tag === "ready" ? "live" : "saved-only";
  useSyncExternalStore(saved.subscribe, saved.getVersion);
  const now = saved.now();
  const snapshot = saved.peek(view, now);

  const wrapped = useCallback(async () => {
    const token = saved.beginLoad(view);
    const data = await load();
    try {
      probe(data);
    } catch {
      // A response that cannot be shown is a plain `unknown` failure (not a TypeError, which would read as offline).
      throw new MalformedResponse();
    }
    void saved.saveIfCurrent(view, token, data).catch(() => undefined);
    return data;
  }, [saved, view, load, probe]);

  const { state, reload, userInitiated } = useResource(wrapped, loadingText, readyText, {
    enabled: mode === "live",
    onFailure: (f) => {
      if (f.kind === "rejected") void saved.purge("snapshots");
    },
    quiet: (f) =>
      (f.kind === "offline" || f.kind === "unknown") && saved.peek(view, saved.now()) !== null,
  });

  useEffect(() => {
    void saved.ensureLoaded();
  }, [saved]);

  const display: Display = deriveView({
    state: state as ResourceState<unknown>,
    hasSaved: snapshot !== null,
    snapshotStatus: saved.get(view).status,
    mode,
    userInitiated,
    reconnecting: saved.isReconnecting(),
  });
  const shown = display.startsWith("saved") && snapshot !== null;
  useSavedClock(saved, shown ? snapshot.savedAt : null, appState);

  const reloadByUser = useCallback(() => {
    void saved.reevaluate();
    reload({ user: true });
  }, [saved, reload]);
  const reconnect = useCallback(() => {
    void saved.reevaluate();
    reload({ user: true });
    controller.dispatch({ type: "RETRY_LAUNCH" });
  }, [saved, reload, controller]);

  const savedView: SavedView<T> | null = shown
    ? {
        data: snapshot.payload as T,
        savedAt: snapshot.savedAt!,
        now,
        line:
          display === "saved+offlineLine"
            ? "offline"
            : display === "saved+errorLine"
              ? "error"
              : "none",
      }
    : null;
  return {
    state: display === "loading" ? ({ status: "loading" } as ResourceState<T>) : state,
    saved: savedView,
    savedOnly: mode === "saved-only",
    reload: reloadByUser,
    reconnect,
  };
}
