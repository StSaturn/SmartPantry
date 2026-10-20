import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { nextWakeMs } from "../cache/policy";
import type { SavedDataService } from "../cache/service";
import type { AppStateLike } from "../auth/supabase-port";

export const rnAppState: AppStateLike = {
  get current() {
    return AppState.currentState ?? "active";
  },
  addListener: (cb) => {
    const sub = AppState.addEventListener("change", cb);
    return () => sub.remove();
  },
};

/**
 * While a saved view is displayed: re-checks at the exact first ineligible millisecond (no grace), at
 * each age-label change and at least every 5 minutes, and whenever the app returns to the foreground.
 * Returns a counter that changes at each check so the view re-renders against the clock.
 */
export function useSavedClock(
  service: SavedDataService,
  savedAt: number | null,
  appState: AppStateLike = rnAppState,
): number {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (savedAt === null) return;
    const timer = setTimeout(
      () => {
        void service.reevaluate();
        setTick((t) => t + 1);
      },
      nextWakeMs(savedAt, service.now()),
    );
    return () => clearTimeout(timer);
  }, [service, savedAt, tick]);
  useEffect(
    () =>
      appState.addListener((state) => {
        if (state !== "active") return;
        void service.reevaluate();
        setTick((t) => t + 1);
      }),
    [service, appState],
  );
  return tick;
}
