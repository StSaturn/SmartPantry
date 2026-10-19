import { TRPCClientError } from "@trpc/client";
import { pantryFixture, shoppingFixtures } from "../fixtures/parity";
import { bound, cacheEnv, type CacheEnv } from "./cache-env";

export const signedIn = { restore: async () => ({ kind: "session" as const }) };
export const offlineError = () => new TypeError("Network request failed");
export const apiError = (code: string, message: string) =>
  new TRPCClientError(message, {
    result: { error: { message, code: 0, data: { code, httpStatus: 0 } } } as never,
  });
export const json = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/** A cache env holding an eligible snapshot of each view, saved "now" on the fake clock. */
export async function seeded(
  pantry: unknown = json(pantryFixture),
  shopping: unknown = json(shoppingFixtures.us),
): Promise<CacheEnv> {
  const env = cacheEnv();
  await bound(env);
  await env.service.saveIfCurrent("pantry", env.service.beginLoad("pantry"), pantry);
  await env.service.saveIfCurrent("shopping", env.service.beginLoad("shopping"), shopping);
  expect(env.files.data.size).toBe(2);
  return env;
}
export const FLOUR = "Flour 2 lb · 907.18 g";
