import { apiTransportAllowsTokens, readConfig } from "../src/config/env";

describe("readConfig", () => {
  it("needs all three public values and trims trailing slashes", () => {
    expect(readConfig({})).toBeNull();
    expect(
      readConfig({
        EXPO_PUBLIC_SUPABASE_URL: "https://x.example.test",
        EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "k",
      }),
    ).toBeNull();
    expect(
      readConfig({
        EXPO_PUBLIC_SUPABASE_URL: "https://x.example.test/",
        EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "k",
        EXPO_PUBLIC_API_BASE_URL: "http://localhost:3000/",
      }),
    ).toEqual({
      supabaseUrl: "https://x.example.test",
      supabasePublishableKey: "k",
      apiBaseUrl: "http://localhost:3000",
    });
  });
  it("rejects values that are not http(s) URLs", () => {
    expect(
      readConfig({
        EXPO_PUBLIC_SUPABASE_URL: "ftp://x",
        EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "k",
        EXPO_PUBLIC_API_BASE_URL: "http://localhost",
      }),
    ).toBeNull();
  });
});

describe("apiTransportAllowsTokens (no real token crosses a LAN in cleartext)", () => {
  it("allows https anywhere", () => {
    expect(apiTransportAllowsTokens("https://api.example.test")).toBe(true);
    expect(apiTransportAllowsTokens("https://192.168.1.5:3000")).toBe(true);
  });
  it("allows http only to the developer machine itself", () => {
    for (const u of [
      "http://localhost:3000",
      "http://127.0.0.1:3000",
      "http://[::1]:3000",
      "http://10.0.2.2:3000",
    ]) {
      expect(apiTransportAllowsTokens(u)).toBe(true);
    }
  });
  it("blocks http to a LAN address or any other host", () => {
    for (const u of [
      "http://192.168.1.5:3000",
      "http://10.0.0.7:3000",
      "http://my-mac.local:3000",
      "http://example.test",
      "http://localhost.evil.test",
      "not a url",
    ]) {
      expect(apiTransportAllowsTokens(u)).toBe(false);
    }
  });
});
