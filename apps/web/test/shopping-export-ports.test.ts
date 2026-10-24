// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { createBrowserPorts, browserPorts, localIsoDate } from "@/lib/shopping-export-ports";

const now = () => 1;
const abort = () => Object.assign(new Error("aborted"), { name: "AbortError" });

describe("createBrowserPorts", () => {
  it("is unavailable without a clipboard write or a share facility", () => {
    expect(createBrowserPorts({ now }).copy).toBeNull();
    expect(createBrowserPorts({ now }).share).toBeNull();
    expect(createBrowserPorts({ clipboard: {}, now }).copy).toBeNull();
    expect(createBrowserPorts({ now }).now).toBe(now);
  });

  it("copies through writeText and passes its rejection on", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    await createBrowserPorts({ clipboard: { writeText }, now }).copy!("a\nb");
    expect(writeText).toHaveBeenCalledWith("a\nb");
    writeText.mockRejectedValue(new Error("denied"));
    await expect(createBrowserPorts({ clipboard: { writeText }, now }).copy!("x")).rejects.toThrow(
      "denied",
    );
  });

  it("shares exactly { text } and maps the outcomes", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    const ports = createBrowserPorts({ share, now });
    await expect(ports.share!("hello")).resolves.toBe("closed");
    expect(share).toHaveBeenCalledWith({ text: "hello" });
    expect(Object.keys(share.mock.calls[0]![0])).toEqual(["text"]);
    share.mockRejectedValueOnce(abort());
    await expect(ports.share!("hello")).resolves.toBe("cancelled");
    share.mockRejectedValueOnce(new Error("NotAllowedError"));
    await expect(ports.share!("hello")).rejects.toThrow("NotAllowedError");
    share.mockRejectedValueOnce(null);
    await expect(ports.share!("hello")).rejects.toBeNull();
  });
});

describe("browserPorts", () => {
  afterEach(() => {
    Reflect.deleteProperty(navigator, "share");
    Reflect.deleteProperty(navigator, "clipboard");
  });

  it("is unavailable where the browser provides neither", () => {
    const ports = browserPorts();
    expect(ports.copy).toBeNull();
    expect(ports.share).toBeNull();
  });

  it("calls navigator.share and the clipboard with the navigator as receiver", async () => {
    const seen: unknown[] = [];
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: function (this: unknown, data: unknown) {
        seen.push(this, data);
        return Promise.resolve();
      },
    });
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText(this: unknown, t: string) {
          seen.push(this, t);
          return Promise.resolve();
        },
      },
    });
    const ports = browserPorts();
    await ports.share!("s");
    await ports.copy!("c");
    expect(seen[0]).toBe(navigator);
    expect(seen[1]).toEqual({ text: "s" });
    expect(seen[2]).toBe(navigator.clipboard);
    expect(seen[3]).toBe("c");
    expect(Math.abs(ports.now() - Date.now())).toBeLessThan(1000);
  });
});

describe("localIsoDate", () => {
  const utc = (h: number, min: number) => Date.UTC(2026, 9, 21, h, min);

  it("uses the offset (positive west of UTC) around local midnight", () => {
    // 2026-10-21 04:59 UTC is 23:59 on the 20th at UTC-5 (offset 300) and 06:59 on the 21st at UTC+2.
    expect(localIsoDate(utc(4, 59), 300)).toBe("2026-10-20");
    expect(localIsoDate(utc(5, 0), 300)).toBe("2026-10-21");
    expect(localIsoDate(utc(21, 59), -120)).toBe("2026-10-21");
    expect(localIsoDate(utc(22, 0), -120)).toBe("2026-10-22");
    expect(localIsoDate(utc(0, 0), 0)).toBe("2026-10-21");
  });

  it("defaults to the device offset and matches the device calendar date", () => {
    for (const ms of [
      utc(0, 0),
      utc(4, 59),
      utc(12, 0),
      utc(23, 59),
      Date.UTC(2027, 0, 1, 0, 30),
    ]) {
      const d = new Date(ms);
      const p = (n: number) => String(n).padStart(2, "0");
      expect(localIsoDate(ms)).toBe(`${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`);
      expect(localIsoDate(ms)).toBe(localIsoDate(ms, d.getTimezoneOffset()));
    }
  });

  it("never throws and returns a string the formatter rejects for a bad time", () => {
    for (const ms of [NaN, Infinity, -Infinity, 8.64e15 + 1]) {
      expect(() => localIsoDate(ms)).not.toThrow();
      expect(localIsoDate(ms)).not.toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });
});
