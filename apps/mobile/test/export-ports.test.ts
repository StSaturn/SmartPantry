import { setStringAsync } from "expo-clipboard";
import { Share } from "react-native";
import { nativePorts } from "../src/export/native-ports";
import { localIsoDate, unavailablePorts } from "../src/export/ports";

// Unit evidence with a fake Share and a fake clipboard, NOT device evidence.
jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn() }));
const clipboard = setStringAsync as jest.Mock;
afterEach(() => jest.restoreAllMocks());

describe("native ports", () => {
  it("copy writes the exact text and turns a false result or a throw into a rejection", async () => {
    clipboard.mockResolvedValueOnce(true);
    await expect(nativePorts.copy!("a\nb")).resolves.toBeUndefined();
    expect(clipboard).toHaveBeenLastCalledWith("a\nb");
    clipboard.mockResolvedValueOnce(false);
    await expect(nativePorts.copy!("x")).rejects.toThrow();
    clipboard.mockRejectedValueOnce(new Error("native"));
    await expect(nativePorts.copy!("x")).rejects.toThrow("native");
  });
  it("share passes exactly { message } and no second argument; dismissed maps to cancelled", async () => {
    const spy = jest.spyOn(Share, "share");
    spy.mockResolvedValueOnce({ action: Share.dismissedAction, activityType: undefined });
    await expect(nativePorts.share!("hello")).resolves.toBe("cancelled");
    spy.mockResolvedValueOnce({ action: Share.sharedAction, activityType: undefined });
    await expect(nativePorts.share!("hello")).resolves.toBe("closed");
    spy.mockResolvedValueOnce({ action: "somethingElse" } as never);
    await expect(nativePorts.share!("hello")).resolves.toBe("closed");
    for (const call of spy.mock.calls) {
      expect(call).toEqual([{ message: "hello" }]);
      expect(Object.keys(call[0])).toEqual(["message"]);
      expect(call).toHaveLength(1);
    }
    spy.mockRejectedValueOnce(new Error("no"));
    await expect(nativePorts.share!("hello")).rejects.toThrow("no");
  });
  it("the default context ports offer nothing and read the real clock", () => {
    expect(unavailablePorts.copy).toBeNull();
    expect(unavailablePorts.share).toBeNull();
    expect(typeof unavailablePorts.now()).toBe("number");
    expect(typeof nativePorts.now()).toBe("number");
  });
});

describe("localIsoDate", () => {
  const ms = Date.UTC(2026, 9, 20, 23, 30); // 2026-10-20 23:30 UTC
  it("uses explicit offsets (positive west of UTC) around local midnight", () => {
    expect(localIsoDate(ms, 0)).toBe("2026-10-20");
    expect(localIsoDate(ms, -60)).toBe("2026-10-21"); // UTC+1: 00:30 on the 21st
    expect(localIsoDate(ms, 300)).toBe("2026-10-20"); // UTC-5: 18:30
    expect(localIsoDate(Date.UTC(2026, 9, 21, 2, 0), 300)).toBe("2026-10-20"); // UTC-5: 21:00 on the 20th
    expect(localIsoDate(Date.UTC(2026, 9, 20, 0, 30), 60)).toBe("2026-10-19"); // UTC-1: 23:30 on the 19th
    expect(localIsoDate(Date.UTC(2026, 0, 1, 0, 0), 0)).toBe("2026-01-01");
  });
  it("matches the device's own calendar date for several instants (catches an inverted sign)", () => {
    const pad = (n: number) => String(n).padStart(2, "0");
    for (const t of [
      ms,
      0,
      1_700_000_000_000,
      Date.UTC(2026, 11, 31, 23, 59),
      new Date(2026, 5, 15, 0, 5).getTime(),
    ]) {
      const d = new Date(t);
      expect(localIsoDate(t)).toBe(
        `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
      );
      expect(localIsoDate(t)).toBe(localIsoDate(t, d.getTimezoneOffset()));
    }
  });
  it("returns a string the formatter rejects for a non-finite time, and never throws", () => {
    for (const bad of [NaN, Infinity, -Infinity]) expect(localIsoDate(bad)).toBe("invalid");
  });
});
