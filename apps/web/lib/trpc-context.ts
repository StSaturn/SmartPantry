import "server-only";
import type { Context } from "@smartpantry/api";
import { getSessionState } from "./auth/server";
import { getDb } from "./db";

export async function createContext(): Promise<Context> {
  return { session: await getSessionState(), db: getDb() };
}
