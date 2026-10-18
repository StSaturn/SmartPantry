import { useCallback, useEffect, useRef, useState } from "react";
import { announce } from "../a11y/announce";
import { mapApiError, type ApiFailure } from "../api/errors";
import { useDispatch } from "../navigation/session-context";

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
) {
  const dispatch = useDispatch();
  const [state, setState] = useState<ResourceState<T>>({ status: "loading" });
  const request = useRef(0);
  const loadRef = useRef(load);
  loadRef.current = load;
  const textRef = useRef(readyText);
  textRef.current = readyText;

  const reload = useCallback(() => {
    const mine = ++request.current;
    setState({ status: "loading" });
    announce(loadingText, "polite");
    loadRef.current().then(
      (data) => {
        if (mine !== request.current) return;
        setState({ status: "ready", data });
        announce(textRef.current(data), "polite");
      },
      (e: unknown) => {
        if (mine !== request.current) return;
        const failure = mapApiError(e);
        setState({ status: "failed", failure });
        if (failure.kind === "expired" || failure.kind === "signed-out") {
          dispatch({
            type: "SESSION_ENDED",
            reason: failure.kind === "signed-out" ? "needs-sign-in" : "expired",
          });
        } else if (failure.kind === "denied") {
          dispatch({ type: "READ_DENIED" });
        } else {
          announce(failure.kind === "offline" ? OFFLINE_TEXT : ERROR_TEXT, "assertive");
        }
      },
    );
  }, [dispatch, loadingText]);

  useEffect(() => {
    reload();
    return () => {
      request.current++;
    };
  }, [reload]);

  return { state, reload };
}

export const OFFLINE_TEXT = "No connection. Check your connection and try again.";
export const ERROR_TEXT = "Something went wrong. Try again.";
