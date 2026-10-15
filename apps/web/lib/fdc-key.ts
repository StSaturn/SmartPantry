import "server-only";
import { safeFdcBaseUrl } from "./fdc-base-url";

/**
 * Server-only. The USDA FoodData Central API key (Task 011). It lives in the host secret store, never in
 * source, fixtures, logs, prompts, screenshots, analytics, or the client bundle, and is optional: without it
 * every barcode lookup answers "unavailable" and manual entry works as before. Kept out of `env.ts`
 * because that module also serves public values and is not `server-only`.
 */
export function fdcApiKey(): string | null {
  const key = process.env.FDC_API_KEY?.trim();
  return key ? key : null;
}

/** Test-only override so end-to-end tests can point at a host that can never be the real provider. */
export function fdcBaseUrl(): string | undefined {
  return safeFdcBaseUrl(process.env.FDC_BASE_URL);
}
