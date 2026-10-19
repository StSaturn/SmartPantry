import { TRPCClientError } from "@trpc/client";
import type { AllowedApi } from "../src/api/allowed-api";
import type { AuthPort } from "../src/auth/ports";
import { SessionController } from "../src/auth/session-controller";
import {
  initialMachine,
  reduce,
  type Machine,
  type SessionEvent,
} from "../src/auth/session-machine";
import { pantryFixture, shoppingFixtures } from "./fixtures/parity";
import { bound, cacheEnv, type CacheEnv } from "./support/cache-env";

// Unit evidence: the real reducer and controller on fake ports, not device evidence.
const json = (v: unknown) => JSON.parse(JSON.stringify(v));
const settle = async () => {
  for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0));
};
const m = (tag: Machine["state"]["tag"], epoch = 1, extra: object = {}): Machine => ({
  state: { tag, ...extra } as Machine["state"],
  epoch,
});
const effectsOf = (machine: Machine, event: SessionEvent) => reduce(machine, event).effects;

describe("reducer effects (AC15, AC16, T013-S9 list)", () => {
  it("RESTORED expired purges everything; none, session and offline purge nothing", () => {
    expect(effectsOf(initialMachine, { type: "RESTORED", result: { kind: "expired" } })).toEqual([
      { type: "purgeSnapshots", scope: "all" },
    ]);
    for (const kind of ["none", "session", "offline"] as const) {
      expect(effectsOf(initialMachine, { type: "RESTORED", result: { kind } })).toEqual([]);
    }
  });
  it("READ_DENIED purges snapshots only and does not use the credential purge", () => {
    const step = reduce(m("ready"), { type: "READ_DENIED" });
    expect(step.machine.state.tag).toBe("needs-setup");
    expect(step.effects).toEqual([{ type: "purgeSnapshots", scope: "snapshots" }]);
    expect(reduce(m("offline-at-launch"), { type: "READ_DENIED" }).effects).toEqual([]);
  });
  it("adds no other effect: ended sessions and expired bootstrap keep their single credential purge", () => {
    expect(effectsOf(m("ready"), { type: "SESSION_ENDED" })).toEqual([{ type: "purge" }]);
    expect(
      effectsOf(m("setting-up"), { type: "BOOTSTRAP_RESULT", epoch: 1, result: "expired" }),
    ).toEqual([{ type: "purge" }]);
    expect(effectsOf(m("ready"), { type: "SIGN_OUT" })).toEqual([{ type: "signOut", epoch: 2 }]);
    expect(effectsOf(m("booting", 0), { type: "RESTORED", result: { kind: "session" } })).toEqual(
      [],
    );
  });
});

function build(
  env: CacheEnv,
  over: { auth?: Partial<AuthPort>; bootstrap?: () => Promise<{ householdId: string }> } = {},
) {
  const auth: AuthPort = {
    restore: async () => ({ kind: "none" }),
    signIn: async () => ({ kind: "success" }),
    signOut: async () => ({ reachedServer: true, purged: true }),
    purge: jest.fn(async () => undefined),
    getAccessToken: async () => "t",
    refresh: async () => ({ kind: "refused" }),
    accountInfo: async () => null,
    appleAvailable: async () => false,
    localIdentity: async () => (env.identity.userId ? { userId: env.identity.userId } : null),
    ...over.auth,
  };
  const bootstrap = jest.fn(over.bootstrap ?? (async () => ({ householdId: "SYNTH-HOUSE-1" })));
  const api = { account: { bootstrap } } as unknown as AllowedApi;
  const controller = new SessionController(auth, api, env.service);
  env.service.session = {
    epoch: () => controller.epoch,
    isReady: () => controller.state.tag === "ready",
  };
  return { controller, auth, bootstrap };
}
async function saveBoth(env: CacheEnv) {
  await env.service.saveIfCurrent("pantry", env.service.beginLoad("pantry"), json(pantryFixture));
  await env.service.saveIfCurrent(
    "shopping",
    env.service.beginLoad("shopping"),
    json(shoppingFixtures.us),
  );
}
const filesGone = (env: CacheEnv) => env.files.data.size === 0;

describe("controller purge paths, one row each (AC15, QA-15)", () => {
  async function readyWithData() {
    const env = cacheEnv();
    const b = build(env);
    b.controller.dispatch({ type: "RESTORED", result: { kind: "none" } });
    b.controller.dispatch({ type: "CHOOSE_PROVIDER", provider: "google" });
    await settle();
    expect(b.controller.state.tag).toBe("ready");
    expect(env.binding.record).not.toBeNull();
    await saveBoth(env);
    expect(env.files.data.size).toBe(2);
    return { env, ...b };
  }
  it("bootstrap success binds the cache to the user and the confirmed household", async () => {
    const env = cacheEnv();
    const b = build(env);
    b.controller.dispatch({ type: "RESTORED", result: { kind: "none" } });
    b.controller.dispatch({ type: "CHOOSE_PROVIDER", provider: "apple" });
    await settle();
    expect(b.bootstrap).toHaveBeenCalledTimes(1);
    expect(env.binding.record).toMatchObject({ v: 1 });
    expect(JSON.stringify(env.binding.record)).not.toContain("SYNTH-HOUSE-1");
  });
  it("a failed bind never fails or delays sign-in", async () => {
    const env = cacheEnv();
    env.binding.failWrite = true;
    const b = build(env);
    b.controller.dispatch({ type: "RESTORED", result: { kind: "none" } });
    b.controller.dispatch({ type: "CHOOSE_PROVIDER", provider: "apple" });
    await settle();
    expect(b.controller.state.tag).toBe("ready");
  });
  it("SESSION_ENDED purges files and the binding", async () => {
    const { env, controller, auth } = await readyWithData();
    controller.dispatch({ type: "SESSION_ENDED" });
    await settle();
    expect(filesGone(env)).toBe(true);
    expect(env.binding.record).toBeNull();
    expect(auth.purge).toHaveBeenCalled();
  });
  it("sign-out purges with or without a network answer", async () => {
    for (const reach of [true, false]) {
      const env = cacheEnv();
      const b = build(env, { auth: { signOut: async () => ({ reachedServer: reach }) } });
      b.controller.dispatch({ type: "RESTORED", result: { kind: "none" } });
      b.controller.dispatch({ type: "CHOOSE_PROVIDER", provider: "google" });
      await settle();
      await saveBoth(env);
      b.controller.dispatch({ type: "SIGN_OUT" });
      await settle();
      expect(b.controller.state).toEqual({
        tag: "signed-out",
        reason: reach ? "signed-out" : "signed-out-offline",
      });
      expect(filesGone(env)).toBe(true);
      expect(env.binding.record).toBeNull();
    }
  });
  it("sign-out whose credential purge failed (purged:false) is signed-out-incomplete and the data is gone", async () => {
    const env = cacheEnv();
    const b = build(env, {
      auth: { signOut: async () => ({ reachedServer: true, purged: false }) },
    });
    b.controller.dispatch({ type: "RESTORED", result: { kind: "none" } });
    b.controller.dispatch({ type: "CHOOSE_PROVIDER", provider: "google" });
    await settle();
    await saveBoth(env);
    b.controller.dispatch({ type: "SIGN_OUT" });
    await settle();
    expect(b.controller.state).toEqual({ tag: "signed-out", reason: "signed-out-incomplete" });
    expect(filesGone(env)).toBe(true);
  });
  it("a snapshot purge that fails (retried once) reports signed-out-incomplete, still hidden", async () => {
    const { env, controller } = await readyWithData();
    env.files.failNext("removeAll", 2);
    env.files.log.length = 0;
    controller.dispatch({ type: "SIGN_OUT" });
    await settle();
    expect(controller.state).toEqual({ tag: "signed-out", reason: "signed-out-incomplete" });
    expect(env.service.get("pantry").status).toBe("none");
    expect(env.binding.record).toBeNull();
    expect(env.files.log.filter((l) => l === "removeAll:").length).toBe(2);
  });
  it("expired bootstrap purges everything", async () => {
    const env = cacheEnv();
    await bound(env);
    await saveBoth(env);
    const err = new TRPCClientError("SESSION_EXPIRED", {
      result: {
        error: {
          message: "SESSION_EXPIRED",
          code: 0,
          data: { code: "UNAUTHORIZED", httpStatus: 401 },
        },
      } as never,
    });
    const b = build(env, { bootstrap: async () => Promise.reject(err) });
    b.controller.dispatch({ type: "RESTORED", result: { kind: "none" } });
    b.controller.dispatch({ type: "CHOOSE_PROVIDER", provider: "google" });
    await settle();
    expect(b.controller.state).toEqual({ tag: "signed-out", reason: "expired" });
    expect(filesGone(env)).toBe(true);
    expect(env.binding.record).toBeNull();
  });
  it("RESTORED expired purges; RESTORED none purges nothing", async () => {
    const env = cacheEnv();
    await bound(env);
    await saveBoth(env);
    const none = build(env, { auth: { restore: async () => ({ kind: "none" }) } });
    none.controller.start();
    await settle();
    expect(env.files.data.size).toBe(2);
    const expired = build(env, { auth: { restore: async () => ({ kind: "expired" }) } });
    expired.controller.start();
    await settle();
    expect(filesGone(env)).toBe(true);
    expect(env.binding.record).toBeNull();
  });
  it("READ_DENIED purges snapshots, keeps the session and the binding (AC16)", async () => {
    const { env, controller, auth } = await readyWithData();
    controller.dispatch({ type: "READ_DENIED" });
    await settle();
    expect(controller.state.tag).toBe("needs-setup");
    expect(filesGone(env)).toBe(true);
    expect(env.binding.record).not.toBeNull();
    expect(auth.purge).not.toHaveBeenCalled();
  });
  it("bootstrap that returns another household purges the earlier data (AC16, AC18)", async () => {
    const { env, controller, bootstrap } = await readyWithData();
    bootstrap.mockResolvedValue({ householdId: "SYNTH-HOUSE-2" });
    controller.dispatch({ type: "READ_DENIED" });
    controller.dispatch({ type: "RETRY_SETUP" });
    await settle();
    expect(controller.state.tag).toBe("ready");
    expect(filesGone(env)).toBe(true);
    expect(env.service.get("pantry").status).toBe("none");
  });
  it("a sign-out during setting-up leaves no binding record (TL-6)", async () => {
    const env = cacheEnv();
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const b = build(env, {
      bootstrap: async () => {
        await gate;
        return { householdId: "SYNTH-HOUSE-1" };
      },
    });
    b.controller.dispatch({ type: "RESTORED", result: { kind: "none" } });
    b.controller.dispatch({ type: "CHOOSE_PROVIDER", provider: "google" });
    await settle();
    expect(b.controller.state.tag).toBe("setting-up");
    b.controller.dispatch({ type: "SIGN_OUT" });
    release();
    await settle();
    expect(env.binding.record).toBeNull();
    expect(env.files.data.size).toBe(0);
  });
});
