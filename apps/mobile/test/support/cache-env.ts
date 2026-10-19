import { createSnapshotStore } from "../../src/cache/snapshot-store";
import { SavedDataService } from "../../src/cache/service";
import { FakeBinding, FakeClock, FakeFiles, NodeCipher, nodeDigest } from "./cache-fakes";

/** The whole cache stack on fakes. `identity.userId` null models "no readable session". */
export function cacheEnv() {
  const files = new FakeFiles();
  const cipher = new NodeCipher();
  const clock = new FakeClock();
  const binding = new FakeBinding();
  const identity = { userId: "SYNTH-USER-1" as string | null, calls: 0 };
  const session = { epoch: 1, ready: true };
  const store = createSnapshotStore({ files, cipher, clock });
  const service = new SavedDataService({
    store,
    binding,
    cipher,
    clock,
    digest: nodeDigest,
    formatWhen: (ms) => `WHEN(${ms})`,
    identity: {
      localIdentity: async () => {
        identity.calls++;
        return identity.userId === null ? null : { userId: identity.userId };
      },
    },
  });
  service.session = { epoch: () => session.epoch, isReady: () => session.ready };
  return { files, cipher, clock, binding, identity, session, store, service };
}
export type CacheEnv = ReturnType<typeof cacheEnv>;

export const bound = async (env: CacheEnv, household = "SYNTH-HOUSE-1") => {
  const ok = await env.service.bind(household, () => true);
  expect(ok).toBe(true);
};
