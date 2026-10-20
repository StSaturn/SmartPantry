import { TRPCClientError } from "@trpc/client";

/** What a screen needs to know about a failed call. Never carries server text. */
export type ApiFailure =
  | { kind: "signed-out" }
  | { kind: "expired" }
  | { kind: "denied" }
  | { kind: "offline" }
  /** The server refused a just-renewed token. Credentials are kept (Task 012); saved data is purged (T013-D9). */
  | { kind: "rejected" }
  | { kind: "unknown" };

/** A fetch that never reached a server (the wrapped client's own marker). */
export class NetworkError extends Error {
  constructor() {
    super("network");
    this.name = "NetworkError";
  }
}

/** The server still refused a freshly renewed token: it could not verify it (not a sign-out). */
export class SessionRejectedError extends Error {
  constructor() {
    super("rejected");
    this.name = "SessionRejectedError";
  }
}

export function mapApiError(error: unknown): ApiFailure {
  if (error instanceof TRPCClientError) {
    const code = (error.data as { code?: string } | null | undefined)?.code;
    if (code === "UNAUTHORIZED") {
      return error.message === "SESSION_EXPIRED" ? { kind: "expired" } : { kind: "signed-out" };
    }
    if (code === "FORBIDDEN" && error.message === "NO_HOUSEHOLD") return { kind: "denied" };
    // No server answer at all: our fetch wrapper's network error (or the runtime's) is the cause.
    const cause = error.cause;
    if (!code && (cause instanceof NetworkError || cause instanceof TypeError)) {
      return { kind: "offline" };
    }
    if (!code && cause instanceof SessionRejectedError) return { kind: "rejected" };
    return { kind: "unknown" };
  }
  if (error instanceof SessionRejectedError) return { kind: "rejected" };
  if (error instanceof NetworkError || error instanceof TypeError) return { kind: "offline" };
  return { kind: "unknown" };
}
