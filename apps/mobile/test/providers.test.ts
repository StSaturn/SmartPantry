import { createHash, randomBytes } from "node:crypto";
import {
  parseCallbackUrl,
  signInWithApple,
  signInWithGoogle,
  type AppleDeps,
  type SignInClient,
} from "../src/auth/providers";
import { AUTH_CALLBACK_URL } from "../src/config/env";

const AUTHORIZE_URL =
  "https://auth.example.test/authorize?code_challenge=abc&code_challenge_method=s256";
const sha256 = (v: string) => createHash("sha256").update(v).digest("hex");

function client(over: Partial<SignInClient> = {}): jest.Mocked<SignInClient> {
  return {
    signInWithIdToken: jest.fn(async () => ({ error: null })),
    signInWithOAuth: jest.fn(async () => ({
      data: { url: AUTHORIZE_URL },
      error: null,
    })),
    exchangeCodeForSession: jest.fn(async () => ({ error: null })),
    ...over,
  } as jest.Mocked<SignInClient>;
}

function appleDeps(result: () => Promise<{ identityToken: string | null }>) {
  const signInAsync = jest.fn(
    result as (o: {
      requestedScopes: unknown[];
      nonce: string;
    }) => Promise<{ identityToken: string | null }>,
  );
  const deps: AppleDeps = {
    apple: { signInAsync, scopeEmail: "EMAIL" },
    digestSha256Hex: async (v) => sha256(v),
    randomHex: async (n) => randomBytes(n).toString("hex"),
  };
  return { deps, signInAsync };
}

describe("Apple sign-in nonce (Q5)", () => {
  it("sends hash(raw) to Apple and the raw nonce to Supabase; requests the email scope only", async () => {
    const c = client();
    const { deps, signInAsync } = appleDeps(async () => ({ identityToken: "apple-id-token" }));
    expect(await signInWithApple(c, deps)).toEqual({ kind: "success" });
    const asked = signInAsync.mock.calls[0]![0];
    const sent = c.signInWithIdToken.mock.calls[0]![0];
    expect(asked.requestedScopes).toEqual(["EMAIL"]);
    expect(sent.provider).toBe("apple");
    expect(sent.token).toBe("apple-id-token");
    expect(sent.nonce).not.toBe(asked.nonce);
    expect(asked.nonce).toBe(sha256(sent.nonce));
    expect(sent.nonce).toMatch(/^[0-9a-f]{64}$/);
  });
  it("uses a fresh nonce each time", async () => {
    const c = client();
    const { deps } = appleDeps(async () => ({ identityToken: "t" }));
    await signInWithApple(c, deps);
    await signInWithApple(c, deps);
    expect(c.signInWithIdToken.mock.calls[0]![0].nonce).not.toBe(
      c.signInWithIdToken.mock.calls[1]![0].nonce,
    );
  });
  it("treats a dismissed sheet as cancelled, with no vendor call", async () => {
    const c = client();
    const { deps } = appleDeps(async () => {
      throw Object.assign(new Error("x"), { code: "ERR_REQUEST_CANCELED" });
    });
    expect(await signInWithApple(c, deps)).toEqual({ kind: "cancelled" });
    expect(c.signInWithIdToken).not.toHaveBeenCalled();
  });
  it("fails on other native errors, a missing identity token, and vendor errors; offline is separate", async () => {
    const c = client();
    expect(
      await signInWithApple(
        c,
        appleDeps(async () => {
          throw new Error("boom");
        }).deps,
      ),
    ).toEqual({ kind: "failed" });
    expect(await signInWithApple(c, appleDeps(async () => ({ identityToken: null })).deps)).toEqual(
      {
        kind: "failed",
      },
    );
    const bad = client({
      signInWithIdToken: jest.fn(async () => ({ error: { name: "AuthApiError" } })),
    });
    expect(
      await signInWithApple(bad, appleDeps(async () => ({ identityToken: "t" })).deps),
    ).toEqual({
      kind: "failed",
    });
    const off = client({
      signInWithIdToken: jest.fn(async () => ({ error: { name: "AuthRetryableFetchError" } })),
    });
    expect(
      await signInWithApple(off, appleDeps(async () => ({ identityToken: "t" })).deps),
    ).toEqual({
      kind: "offline",
    });
  });
});

describe("Google PKCE callback (Q5)", () => {
  it("parses the code from the query or fragment, and errors", () => {
    expect(parseCallbackUrl(`${AUTH_CALLBACK_URL}?code=abc%20d`)).toEqual({
      kind: "code",
      code: "abc d",
    });
    expect(parseCallbackUrl(`${AUTH_CALLBACK_URL}#code=xyz`)).toEqual({
      kind: "code",
      code: "xyz",
    });
    expect(parseCallbackUrl(`${AUTH_CALLBACK_URL}?error=access_denied&code=abc`)).toEqual({
      kind: "error",
    });
    expect(parseCallbackUrl(`${AUTH_CALLBACK_URL}?error_code=x`)).toEqual({ kind: "error" });
    expect(parseCallbackUrl(AUTH_CALLBACK_URL)).toEqual({ kind: "none" });
    expect(parseCallbackUrl(`${AUTH_CALLBACK_URL}?code=`)).toEqual({ kind: "none" });
  });
  it("opens the system browser with the registered redirect and exchanges the code", async () => {
    const c = client();
    const open = jest.fn(async () => ({
      type: "success" as const,
      url: `${AUTH_CALLBACK_URL}?code=the-code`,
    }));
    expect(await signInWithGoogle(c, { openAuthSession: open })).toEqual({ kind: "success" });
    expect(c.signInWithOAuth).toHaveBeenCalledWith({
      provider: "google",
      options: { redirectTo: "pantryinternal://auth-callback", skipBrowserRedirect: true },
    });
    expect(open).toHaveBeenCalledWith(AUTHORIZE_URL, "pantryinternal://auth-callback");
    expect(c.exchangeCodeForSession).toHaveBeenCalledWith("the-code");
  });
  it("classifies cancel, dismiss, an error redirect, a missing code, and exchange failures", async () => {
    for (const type of ["cancel", "dismiss"] as const) {
      expect(await signInWithGoogle(client(), { openAuthSession: async () => ({ type }) })).toEqual(
        {
          kind: "cancelled",
        },
      );
    }
    const err = client();
    expect(
      await signInWithGoogle(err, {
        openAuthSession: async () => ({
          type: "success",
          url: `${AUTH_CALLBACK_URL}?error=access_denied`,
        }),
      }),
    ).toEqual({ kind: "failed" });
    expect(err.exchangeCodeForSession).not.toHaveBeenCalled();
    expect(
      await signInWithGoogle(client(), {
        openAuthSession: async () => ({ type: "success", url: AUTH_CALLBACK_URL }),
      }),
    ).toEqual({ kind: "failed" });
    const net = client({
      exchangeCodeForSession: jest.fn(async () => ({ error: { name: "AuthRetryableFetchError" } })),
    });
    expect(
      await signInWithGoogle(net, {
        openAuthSession: async () => ({ type: "success", url: `${AUTH_CALLBACK_URL}?code=c` }),
      }),
    ).toEqual({ kind: "offline" });
    const plain = client({
      signInWithOAuth: jest.fn(async () => ({
        data: {
          url: "https://auth.example.test/authorize?code_challenge=v&code_challenge_method=plain",
        },
        error: null,
      })),
    });
    const open = jest.fn();
    expect(await signInWithGoogle(plain, { openAuthSession: open })).toEqual({ kind: "failed" });
    expect(open).not.toHaveBeenCalled(); // a plain PKCE challenge never reaches the browser
    const noUrl = client({
      signInWithOAuth: jest.fn(async () => ({ data: { url: null }, error: null })),
    });
    expect(await signInWithGoogle(noUrl, { openAuthSession: jest.fn() })).toEqual({
      kind: "failed",
    });
    const throwing = client({
      signInWithOAuth: jest.fn(async () => {
        throw new Error("x");
      }),
    });
    expect(await signInWithGoogle(throwing, { openAuthSession: jest.fn() })).toEqual({
      kind: "failed",
    });
  });
});
