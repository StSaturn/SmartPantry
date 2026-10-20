import { createSnapshotStore } from "../src/cache/snapshot-store";
import { encodeEnvelope, FORMAT_VERSION, utf8Length } from "../src/cache/codec";
import {
  ageLabel,
  BACKWARD_TOLERANCE_MS,
  bannerText,
  classifyAge,
  MAX_AGE_MS,
  MAX_SNAPSHOT_BYTES,
  nextWakeMs,
} from "../src/cache/policy";
import { FakeClock, FakeFiles, NodeCipher } from "./support/cache-fakes";

// Task 013b independent QA probes (QA-authored). Pure rules and the store on fakes:
// unit evidence on a fake clock, NOT device evidence (AC27).

const T = 1_700_000_000_000;
const MIN = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;
const when = (ms: number) => `Oct 19, 2026, 9:05 PM (${ms % 1000})`;

describe("QA AC21/AC22 exact age boundaries", () => {
  it.each([
    [0, "eligible"],
    [MAX_AGE_MS - 1, "eligible"],
    [MAX_AGE_MS, "eligible"],
    [MAX_AGE_MS + 1, "expired"],
    [-BACKWARD_TOLERANCE_MS, "eligible"],
    [-BACKWARD_TOLERANCE_MS - 1, "untrusted"],
    [-10 * DAY, "untrusted"],
    [100 * DAY, "expired"],
  ])("age %d ms is %s", (age, expected) => {
    expect(classifyAge(T, T + age)).toBe(expected);
  });
  it("a clock up to 5 minutes behind reads just now; the label never goes negative", () => {
    expect(ageLabel(T, T - BACKWARD_TOLERANCE_MS)).toBe("just now");
    expect(ageLabel(T, T - 1)).toBe("just now");
  });
});

describe("QA AC4 age buckets and forbidden words", () => {
  const cases: Array<[number, string, boolean]> = [
    [0, "just now", false],
    [59_999, "just now", false],
    [MIN, "1 minute ago", false],
    [59 * MIN + 59_999, "59 minutes ago", false],
    [HOUR, "1 hour ago", false],
    [23 * HOUR + 59 * MIN + 59_999, "23 hours ago", false],
    [DAY, "1 day ago", true],
    [DAY + HOUR, "1 day ago", true],
    [6 * DAY + 23 * HOUR, "6 days ago", true],
    [MAX_AGE_MS, "7 days ago", true],
  ];
  it.each(cases)("age %d ms reads %s (old warning %s)", (age, label, old) => {
    const text = bannerText(T, T + age, when);
    expect(text).toContain(`, ${label}.`);
    expect(text.includes("This is more than a day old.")).toBe(old);
    expect(text).toContain("Saved on this device.");
    expect(text).toContain("may be out of date");
    expect(text).toContain("Changes need a connection.");
    expect(text).toContain(when(T));
    expect(text).not.toMatch(/\b(current|currently|latest|live|synced|syncing|up to date)\b/i);
  });
});

describe("QA AC14 scheduled wake is exact", () => {
  it("never overshoots the first ineligible millisecond and wakes exactly on it", () => {
    for (const start of [
      0,
      1,
      59_999,
      HOUR - 1,
      DAY - 1,
      3 * DAY + 17,
      MAX_AGE_MS - 7,
      MAX_AGE_MS,
    ]) {
      let now = T + start;
      let steps = 0;
      for (;;) {
        const wait = nextWakeMs(T, now);
        expect(wait).toBeGreaterThanOrEqual(1);
        expect(wait).toBeLessThanOrEqual(BACKWARD_TOLERANCE_MS);
        now += wait;
        if (classifyAge(T, now) !== "eligible") break;
        expect(++steps).toBeLessThan(5000);
      }
      expect(now).toBe(T + MAX_AGE_MS + 1);
    }
  });
  it("a clock behind the save time still wakes within 5 minutes", () => {
    expect(nextWakeMs(T, T - 4 * MIN)).toBeLessThanOrEqual(BACKWARD_TOLERANCE_MS);
    expect(nextWakeMs(T, T - 4 * MIN)).toBeGreaterThanOrEqual(1);
  });
  it("an already-late wake still returns a positive delay (never negative or zero)", () => {
    expect(nextWakeMs(T, T + MAX_AGE_MS + 10 * DAY)).toBe(1);
  });
});

describe("QA AC21 size bound in bytes, and bad timestamps", () => {
  const binding = {
    u: "u".repeat(8),
    h: "h".repeat(8),
    k: Buffer.alloc(32, 7).toString("base64"),
  };
  const make = () => {
    const files = new FakeFiles();
    const clock = new FakeClock(T);
    const store = createSnapshotStore({ files, cipher: new NodeCipher(), clock });
    return { files, clock, store };
  };
  const overhead = (view: "pantry") =>
    utf8Length(
      encodeEnvelope({
        v: FORMAT_VERSION,
        view,
        savedAt: T,
        userTag: binding.u,
        householdTag: binding.h,
        payload: { pad: "" },
      }),
    );

  it("exactly 1 MiB of envelope text is saved; one more byte is not, and the older copy is removed", async () => {
    const { files, store } = make();
    const room = MAX_SNAPSHOT_BYTES - overhead("pantry");
    expect(await store.save("pantry", binding, { pad: "x".repeat(room) }, T)).toBe("saved");
    expect(files.data.has("pantry.snap")).toBe(true);
    expect(await store.save("pantry", binding, { pad: "x".repeat(room + 1) }, T)).toBe("too-large");
    expect(files.data.has("pantry.snap")).toBe(false);
  });
  it("counts bytes, not characters: multibyte text under the character count is still too large", async () => {
    const { files, store } = make();
    const room = MAX_SNAPSHOT_BYTES - overhead("pantry");
    const pad = "é".repeat(Math.floor(room / 2) + 1); // fewer characters than the bound, more bytes
    expect(pad.length).toBeLessThan(MAX_SNAPSHOT_BYTES);
    expect(await store.save("pantry", binding, { pad }, T)).toBe("too-large");
    expect(files.data.size).toBe(0);
  });
  it.each([NaN, Infinity, -Infinity])("a saved time of %s is never readable back", async (bad) => {
    const { store, files } = make();
    await store.save("pantry", binding, [], bad);
    expect((await store.read("pantry", binding)).status).toBe("none");
    expect(files.data.has("pantry.snap")).toBe(false); // discarded on discovery
  });
  it("a snapshot stamped in the future beyond tolerance is discarded on read", async () => {
    const { files, store } = make();
    await store.save("pantry", binding, [], T + BACKWARD_TOLERANCE_MS + 1);
    expect((await store.read("pantry", binding)).status).toBe("none");
    expect(files.data.has("pantry.snap")).toBe(false);
  });
});
