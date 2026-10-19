import { TRPCClientError } from "@trpc/client";
import type { AllowedApi } from "../src/api/allowed-api";
import type { AuthPort } from "../src/auth/ports";
import { SessionController } from "../src/auth/session-controller";
import { decodeEnvelope, encodeEnvelope, FORMAT_VERSION, utf8Length } from "../src/cache/codec";
import {
  ageLabel,
  bannerText,
  BACKWARD_TOLERANCE_MS,
  classifyAge,
  MAX_AGE_MS,
  MAX_SNAPSHOT_BYTES,
  nextWakeMs,
} from "../src/cache/policy";
import { MAX_FILE_BYTES } from "../src/cache/snapshot-store";
import { bound, cacheEnv, type CacheEnv } from "./support/cache-env";

// Task 013 slice 013a, Independent QA probes (authored by QA, not the implementer).
// Unit/component evidence on fake ports and a fake clock, NOT device evidence.
const DAY = 86_400_000;
const item = (name = "SYNTH-ITEM") => ({
  id: "SYNTH-ID",
  name,
  quantity: { originalText: "1" },
  linked: false,
  packageSize: null,
});
const settle = async () => {
  for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0));
};
const put = (env: CacheEnv, view: "pantry" | "shopping", payload: unknown) =>
  env.service.saveIfCurrent(view, env.service.beginLoad(view), payload);
const shoppingOk = { measurementSystem: "metric", items: [] };
const reload = async (env: CacheEnv) => {
  await env.service.loadViews();
  return env.service.get("pantry");
};

describe("QA age and clock boundaries (AC21, AC22)", () => {
  it("7 days exactly is eligible on disk read, +1 ms is expired and the file is deleted", async () => {
    const env = cacheEnv();
    await bound(env);
    await put(env, "pantry", [item()]);
    const savedAt = env.clock.now();
    env.clock.t = savedAt + MAX_AGE_MS;
    expect((await reload(env)).status).toBe("present");
    expect(env.service.peek("pantry", env.clock.now())).not.toBeNull();
    env.clock.t = savedAt + MAX_AGE_MS + 1;
    expect(env.service.peek("pantry", env.clock.now())).toBeNull();
    expect((await reload(env)).status).toBe("none");
    expect(env.files.data.has("pantry.snap")).toBe(false);
  });
  it("backward clock: exactly 5 minutes is eligible and 'just now'; 5 minutes + 1 ms purges", async () => {
    const env = cacheEnv();
    await bound(env);
    await put(env, "pantry", [item()]);
    const savedAt = env.clock.now();
    env.clock.t = savedAt - BACKWARD_TOLERANCE_MS;
    expect((await reload(env)).status).toBe("present");
    expect(ageLabel(savedAt, env.clock.now())).toBe("just now");
    env.clock.t = savedAt - BACKWARD_TOLERANCE_MS - 1;
    expect((await reload(env)).status).toBe("none");
    expect(env.files.data.has("pantry.snap")).toBe(false);
    // restoring the clock must not resurrect it
    env.clock.t = savedAt;
    expect((await reload(env)).status).toBe("none");
  });
  it("a clock moved far forward fails closed; in-memory reevaluate drops it and deletes the file", async () => {
    const env = cacheEnv();
    await bound(env);
    await put(env, "shopping", shoppingOk);
    env.clock.advance(400 * DAY);
    await env.service.reevaluate();
    expect(env.service.get("shopping").status).toBe("none");
    expect(env.files.data.size).toBe(0);
  });
  it("classifyAge and ageLabel bucket edges", () => {
    expect(classifyAge(0, MAX_AGE_MS)).toBe("eligible");
    expect(classifyAge(0, MAX_AGE_MS + 1)).toBe("expired");
    expect(classifyAge(0, -BACKWARD_TOLERANCE_MS)).toBe("eligible");
    expect(classifyAge(0, -BACKWARD_TOLERANCE_MS - 1)).toBe("untrusted");
    expect(ageLabel(0, 59_999)).toBe("just now");
    expect(ageLabel(0, 60_000)).toBe("1 minute ago");
    expect(ageLabel(0, 3_599_999)).toBe("59 minutes ago");
    expect(ageLabel(0, 3_600_000)).toBe("1 hour ago");
    expect(ageLabel(0, DAY - 1)).toBe("23 hours ago");
    expect(ageLabel(0, DAY)).toBe("1 day ago");
    expect(ageLabel(0, 7 * DAY)).toBe("7 days ago");
  });
  it("banner wording never claims freshness; old warning starts at exactly 24 h", () => {
    const forbidden = /\b(current|latest|up to date|live|synced)\b/i;
    for (const age of [0, 59_999, 3_600_000, DAY - 1, DAY, 7 * DAY]) {
      const t = bannerText(0, age, (ms) => `WHEN(${ms})`);
      expect(t).not.toMatch(forbidden);
      expect(t).toContain("Saved on this device");
      expect(t).toContain("may be out of date");
      expect(t).toContain("Changes need a connection.");
      expect(t.includes("more than a day old")).toBe(age >= DAY);
    }
  });
  it("nextWakeMs never lets a scheduled re-check land after the first ineligible millisecond", () => {
    for (let age = 0; age <= MAX_AGE_MS + 5; age += 997_331) {
      for (const a of [age, MAX_AGE_MS - 3, MAX_AGE_MS - 1, MAX_AGE_MS]) {
        const w = nextWakeMs(0, a);
        expect(w).toBeGreaterThanOrEqual(1);
        expect(w).toBeLessThanOrEqual(BACKWARD_TOLERANCE_MS);
        if (classifyAge(0, a) === "eligible") {
          // the last eligible instant is never skipped past: now+w-1 is still eligible
          expect(classifyAge(0, a + w - 1)).toBe("eligible");
        }
      }
    }
    expect(nextWakeMs(0, MAX_AGE_MS)).toBe(1);
    expect(classifyAge(0, MAX_AGE_MS + nextWakeMs(0, MAX_AGE_MS))).toBe("expired");
  });
});

describe("QA size bounds (AC21)", () => {
  it("an envelope of exactly 1 MiB saves; one byte more is not saved and removes the older copy", async () => {
    const env = cacheEnv();
    await bound(env);
    await put(env, "pantry", [item("small")]);
    expect(env.files.data.has("pantry.snap")).toBe(true);
    const tags = env.binding.record!;
    const mk = (n: number) => [item("a".repeat(n))] as unknown[];
    const sizeOf = (n: number) =>
      utf8Length(
        encodeEnvelope({
          v: FORMAT_VERSION,
          view: "pantry",
          savedAt: env.clock.now(),
          userTag: tags.u,
          householdTag: tags.h,
          payload: mk(n),
        }),
      );
    const base = sizeOf(0);
    const fit = MAX_SNAPSHOT_BYTES - base;
    expect(sizeOf(fit)).toBe(MAX_SNAPSHOT_BYTES);
    await put(env, "pantry", mk(fit));
    expect(env.service.get("pantry").status).toBe("present");
    expect((await reload(env)).status).toBe("present");
    // sealed file at the maximum stays within MAX_FILE_BYTES
    const sealedLen = env.files.data.get("pantry.snap")!.length;
    expect(sealedLen).toBeLessThanOrEqual(MAX_FILE_BYTES);
    await put(env, "pantry", mk(fit + 1));
    expect(env.files.data.has("pantry.snap")).toBe(false);
    expect(env.service.get("pantry").status).toBe("none");
  });
  it("multi-byte text is measured in UTF-8 bytes, not characters", async () => {
    const env = cacheEnv();
    await bound(env);
    // 600k two-byte characters = 1.2 MB of bytes but only 600k characters
    await put(env, "pantry", [item("é".repeat(600_000))]);
    expect(env.files.data.has("pantry.snap")).toBe(false);
    expect(utf8Length("é")).toBe(2);
    expect(MAX_SNAPSHOT_BYTES).toBe(1_048_576);
    await put(env, "pantry", [item("é".repeat(100_000))]); // 200 kB of bytes: positive control
    expect(env.files.data.has("pantry.snap")).toBe(true);
    expect(utf8Length("😀")).toBe(4);
  });
  it("a stored file larger than the maximum sealed size is discarded without being read", async () => {
    const env = cacheEnv();
    await bound(env);
    env.files.data.set("pantry.snap", "A".repeat(MAX_FILE_BYTES + 1));
    env.files.log.length = 0;
    expect((await reload(env)).status).toBe("none");
    expect(env.files.log.some((l) => l.startsWith("size:"))).toBe(true);
    expect(env.files.log.some((l) => l.startsWith("read:"))).toBe(false);
    expect(env.files.data.has("pantry.snap")).toBe(false);
  });
  it("two views, at most two files; temp files never survive a save", async () => {
    const env = cacheEnv();
    await bound(env);
    await put(env, "pantry", [item()]);
    await put(env, "pantry", [item("again")]);
    await put(env, "shopping", shoppingOk);
    expect([...env.files.data.keys()].sort()).toEqual(["pantry.snap", "shopping.snap"]);
  });
});

describe("QA corruption and tamper (AC20)", () => {
  const cases: Record<string, (env: CacheEnv) => Promise<void> | void> = {
    "random bytes": (e) => void e.files.data.set("pantry.snap", "!!not-base64-ish??\u0000"),
    "empty file": (e) => void e.files.data.set("pantry.snap", ""),
    "tampered tail": (e) => e.files.tamper("pantry.snap"),
    "shopping file copied over pantry": (e) =>
      void e.files.data.set("pantry.snap", e.files.data.get("shopping.snap")!),
    truncated: (e) =>
      void e.files.data.set("pantry.snap", e.files.data.get("pantry.snap")!.slice(0, 20)),
  };
  for (const [name, mutate] of Object.entries(cases)) {
    it(`${name} is discarded, deleted, and reading never throws`, async () => {
      const env = cacheEnv();
      await bound(env);
      await put(env, "pantry", [item()]);
      await put(env, "shopping", shoppingOk);
      await mutate(env);
      await expect(reload(env)).resolves.toMatchObject({ status: "none" });
      expect(env.files.data.has("pantry.snap")).toBe(false);
    });
  }
  const sealWith = async (env: CacheEnv, plaintext: string, view = "pantry") => {
    const b = env.binding.record!;
    const aad = `sp.cache.v${FORMAT_VERSION}|${view}|${b.u}|${b.h}`;
    env.files.data.set(`${view}.snap`, await env.cipher.seal(b.k, plaintext, aad));
  };
  const env0 = (over: Record<string, unknown>) => (e: CacheEnv) =>
    JSON.stringify({
      v: 1,
      view: "pantry",
      savedAt: e.clock.now(),
      userTag: e.binding.record!.u,
      householdTag: e.binding.record!.h,
      payload: [item()],
      ...over,
    });
  const bad: Record<string, Record<string, unknown>> = {
    "future version": { v: 2 },
    "older version": { v: 0 },
    "string version": { v: "1" },
    "wrong view": { view: "shopping" },
    "unknown view": { view: "suggestions" },
    "missing userTag": { userTag: undefined },
    "missing householdTag": { householdTag: undefined },
    "user tag of another user": { userTag: "0".repeat(64) },
    "household tag of another household": { householdTag: "0".repeat(64) },
    "NaN-like savedAt string": { savedAt: "1700000000000" },
    "payload not an array": { payload: { items: [] } },
    "payload item missing quantity": {
      payload: [{ id: "a", name: "b", linked: false, packageSize: null }],
    },
    "payload null": { payload: null },
  };
  for (const [name, over] of Object.entries(bad)) {
    it(`correctly sealed but invalid (${name}) is discarded`, async () => {
      const env = cacheEnv();
      await bound(env);
      await sealWith(env, env0(over)(env));
      await expect(reload(env)).resolves.toMatchObject({ status: "none" });
      expect(env.files.data.has("pantry.snap")).toBe(false);
    });
  }
  it("a sealed-correct envelope is accepted (positive control for the cases above)", async () => {
    const env = cacheEnv();
    await bound(env);
    await sealWith(env, env0({})(env));
    expect((await reload(env)).status).toBe("present");
  });
  it("decodeEnvelope never throws on hostile input and rejects non-finite savedAt", () => {
    for (const t of [
      "",
      "null",
      "[]",
      "1",
      '"x"',
      "{",
      '{"v":1}',
      "\u0000\u0001",
      "{}".repeat(1000),
    ]) {
      expect(decodeEnvelope(t)).toBeNull();
    }
    expect(
      decodeEnvelope(
        '{"v":1,"view":"pantry","savedAt":1e999,"userTag":"a","householdTag":"b","payload":[]}',
      ),
    ).toBeNull();
  });
});

describe("QA user and household separation (AC16-AC18)", () => {
  it("user B never reads user A's data; A's binding and files are purged on provable mismatch", async () => {
    const env = cacheEnv();
    await bound(env);
    await put(env, "pantry", [item("SYNTH-A-ONLY")]);
    env.identity.userId = "SYNTH-USER-2";
    expect((await reload(env)).status).toBe("none");
    expect(env.binding.record).toBeNull();
    expect(env.files.data.size).toBe(0);
  });
  it("B's read is empty even when the purge itself fails (delayed purge) and on a fresh bind", async () => {
    const env = cacheEnv();
    await bound(env);
    await put(env, "pantry", [item("SYNTH-A-ONLY")]);
    env.identity.userId = "SYNTH-USER-2";
    env.files.failNext("removeAll", 5);
    expect((await reload(env)).status).toBe("none");
    // B signs in: bootstrap binds with a fresh key; A's leftover file is undecryptable and deleted on discovery
    const oldKey = env.cipher.keys[0]!;
    expect(env.files.data.has("pantry.snap")).toBe(true); // A's file survived the failed purge
    await bound(env, "SYNTH-HOUSE-1");
    expect(env.cipher.keys.length).toBe(2);
    expect((await reload(env)).status).toBe("none");
    expect(env.binding.record!.k).not.toBe(oldKey);
    expect(env.files.data.has("pantry.snap")).toBe(false); // undecryptable leftover deleted on discovery
  });
  it("household H2 on the same user: old data is removed and the key rotates; H1 data unreachable", async () => {
    const env = cacheEnv();
    await bound(env, "SYNTH-HOUSE-1");
    await put(env, "pantry", [item("SYNTH-H1")]);
    const k1 = env.binding.record!.k;
    await bound(env, "SYNTH-HOUSE-2");
    expect(env.binding.record!.k).not.toBe(k1);
    expect(env.files.data.size).toBe(0);
    expect((await reload(env)).status).toBe("none");
    // flipping back to H1 does not resurrect anything
    await bound(env, "SYNTH-HOUSE-1");
    expect((await reload(env)).status).toBe("none");
  });
  it("same user and household re-bind keeps data and key (no needless purge)", async () => {
    const env = cacheEnv();
    await bound(env);
    await put(env, "pantry", [item()]);
    const k = env.binding.record!.k;
    await bound(env);
    expect(env.binding.record!.k).toBe(k);
    expect((await reload(env)).status).toBe("present");
  });
  it("a file bound to H1 whose binding was rewritten to H2 with the same key is rejected by tag/AAD", async () => {
    const env = cacheEnv();
    await bound(env, "SYNTH-HOUSE-1");
    await put(env, "pantry", [item("SYNTH-H1")]);
    const rec = env.binding.record!;
    env.binding.record = { ...rec, h: "f".repeat(64) };
    expect((await reload(env)).status).toBe("none");
    expect(env.files.data.has("pantry.snap")).toBe(false);
  });
  it("no key, file name or stored value contains an identifier, e-mail or item name in clear", async () => {
    const env = cacheEnv();
    await bound(env, "SYNTH-HOUSE-1");
    await put(env, "pantry", [item("SYNTH-SECRET-NAME")]);
    const everything = JSON.stringify([[...env.files.data.entries()], env.binding.record]);
    for (const s of ["SYNTH-USER-1", "SYNTH-HOUSE-1", "SYNTH-SECRET-NAME", "@"]) {
      expect(everything).not.toContain(s);
    }
    expect(Object.keys(env.binding.record!).sort()).toEqual(["h", "k", "u", "v"]);
  });
});

describe("QA fail-closed identity (AC19 decision, AC16)", () => {
  it("unreadable identity hides but purges nothing; the data returns when identity is readable again", async () => {
    const env = cacheEnv();
    await bound(env);
    await put(env, "pantry", [item()]);
    env.identity.userId = null;
    expect((await reload(env)).status).toBe("none");
    expect(env.binding.record).not.toBeNull();
    expect(env.files.data.has("pantry.snap")).toBe(true);
    env.identity.userId = "SYNTH-USER-1";
    expect((await reload(env)).status).toBe("present");
  });
  it("a throwing identity source is a hide, not a purge and not a throw", async () => {
    const env = cacheEnv();
    await bound(env);
    await put(env, "pantry", [item()]);
    (env.service as unknown as { d: { identity: unknown } }).d.identity = {
      localIdentity: async () => {
        throw new Error("boom");
      },
    };
    await expect(reload(env)).resolves.toMatchObject({ status: "none" });
    expect(env.binding.record).not.toBeNull();
    expect(env.files.data.has("pantry.snap")).toBe(true);
  });
  it("a locked keystore (binding unavailable) hides and neither purges nor sweeps files", async () => {
    const env = cacheEnv();
    await bound(env);
    await put(env, "pantry", [item()]);
    env.binding.locked = true;
    expect((await reload(env)).status).toBe("none");
    await env.service.sweep();
    expect(env.files.data.has("pantry.snap")).toBe(true);
    env.binding.locked = false;
    expect((await reload(env)).status).toBe("present");
  });
  it("an absent binding with leftover files: the sweep deletes every file (orphans)", async () => {
    const env = cacheEnv();
    await bound(env);
    await put(env, "pantry", [item()]);
    env.files.data.set("junk.tmp", "x");
    env.binding.record = null;
    await env.service.sweep();
    expect(env.files.data.size).toBe(0);
  });
  it("sweep with a binding removes stray .tmp and expired files but keeps eligible ones", async () => {
    const env = cacheEnv();
    await bound(env);
    await put(env, "pantry", [item()]);
    env.clock.advance(3 * DAY);
    await put(env, "shopping", shoppingOk);
    env.files.data.set("pantry.tmp", "x");
    env.clock.advance(4 * DAY + 1); // pantry is 7d+1ms old, shopping 4d+1ms
    await env.service.sweep();
    expect([...env.files.data.keys()]).toEqual(["shopping.snap"]);
  });
  it("a bind that cannot prove the session is current writes no binding", async () => {
    const env = cacheEnv();
    expect(await env.service.bind("SYNTH-HOUSE-1", () => false)).toBe(false);
    expect(env.binding.record).toBeNull();
    env.identity.userId = null;
    expect(await env.service.bind("SYNTH-HOUSE-1", () => true)).toBe(false);
    expect(env.binding.record).toBeNull();
  });
  it("a sign-out that lands while bind writes removes the just-written binding", async () => {
    const env = cacheEnv();
    let current = true;
    const orig = env.binding.write.bind(env.binding);
    env.binding.write = async (r) => {
      const ok = await orig(r);
      current = false;
      return ok;
    };
    expect(await env.service.bind("SYNTH-HOUSE-1", () => current)).toBe(false);
    expect(env.binding.record).toBeNull();
  });
});

describe("QA race, epoch and purge failure (AC24 guard, AC15)", () => {
  it("a save in flight when a purge happens leaves no file and no in-memory data", async () => {
    const env = cacheEnv();
    await bound(env);
    const release = env.files.deferNext("write");
    const saving = put(env, "pantry", [item("SYNTH-RACE")]);
    await settle();
    expect(env.files.log.some((l) => l.startsWith("write:"))).toBe(true); // the write is in flight
    expect(env.files.data.has("pantry.snap")).toBe(false);
    const purging = env.service.purge("all");
    release();
    await Promise.all([saving, purging]);
    expect(env.files.data.size).toBe(0);
    expect(env.service.get("pantry").status).toBe("none");
    expect(env.binding.record).toBeNull();
  });
  it("a save whose session epoch changed writes nothing at all", async () => {
    const env = cacheEnv();
    await bound(env);
    const token = env.service.beginLoad("pantry");
    env.session.epoch = 2;
    env.files.log.length = 0;
    await env.service.saveIfCurrent("pantry", token, [item()]);
    expect(env.files.log).toEqual([]);
    expect(env.files.data.size).toBe(0);
  });
  it("a save while the session is not ready writes nothing", async () => {
    const env = cacheEnv();
    await bound(env);
    const token = env.service.beginLoad("pantry");
    env.session.ready = false;
    await env.service.saveIfCurrent("pantry", token, [item()]);
    expect(env.files.data.size).toBe(0);
  });
  it("of two loads of one view only the newest request saves", async () => {
    const env = cacheEnv();
    await bound(env);
    const older = env.service.beginLoad("pantry");
    const newer = env.service.beginLoad("pantry");
    await env.service.saveIfCurrent("pantry", newer, [item("NEWER")]);
    await env.service.saveIfCurrent("pantry", older, [item("OLDER")]);
    const p = env.service.get("pantry").payload as unknown as Array<{ name: string }>;
    expect(p[0]!.name).toBe("NEWER");
  });
  it("another view's load does not invalidate this view's token", async () => {
    const env = cacheEnv();
    await bound(env);
    const a = env.service.beginLoad("pantry");
    env.service.beginLoad("shopping");
    await env.service.saveIfCurrent("pantry", a, [item()]);
    expect(env.service.get("pantry").status).toBe("present");
  });
  it("a token taken before another user's bind cannot save into the new user's cache", async () => {
    const env = cacheEnv();
    await bound(env);
    const token = env.service.beginLoad("pantry");
    env.identity.userId = "SYNTH-USER-2";
    await bound(env);
    await env.service.saveIfCurrent("pantry", token, [item("SYNTH-A")]);
    expect(env.files.data.size).toBe(0);
  });
  it("purge failure: reported false, hidden at once, retried by the next bind via the dirty flag", async () => {
    const env = cacheEnv();
    await bound(env);
    await put(env, "pantry", [item()]);
    env.files.failNext("removeAll", 2);
    expect(await env.service.purge("snapshots")).toBe(false);
    expect(env.service.get("pantry").status).toBe("none");
    expect(env.files.data.size).toBe(1);
    env.files.log.length = 0;
    await bound(env); // same user and household, but the purge is unfinished
    expect(env.files.log).toContain("removeAll:");
    expect(env.files.data.size).toBe(0);
  });
  it("a binding delete failure inside purge(all) is reported as false while data is hidden and files removed", async () => {
    const env = cacheEnv();
    await bound(env);
    env.binding.failRemove = true;
    expect(await env.service.purge("all")).toBe(false);
    expect(env.service.get("pantry").status).toBe("none"); // hidden regardless
    expect(env.files.data.size).toBe(0); // files were still removed
  });
  it("purge(snapshots) twice and purge on an empty cache are harmless", async () => {
    const env = cacheEnv();
    expect(await env.service.purge("snapshots")).toBe(true);
    expect(await env.service.purge("all")).toBe(true);
    expect(await env.service.purge("snapshots")).toBe(true);
  });
  it("a failed write leaves no temp file and no snapshot, and returns normally", async () => {
    const env = cacheEnv();
    await bound(env);
    env.files.failNext("move");
    await put(env, "pantry", [item()]);
    expect([...env.files.data.keys()].filter((k) => k.endsWith(".snap"))).toEqual([]);
    expect([...env.files.data.keys()].filter((k) => k.endsWith(".tmp"))).toEqual([]);
    expect(env.service.get("pantry").status).toBe("none");
  });
});

describe("QA controller paths and READ_DENIED retention (AC15, AC16)", () => {
  function build(env: CacheEnv, over: Partial<AuthPort> = {}) {
    const auth: AuthPort = {
      restore: async () => ({ kind: "none" }),
      signIn: async () => ({ kind: "success" }),
      signOut: async () => ({ reachedServer: true, purged: true }),
      purge: jest.fn(async () => undefined),
      getAccessToken: async () => "t",
      refresh: async () => ({ kind: "refused" }),
      accountInfo: async () => null,
      appleAvailable: async () => false,
      localIdentity: async () => ({ userId: env.identity.userId! }),
      ...over,
    };
    const bootstrap = jest.fn(async () => ({ householdId: "SYNTH-HOUSE-1" }));
    const api = { account: { bootstrap } } as unknown as AllowedApi;
    const controller = new SessionController(auth, api, env.service);
    env.service.session = {
      epoch: () => controller.epoch,
      isReady: () => controller.state.tag === "ready",
    };
    return { controller, auth, bootstrap };
  }
  async function ready(env: CacheEnv, over: Partial<AuthPort> = {}) {
    const b = build(env, over);
    b.controller.dispatch({ type: "RESTORED", result: { kind: "none" } });
    b.controller.dispatch({ type: "CHOOSE_PROVIDER", provider: "google" });
    await settle();
    expect(b.controller.state.tag).toBe("ready");
    await put(env, "pantry", [item("SYNTH-KEPT")]);
    await put(env, "shopping", shoppingOk);
    return b;
  }
  it("READ_DENIED: snapshot files go, key and tags stay byte-identical, session not credential-purged", async () => {
    const env = cacheEnv();
    const b = await ready(env);
    const before = JSON.stringify(env.binding.record);
    b.controller.dispatch({ type: "READ_DENIED" });
    await settle();
    expect(env.files.data.size).toBe(0);
    expect(JSON.stringify(env.binding.record)).toBe(before);
    expect(b.auth.purge).not.toHaveBeenCalled();
    expect(b.controller.state.tag).toBe("needs-setup");
    // same household on setup retry: key retained, nothing purged again
    b.controller.dispatch({ type: "RETRY_SETUP" });
    await settle();
    expect(b.controller.state.tag).toBe("ready");
    expect(JSON.stringify(env.binding.record)).toBe(before);
  });
  it("READ_DENIED then a different household at bootstrap rotates the key; then SESSION_ENDED removes the binding", async () => {
    const env = cacheEnv();
    const b = await ready(env);
    const k1 = env.binding.record!.k;
    b.controller.dispatch({ type: "READ_DENIED" });
    b.bootstrap.mockResolvedValue({ householdId: "SYNTH-HOUSE-2" });
    b.controller.dispatch({ type: "RETRY_SETUP" });
    await settle();
    expect(env.binding.record!.k).not.toBe(k1);
    b.controller.dispatch({ type: "SESSION_ENDED" });
    await settle();
    expect(env.binding.record).toBeNull();
  });
  it("READ_DENIED while snapshots purge fails still hides and keeps the session (no incomplete reason there)", async () => {
    const env = cacheEnv();
    const b = await ready(env);
    env.files.failNext("removeAll", 2);
    const before = JSON.stringify(env.binding.record);
    b.controller.dispatch({ type: "READ_DENIED" });
    await settle();
    expect(b.controller.state.tag).toBe("needs-setup");
    expect(env.service.get("pantry").status).toBe("none");
    expect(JSON.stringify(env.binding.record)).toBe(before);
    env.files.log.length = 0;
    b.controller.dispatch({ type: "RETRY_SETUP" });
    await settle();
    expect(env.files.log).toContain("removeAll:"); // the unfinished purge is retried at the next bind
    expect(env.files.data.size).toBe(0);
  });
  it("SESSION_ENDED while a snapshot purge fails: data hidden, binding removed, credential purge still called", async () => {
    const env = cacheEnv();
    const b = await ready(env);
    env.files.failNext("removeAll", 2);
    b.controller.dispatch({ type: "SESSION_ENDED" });
    await settle();
    expect(env.service.get("pantry").status).toBe("none");
    expect(env.binding.record).toBeNull();
    expect(b.auth.purge).toHaveBeenCalled();
  });
  it("sign-out whose auth.signOut rejects still purges and reports ok-ness faithfully", async () => {
    const env = cacheEnv();
    const b = await ready(env, {
      signOut: async () => {
        throw new Error("net");
      },
    });
    b.controller.dispatch({ type: "SIGN_OUT" });
    await settle();
    expect(env.files.data.size).toBe(0);
    expect(env.binding.record).toBeNull();
    expect(b.controller.state).toEqual({ tag: "signed-out", reason: "signed-out-offline" });
  });
  it("sign-out whose auth.signOut rejects AND snapshot purge fails is signed-out-incomplete", async () => {
    const env = cacheEnv();
    const b = await ready(env, {
      signOut: async () => {
        throw new Error("net");
      },
    });
    env.files.failNext("removeAll", 2);
    b.controller.dispatch({ type: "SIGN_OUT" });
    await settle();
    expect(b.controller.state).toEqual({ tag: "signed-out", reason: "signed-out-incomplete" });
    expect(env.service.get("pantry").status).toBe("none");
  });
  it("sign-out where the binding delete fails twice is reported incomplete", async () => {
    const env = cacheEnv();
    const b = await ready(env);
    env.binding.failRemove = true;
    b.controller.dispatch({ type: "SIGN_OUT" });
    await settle();
    expect(b.controller.state).toEqual({ tag: "signed-out", reason: "signed-out-incomplete" });
  });
  it("renewal refused at restore (expired) purges snapshot files and the binding (credentials were already removed by the library)", async () => {
    const env = cacheEnv();
    await bound(env);
    await put(env, "pantry", [item()]);
    const b = build(env, { restore: async () => ({ kind: "expired" }) });
    b.controller.start();
    await settle();
    expect(b.controller.state).toEqual({ tag: "signed-out", reason: "expired" });
    expect(env.files.data.size).toBe(0);
    expect(env.binding.record).toBeNull();
    expect(env.service.get("pantry").status).toBe("none");
  });
  it("a rejecting cache purge at restore-expired neither throws nor blocks the signed-out state", async () => {
    const env = cacheEnv();
    await bound(env);
    env.service.purge = async () => {
      throw new Error("boom");
    };
    const b = build(env, { restore: async () => ({ kind: "expired" }) });
    b.controller.start();
    await settle();
    expect(b.controller.state).toEqual({ tag: "signed-out", reason: "expired" });
  });
  it("leftover data from a previous user is purged at the next user's first bind after a RESTORED none", async () => {
    const env = cacheEnv();
    await bound(env);
    await put(env, "pantry", [item("SYNTH-A")]);
    env.identity.userId = "SYNTH-USER-2";
    const b = build(env);
    b.controller.start();
    await settle();
    expect(b.controller.state.tag).toBe("signed-out");
    b.controller.dispatch({ type: "CHOOSE_PROVIDER", provider: "google" });
    await settle();
    expect(b.controller.state.tag).toBe("ready");
    expect(env.files.data.size).toBe(0);
    expect(env.service.get("pantry").status).toBe("none");
  });
  it("an expired or failed bootstrap does not (re)bind: an earlier record is purged or left untouched", async () => {
    const unauthorized = () =>
      new TRPCClientError("x", {
        result: {
          error: { message: "x", code: 0, data: { code: "UNAUTHORIZED", httpStatus: 401 } },
        } as never,
      });
    const expired = cacheEnv();
    await bound(expired);
    const be = build(expired);
    be.bootstrap.mockRejectedValue(unauthorized());
    be.controller.dispatch({ type: "RESTORED", result: { kind: "none" } });
    be.controller.dispatch({ type: "CHOOSE_PROVIDER", provider: "google" });
    await settle();
    expect(be.bootstrap).toHaveBeenCalledTimes(1);
    expect(be.controller.state).toEqual({ tag: "signed-out", reason: "expired" });
    expect(expired.binding.record).toBeNull();
    const failed = cacheEnv();
    await bound(failed);
    const before = JSON.stringify(failed.binding.record);
    const bf = build(failed);
    bf.bootstrap.mockRejectedValue(new Error("server down"));
    bf.controller.dispatch({ type: "RESTORED", result: { kind: "none" } });
    bf.controller.dispatch({ type: "CHOOSE_PROVIDER", provider: "google" });
    await settle();
    expect(bf.bootstrap).toHaveBeenCalledTimes(1);
    expect(bf.controller.state.tag).toBe("setup-failed");
    expect(JSON.stringify(failed.binding.record)).toBe(before);
  });
});

describe("QA scheduler and token-binding properties", () => {
  it("a scheduler driven only by nextWakeMs first observes 'expired' at exactly +1 ms", () => {
    for (const start of [
      0,
      MAX_AGE_MS - 500_000_000,
      MAX_AGE_MS - 61_000,
      MAX_AGE_MS - 1,
      MAX_AGE_MS,
    ]) {
      let t = start;
      let steps = 0;
      while (classifyAge(0, t) === "eligible" && steps++ < 5_000) t += nextWakeMs(0, t);
      expect(t).toBe(MAX_AGE_MS + 1);
    }
  });
  it("after purge(snapshots) the bound user is kept for later load tokens; purge(all) clears it", async () => {
    const env = cacheEnv();
    await bound(env);
    const tag = env.service.beginLoad("pantry").userTag;
    expect(tag).toMatch(/^[0-9a-f]{64}$/);
    await env.service.purge("snapshots");
    expect(env.service.beginLoad("pantry").userTag).toBe(tag);
    await env.service.purge("all");
    expect(env.service.beginLoad("pantry").userTag).toBeNull();
  });
});
