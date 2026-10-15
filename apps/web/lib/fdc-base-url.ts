/**
 * The FoodData Central base URL override is for tests only. It is honored only for the real provider
 * origin or a loopback host, so a stray or injected environment value can never send the API key to
 * another host or over plain http to the internet.
 */
export function safeFdcBaseUrl(raw: string | undefined): string | undefined {
  const value = raw?.trim();
  if (!value) return undefined;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return undefined;
  }
  const origin = url.origin;
  if (origin === "https://api.nal.usda.gov") return origin;
  if (url.protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)) {
    return origin;
  }
  return undefined;
}
