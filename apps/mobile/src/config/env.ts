/** Public build configuration. EXPO_PUBLIC_* values are inlined at bundle time and are never secrets. */
export interface AppConfig {
  supabaseUrl: string;
  supabasePublishableKey: string;
  apiBaseUrl: string;
}

export const AUTH_CALLBACK_URL = "pantryinternal://auth-callback";

function parseUrl(value: string | undefined): string | null {
  if (!value) return null;
  const match = /^(https?):\/\/([^/?#\s]+)([^?#\s]*)$/i.exec(value.trim());
  return match ? value.trim().replace(/\/+$/, "") : null;
}

/** Reads the three public values (each referenced literally so the bundler can inline it). */
export function readConfig(
  env: {
    EXPO_PUBLIC_SUPABASE_URL?: string | undefined;
    EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?: string | undefined;
    EXPO_PUBLIC_API_BASE_URL?: string | undefined;
  } = {
    EXPO_PUBLIC_SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL,
    EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    EXPO_PUBLIC_API_BASE_URL: process.env.EXPO_PUBLIC_API_BASE_URL,
  },
): AppConfig | null {
  const supabaseUrl = parseUrl(env.EXPO_PUBLIC_SUPABASE_URL);
  const apiBaseUrl = parseUrl(env.EXPO_PUBLIC_API_BASE_URL);
  const key = env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!supabaseUrl || !apiBaseUrl || !key) return null;
  return { supabaseUrl, supabasePublishableKey: key, apiBaseUrl };
}

/** Both the API and the auth service carry tokens (refresh token, PKCE code), so both must pass. */
export function transportAllowsTokens(config: AppConfig): boolean {
  return (
    apiTransportAllowsTokens(config.apiBaseUrl) && apiTransportAllowsTokens(config.supabaseUrl)
  );
}

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "10.0.2.2"]);

/**
 * No real person's token crosses a LAN in cleartext (ADR 0004, T012-D7): a bearer token may be sent
 * only over https, or over http to the developer machine itself (simulator loopback, or the Android
 * emulator's host alias). Anything else blocks sign-in and API calls.
 */
export function apiTransportAllowsTokens(apiBaseUrl: string): boolean {
  const match = /^(https?):\/\/(\[[^\]]+\]|[^/:?#]+)(?::\d+)?(?:[/?#]|$)/i.exec(apiBaseUrl);
  if (!match) return false;
  if (match[1]!.toLowerCase() === "https") return true;
  return LOOPBACK_HOSTS.has(match[2]!.toLowerCase());
}
