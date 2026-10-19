import { deriveView, type DeriveInput, type Display } from "../src/features/use-saved-resource";

// Unit table mirroring AC3 and the Screens-and-states table (NOT device evidence).
const failed = (kind: string) => ({ status: "failed", failure: { kind } }) as DeriveInput["state"];
const base: DeriveInput = {
  state: { status: "loading" },
  hasSaved: true,
  snapshotStatus: "present",
  mode: "live",
  userInitiated: false,
  reconnecting: false,
};
const row = (over: Partial<DeriveInput>): Display => deriveView({ ...base, ...over });

describe("deriveView", () => {
  it.each([
    [{ state: { status: "loading" } as DeriveInput["state"] }, "loading"],
    [{ state: { status: "ready", data: [] } as DeriveInput["state"] }, "live"],
    [{ state: failed("offline") }, "saved"],
    [{ state: failed("offline"), userInitiated: true }, "saved+offlineLine"],
    [{ state: failed("offline"), hasSaved: false }, "offline"],
    [{ state: failed("offline"), hasSaved: false, snapshotStatus: "unknown" as const }, "loading"],
    [{ state: failed("offline"), snapshotStatus: "unknown" as const, hasSaved: false }, "loading"],
    [{ state: failed("unknown") }, "saved+errorLine"],
    [{ state: failed("unknown"), hasSaved: false }, "error"],
    [{ state: failed("rejected") }, "error"],
    [{ state: failed("expired") }, "none"],
    [{ state: failed("signed-out") }, "none"],
    [{ state: failed("denied") }, "none"],
    [{ mode: "saved-only" as const }, "saved"],
    [{ mode: "saved-only" as const, userInitiated: true }, "saved+offlineLine"],
    [{ mode: "saved-only" as const, reconnecting: true }, "loading"],
    [{ mode: "saved-only" as const, hasSaved: false }, "offline"],
    [{ mode: "saved-only" as const, snapshotStatus: "unknown" as const }, "loading"],
  ] as const)("%j is %s", (over, expected) => {
    expect(row(over as Partial<DeriveInput>)).toBe(expected);
  });
});
