import type { ApiFailure } from "../api/errors";
import type { ResourceState } from "./use-resource";

export type Display =
  | "loading"
  | "live"
  | "saved"
  | "saved+offlineLine"
  | "saved+errorLine"
  | "offline"
  | "error"
  | "none";

export interface DeriveInput {
  state: ResourceState<unknown>;
  /** Is there an eligible snapshot right now (judged against the clock at render)? */
  hasSaved: boolean;
  /** `unknown` until the first disk read finishes. */
  snapshotStatus: "unknown" | "none" | "present";
  mode: "live" | "saved-only";
  userInitiated: boolean;
  reconnecting: boolean;
}

const sessionHandled = (f: ApiFailure) =>
  f.kind === "expired" || f.kind === "signed-out" || f.kind === "denied";

/** One pure table mirroring the AC3 failure table and the Screens-and-states table. */
export function deriveView(i: DeriveInput): Display {
  if (i.mode === "saved-only") {
    if (i.reconnecting || i.snapshotStatus === "unknown") return "loading";
    if (!i.hasSaved) return "offline";
    return i.userInitiated ? "saved+offlineLine" : "saved";
  }
  const { state } = i;
  if (state.status === "loading") return "loading";
  if (state.status === "ready") return "live";
  const f = state.failure;
  if (sessionHandled(f)) return "none";
  if (f.kind === "rejected") return "error";
  if (f.kind === "offline") {
    if (i.snapshotStatus === "unknown") return "loading";
    if (!i.hasSaved) return "offline";
    return i.userInitiated ? "saved+offlineLine" : "saved";
  }
  return i.hasSaved ? "saved+errorLine" : "error";
}
