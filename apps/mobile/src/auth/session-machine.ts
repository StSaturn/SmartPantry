import type { Provider, RestoreResult, SignInResult } from "./ports";

/**
 * The session machine (design note 5.3): a pure reducer, so every branch is a unit test. Effects are
 * data; a runner performs them and dispatches the results back as events. `epoch` increments on every
 * fresh sign-in and on sign-out; a result that arrives for an older epoch is discarded.
 */
export type SignedOutReason =
  | "none"
  | "expired"
  | "needs-sign-in"
  | "signed-out"
  | "signed-out-offline"
  | "signed-out-incomplete"
  | "sign-in-failed"
  | "offline";

export type SessionState =
  | { tag: "booting" }
  | { tag: "offline-at-launch" }
  | { tag: "signed-out"; reason: SignedOutReason }
  | { tag: "signing-in"; provider: Provider }
  | { tag: "setting-up" }
  | { tag: "setup-failed"; offline: boolean }
  | { tag: "ready" }
  | { tag: "needs-setup" }
  | { tag: "signing-out" };

export interface Machine {
  state: SessionState;
  epoch: number;
}

export type BootstrapResult = "ok" | "expired" | "offline" | "failed";

export type SessionEvent =
  | { type: "RESTORED"; result: RestoreResult }
  | { type: "RETRY_LAUNCH" }
  | { type: "CHOOSE_PROVIDER"; provider: Provider }
  | { type: "SIGN_IN_RESULT"; epoch: number; result: SignInResult }
  | { type: "BOOTSTRAP_RESULT"; epoch: number; result: BootstrapResult }
  | { type: "RETRY_SETUP" }
  | { type: "READ_DENIED" }
  | { type: "SESSION_ENDED"; reason?: "expired" | "needs-sign-in" }
  | { type: "SIGN_OUT" }
  | { type: "SIGN_OUT_DONE"; epoch: number; reachedServer: boolean; purged?: boolean };

export type SessionEffect =
  | { type: "restore" }
  | { type: "signIn"; provider: Provider; epoch: number }
  | { type: "bootstrap"; epoch: number }
  | { type: "signOut"; epoch: number }
  | { type: "purge" }
  /** Task 013: hide and delete saved data. `all` also deletes the binding record; `snapshots` keeps it. */
  | { type: "purgeSnapshots"; scope: "all" | "snapshots" };

export const initialMachine: Machine = { state: { tag: "booting" }, epoch: 0 };

export interface Step {
  machine: Machine;
  effects: SessionEffect[];
}

const stay = (machine: Machine): Step => ({ machine, effects: [] });
const to = (machine: Machine, state: SessionState, effects: SessionEffect[] = []): Step => ({
  machine: { ...machine, state },
  effects,
});

export function reduce(machine: Machine, event: SessionEvent): Step {
  const { state, epoch } = machine;
  switch (event.type) {
    case "RESTORED": {
      if (state.tag !== "booting") return stay(machine);
      const r = event.result;
      if (r.kind === "session") return to(machine, { tag: "ready" });
      if (r.kind === "offline") return to(machine, { tag: "offline-at-launch" });
      if (r.kind === "expired") {
        // Credentials are already gone (the library removed them); the saved data and its key must go too.
        return to(machine, { tag: "signed-out", reason: "expired" }, [
          { type: "purgeSnapshots", scope: "all" },
        ]);
      }
      return to(machine, { tag: "signed-out", reason: "none" });
    }
    case "RETRY_LAUNCH":
      return state.tag === "offline-at-launch"
        ? to(machine, { tag: "booting" }, [{ type: "restore" }])
        : stay(machine);
    case "CHOOSE_PROVIDER": {
      if (state.tag !== "signed-out") return stay(machine);
      const next = epoch + 1;
      return {
        machine: { state: { tag: "signing-in", provider: event.provider }, epoch: next },
        effects: [{ type: "signIn", provider: event.provider, epoch: next }],
      };
    }
    case "SIGN_IN_RESULT": {
      if (state.tag !== "signing-in" || event.epoch !== epoch) return stay(machine);
      switch (event.result.kind) {
        case "success":
          return to(machine, { tag: "setting-up" }, [{ type: "bootstrap", epoch }]);
        case "cancelled":
          return to(machine, { tag: "signed-out", reason: "none" });
        case "offline":
          return to(machine, { tag: "signed-out", reason: "offline" });
        default:
          return to(machine, { tag: "signed-out", reason: "sign-in-failed" });
      }
    }
    case "BOOTSTRAP_RESULT": {
      if (state.tag !== "setting-up" || event.epoch !== epoch) return stay(machine);
      if (event.result === "ok") return to(machine, { tag: "ready" });
      if (event.result === "expired") {
        return to(machine, { tag: "signed-out", reason: "expired" }, [{ type: "purge" }]);
      }
      return to(machine, { tag: "setup-failed", offline: event.result === "offline" });
    }
    case "RETRY_SETUP":
      return state.tag === "setup-failed" || state.tag === "needs-setup"
        ? to(machine, { tag: "setting-up" }, [{ type: "bootstrap", epoch }])
        : stay(machine);
    case "READ_DENIED":
      // The session is kept (Task 012); only saved data is purged, and the binding waits for the next bootstrap.
      return state.tag === "ready"
        ? to(machine, { tag: "needs-setup" }, [{ type: "purgeSnapshots", scope: "snapshots" }])
        : stay(machine);
    case "SESSION_ENDED":
      return state.tag === "ready" || state.tag === "setting-up" || state.tag === "needs-setup"
        ? {
            machine: {
              state: { tag: "signed-out", reason: event.reason ?? "expired" },
              epoch: epoch + 1,
            },
            effects: [{ type: "purge" }],
          }
        : stay(machine);
    case "SIGN_OUT": {
      if (!["ready", "setup-failed", "needs-setup", "setting-up"].includes(state.tag)) {
        return stay(machine);
      }
      const next = epoch + 1;
      return {
        machine: { state: { tag: "signing-out" }, epoch: next },
        effects: [{ type: "signOut", epoch: next }],
      };
    }
    case "SIGN_OUT_DONE":
      if (state.tag !== "signing-out" || event.epoch !== epoch) return stay(machine);
      return to(machine, {
        tag: "signed-out",
        reason:
          event.purged === false
            ? "signed-out-incomplete"
            : event.reachedServer
              ? "signed-out"
              : "signed-out-offline",
      });
  }
}
