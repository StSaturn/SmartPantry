import { useCallback, useEffect, useRef, useState } from "react";
import { announce } from "../a11y/announce";
import { mapApiError, type ApiFailure } from "../api/errors";
import { useDispatch } from "../navigation/session-context";

export interface ResourceOptions<T> {
  /** False: no call is made and the state is the offline failure (saved-only mode). Default true. */
  enabled?: boolean;
  onFailure?: (failure: ApiFailure) => void;
  onSuccess?: (data: T) => void;
  /** True: the caller announces this failure itself (a saved view carries its own announcement). */
  quiet?: (failure: ApiFailure) => boolean;
}

export type ResourceState<T> =
  { status: "loading" } | { status: "ready"; data: T } | { status: "failed"; failure: ApiFailure };

/**
 * One load with the states of AC18 to AC21. A failure never leaves earlier data on screen, and a
 * newer request supersedes an older one. Session failures end the session through the machine.
 */
export function useResource<T>(
  load: () => Promise<T>,
  loadingText: string,
  readyText: (d: T) => string,
  options: ResourceOptions<T> = {},
) {
  const dispatch = useDispatch();
  const { enabled = true } = options;
  const optionsRef = useRef(options);
  optionsRef.current = options;
  const [userInitiated, setUserInitiated] = useState(false);
  const [state, setState] = useState<ResourceState<T>>({ status: "loading" });
  // Turning on after being off (a reconnect) must not show the previous failure for a commit.
  const [wasEnabled, setWasEnabled] = useState(enabled);
  if (wasEnabled !== enabled) {
    setWasEnabled(enabled);
    if (enabled) setState({ status: "loading" });
  }
  const request = useRef(0);
  const loadRef = useRef(load);
  loadRef.current = load;
  const textRef = useRef(readyText);
  textRef.current = readyText;

  const reload = useCallback(
    (opts?: { user?: boolean }) => {
      const mine = ++request.current;
      setUserInitiated(opts?.user === true);
      if (!enabled) {
        setState({ status: "failed", failure: { kind: "offline" } });
        return;
      }
      setState({ status: "loading" });
      announce(loadingText, "polite");
      loadRef.current().then(
        (data) => {
          if (mine !== request.current) return;
          setState({ status: "ready", data });
          optionsRef.current.onSuccess?.(data);
          announce(textRef.current(data), "polite");
        },
        (e: unknown) => {
          if (mine !== request.current) return;
          const failure = mapApiError(e);
          optionsRef.current.onFailure?.(failure);
          setState({ status: "failed", failure });
          if (failure.kind === "expired" || failure.kind === "signed-out") {
            dispatch({
              type: "SESSION_ENDED",
              reason: failure.kind === "signed-out" ? "needs-sign-in" : "expired",
            });
          } else if (failure.kind === "denied") {
            dispatch({ type: "READ_DENIED" });
          } else if (!optionsRef.current.quiet?.(failure)) {
            announce(failure.kind === "offline" ? OFFLINE_TEXT : ERROR_TEXT, "assertive");
          }
        },
      );
    },
    [dispatch, loadingText, enabled],
  );

  useEffect(() => {
    reload();
    return () => {
      request.current++;
    };
  }, [reload]);

  return { state, reload, userInitiated };
}

export const OFFLINE_TEXT = "No connection. Check your connection and try again.";
export const ERROR_TEXT = "Something went wrong. Try again.";
