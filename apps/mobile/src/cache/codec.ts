import type { PantryList, ShoppingResult } from "../api/allowed-api";
import type { ViewName } from "./ports";

export const FORMAT_VERSION = 1;

export interface Envelope {
  v: typeof FORMAT_VERSION;
  view: ViewName;
  savedAt: number;
  userTag: string;
  householdTag: string;
  payload: unknown;
}

/** UTF-8 byte length without Buffer (Hermes differs). Lone surrogates count as the 3-byte replacement. */
export function utf8Length(text: string): number {
  let n = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c < 0x80) n += 1;
    else if (c < 0x800) n += 2;
    else if (c >= 0xd800 && c <= 0xdbff && i + 1 < text.length) {
      const d = text.charCodeAt(i + 1);
      if (d >= 0xdc00 && d <= 0xdfff) {
        n += 4;
        i++;
      } else n += 3;
    } else n += 3;
  }
  return n;
}

export function utf8Encode(text: string): Uint8Array {
  const out = new Uint8Array(utf8Length(text));
  let o = 0;
  for (let i = 0; i < text.length; i++) {
    let c = text.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff && i + 1 < text.length) {
      const d = text.charCodeAt(i + 1);
      if (d >= 0xdc00 && d <= 0xdfff) {
        c = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00);
        i++;
      }
    }
    if (c >= 0xd800 && c <= 0xdfff) c = 0xfffd;
    if (c < 0x80) out[o++] = c;
    else if (c < 0x800) {
      out[o++] = 0xc0 | (c >> 6);
      out[o++] = 0x80 | (c & 63);
    } else if (c < 0x10000) {
      out[o++] = 0xe0 | (c >> 12);
      out[o++] = 0x80 | ((c >> 6) & 63);
      out[o++] = 0x80 | (c & 63);
    } else {
      out[o++] = 0xf0 | (c >> 18);
      out[o++] = 0x80 | ((c >> 12) & 63);
      out[o++] = 0x80 | ((c >> 6) & 63);
      out[o++] = 0x80 | (c & 63);
    }
  }
  return out;
}

export function encodeEnvelope(e: Envelope): string {
  return JSON.stringify({
    v: e.v,
    view: e.view,
    savedAt: e.savedAt,
    userTag: e.userTag,
    householdTag: e.householdTag,
    payload: e.payload,
  });
}

const isObj = (x: unknown): x is Record<string, unknown> =>
  typeof x === "object" && x !== null && !Array.isArray(x);
const isStr = (x: unknown): x is string => typeof x === "string";

/** Null for anything that is not a complete envelope of the current format. Never throws, never echoes input. */
export function decodeEnvelope(text: string): Envelope | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isObj(raw) || raw.v !== FORMAT_VERSION) return null;
  if (raw.view !== "pantry" && raw.view !== "shopping") return null;
  if (typeof raw.savedAt !== "number" || !Number.isFinite(raw.savedAt)) return null;
  if (!isStr(raw.userTag) || !isStr(raw.householdTag) || !("payload" in raw)) return null;
  return {
    v: FORMAT_VERSION,
    view: raw.view,
    savedAt: raw.savedAt,
    userTag: raw.userTag,
    householdTag: raw.householdTag,
    payload: raw.payload,
  };
}

const quantityOk = (q: unknown) => isObj(q) && isStr(q.originalText);

/** Structural check of exactly what the Pantry view model reads. The value returned is the stored response unchanged. */
export function parsePantry(payload: unknown): PantryList | null {
  if (!Array.isArray(payload)) return null;
  for (const i of payload) {
    if (!isObj(i) || !isStr(i.id) || !isStr(i.name) || !quantityOk(i.quantity)) return null;
    if (typeof i.linked !== "boolean") return null;
    if (i.packageSize !== null && !(isObj(i.packageSize) && isStr(i.packageSize.originalText))) {
      return null;
    }
  }
  return payload as unknown as PantryList;
}

export function parseShopping(payload: unknown): ShoppingResult | null {
  if (!isObj(payload) || !isStr(payload.measurementSystem) || !Array.isArray(payload.items)) {
    return null;
  }
  for (const i of payload.items) {
    if (!isObj(i) || !isStr(i.id) || !isStr(i.name) || typeof i.checked !== "boolean") return null;
    if (typeof i.edited !== "boolean" || !isObj(i.quantity) || !Array.isArray(i.sources)) {
      return null;
    }
    for (const s of i.sources) {
      if (!isObj(s) || !isStr(s.title) || typeof s.servings !== "number") return null;
    }
  }
  return payload as unknown as ShoppingResult;
}

export function parsePayload(view: ViewName, payload: unknown): PantryList | ShoppingResult | null {
  return view === "pantry" ? parsePantry(payload) : parseShopping(payload);
}

/** UTF-8 decode without TextDecoder (Hermes differs). Invalid sequences become U+FFFD. */
export function utf8Decode(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length;) {
    const b = bytes[i]!;
    const n = b < 0x80 ? 1 : b >= 0xf0 ? 4 : b >= 0xe0 ? 3 : b >= 0xc0 ? 2 : 0;
    let cp = n === 1 ? b : n === 2 ? b & 0x1f : n === 3 ? b & 0x0f : n === 4 ? b & 0x07 : 0xfffd;
    let ok = n > 0 && i + n <= bytes.length;
    for (let j = 1; ok && j < n; j++) {
      const c = bytes[i + j]!;
      if ((c & 0xc0) !== 0x80) ok = false;
      else cp = (cp << 6) | (c & 0x3f);
    }
    out += ok ? String.fromCodePoint(cp > 0x10ffff ? 0xfffd : cp) : "�";
    i += ok ? n : 1;
  }
  return out;
}
