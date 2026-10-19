import { encodeEnvelope, utf8Length } from "../src/cache/codec";
import { MAX_AGE_MS, MAX_SNAPSHOT_BYTES } from "../src/cache/policy";
import {
  createSnapshotStore,
  MAX_FILE_BYTES,
  type SnapshotBinding,
} from "../src/cache/snapshot-store";
import { pantryFixture, shoppingFixtures } from "./fixtures/parity";
import { FakeClock, FakeFiles, NodeCipher } from "./support/cache-fakes";

// Unit evidence with an in-memory file port and real AES-GCM through Node, not device evidence.
const b: SnapshotBinding = { u: "uTag", h: "hTag", k: "" };
function setup() {
  const files = new FakeFiles();
  const cipher = new NodeCipher();
  const clock = new FakeClock();
  const raw = createSnapshotStore({ files, cipher, clock });
  const store = {
    ...raw,
    save: (view: "pantry" | "shopping", bind: SnapshotBinding, payload: unknown) =>
      raw.save(view, bind, payload, clock.now()),
  };
  return { files, cipher, clock, store };
}
const keyed = async (cipher: NodeCipher) => ({ ...b, k: await cipher.generateKey() });
const json = (v: unknown) => JSON.parse(JSON.stringify(v));

describe("save and read (AC5, AC10)", () => {
  it("round-trips both views unchanged and leaves exactly two files", async () => {
    const { store, cipher, files } = setup();
    const bind = await keyed(cipher);
    expect(await store.save("pantry", bind, json(pantryFixture))).toBe("saved");
    expect(await store.save("shopping", bind, json(shoppingFixtures.us))).toBe("saved");
    expect([...files.data.keys()].sort()).toEqual(["pantry.snap", "shopping.snap"]);
    const p = await store.read("pantry", bind);
    expect(p).toMatchObject({ status: "ok", payload: json(pantryFixture) });
    const s = await store.read("shopping", bind);
    expect(s).toMatchObject({ status: "ok", payload: json(shoppingFixtures.us) });
  });
  it("replaces as a whole and moves savedAt", async () => {
    const { store, cipher, clock } = setup();
    const bind = await keyed(cipher);
    await store.save("pantry", bind, json(pantryFixture));
    clock.advance(5000);
    await store.save("pantry", bind, []);
    expect(await store.read("pantry", bind)).toEqual({
      status: "ok",
      savedAt: clock.t,
      payload: [],
    });
  });
  it("never reads a temp file and removes it on a failed write", async () => {
    const { store, cipher, files } = setup();
    const bind = await keyed(cipher);
    await store.save("pantry", bind, []);
    files.failNext("move");
    expect(await store.save("pantry", bind, json(pantryFixture))).toBe("failed");
    expect(files.data.has("pantry.tmp")).toBe(false);
    expect(await store.read("pantry", bind)).toMatchObject({ status: "ok", payload: [] });
  });
});

describe("corruption and tampering (AC20)", () => {
  async function seeded() {
    const s = setup();
    const bind = await keyed(s.cipher);
    await s.store.save("pantry", bind, json(pantryFixture));
    return { ...s, bind };
  }
  it.each([
    ["random bytes", (f: FakeFiles) => f.data.set("pantry.snap", "Zm9vYmFyYmF6")],
    ["empty file", (f: FakeFiles) => f.data.set("pantry.snap", "")],
    [
      "truncated",
      (f: FakeFiles) => f.data.set("pantry.snap", f.data.get("pantry.snap")!.slice(0, 40)),
    ],
    ["tampered ciphertext", (f: FakeFiles) => f.tamper("pantry.snap")],
  ])("discards and deletes %s", async (_n, damage) => {
    const { store, files, bind } = await seeded();
    damage(files);
    expect(await store.read("pantry", bind)).toEqual({ status: "none" });
    expect(files.data.has("pantry.snap")).toBe(false);
  });
  it("discards a wrong key, another view's file, and other tags", async () => {
    const { store, files, bind, cipher } = await seeded();
    expect(await store.read("pantry", { ...bind, k: await cipher.generateKey() })).toEqual({
      status: "none",
    });
    expect(files.data.has("pantry.snap")).toBe(false);

    const t = await seeded();
    t.files.data.set("shopping.snap", t.files.data.get("pantry.snap")!);
    expect(await t.store.read("shopping", t.bind)).toEqual({ status: "none" });

    const u = await seeded();
    expect(await u.store.read("pantry", { ...u.bind, u: "other" })).toEqual({ status: "none" });
    expect(u.files.data.has("pantry.snap")).toBe(false);
  });
  it("discards a payload that fails validation and an oversized file without reading it", async () => {
    const { store, files, bind, cipher, clock } = await seeded();
    const sealed = await cipher.seal(
      bind.k,
      encodeEnvelope({
        v: 1,
        view: "pantry",
        savedAt: clock.t,
        userTag: bind.u,
        householdTag: bind.h,
        payload: { not: "a list" },
      }),
      `sp.cache.v1|pantry|${bind.u}|${bind.h}`,
    );
    files.data.set("pantry.snap", sealed);
    expect(await store.read("pantry", bind)).toEqual({ status: "none" });
    files.data.set("pantry.snap", "A".repeat(MAX_FILE_BYTES + 1));
    files.log.length = 0;
    expect(await store.read("pantry", bind)).toEqual({ status: "none" });
    expect(files.log.some((l) => l.startsWith("read:"))).toBe(false);
    expect(files.data.has("pantry.snap")).toBe(false);
  });
  it("treats a throwing file port as no snapshot and never throws", async () => {
    const { store, files, bind } = await seeded();
    files.failNext("size");
    await expect(store.read("pantry", bind)).resolves.toEqual({ status: "none" });
  });
});

describe("age bounds in the store (AC21, AC22)", () => {
  it.each([
    [MAX_AGE_MS - 1, "ok"],
    [MAX_AGE_MS, "ok"],
    [MAX_AGE_MS + 1, "none"],
    [-300_000, "ok"],
    [-300_001, "none"],
  ])("age %d ms reads %s", async (age, status) => {
    const { store, cipher, clock, files } = setup();
    const bind = await keyed(cipher);
    await store.save("pantry", bind, []);
    clock.advance(age);
    expect((await store.read("pantry", bind)).status).toBe(status);
    expect(files.data.has("pantry.snap")).toBe(status === "ok");
  });
});

describe("size bounds (AC21)", () => {
  function padded(target: number) {
    const base = (pad: string) =>
      utf8Length(
        encodeEnvelope({
          v: 1,
          view: "pantry",
          savedAt: 1_700_000_000_000,
          userTag: b.u,
          householdTag: b.h,
          payload: pad,
        }),
      );
    // Multi-byte padding: euro signs are 3 bytes, a trailing ASCII filler lands on the exact target.
    const n = Math.floor((target - base("")) / 3);
    let pad = "€".repeat(n);
    while (base(pad) < target) pad += "a";
    expect(base(pad)).toBe(target);
    return pad;
  }
  it("saves exactly 1 048 576 bytes, refuses 1 048 577 and removes the older file", async () => {
    const { store, cipher, files } = setup();
    const bind = await keyed(cipher);
    await store.save("pantry", bind, []);
    expect(await store.save("pantry", bind, padded(MAX_SNAPSHOT_BYTES))).toBe("saved");
    expect(files.data.has("pantry.snap")).toBe(true);
    expect(await store.save("pantry", bind, padded(MAX_SNAPSHOT_BYTES + 1))).toBe("too-large");
    expect(files.data.has("pantry.snap")).toBe(false);
  });
  it("keeps the sealed file within the read cap for a maximal envelope", async () => {
    const { store, cipher, files } = setup();
    const bind = await keyed(cipher);
    await store.save("pantry", bind, padded(MAX_SNAPSHOT_BYTES));
    expect(files.data.get("pantry.snap")!.length).toBeLessThanOrEqual(MAX_FILE_BYTES);
    expect(MAX_FILE_BYTES).toBe(4 * Math.ceil((1_048_576 + 28) / 3));
  });
});

describe("serial queue and sweep (QA-7)", () => {
  it("a purge issued during an in-flight save runs after it and leaves nothing", async () => {
    const { store, cipher, files } = setup();
    const bind = await keyed(cipher);
    const release = files.deferNext("write");
    const saving = store.save("pantry", bind, []);
    const purging = store.removeAll();
    release();
    await saving;
    expect(await purging).toBe(true);
    expect(files.data.size).toBe(0);
  });
  it("removeAll retries once", async () => {
    const { store, files } = setup();
    files.failNext("removeAll", 1);
    expect(await store.removeAll()).toBe(true);
    files.failNext("removeAll", 2);
    expect(await store.removeAll()).toBe(false);
  });
  it("sweeps temp files always, everything when absent, and only expired files when keyed", async () => {
    const { store, cipher, clock, files } = setup();
    const bind = await keyed(cipher);
    await store.save("pantry", bind, []);
    files.data.set("shopping.tmp", "x");
    await store.sweep("unavailable");
    expect([...files.data.keys()]).toEqual(["pantry.snap"]);
    clock.advance(MAX_AGE_MS + 1);
    await store.sweep(bind);
    expect(files.data.size).toBe(0);
    await store.save("pantry", bind, []);
    await store.sweep("absent");
    expect(files.data.size).toBe(0);
  });
});
