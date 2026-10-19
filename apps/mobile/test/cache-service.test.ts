import { MAX_AGE_MS } from "../src/cache/policy";
import { pantryFixture, shoppingFixtures } from "./fixtures/parity";
import { bound, cacheEnv } from "./support/cache-env";

// Unit evidence on fake ports and a fake clock, not device evidence.
const json = (v: unknown) => JSON.parse(JSON.stringify(v));
const pantry = json(pantryFixture);
const shopping = json(shoppingFixtures.us);

async function saveBoth(env: ReturnType<typeof cacheEnv>) {
  await env.service.saveIfCurrent("pantry", env.service.beginLoad("pantry"), pantry);
  await env.service.saveIfCurrent("shopping", env.service.beginLoad("shopping"), shopping);
}

describe("binding (AC17, AC18, T013-D15)", () => {
  it("writes only one-way tags and the key, never an id, email or name", async () => {
    const env = cacheEnv();
    await bound(env);
    const raw = JSON.stringify(env.binding.record);
    expect(Object.keys(env.binding.record!).sort()).toEqual(["h", "k", "u", "v"]);
    expect(raw).not.toContain("SYNTH-USER-1");
    expect(raw).not.toContain("SYNTH-HOUSE-1");
    expect(env.binding.record!.u).toMatch(/^[0-9a-f]{64}$/);
  });
  it("same user and household keeps the key and the snapshots", async () => {
    const env = cacheEnv();
    await bound(env);
    await saveBoth(env);
    const key = env.binding.record!.k;
    await bound(env);
    expect(env.binding.record!.k).toBe(key);
    expect([...env.files.data.keys()].sort()).toEqual(["pantry.snap", "shopping.snap"]);
  });
  it("another household purges every snapshot and rotates the key (AC18)", async () => {
    const env = cacheEnv();
    await bound(env);
    await saveBoth(env);
    const key = env.binding.record!.k;
    await bound(env, "SYNTH-HOUSE-2");
    expect(env.files.data.size).toBe(0);
    expect(env.binding.record!.k).not.toBe(key);
    expect(env.service.get("pantry").status).toBe("none");
  });
  it("another user purges before their first save, and a delayed purge still reads nothing (AC17)", async () => {
    const env = cacheEnv();
    await bound(env);
    await saveBoth(env);
    // User B signs in on the same device; the purge has not happened yet (binding still A's).
    env.identity.userId = "SYNTH-USER-2";
    await env.service.loadViews();
    expect(env.service.get("pantry").status).toBe("none");
    expect(env.service.peek("pantry", env.clock.now())).toBeNull();
    // B's bootstrap binds: a whole new record, then B's first save replaces everything.
    await bound(env);
    await env.service.saveIfCurrent("pantry", env.service.beginLoad("pantry"), []);
    expect(env.service.peek("pantry", env.clock.now())?.payload).toEqual([]);
  });
  it("a sign-out during bootstrap leaves no record (TL-6)", async () => {
    const env = cacheEnv();
    let current = true;
    const pending = env.service.bind("SYNTH-HOUSE-1", () => current);
    const release = env.files.deferNext("removeAll");
    current = false;
    release();
    expect(await pending).toBe(false);
    expect(env.binding.record).toBeNull();
    // and the flip after the write also removes it
    let calls = 0;
    expect(await env.service.bind("SYNTH-HOUSE-1", () => ++calls < 2)).toBe(false);
    expect(env.binding.record).toBeNull();
  });
  it("does nothing without a readable identity or with a locked keystore", async () => {
    const env = cacheEnv();
    env.identity.userId = null;
    expect(await env.service.bind("SYNTH-HOUSE-1", () => true)).toBe(false);
    env.identity.userId = "SYNTH-USER-1";
    env.binding.locked = true;
    expect(await env.service.bind("SYNTH-HOUSE-1", () => true)).toBe(false);
    expect(env.binding.record).toBeNull();
  });
});

describe("fail closed (AC19)", () => {
  async function seeded() {
    const env = cacheEnv();
    await bound(env);
    await saveBoth(env);
    return env;
  }
  it("shows and purges nothing when identity is unreadable, the binding is absent, or the keystore is locked", async () => {
    for (const break_ of [
      (e: Awaited<ReturnType<typeof seeded>>) => (e.identity.userId = null),
      (e: Awaited<ReturnType<typeof seeded>>) => (e.binding.record = null),
      (e: Awaited<ReturnType<typeof seeded>>) => (e.binding.locked = true),
    ]) {
      const env = await seeded();
      break_(env);
      await env.service.loadViews();
      expect(env.service.get("pantry").status).toBe("none");
      expect(env.files.data.size).toBe(2);
    }
  });
  it("a provable user mismatch purges snapshots and the record", async () => {
    const env = await seeded();
    env.identity.userId = "SYNTH-USER-2";
    await env.service.loadViews();
    expect(env.files.data.size).toBe(0);
    expect(env.binding.record).toBeNull();
  });
  it("a positive match loads both views", async () => {
    const env = await seeded();
    const fresh = cacheEnv();
    // second service over the same stores
    Object.assign(fresh.files, { data: env.files.data });
    fresh.binding.record = env.binding.record;
    await fresh.service.loadViews();
    expect(fresh.service.get("pantry")).toMatchObject({ status: "present", payload: pantry });
    expect(fresh.service.get("shopping")).toMatchObject({ status: "present", payload: shopping });
  });
});

describe("save guards (AC24)", () => {
  it("writes nothing after a purge, a sign-out epoch change, or a user switch", async () => {
    for (const hit of [
      (e: ReturnType<typeof cacheEnv>) => e.service.purge("snapshots"),
      async (e: ReturnType<typeof cacheEnv>) => void (e.session.epoch = 2),
      async (e: ReturnType<typeof cacheEnv>) => void (e.session.ready = false),
    ]) {
      const env = cacheEnv();
      await bound(env);
      const token = env.service.beginLoad("pantry");
      await hit(env);
      await env.service.saveIfCurrent("pantry", token, pantry);
      expect(env.files.data.has("pantry.snap")).toBe(false);
    }
    const env = cacheEnv();
    await bound(env);
    const token = env.service.beginLoad("pantry");
    env.identity.userId = "SYNTH-USER-2";
    await env.service.saveIfCurrent("pantry", token, pantry);
    expect(env.files.data.size).toBe(0);
  });
  it("only the newest started load of a view is saved (newer then older leaves the newer rows)", async () => {
    const env = cacheEnv();
    await bound(env);
    const older = env.service.beginLoad("pantry");
    const newer = env.service.beginLoad("pantry");
    await env.service.saveIfCurrent("pantry", newer, []);
    env.clock.advance(1000);
    await env.service.saveIfCurrent("pantry", older, pantry);
    expect(env.service.get("pantry")).toMatchObject({ payload: [] });
    await env.service.loadViews();
  });
  it("a purge that lands while a save is in flight wins", async () => {
    const env = cacheEnv();
    await bound(env);
    const release = env.files.deferNext("move");
    const saving = env.service.saveIfCurrent("pantry", env.service.beginLoad("pantry"), pantry);
    await Promise.resolve();
    const purging = env.service.purge("snapshots");
    release();
    await saving;
    await purging;
    expect(env.files.data.size).toBe(0);
    expect(env.service.get("pantry").status).toBe("none");
  });
  it("a save does not change per-view age through the other view or a re-bind (AC21)", async () => {
    const env = cacheEnv();
    await bound(env);
    await env.service.saveIfCurrent("pantry", env.service.beginLoad("pantry"), pantry);
    const at = env.service.get("pantry").savedAt;
    env.clock.advance(60_000);
    await env.service.saveIfCurrent("shopping", env.service.beginLoad("shopping"), shopping);
    await bound(env);
    expect(env.service.get("pantry").savedAt).toBe(at);
  });
  it("oversize removes the older snapshot and keeps nothing", async () => {
    const env = cacheEnv();
    await bound(env);
    await env.service.saveIfCurrent("pantry", env.service.beginLoad("pantry"), pantry);
    const big = [{ pad: "x".repeat(1_048_576) }];
    await env.service.saveIfCurrent("pantry", env.service.beginLoad("pantry"), big);
    expect(env.files.data.has("pantry.snap")).toBe(false);
    expect(env.service.get("pantry").status).toBe("none");
  });
});

describe("purge semantics (section 6.4)", () => {
  it("hides in memory before any awaited deletion", async () => {
    const env = cacheEnv();
    await bound(env);
    await saveBoth(env);
    const done = env.service.purge("all");
    expect(env.service.get("pantry").status).toBe("none");
    expect(env.service.peek("shopping", env.clock.now())).toBeNull();
    await done;
  });
  it("scope all deletes the record (crypto-shred); scope snapshots keeps it", async () => {
    const env = cacheEnv();
    await bound(env);
    await saveBoth(env);
    expect(await env.service.purge("snapshots")).toBe(true);
    expect(env.binding.record).not.toBeNull();
    expect(env.files.data.size).toBe(0);
    await saveBoth(env);
    expect(await env.service.purge("all")).toBe(true);
    expect(env.binding.record).toBeNull();
    expect(env.files.data.size).toBe(0);
  });
  it("reports false when the record cannot be deleted, yet stays hidden", async () => {
    const env = cacheEnv();
    await bound(env);
    await saveBoth(env);
    env.binding.failRemove = true;
    expect(await env.service.purge("all")).toBe(false);
    expect(env.service.get("pantry").status).toBe("none");
  });
  it("a failed file purge is marked dirty so a later same-user bind cannot revive the leftovers (TL-13)", async () => {
    const env = cacheEnv();
    await bound(env);
    await saveBoth(env);
    env.files.failNext("removeAll", 2);
    expect(await env.service.purge("snapshots")).toBe(false);
    expect(env.files.data.size).toBe(2);
    const oldKey = env.binding.record!.k;
    await bound(env);
    expect(env.binding.record!.k).not.toBe(oldKey);
    expect(env.files.data.size).toBe(0);
  });
});

describe("eligibility (AC14, AC21, AC22)", () => {
  it("peek never draws an ineligible snapshot even when no timer fired, and reevaluate deletes it", async () => {
    const env = cacheEnv();
    await bound(env);
    await saveBoth(env);
    env.clock.advance(MAX_AGE_MS);
    expect(env.service.peek("pantry", env.clock.now())).not.toBeNull();
    env.clock.advance(1);
    expect(env.service.peek("pantry", env.clock.now())).toBeNull();
    await env.service.reevaluate();
    expect(env.files.data.size).toBe(0);
    expect(env.service.get("pantry").status).toBe("none");
  });
  it("a clock moved back more than 5 minutes is untrusted and purged", async () => {
    const env = cacheEnv();
    await bound(env);
    await saveBoth(env);
    env.clock.advance(-300_000);
    expect(env.service.peek("pantry", env.clock.now())).not.toBeNull();
    env.clock.advance(-1);
    expect(env.service.peek("pantry", env.clock.now())).toBeNull();
    await env.service.reevaluate();
    expect(env.files.data.size).toBe(0);
  });
  it("sweep removes expired files while signed out of the app flow (retention independent of sign-in)", async () => {
    const env = cacheEnv();
    await bound(env);
    await saveBoth(env);
    env.clock.advance(MAX_AGE_MS + 1);
    await env.service.sweep();
    expect(env.files.data.size).toBe(0);
    await bound(env);
    await saveBoth(env);
    env.binding.record = null;
    await env.service.sweep();
    expect(env.files.data.size).toBe(0);
    await bound(env);
    await saveBoth(env);
    env.binding.locked = true;
    await env.service.sweep();
    expect(env.files.data.size).toBe(2);
  });
});

describe("review corrections TLR-2 and TLR-3", () => {
  it("a failing digest is a hide, not a dead end: the launch preparation always finishes", async () => {
    const env = cacheEnv();
    await bound(env);
    env.identity.userId = "SYNTH-USER-1";
    const broken = env.service as unknown as {
      d: { digest: { sha256Hex: () => Promise<string> } };
    };
    broken.d.digest = { sha256Hex: async () => Promise.reject(new Error("digest")) };
    await env.service.prepareLaunch();
    expect(env.service.launchView(env.clock.now())).toBe("none");
    await expect(env.service.ensureLoaded()).resolves.toBeUndefined();
  });
  it("a locked keystore at launch is re-judged on the next offline-launch entry", async () => {
    const env = cacheEnv();
    await bound(env);
    await saveBoth(env);
    let tag = "booting";
    const subs = new Set<() => void>();
    env.service.attach({
      tag: () => tag,
      epoch: () => 1,
      isReady: () => false,
      subscribe: (cb) => (subs.add(cb), () => subs.delete(cb)),
    });
    const go = async (t: string) => {
      tag = t;
      subs.forEach((cb) => cb());
      await new Promise((r) => setTimeout(r, 20));
    };
    env.binding.locked = true;
    await go("offline-at-launch");
    expect(env.service.launchView(env.clock.now())).toBe("none");
    env.binding.locked = false; // the device was unlocked meanwhile
    await go("booting");
    await go("offline-at-launch");
    expect(env.service.launchView(env.clock.now())).toBe("some");
  });
});
