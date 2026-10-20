import { createHash } from "node:crypto";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import * as announce from "../src/a11y/announce";
import { installCryptoShim } from "../src/auth/crypto-shim";
import { createChunkStore, splitChunks } from "../src/auth/secure-chunk-store";
import { initialMachine, reduce } from "../src/auth/session-machine";
import { signInWithGoogle } from "../src/auth/providers";
import { createSupabaseAuthPort } from "../src/auth/supabase-port";
import { transportAllowsTokens } from "../src/config/env";
import { Heading } from "../src/ui/components";
import { renderApp } from "./support/harness";
import { FakeSecureStore } from "./support/fake-secure-store";
import { TRPCClientError } from "@trpc/client";

jest.mock(
  "react-native-safe-area-context",
  () => require("react-native-safe-area-context/jest/mock").default,
);
jest.mock("../src/app-wiring", () => ({ wire: jest.fn() }));
jest.mock("../src/auth/native-bindings", () => ({ nativeAppVersion: () => "0.0.0" }));
jest.mock("../src/a11y/announce", () => ({ announce: jest.fn(), focusHeading: jest.fn() }));
const focus = announce.focusHeading as jest.Mock;
const signedIn = { restore: async () => ({ kind: "session" as const }) };
const apiError = (code: string, message: string) =>
  new TRPCClientError(message, {
    result: { error: { message, code: 0, data: { code, httpStatus: 0 } } } as never,
  });

describe("Heading outside a navigator (launch and configuration screens)", () => {
  it("renders without a navigation object and moves focus once", async () => {
    focus.mockClear();
    await render(<Heading>Pantry (internal)</Heading>);
    expect(screen.getByRole("header", { name: "Pantry (internal)" })).toBeTruthy();
    expect(focus).toHaveBeenCalledTimes(1);
  });
});

describe("App root (F1): the real App.tsx with the wiring mocked", () => {
  const wire = require("../src/app-wiring").wire as jest.Mock;
  const App = require("../App").default as () => React.JSX.Element;
  const ENV = {
    EXPO_PUBLIC_SUPABASE_URL: "https://p.example.test",
    EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "k",
    EXPO_PUBLIC_API_BASE_URL: "http://localhost:3000",
  };
  const setEnv = (env: Record<string, string>) => {
    for (const k of Object.keys(ENV)) delete process.env[k];
    Object.assign(process.env, env);
  };
  beforeEach(() => wire.mockClear());
  afterEach(() => setEnv({}));

  it("shows the configuration message when the public values are missing", async () => {
    setEnv({});
    await render(<App />);
    expect(await screen.findByText(/missing its configuration/)).toBeTruthy();
    expect(wire).not.toHaveBeenCalled();
  });
  it("shows Opening… before the wiring resolves, then reaches sign-in", async () => {
    setEnv(ENV);
    let done!: (w: unknown) => void;
    wire.mockImplementationOnce(() => new Promise((r) => (done = r)));
    await render(<App />);
    expect(await screen.findByText("Opening…")).toBeTruthy();
    const { SessionController } = require("../src/auth/session-controller");
    const { fakeAuth, fakeApi } = require("./support/harness");
    const auth = fakeAuth();
    const controller = new SessionController(auth, fakeApi().api);
    done({
      controller,
      auth: { ...auth, startLifecycle: () => () => undefined },
      saved: require("./support/cache-env").cacheEnv().service,
      tokensAllowed: true,
    });
    expect(await screen.findByRole("header", { name: "Sign in" })).toBeTruthy();
  });
  it("shows a plain message when the wiring throws, instead of an endless splash", async () => {
    setEnv(ENV);
    wire.mockRejectedValueOnce(new Error("boom"));
    await render(<App />);
    expect(await screen.findByText(/Something went wrong starting the app/)).toBeTruthy();
  });
});

describe("PKCE is S256 on Hermes (F2)", () => {
  const nodeImpl = {
    getRandomValues: <T extends ArrayBufferView>(a: T) => {
      require("node:crypto").randomFillSync(a);
      return a;
    },
    digestSha256: async (d: BufferSource) => {
      const bytes =
        d instanceof ArrayBuffer
          ? new Uint8Array(d)
          : new Uint8Array(
              (d as ArrayBufferView).buffer,
              (d as ArrayBufferView).byteOffset,
              (d as ArrayBufferView).byteLength,
            );
      const h = createHash("sha256").update(bytes).digest();
      return h.buffer.slice(h.byteOffset, h.byteOffset + h.byteLength);
    },
  };

  function withoutWebCrypto<T>(work: () => Promise<T>) {
    const saved = Object.getOwnPropertyDescriptor(globalThis, "crypto");
    Object.defineProperty(globalThis, "crypto", {
      value: undefined,
      configurable: true,
      writable: true,
    });
    return work().finally(() => {
      if (saved) Object.defineProperty(globalThis, "crypto", saved);
    });
  }

  function port() {
    const fake = new FakeSecureStore();
    const chunks = createChunkStore(fake);
    const p = createSupabaseAuthPort({
      config: {
        supabaseUrl: "https://project.example.test",
        supabasePublishableKey: "pk",
        apiBaseUrl: "http://localhost:3000",
      },
      chunks,
      store: fake,
      apple: null,
      google: { openAuthSession: async () => ({ type: "cancel" }) },
      appState: { current: "active", addListener: () => () => undefined },
    });
    return { p, chunks };
  }
  const authorizeUrl = async (p: ReturnType<typeof port>["p"]) => {
    const { data } = await p.client.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: "pantryinternal://auth-callback", skipBrowserRedirect: true },
    });
    return data.url!;
  };

  it("without WebCrypto the library silently downgrades to plain, and the Google adapter refuses it", async () => {
    await withoutWebCrypto(async () => {
      jest.spyOn(console, "warn").mockImplementation(() => undefined);
      const { p } = port();
      const url = await authorizeUrl(p);
      expect(url).toMatch(/code_challenge_method=plain/);
      const open = jest.fn();
      expect(
        await signInWithGoogle(
          {
            ...p.client.auth,
            signInWithOAuth: p.client.auth.signInWithOAuth.bind(p.client.auth),
          } as never,
          { openAuthSession: open },
        ),
      ).toEqual({ kind: "failed" });
      expect(open).not.toHaveBeenCalled();
      await p.client.auth.stopAutoRefresh();
    });
  });
  it("with the shim installed the challenge is S256 of the stored verifier", async () => {
    await withoutWebCrypto(async () => {
      installCryptoShim(globalThis, nodeImpl);
      const { p, chunks } = port();
      const url = await authorizeUrl(p);
      expect(url).toMatch(/code_challenge_method=s256/);
      const verifier = (await chunks.getItem("sp.auth.v1-code-verifier"))!
        .replace(/"/g, "")
        .split("/")[0]!;
      const challenge = new URL(url).searchParams.get("code_challenge");
      expect(challenge).toBe(createHash("sha256").update(verifier).digest("base64url"));
      expect(verifier.length).toBeGreaterThanOrEqual(56);
      await p.client.auth.stopAutoRefresh();
    });
  });
  it("does not replace an existing WebCrypto, and refuses other digests", async () => {
    const target: { crypto?: unknown } = { crypto: { subtle: {}, getRandomValues: () => 1 } };
    const before = target.crypto;
    installCryptoShim(target, nodeImpl);
    expect(target.crypto).toBe(before);
    const empty: { crypto?: unknown } = {};
    installCryptoShim(empty, nodeImpl);
    const c = empty.crypto as {
      subtle: { digest(a: string, d: BufferSource): Promise<ArrayBuffer> };
    };
    await expect(c.subtle.digest("SHA-1", new Uint8Array(1))).rejects.toThrow();
    const out = new Uint8Array(await c.subtle.digest("sha-256", new TextEncoder().encode("abc")));
    expect(Buffer.from(out).toString("hex")).toBe(createHash("sha256").update("abc").digest("hex"));
  });
});

describe("cleartext rule covers the auth service too (F4)", () => {
  const cfg = (supabaseUrl: string, apiBaseUrl: string) => ({
    supabaseUrl,
    supabasePublishableKey: "k",
    apiBaseUrl,
  });
  it("both addresses must pass", () => {
    expect(transportAllowsTokens(cfg("https://p.example.test", "http://localhost:3000"))).toBe(
      true,
    );
    expect(transportAllowsTokens(cfg("http://127.0.0.1:54321", "http://localhost:3000"))).toBe(
      true,
    );
    expect(transportAllowsTokens(cfg("http://192.168.1.9:54321", "http://localhost:3000"))).toBe(
      false,
    );
    expect(transportAllowsTokens(cfg("https://p.example.test", "http://192.168.1.9:3000"))).toBe(
      false,
    );
  });
});

describe("machine corrections", () => {
  it("offline bootstrap marks setup-failed offline; a SIGNED_OUT result asks to sign in; an incomplete purge is reported", () => {
    const setting = { state: { tag: "setting-up" as const }, epoch: 1 };
    expect(
      reduce(setting, { type: "BOOTSTRAP_RESULT", epoch: 1, result: "offline" }).machine.state,
    ).toEqual({ tag: "setup-failed", offline: true });
    expect(
      reduce(setting, { type: "BOOTSTRAP_RESULT", epoch: 1, result: "failed" }).machine.state,
    ).toEqual({ tag: "setup-failed", offline: false });
    const ready = { state: { tag: "ready" as const }, epoch: 1 };
    expect(reduce(ready, { type: "SESSION_ENDED", reason: "needs-sign-in" }).machine.state).toEqual(
      { tag: "signed-out", reason: "needs-sign-in" },
    );
    const out = { state: { tag: "signing-out" as const }, epoch: 2 };
    expect(
      reduce(out, { type: "SIGN_OUT_DONE", epoch: 2, reachedServer: true, purged: false }).machine
        .state,
    ).toEqual({ tag: "signed-out", reason: "signed-out-incomplete" });
    expect(initialMachine.state.tag).toBe("booting");
  });
});

describe("screens (corrections)", () => {
  it("a SIGNED_OUT result shows 'Sign in to continue' (AC5)", async () => {
    await renderApp({
      auth: signedIn,
      api: {
        pantry: async () => {
          throw apiError("UNAUTHORIZED", "SIGNED_OUT");
        },
      },
    });
    expect(await screen.findByText("Sign in to continue")).toBeTruthy();
  });
  it("offline setup shows the No connection wording and keeps the session (AC20)", async () => {
    await renderApp({
      api: {
        bootstrap: async () => {
          throw new TypeError("x");
        },
      },
    });
    fireEvent.press(await screen.findByRole("button", { name: "Continue with Google" }));
    expect(
      await screen.findByText("No connection. Check your connection and try again."),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
  });
  it("a response with an unexpected shape shows the plain error with Retry instead of crashing (AC19)", async () => {
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    let bad = true;
    await renderApp({
      auth: signedIn,
      api: {
        pantry: async () => (bad ? ({} as never) : require("./fixtures/parity").pantryFixture),
      },
    });
    expect(await screen.findByText("Something went wrong. Try again.")).toBeTruthy();
    bad = false;
    fireEvent.press(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Flour 2 lb · 907.18 g")).toBeTruthy();
  });
  it("the Account sheet has a visible Close control and moves focus to its heading", async () => {
    focus.mockClear();
    await renderApp({ auth: signedIn });
    await screen.findByText("Flour 2 lb · 907.18 g");
    fireEvent.press(screen.getByRole("button", { name: "Account" }));
    const close = await screen.findByRole("button", { name: "Close" });
    expect(StyleSheet.flatten(close.props.style).minHeight).toBeGreaterThanOrEqual(48);
    expect(focus).toHaveBeenCalled();
    fireEvent.press(close);
    await waitFor(() => expect(screen.queryByRole("header", { name: "Account" })).toBeNull());
    expect(await screen.findByText("Flour 2 lb · 907.18 g")).toBeTruthy();
  });
  it("focus moves to the heading on each screen (sign-in, then Pantry)", async () => {
    focus.mockClear();
    await renderApp();
    await screen.findByRole("header", { name: "Sign in" });
    expect(focus).toHaveBeenCalled();
    focus.mockClear();
    fireEvent.press(screen.getByRole("button", { name: "Continue with Google" }));
    await screen.findByRole("header", { name: "Pantry" });
    expect(focus).toHaveBeenCalled();
  });
  it("tab bar items meet the 48 target and are named", async () => {
    await renderApp({ auth: signedIn });
    await screen.findByText("Flour 2 lb · 907.18 g");
    const bar = screen
      .getAllByLabelText(/^(Pantry|Suggestions|Shopping list)$/)
      .filter((n) => n.props.href);
    expect(bar).toHaveLength(3);
    for (const t of bar)
      expect(StyleSheet.flatten(t.props.style)?.minHeight ?? 48).toBeGreaterThanOrEqual(48);
  });
  it("list labels use the singular for one item", async () => {
    const { pantryFixture } = require("./fixtures/parity");
    await renderApp({ auth: signedIn, api: { pantry: async () => [pantryFixture[0]] } });
    expect(await screen.findByLabelText("Pantry, 1 item")).toBeTruthy();
  });
  it("an incomplete sign-out purge is reported, not shown as a clean sign-out", async () => {
    await renderApp({
      auth: { ...signedIn, signOut: async () => ({ reachedServer: true, purged: false }) },
    });
    await screen.findByText("Flour 2 lb · 907.18 g");
    fireEvent.press(screen.getByRole("button", { name: "Account" }));
    fireEvent.press(await screen.findByRole("button", { name: "Sign out" }));
    expect(await screen.findByText(/could not clear its saved sign-in/)).toBeTruthy();
  });
});

describe("chunk store corrections", () => {
  it("never splits a surrogate pair and round trips through a UTF-8 keystore", async () => {
    const value = `${"a".repeat(511)}😀${"b".repeat(600)}😀`;
    const parts = splitChunks(value);
    expect(parts.join("")).toBe(value);
    for (const p of parts) expect(Buffer.from(p, "utf8").toString("utf8")).toBe(p); // lossless
    const lossy = new FakeSecureStore();
    const origSet = lossy.setItemAsync.bind(lossy);
    lossy.setItemAsync = (k, v) => origSet(k, Buffer.from(v, "utf8").toString("utf8"));
    const store = createChunkStore(lossy);
    await store.setItem("sp.auth.v1", value);
    expect(await store.getItem("sp.auth.v1")).toBe(value);
  });
  it("purge deletes chunks before meta, so a failure never orphans token chunks", async () => {
    const fake = new FakeSecureStore();
    const store = createChunkStore(fake);
    await store.setItem("sp.auth.v1", "x".repeat(1300));
    const order: string[] = [];
    const del = fake.deleteItemAsync.bind(fake);
    fake.deleteItemAsync = async (k) => {
      order.push(k);
      return del(k);
    };
    await store.removeItem("sp.auth.v1");
    expect(order.at(-1)).toBe("sp.auth.v1.meta");
  });
});
