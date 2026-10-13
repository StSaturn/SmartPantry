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
  | { kind: "archived" }
  | { kind: "curated" }
  | { kind: "amount"; line: number; reason: "ambiguous_unit" | "invalid_amount" | "invalid_range" }
  | { kind: "stale-undo" }
  | { kind: "not-adjustable" }
  | { kind: "cook-changed" }
  | { kind: "busy" }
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
    if (error.message === "EXCEEDS_QUANTITY" || error.message === "NOT_DEDUCTIBLE")
      return { kind: "cook-changed" };
    if (error.message === "BUSY") return { kind: "busy" };
    if (error.message === "AMOUNT_TOO_PRECISE")
      return {
        kind: "validation",
        message: "Use a larger amount; that one is too small to count.",
      };
    if (error.message === "ARCHIVED") return { kind: "archived" };
    if (error.message === "CURATED_READ_ONLY") return { kind: "curated" };
    const amount = /^AMOUNT_(AMBIGUOUS_UNIT|INVALID_AMOUNT|INVALID_RANGE):(\d+)$/.exec(
      error.message,
    );
    if (amount) {
      return {
        kind: "amount",
        line: Number(amount[2]),
        reason: (amount[1] ?? "").toLowerCase() as
          "ambiguous_unit" | "invalid_amount" | "invalid_range",
      };
    }
    if (error.message === "NOT_LATEST") return { kind: "stale-undo" };
    if (error.message === "NOT_ADJUSTABLE") return { kind: "not-adjustable" };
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
