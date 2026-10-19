import { FakeSecureStore } from "./support/fake-secure-store";

const mockStore = new FakeSecureStore();
jest.mock("../src/auth/native-bindings", () => ({
  secureStore: mockStore,
  installTime: async () => null,
  google: { openAuthSession: async () => ({ type: "cancel" }) },
  apple: null,
  appState: { current: "active", addListener: () => () => undefined },
  nativeAppVersion: () => "0.0.0",
}));

jest.mock("../src/cache/native-bindings", () => ({
  systemClock: { now: () => Date.now() },
  formatWhen: (ms: number) => String(ms),
  cacheFiles: {
    size: async () => null,
    read: async () => null,
    write: async () => undefined,
    move: async () => undefined,
    remove: async () => undefined,
    removeAll: async () => undefined,
    list: jest.fn(async () => []),
  },
  cacheCipher: { generateKey: async () => "k", seal: async () => "s", open: async () => null },
  cacheDigest: { sha256Hex: async (t: string) => t },
}));

import { wire } from "../src/app-wiring";

const config = (apiBaseUrl: string, supabaseUrl = "https://project.example.test") => ({
  supabaseUrl,
  supabasePublishableKey: "pk",
  apiBaseUrl,
});

describe("composition root (wire)", () => {
  it("builds the saved-data service and sweeps stray files before the session restores (D18)", async () => {
    const { cacheFiles } = require("../src/cache/native-bindings") as {
      cacheFiles: { list: jest.Mock };
    };
    cacheFiles.list.mockClear();
    const w = await wire(config("https://api.example.test"));
    await w.auth.client.auth.stopAutoRefresh();
    expect(w.saved).toBeDefined();
    expect(cacheFiles.list).toHaveBeenCalled();
    expect(w.controller.state.tag).toBe("booting"); // controller.start() is the caller's job, after the sweep
  });

  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
  });

  it("blocks every API call on a cleartext LAN address without touching the network", async () => {
    const spy = jest.fn();
    global.fetch = spy as never;
    const w = await wire(config("http://192.168.1.20:3000"));
    expect(w.tokensAllowed).toBe(false);
    await w.auth.client.auth.stopAutoRefresh();
    // The controller's API goes through the guarded fetch: bootstrap fails as a network error, nothing is sent.
    w.controller.dispatch({ type: "RESTORED", result: { kind: "none" } });
    w.controller.dispatch({ type: "CHOOSE_PROVIDER", provider: "google" });
    await new Promise((r) => setTimeout(r, 20));
    expect(spy).not.toHaveBeenCalledWith(
      expect.stringContaining("192.168.1.20"),
      expect.anything(),
    );
  });
  it("allows loopback and https, and blocks a cleartext LAN auth service", async () => {
    for (const [api, auth, ok] of [
      ["http://localhost:3000", "https://project.example.test", true],
      ["https://api.example.test", "https://project.example.test", true],
      ["http://localhost:3000", "http://192.168.1.9:54321", false],
    ] as const) {
      const w = await wire(config(api, auth));
      expect(w.tokensAllowed).toBe(ok);
      await w.auth.client.auth.stopAutoRefresh();
    }
  });
  it("installs the S256 crypto shim before the client exists", async () => {
    const saved = Object.getOwnPropertyDescriptor(globalThis, "crypto");
    Object.defineProperty(globalThis, "crypto", {
      value: undefined,
      configurable: true,
      writable: true,
    });
    try {
      const w = await wire(config("http://localhost:3000"));
      expect(typeof (globalThis.crypto as { subtle?: unknown } | undefined)?.subtle).toBe("object");
      await w.auth.client.auth.stopAutoRefresh();
    } finally {
      if (saved) Object.defineProperty(globalThis, "crypto", saved);
    }
  });
});
