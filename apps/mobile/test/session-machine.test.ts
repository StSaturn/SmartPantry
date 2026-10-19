import { SessionController } from "../src/auth/session-controller";
import {
  initialMachine,
  reduce,
  type Machine,
  type SessionEvent,
} from "../src/auth/session-machine";
import type { AuthPort } from "../src/auth/ports";
import type { AllowedApi } from "../src/api/allowed-api";
import { TRPCClientError } from "@trpc/client";

const m = (tag: Machine["state"]["tag"], epoch = 0, extra: object = {}): Machine => ({
  state: { tag, ...extra } as Machine["state"],
  epoch,
});
const run = (machine: Machine, ...events: SessionEvent[]) =>
  events.reduce(
    (acc, e) => {
      const step = reduce(acc.machine, e);
      return { machine: step.machine, effects: [...acc.effects, ...step.effects] };
    },
    { machine, effects: [] as ReturnType<typeof reduce>["effects"] },
  );

describe("session machine", () => {
  it("boots to ready, signed out, offline, or expired", () => {
    expect(
      run(initialMachine, { type: "RESTORED", result: { kind: "session" } }).machine.state.tag,
    ).toBe("ready");
    expect(
      run(initialMachine, { type: "RESTORED", result: { kind: "none" } }).machine.state,
    ).toEqual({ tag: "signed-out", reason: "none" });
    expect(
      run(initialMachine, { type: "RESTORED", result: { kind: "expired" } }).machine.state,
    ).toEqual({ tag: "signed-out", reason: "expired" });
    const off = run(initialMachine, { type: "RESTORED", result: { kind: "offline" } });
    expect(off.machine.state.tag).toBe("offline-at-launch");
    const retry = run(off.machine, { type: "RETRY_LAUNCH" });
    expect(retry.machine.state.tag).toBe("booting");
    expect(retry.effects).toEqual([{ type: "restore" }]);
  });
  it("never calls bootstrap on launch", () => {
    expect(run(initialMachine, { type: "RESTORED", result: { kind: "session" } }).effects).toEqual(
      [],
    );
  });
  it("signs in, then bootstraps once for that sign-in epoch", () => {
    const a = run(m("signed-out", 0, { reason: "none" }), {
      type: "CHOOSE_PROVIDER",
      provider: "google",
    });
    expect(a.effects).toEqual([{ type: "signIn", provider: "google", epoch: 1 }]);
    const b = run(a.machine, { type: "SIGN_IN_RESULT", epoch: 1, result: { kind: "success" } });
    expect(b.machine.state.tag).toBe("setting-up");
    expect(b.effects).toEqual([{ type: "bootstrap", epoch: 1 }]);
    const c = run(b.machine, { type: "BOOTSTRAP_RESULT", epoch: 1, result: "ok" });
    expect(c.machine.state.tag).toBe("ready");
  });
  it("a dismissed sheet returns to sign-in with no error and no effects (AC10)", () => {
    const a = run(m("signing-in", 1, { provider: "apple" }), {
      type: "SIGN_IN_RESULT",
      epoch: 1,
      result: { kind: "cancelled" },
    });
    expect(a.machine.state).toEqual({ tag: "signed-out", reason: "none" });
    expect(a.effects).toEqual([]);
  });
  it("maps provider failure and offline sign-in to their messages", () => {
    expect(
      run(m("signing-in", 1, { provider: "apple" }), {
        type: "SIGN_IN_RESULT",
        epoch: 1,
        result: { kind: "failed" },
      }).machine.state,
    ).toEqual({ tag: "signed-out", reason: "sign-in-failed" });
    expect(
      run(m("signing-in", 1, { provider: "apple" }), {
        type: "SIGN_IN_RESULT",
        epoch: 1,
        result: { kind: "offline" },
      }).machine.state,
    ).toEqual({ tag: "signed-out", reason: "offline" });
  });
  it("keeps the session when bootstrap fails and retries only on the explicit action (AC10)", () => {
    const a = run(m("setting-up", 1), { type: "BOOTSTRAP_RESULT", epoch: 1, result: "failed" });
    expect(a.machine.state.tag).toBe("setup-failed");
    expect(a.effects).toEqual([]);
    const b = run(a.machine, { type: "RETRY_SETUP" });
    expect(b.machine.state.tag).toBe("setting-up");
    expect(b.effects).toEqual([{ type: "bootstrap", epoch: 1 }]);
    expect(
      run(m("setting-up", 1), { type: "BOOTSTRAP_RESULT", epoch: 1, result: "offline" }).machine
        .state.tag,
    ).toBe("setup-failed");
  });
  it("an expired session during setup signs out and purges", () => {
    const a = run(m("setting-up", 1), { type: "BOOTSTRAP_RESULT", epoch: 1, result: "expired" });
    expect(a.machine.state).toEqual({ tag: "signed-out", reason: "expired" });
    expect(a.effects).toEqual([{ type: "purge" }]);
  });
  it("discards a result for an older epoch", () => {
    const stale = run(m("setting-up", 2), { type: "BOOTSTRAP_RESULT", epoch: 1, result: "ok" });
    expect(stale.machine.state.tag).toBe("setting-up");
    const staleSignIn = run(m("signing-in", 2, { provider: "google" }), {
      type: "SIGN_IN_RESULT",
      epoch: 1,
      result: { kind: "success" },
    });
    expect(staleSignIn.machine.state.tag).toBe("signing-in");
    expect(staleSignIn.effects).toEqual([]);
  });
  it("a bootstrap result after sign-out cannot revive the session", () => {
    const out = run(m("setting-up", 1), { type: "SIGN_OUT" });
    expect(out.machine.epoch).toBe(2);
    const late = run(out.machine, { type: "BOOTSTRAP_RESULT", epoch: 1, result: "ok" });
    expect(late.machine.state.tag).toBe("signing-out");
  });
  it("NO_HOUSEHOLD on a read leads to needs-setup, which can set up again or sign out (AC8)", () => {
    const a = run(m("ready", 1), { type: "READ_DENIED" });
    expect(a.machine.state.tag).toBe("needs-setup");
    expect(run(a.machine, { type: "RETRY_SETUP" }).effects).toEqual([
      { type: "bootstrap", epoch: 1 },
    ]);
    expect(run(a.machine, { type: "SIGN_OUT" }).effects).toEqual([{ type: "signOut", epoch: 2 }]);
    expect(
      run(m("signed-out", 0, { reason: "none" }), { type: "READ_DENIED" }).machine.state.tag,
    ).toBe("signed-out");
  });
  it("a refused refresh ends the session, purges credentials, and bumps the epoch (AC6)", () => {
    const a = run(m("ready", 3), { type: "SESSION_ENDED" });
    expect(a.machine).toEqual({ state: { tag: "signed-out", reason: "expired" }, epoch: 4 });
    expect(a.effects).toEqual([{ type: "purge" }]);
    expect(run(m("signed-out", 0, { reason: "none" }), { type: "SESSION_ENDED" }).effects).toEqual(
      [],
    );
  });
  it("sign-out passes through signing-out and distinguishes offline", () => {
    const a = run(m("ready", 1), { type: "SIGN_OUT" });
    expect(a.machine.state.tag).toBe("signing-out");
    expect(
      run(a.machine, { type: "SIGN_OUT_DONE", epoch: 2, reachedServer: true }).machine.state,
    ).toEqual({ tag: "signed-out", reason: "signed-out" });
    expect(
      run(a.machine, { type: "SIGN_OUT_DONE", epoch: 2, reachedServer: false }).machine.state,
    ).toEqual({ tag: "signed-out", reason: "signed-out-offline" });
    expect(
      run(a.machine, { type: "SIGN_OUT_DONE", epoch: 1, reachedServer: true }).machine.state.tag,
    ).toBe("signing-out");
  });
  it("ignores events that do not apply to the current state", () => {
    expect(run(m("ready", 1), { type: "CHOOSE_PROVIDER", provider: "apple" }).effects).toEqual([]);
    expect(run(m("signed-out", 0, { reason: "none" }), { type: "SIGN_OUT" }).effects).toEqual([]);
    expect(run(m("ready", 1), { type: "RETRY_SETUP" }).effects).toEqual([]);
    expect(
      run(m("ready", 1), { type: "RESTORED", result: { kind: "none" } }).machine.state.tag,
    ).toBe("ready");
  });
});

function fakes(
  over: { auth?: Partial<AuthPort>; bootstrap?: () => Promise<{ householdId: string }> } = {},
) {
  const auth: AuthPort = {
    restore: async () => ({ kind: "none" }),
    signIn: async () => ({ kind: "success" }),
    signOut: async () => ({ reachedServer: true }),
    purge: jest.fn(async () => undefined),
    getAccessToken: async () => "t",
    refresh: async () => ({ kind: "refused" }),
    accountInfo: async () => null,
    appleAvailable: async () => true,
    localIdentity: async () => ({ userId: "synth-user-1" }),
    ...over.auth,
  };
  const bootstrap = jest.fn(over.bootstrap ?? (async () => ({ householdId: "h" })));
  const api = { account: { bootstrap } } as unknown as AllowedApi;
  return { auth, api, bootstrap };
}
const settle = () => new Promise((r) => setTimeout(r, 0));

describe("session controller", () => {
  it("restores, signs in with one bootstrap, and lands ready", async () => {
    const f = fakes();
    const c = new SessionController(f.auth, f.api);
    c.start();
    await settle();
    expect(c.state).toEqual({ tag: "signed-out", reason: "none" });
    c.dispatch({ type: "CHOOSE_PROVIDER", provider: "google" });
    await settle();
    expect(c.state.tag).toBe("ready");
    expect(f.bootstrap).toHaveBeenCalledTimes(1);
  });
  it("AC3: bootstrap is never called on launch or by a restored session", async () => {
    const f = fakes({ auth: { restore: async () => ({ kind: "session" }) } });
    const c = new SessionController(f.auth, f.api);
    c.start();
    await settle();
    expect(c.state.tag).toBe("ready");
    expect(f.bootstrap).not.toHaveBeenCalled();
  });
  it("maps bootstrap errors: network to setup-failed, UNAUTHORIZED to signed-out with purge", async () => {
    const net = fakes({
      bootstrap: async () => {
        throw new TypeError("fetch failed");
      },
    });
    const c1 = new SessionController(net.auth, net.api);
    c1.dispatch({ type: "RESTORED", result: { kind: "none" } });
    c1.dispatch({ type: "CHOOSE_PROVIDER", provider: "apple" });
    await settle();
    expect(c1.state.tag).toBe("setup-failed");

    const un = fakes({
      bootstrap: async () => {
        throw new TRPCClientError("SESSION_EXPIRED", {
          result: {
            error: {
              message: "SESSION_EXPIRED",
              code: 0,
              data: { code: "UNAUTHORIZED", httpStatus: 401 },
            },
          } as never,
        });
      },
    });
    const c2 = new SessionController(un.auth, un.api);
    c2.dispatch({ type: "RESTORED", result: { kind: "none" } });
    c2.dispatch({ type: "CHOOSE_PROVIDER", provider: "apple" });
    await settle();
    expect(c2.state).toEqual({ tag: "signed-out", reason: "expired" });
    expect(un.auth.purge).toHaveBeenCalled();
  });
  it("a provider that throws is a failed sign-in, not a crash", async () => {
    const f = fakes({
      auth: {
        signIn: async () => {
          throw new Error("native");
        },
      },
    });
    const c = new SessionController(f.auth, f.api);
    c.dispatch({ type: "RESTORED", result: { kind: "none" } });
    c.dispatch({ type: "CHOOSE_PROVIDER", provider: "google" });
    await settle();
    expect(c.state).toEqual({ tag: "signed-out", reason: "sign-in-failed" });
  });
  it("sign-out whose request cannot be made still ends signed out (AC11)", async () => {
    const f = fakes({ auth: { signOut: async () => ({ reachedServer: false }) } });
    const c = new SessionController(f.auth, f.api);
    c.dispatch({ type: "RESTORED", result: { kind: "session" } });
    c.dispatch({ type: "SIGN_OUT" });
    await settle();
    expect(c.state).toEqual({ tag: "signed-out", reason: "signed-out-offline" });
  });
  it("notifies subscribers on change", async () => {
    const f = fakes();
    const c = new SessionController(f.auth, f.api);
    const seen = jest.fn();
    c.subscribe(seen);
    c.dispatch({ type: "RESTORED", result: { kind: "session" } });
    expect(seen).toHaveBeenCalledTimes(1);
  });
});
