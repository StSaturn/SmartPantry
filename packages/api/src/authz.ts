import { TRPCError } from "@trpc/server";
import { and, eq } from "drizzle-orm";
import { householdMembers, userProfiles, type Db } from "@smartpantry/database";
import type { SessionState } from "./context";

export type ApiErrorReason = "SIGNED_OUT" | "SESSION_EXPIRED" | "NO_HOUSEHOLD";

/** Error `message` carries only a stable reason code, never user data. */
export function unauthorized(reason: "SIGNED_OUT" | "SESSION_EXPIRED"): TRPCError {
  return new TRPCError({ code: "UNAUTHORIZED", message: reason });
}

export function requireActiveSession(session: SessionState): string {
  if (session.status === "active") return session.authUserId;
  throw unauthorized(session.status === "expired" ? "SESSION_EXPIRED" : "SIGNED_OUT");
}

export interface HouseholdAccess {
  authUserId: string;
  profileId: string;
  householdId: string;
}

/**
 * The single authorization helper for household-owned data. Resolves the
 * caller's active owner membership; every procedure that touches household
 * data goes through it (see `householdProcedure`). Queries also filter by the
 * returned household id explicitly, so RLS is defense in depth, not the only
 * control.
 */
export async function resolveHouseholdAccess(tx: Db, authUserId: string): Promise<HouseholdAccess> {
  const rows = await tx
    .select({ profileId: userProfiles.id, householdId: householdMembers.householdId })
    .from(userProfiles)
    .innerJoin(householdMembers, eq(householdMembers.userId, userProfiles.id))
    .where(
      and(
        eq(userProfiles.authUserId, authUserId),
        eq(householdMembers.status, "active"),
        eq(householdMembers.role, "owner"),
      ),
    )
    .limit(1);
  const row = rows[0];
  if (!row) throw new TRPCError({ code: "FORBIDDEN", message: "NO_HOUSEHOLD" });
  return { authUserId, ...row };
}

/** Records outside the caller's household are indistinguishable from missing ones. */
export function assertFound<T>(row: T | undefined | null): T {
  if (row === undefined || row === null) {
    throw new TRPCError({ code: "NOT_FOUND", message: "NOT_FOUND" });
  }
  return row;
}
