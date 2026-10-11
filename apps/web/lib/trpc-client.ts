"use client";
import { createTRPCClient, httpBatchLink, TRPCClientError } from "@trpc/client";
import type { AppRouter } from "@smartpantry/api";

export const api = createTRPCClient<AppRouter>({
  links: [httpBatchLink({ url: "/api/trpc" })],
});

export type ScreenError =
  | { kind: "expired" }
  | { kind: "signed-out" }
  | { kind: "denied" }
  | { kind: "not-found" }
  | { kind: "validation"; message: string }
  | { kind: "limit" }
  | { kind: "offline" }
  | { kind: "unknown" };

/** Maps API failures to user-facing states. Never shows raw server messages. */
export function toScreenError(error: unknown): ScreenError {
  if (error instanceof TRPCClientError) {
    const code = (error.data as { code?: string } | undefined)?.code;
    if (code === "UNAUTHORIZED") {
      return error.message === "SESSION_EXPIRED" ? { kind: "expired" } : { kind: "signed-out" };
    }
    if (code === "FORBIDDEN") return { kind: "denied" };
    if (code === "NOT_FOUND") return { kind: "not-found" };
    if (code === "BAD_REQUEST") {
      return error.message === "LIST_LIMIT_REACHED"
        ? { kind: "limit" }
        : { kind: "validation", message: "Check the value and try again." };
    }
    if (!code) return { kind: "offline" };
  }
  if (error instanceof TypeError) return { kind: "offline" };
  return { kind: "unknown" };
}
