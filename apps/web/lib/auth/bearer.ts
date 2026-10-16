import type { SessionState } from "@smartpantry/api";

/**
 * Mobile bearer-token resolution (ADR 0004). Pure: no Next, no vendor client. The verifier is
 * injected, and the auth server is the only thing that can grant access. Everything decoded
 * locally is used to REJECT early (shape, size, expiry claim), never to grant and never for
 * identity. The header and token are never logged or placed in an error message.
 */

export const MAX_TOKEN_LENGTH = 4096;

export type VerifyResult = { ok: true; userId: string } | { ok: false };
/** Asks the auth server to verify the access token. Must resolve (never reject) with the answer. */
export type VerifyAccessToken = (jwt: string) => Promise<VerifyResult>;

export type ParsedAuthorization =
  { kind: "absent" } | { kind: "malformed" } | { kind: "token"; token: string };

/**
 * Exactly one value of the form `Bearer <token>` (scheme case-insensitive, one space, no other
 * whitespace or commas). Any other `Bearer` shape, including a Bearer line combined with another scheme,
 * is malformed; any other scheme alone (for example a hosting-layer `Basic`) or no header is absent,
 * so the cookie path runs.
 */
export function parseBearer(header: string | null | undefined): ParsedAuthorization {
  if (header === null || header === undefined) return { kind: "absent" };
  if (!/^bearer(?:[\s,]|$)/i.test(header)) {
    // Several Authorization lines are joined with commas: a Bearer line hiding behind another scheme is still a Bearer credential.
    return header.split(",").some((part) => /^\s*bearer(?:\s|$)/i.test(part))
      ? { kind: "malformed" }
      : { kind: "absent" };
  }
  const match = /^bearer ([^\s,]+)$/i.exec(header);
  return match ? { kind: "token", token: match[1]! } : { kind: "malformed" };
}

export type Precheck = "ok" | "signed-out" | "expired";

const SEGMENT = /^[A-Za-z0-9_-]+$/;

/** Reads the `exp` claim without verifying anything. Returns null when it cannot be read. */
function readExp(payloadSegment: string): number | null {
  try {
    const json = Buffer.from(payloadSegment, "base64url").toString("utf8");
    const payload: unknown = JSON.parse(json);
    if (typeof payload !== "object" || payload === null || Array.isArray(payload)) return null;
    const exp = (payload as Record<string, unknown>).exp;
    return typeof exp === "number" && Number.isFinite(exp) ? exp : null;
  } catch {
    return null;
  }
}

/**
 * A local check that can only reject. `ok` means "worth asking the auth server", never "valid".
 * An `exp` equal to now is expired.
 */
export function precheckToken(token: string, nowSeconds: number): Precheck {
  if (token.length === 0 || token.length > MAX_TOKEN_LENGTH) return "signed-out";
  const parts = token.split(".");
  if (parts.length !== 3 || !parts.every((p) => SEGMENT.test(p))) return "signed-out";
  const exp = readExp(parts[1]!);
  if (exp === null) return "signed-out";
  return exp > nowSeconds ? "ok" : "expired";
}

/**
 * `null` means "no bearer credential: use the cookie path". When a Bearer header is present it is
 * the only credential considered, so a request can never mix identities.
 */
export async function resolveBearerSession(
  header: string | null | undefined,
  verify: VerifyAccessToken,
  nowSeconds: number,
): Promise<SessionState | null> {
  const parsed = parseBearer(header);
  if (parsed.kind === "absent") return null;
  if (parsed.kind === "malformed") return { status: "signed-out" };
  const pre = precheckToken(parsed.token, nowSeconds);
  if (pre !== "ok") return { status: pre };
  try {
    const result = await verify(parsed.token);
    // The id is the auth server's answer, never a value decoded from the token.
    return result.ok ? { status: "active", authUserId: result.userId } : { status: "expired" };
  } catch {
    return { status: "expired" };
  }
}
