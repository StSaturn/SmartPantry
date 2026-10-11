import type { Db } from "@smartpantry/database";

/**
 * Result of the web layer's session check. The auth provider lives behind an
 * adapter in apps/web; the API only ever sees this shape and never a token.
 */
export type SessionState =
  { status: "signed-out" } | { status: "expired" } | { status: "active"; authUserId: string };

export interface Context {
  session: SessionState;
  db: Db;
}
