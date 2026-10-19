import type { AllowedApi } from "../api/allowed-api";
import { mapApiError } from "../api/errors";
import type { SnapshotLifecycle } from "../cache/ports";
import type { AuthPort } from "./ports";
import {
  initialMachine,
  reduce,
  type BootstrapResult,
  type Machine,
  type SessionEffect,
  type SessionEvent,
  type SessionState,
} from "./session-machine";

/** Runs the machine's effects against the ports and feeds the results back as events. No React here. */
const noSnapshots: SnapshotLifecycle = { bind: async () => false, purge: async () => true };

export class SessionController {
  private machine: Machine = initialMachine;
  private listeners = new Set<() => void>();

  constructor(
    private readonly auth: AuthPort,
    readonly api: AllowedApi,
    private readonly snapshots: SnapshotLifecycle = noSnapshots,
  ) {}

  get state(): SessionState {
    return this.machine.state;
  }
  get epoch(): number {
    return this.machine.epoch;
  }

  subscribe = (cb: () => void): (() => void) => {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  };

  start(): void {
    this.run({ type: "restore" });
  }

  dispatch = (event: SessionEvent): void => {
    const step = reduce(this.machine, event);
    const changed = step.machine !== this.machine;
    this.machine = step.machine;
    if (changed) this.listeners.forEach((l) => l());
    step.effects.forEach((e) => this.run(e));
  };

  private run(effect: SessionEffect): void {
    switch (effect.type) {
      case "restore":
        void this.auth.restore().then(
          (result) => this.dispatch({ type: "RESTORED", result }),
          () => this.dispatch({ type: "RESTORED", result: { kind: "none" } }),
        );
        return;
      case "signIn":
        void this.auth.signIn(effect.provider).then(
          (result) => this.dispatch({ type: "SIGN_IN_RESULT", epoch: effect.epoch, result }),
          () =>
            this.dispatch({
              type: "SIGN_IN_RESULT",
              epoch: effect.epoch,
              result: { kind: "failed" },
            }),
        );
        return;
      case "bootstrap":
        void this.api.account.bootstrap().then(
          async ({ householdId }) => {
            // Binding the saved data never fails or delays sign-in: a failed bind only turns caching off.
            await this.snapshots
              .bind(
                householdId,
                () => this.epoch === effect.epoch && this.state.tag === "setting-up",
              )
              .catch(() => false);
            this.dispatch({ type: "BOOTSTRAP_RESULT", epoch: effect.epoch, result: "ok" });
          },
          (e: unknown) =>
            this.dispatch({
              type: "BOOTSTRAP_RESULT",
              epoch: effect.epoch,
              result: bootstrapFailure(e),
            }),
        );
        return;
      case "signOut": {
        // Saved data is hidden at once and purged whatever the network says; a failure shows as incomplete.
        const snapshotsPurged = this.snapshots.purge("all").catch(() => false);
        void this.auth.signOut().then(
          async ({ reachedServer, purged }) => {
            const all = (purged ?? true) && (await snapshotsPurged);
            this.dispatch({
              type: "SIGN_OUT_DONE",
              epoch: effect.epoch,
              reachedServer,
              ...(purged === undefined && all ? {} : { purged: all }),
            });
          },
          async () =>
            this.dispatch({
              type: "SIGN_OUT_DONE",
              epoch: effect.epoch,
              reachedServer: false,
              ...((await snapshotsPurged) ? {} : { purged: false }),
            }),
        );
        return;
      }
      case "purge":
        void this.snapshots.purge("all").catch(() => false);
        void this.auth.purge().catch(() => undefined);
        return;
      case "purgeSnapshots":
        void this.snapshots.purge(effect.scope).catch(() => false);
        return;
    }
  }
}

function bootstrapFailure(e: unknown): BootstrapResult {
  const f = mapApiError(e);
  if (f.kind === "expired" || f.kind === "signed-out") return "expired";
  return f.kind === "offline" ? "offline" : "failed";
}
