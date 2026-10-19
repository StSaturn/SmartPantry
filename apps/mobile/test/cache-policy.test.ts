import {
  MAX_AGE_MS,
  ageLabel,
  bannerText,
  classifyAge,
  nextWakeMs,
  COULDNT_REFRESH,
  RECONNECT_HINT,
  SAVED_PANTRY_EMPTY,
  SAVED_SHOPPING_EMPTY,
  STILL_OFFLINE,
} from "../src/cache/policy";

// Unit evidence (pure rules, injected times), not device evidence.
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const T = 1_000_000_000_000;

describe("age classification (AC14, AC21, AC22)", () => {
  it.each([
    [0, "eligible"],
    [-1, "eligible"],
    [-300_000, "eligible"],
    [-300_001, "untrusted"],
    [MAX_AGE_MS - 1, "eligible"],
    [MAX_AGE_MS, "eligible"],
    [MAX_AGE_MS + 1, "expired"],
    [30 * DAY, "expired"],
  ])("age %d ms is %s", (age, expected) => {
    expect(classifyAge(T, T + age)).toBe(expected);
  });
});

describe("age wording (AC4)", () => {
  it.each([
    [0, "just now"],
    [59_000, "just now"],
    [60_000, "1 minute ago"],
    [2 * MIN, "2 minutes ago"],
    [59 * MIN, "59 minutes ago"],
    [HOUR, "1 hour ago"],
    [23 * HOUR + 59 * MIN, "23 hours ago"],
    [DAY, "1 day ago"],
    [6 * DAY + 23 * HOUR, "6 days ago"],
    [7 * DAY, "7 days ago"],
    [-200_000, "just now"],
  ])("age %d ms reads %s", (age, text) => {
    expect(ageLabel(T, T + age)).toBe(text);
  });

  const when = (ms: number) => `at-${ms - T}`;
  it("states saved, age, may-be-out-of-date and needs-a-connection", () => {
    const text = bannerText(T, T + 2 * HOUR, when);
    expect(text).toBe(
      "Saved on this device. Saved at-0, 2 hours ago. This may be out of date because another household member may have changed it. Changes need a connection.",
    );
  });
  it("adds the strong warning from 24 hours and not before", () => {
    expect(bannerText(T, T + DAY - 1, when)).not.toContain("more than a day old");
    expect(bannerText(T, T + DAY, when)).toContain("This is more than a day old.");
  });
  it("never uses the forbidden words in any generated string", () => {
    const strings = [
      ...[0, 59_000, MIN, HOUR, DAY, 6 * DAY, 7 * DAY].map((a) => bannerText(T, T + a, when)),
      STILL_OFFLINE,
      COULDNT_REFRESH,
      RECONNECT_HINT,
      SAVED_PANTRY_EMPTY,
      SAVED_SHOPPING_EMPTY,
    ];
    for (const s of strings) {
      const cleaned = s.replaceAll("may be out of date", "");
      expect(cleaned).not.toMatch(/\b(current|latest|up to date|up-to-date|live|synced)\b/i);
    }
  });
});

describe("exact wake schedule (AC14)", () => {
  it("arms exactly +1 ms at the last wake before expiry (no grace)", () => {
    const edge = T + MAX_AGE_MS;
    expect(nextWakeMs(T, edge - 100)).toBe(100);
    expect(nextWakeMs(T, edge)).toBe(1);
    expect(classifyAge(T, edge)).toBe("eligible");
    expect(classifyAge(T, edge + nextWakeMs(T, edge))).toBe("expired");
  });
  it("is capped at 5 minutes and floored at 1 ms", () => {
    expect(nextWakeMs(T, T + 3 * DAY + 1)).toBeLessThanOrEqual(300_000);
    expect(nextWakeMs(T, T + MAX_AGE_MS + 5)).toBe(1);
  });
  it("wakes at the next age-label change", () => {
    expect(nextWakeMs(T, T + 30_000)).toBe(30_000);
  });
});
