import { z } from "zod";
import { cleanProductText, providerPackageSize, type CatalogProduct } from "@smartpantry/domain";
import type { AdapterResult, CatalogAdapter } from "./adapter";

// ---------------------------------------------------------------------------
// USDA FoodData Central, Branded Foods. The ONLY module that knows FDC.
//
// What leaves the server: a POST body with the GTIN-14, the dataType, and the page size; the key in
// the X-Api-Key header (confirmed honored at the Task 011 preflight with the public demo key); and the
// server's own User-Agent. Nothing else: no cookies, no Referer, no forwarded browser headers.
// The key is held in a closure and never appears in a value, error, or log.
// ---------------------------------------------------------------------------

export const FDC_PROVIDER = "usda_fdc";
export const FDC_BASE_URL = "https://api.nal.usda.gov";
const SEARCH_PATH = "/fdc/v1/foods/search";
const MAX_NAME = 120;

export interface FdcAdapterOptions {
  apiKey: string;
  /** Injectable for tests; defaults to the global fetch. */
  fetch?: typeof fetch;
  /** Injectable so tests can point at a loopback server; defaults to the real API. */
  baseUrl?: string;
  /** The server's own identification, for example `SmartPantry/0.0.0`. */
  userAgent?: string;
  now?: () => Date;
}

const foodSchema = z.object({
  fdcId: z.union([z.number(), z.string()]).optional(),
  description: z.string().optional(),
  brandOwner: z.string().nullish(),
  gtinUpc: z.string().optional(),
  packageWeight: z.string().nullish(),
  modifiedDate: z.string().nullish(),
});
const responseSchema = z.object({ foods: z.array(z.unknown()) });

/**
 * The 14-digit form of a provider GTIN, or null when it is not a usable code (blank, non-numeric, not 8 to 14
 * digits, all zeros). Inner separators are not stripped: an odd value fails closed (a miss), never a wrong product.
 */
function padGtin(raw: string): string | null {
  const digits = raw.trim();
  if (!/^[0-9]{8,14}$/.test(digits) || /^0+$/.test(digits)) return null;
  return digits.padStart(14, "0");
}

export function createFdcAdapter(options: FdcAdapterOptions): CatalogAdapter {
  const apiKey = options.apiKey;
  const doFetch = options.fetch ?? fetch;
  const base = options.baseUrl ?? FDC_BASE_URL;
  const userAgent = options.userAgent ?? "SmartPantry";
  const now = options.now ?? (() => new Date());

  return {
    provider: FDC_PROVIDER,
    async lookup(gtin14, { timeoutMs }): Promise<AdapterResult> {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        let response: Response;
        try {
          response = await doFetch(`${base}${SEARCH_PATH}`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Accept: "application/json",
              "X-Api-Key": apiKey,
              "User-Agent": userAgent,
            },
            body: JSON.stringify({ query: gtin14, dataType: ["Branded"], pageSize: 5 }),
            credentials: "omit",
            cache: "no-store",
            // A redirect would forward the key header to another host: never follow one.
            redirect: "error",
            referrerPolicy: "no-referrer",
            signal: controller.signal,
          });
        } catch (e) {
          if (controller.signal.aborted) return { kind: "unavailable", reason: "timeout" };
          const text = `${(e as Error)?.message ?? ""} ${(e as { cause?: Error })?.cause?.message ?? ""}`;
          return { kind: "unavailable", reason: /redirect/i.test(text) ? "http" : "network" };
        }
        if (response.status === 429) return { kind: "rate_limited" };
        if (!response.ok) return { kind: "unavailable", reason: "http" };

        let json: unknown;
        try {
          json = await response.json();
        } catch {
          if (controller.signal.aborted) return { kind: "unavailable", reason: "timeout" };
          return { kind: "unavailable", reason: "malformed" };
        }
        return interpret(json, gtin14, now());
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

function interpret(json: unknown, gtin14: string, observedAt: Date): AdapterResult {
  const parsed = responseSchema.safeParse(json);
  if (!parsed.success) return { kind: "unavailable", reason: "malformed" };

  // The search is fuzzy: accept only an exact GTIN-14 match (left-padded), the latest modification wins.
  const matches: z.infer<typeof foodSchema>[] = [];
  for (const raw of parsed.data.foods) {
    const food = foodSchema.safeParse(raw);
    if (!food.success) continue;
    if (food.data.gtinUpc !== undefined && padGtin(food.data.gtinUpc) === gtin14) {
      matches.push(food.data);
    }
  }
  if (matches.length === 0) return { kind: "not_found" };
  matches.sort((a, b) => (b.modifiedDate ?? "").localeCompare(a.modifiedDate ?? ""));
  const food = matches[0]!;

  const name = cleanProductText(food.description ?? "");
  const sourceId = food.fdcId === undefined ? "" : String(food.fdcId);
  if (name === "" || name.length > MAX_NAME || !/^[0-9A-Za-z_-]{1,40}$/.test(sourceId)) {
    return { kind: "unavailable", reason: "malformed" };
  }
  const brandText = cleanProductText(food.brandOwner ?? "");
  const size = food.packageWeight ? providerPackageSize(food.packageWeight) : null;
  const modified = food.modifiedDate ?? "";
  const product: CatalogProduct = {
    gtin14,
    name,
    brand: brandText !== "" && brandText.length <= MAX_NAME ? brandText : null,
    packageSize:
      size === null ? null : { text: size.providerText, value: size.value, unit: size.unit },
    source: {
      provider: FDC_PROVIDER,
      sourceId,
      observedAt,
      sourceModifiedOn: /^\d{4}-\d{2}-\d{2}$/.test(modified) ? modified : null,
    },
  };
  return { kind: "found", product };
}
