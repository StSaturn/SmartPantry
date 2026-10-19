import {
  decodeEnvelope,
  encodeEnvelope,
  parsePantry,
  parseShopping,
  utf8Encode,
  utf8Length,
} from "../src/cache/codec";
import type { PantryList, ShoppingResult } from "../src/api/allowed-api";
import { pantryFixture, shoppingFixtures } from "./fixtures/parity";

// Unit evidence, not device evidence.
const env = { v: 1 as const, view: "pantry" as const, savedAt: 5, userTag: "u", householdTag: "h" };

describe("utf8 length and encoding without Buffer (TL-10)", () => {
  it.each(["", "abc", "é", "€", "😀", "a😀é€"])("matches Buffer for %j", (s) => {
    expect(utf8Length(s)).toBe(Buffer.byteLength(s, "utf8"));
    expect(Array.from(utf8Encode(s))).toEqual(Array.from(Buffer.from(s, "utf8")));
  });
  it("counts a lone surrogate as the 3-byte replacement", () => {
    expect(utf8Length("\ud800")).toBe(3);
    expect(Array.from(utf8Encode("\ud800"))).toEqual([0xef, 0xbf, 0xbd]);
  });
});

describe("envelope (AC20)", () => {
  it("round-trips", () => {
    const text = encodeEnvelope({ ...env, payload: [1] });
    expect(decodeEnvelope(text)).toEqual({ ...env, payload: [1] });
  });
  it.each([
    ["random text", "not json at all"],
    ["truncated", encodeEnvelope({ ...env, payload: [1] }).slice(0, 20)],
    ["future version", JSON.stringify({ ...env, v: 2, payload: [] })],
    ["old version", JSON.stringify({ ...env, v: 0, payload: [] })],
    ["unknown view", JSON.stringify({ ...env, view: "suggestions", payload: [] })],
    ["missing tags", JSON.stringify({ v: 1, view: "pantry", savedAt: 1, payload: [] })],
    ["missing payload", JSON.stringify(env)],
    [
      "non-finite time",
      '{"v":1,"view":"pantry","savedAt":"x","userTag":"u","householdTag":"h","payload":[]}',
    ],
    ["array", "[]"],
    ["null", "null"],
  ])("rejects %s", (_n, text) => {
    expect(decodeEnvelope(text)).toBeNull();
  });
});

describe("payload validators", () => {
  it("accept the shared fixtures unchanged", () => {
    expect(parsePantry(JSON.parse(JSON.stringify(pantryFixture)))).not.toBeNull();
    expect(parseShopping(JSON.parse(JSON.stringify(shoppingFixtures.us)))).not.toBeNull();
    expect(parsePantry([])).toEqual([]);
  });
  it.each([
    ["pantry not an array", () => parsePantry({})],
    ["pantry item without name", () => parsePantry([{ id: "a", quantity: { originalText: "" } }])],
    ["pantry item without quantity", () => parsePantry([{ id: "a", name: "x", linked: true }])],
    ["shopping without items", () => parseShopping({ measurementSystem: "metric" })],
    [
      "shopping source malformed",
      () =>
        parseShopping({
          measurementSystem: "metric",
          items: [
            { id: "a", name: "n", checked: false, edited: false, quantity: {}, sources: [{}] },
          ],
        }),
    ],
    [
      "shopping item missing sources",
      () =>
        parseShopping({
          measurementSystem: "metric",
          items: [{ id: "a", name: "n", checked: false, edited: false, quantity: {} }],
        }),
    ],
  ])("reject %s", (_n, run) => {
    expect(run()).toBeNull();
  });
});

describe("validators are type-assignable to the API shapes (TL-12)", () => {
  it("returns the API types", () => {
    const p: PantryList | null = parsePantry([]);
    const sh: ShoppingResult | null = parseShopping(shoppingFixtures.us);
    expect(p).toEqual([]);
    expect(sh?.items.length).toBeGreaterThan(0);
  });
});
