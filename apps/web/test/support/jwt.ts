/** Unsigned JWT-shaped fixtures built at run time. They carry no key and can never be accepted by a real server. */
const b64 = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");

export function fakeJwt(payload: Record<string, unknown>): string {
  return `${b64({ alg: "none", typ: "JWT" })}.${b64(payload)}.${Buffer.from("sig").toString("base64url")}`;
}

export const NOW = 1_800_000_000;
export const future = (extra = 3600) => NOW + extra;
