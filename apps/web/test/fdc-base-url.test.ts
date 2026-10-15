import { describe, expect, it } from "vitest";
import { safeFdcBaseUrl } from "@/lib/fdc-base-url";

describe("safeFdcBaseUrl", () => {
  it("honors only the real provider origin or a loopback http host", () => {
    expect(safeFdcBaseUrl("https://api.nal.usda.gov")).toBe("https://api.nal.usda.gov");
    expect(safeFdcBaseUrl("https://api.nal.usda.gov/extra?x=1")).toBe("https://api.nal.usda.gov");
    expect(safeFdcBaseUrl("http://127.0.0.1:9")).toBe("http://127.0.0.1:9");
    expect(safeFdcBaseUrl("http://localhost:4000")).toBe("http://localhost:4000");
  });
  it("refuses everything else, so the key can never go to another host", () => {
    for (const bad of [
      undefined,
      "",
      "not a url",
      "http://api.nal.usda.gov",
      "https://evil.example",
      "https://api.nal.usda.gov.evil.example",
      "http://evil.example:80",
      "http://127.0.0.1.evil.example",
      "ftp://127.0.0.1",
    ]) {
      expect(safeFdcBaseUrl(bad), String(bad)).toBeUndefined();
    }
  });
});
