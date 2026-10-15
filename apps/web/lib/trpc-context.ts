import "server-only";
import { createFdcAdapter, type CatalogAdapter, type Context } from "@smartpantry/api";
import { getSessionState } from "./auth/server";
import { getDb } from "./db";
import { fdcApiKey, fdcBaseUrl } from "./fdc-key";

let adapter: CatalogAdapter | null | undefined;

/** One adapter per server process; null (lookups answer "unavailable") when no key is configured. */
function catalogAdapter(): CatalogAdapter | null {
  if (adapter === undefined) {
    const apiKey = fdcApiKey();
    const baseUrl = fdcBaseUrl();
    adapter = apiKey
      ? createFdcAdapter({
          apiKey,
          userAgent: "SmartPantry/0.0.0",
          ...(baseUrl ? { baseUrl } : {}),
        })
      : null;
  }
  return adapter;
}

export async function createContext(): Promise<Context> {
  return {
    session: await getSessionState(),
    db: getDb(),
    catalog: { adapter: catalogAdapter(), now: () => new Date() },
  };
}
