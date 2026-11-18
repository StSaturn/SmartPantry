"use client";
import { createTRPCClient, httpBatchLink, TRPCClientError } from "@trpc/client";
import type { AppRouter } from "@smartpantry/api";
import { IMPORT_WORDING } from "@smartpantry/domain";

export const api = createTRPCClient<AppRouter>({
  links: [httpBatchLink({ url: "/api/trpc" })],
});

export type ScreenError =
  | { kind: "expired" }
  | { kind: "signed-out" }
  | { kind: "denied" }
  | { kind: "not-found" }
  | { kind: "validation"; message: string }
  | { kind: "import"; id: string; field?: string; index?: number }
  | { kind: "limit" }
  | { kind: "archived" }
  | { kind: "curated" }
  | { kind: "amount"; line: number; reason: "ambiguous_unit" | "invalid_amount" | "invalid_range" }
  | { kind: "stale-undo" }
  | { kind: "stale" }
  | { kind: "not-adjustable" }
  | { kind: "cook-changed" }
  | { kind: "busy" }
  | { kind: "busy-list" }
  | { kind: "offline" }
  | { kind: "unknown" };

/** Plain wording for the package-size and reconcile refusals (Task 009). */
const PACKAGE_MESSAGES: Readonly<Record<string, string>> = {
  PACKAGE_SIZE_INVALID:
    "Enter the package size as an exact amount, such as 500 g, 1 l, or 12 each.",
  PACKAGE_SIZE_NOT_EXACT: "A package size must be exact, so leave out words like “about”.",
  PACKAGE_SIZE_NOT_POSITIVE: "The package size must be more than zero.",
  PACKAGE_SIZE_AMBIGUOUS_OUNCE:
    "Say whether the ounces in the package size are weight or fluid ounces.",
  PACKAGE_SIZE_UNIT_MISMATCH:
    "The package size and the amount must both be weight, both volume, or both counts. Change one of them.",
  PACKAGE_SIZE_REQUIRED: "Add a package size first to choose a fullness for an exact amount.",
  REPLACE_EXACT_ACK_REQUIRED:
    "Choosing a fullness replaces the exact amount with an estimate. Confirm the replacement to continue.",
  NOT_CONFIRMABLE: "This item has no exact number and unit to confirm. Adjust it instead.",
  AMOUNT_INVALID: "Enter an amount such as 450 g or 2 cups.",
};

/** Maps API failures to user-facing states. Never shows raw server messages. */
export function toScreenError(error: unknown, area?: "shopping"): ScreenError {
  if (error instanceof TRPCClientError) {
    const code = (error.data as { code?: string } | undefined)?.code;
    if (code === "UNAUTHORIZED") {
      return error.message === "SESSION_EXPIRED" ? { kind: "expired" } : { kind: "signed-out" };
    }
    if (code === "FORBIDDEN") return { kind: "denied" };
    if (code === "NOT_FOUND") return { kind: "not-found" };
    if (error.message === "EXCEEDS_QUANTITY" || error.message === "NOT_DEDUCTIBLE")
      return { kind: "cook-changed" };
    if (error.message === "BUSY") return { kind: area === "shopping" ? "busy-list" : "busy" };
    if (error.message === "KEY_REUSED")
      return {
        kind: "validation",
        message: "Could not save this. Reload the review and try again.",
      };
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
    if (error.message === "STALE") return { kind: "stale" };
    const friendly = PACKAGE_MESSAGES[error.message];
    if (friendly !== undefined) return { kind: "validation", message: friendly };
    if (error.message === "NOT_ADJUSTABLE") return { kind: "not-adjustable" };
    // Task 016 import refusals are "ID", "ID:field", or "ID:field:index"; anything else is a generic problem.
    const refusal = /^([A-Z_]+)(?::([A-Za-z]+))?(?::(\d+))?$/.exec(error.message);
    if (refusal?.[1] && Object.hasOwn(IMPORT_WORDING, refusal[1])) {
      return {
        kind: "import",
        id: refusal[1],
        ...(refusal[2] ? { field: refusal[2] } : {}),
        ...(refusal[3] ? { index: Number(refusal[3]) } : {}),
      };
    }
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
