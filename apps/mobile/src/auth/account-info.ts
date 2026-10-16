import type { AccountInfo, Provider } from "./ports";

interface SessionUserLike {
  email?: string | null | undefined;
  app_metadata?: { provider?: unknown } | null | undefined;
  user_metadata?: { is_private_email?: unknown } | null | undefined;
}

const RELAY_DOMAIN = "@privaterelay.appleid.com";

function asProvider(value: unknown): Provider | null {
  return value === "apple" || value === "google" ? value : null;
}

/**
 * Provider and email for the Account screen, from the on-device session user. The stored provider
 * hint wins (a user linked to an earlier web account reports another provider in app metadata).
 */
export function describeAccount(user: SessionUserLike | null, hint: string | null): AccountInfo {
  const provider = asProvider(hint) ?? asProvider(user?.app_metadata?.provider) ?? "unknown";
  const rawEmail = typeof user?.email === "string" && user.email.trim() !== "" ? user.email : null;
  const flag = user?.user_metadata?.is_private_email;
  const relay =
    flag === true || flag === "true" || (rawEmail?.toLowerCase().endsWith(RELAY_DOMAIN) ?? false);
  return {
    provider,
    email: relay ? null : rawEmail,
    privateEmail: relay,
    separateAccount: relay || rawEmail === null,
  };
}
