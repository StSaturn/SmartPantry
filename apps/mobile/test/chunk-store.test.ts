import {
  BINDING_KEY,
  CHUNK_SIZE,
  INSTALL_MARKER_KEY,
  MAX_CHUNKS,
  StorageWriteError,
  createChunkStore,
  ensureFreshInstall,
} from "../src/auth/secure-chunk-store";
import { FakeSecureStore } from "./support/fake-secure-store";

const big = (n: number) =>
  Array.from({ length: n }, (_, i) => String.fromCharCode(97 + (i % 26))).join("");

describe("chunk store", () => {
  it("round trips values from one chunk up to the maximum, within the key and size limits", async () => {
    for (const n of [1, CHUNK_SIZE, CHUNK_SIZE + 1, 3000, CHUNK_SIZE * MAX_CHUNKS]) {
      const fake = new FakeSecureStore();
      const store = createChunkStore(fake);
      const value = big(n);
      await store.setItem("sp.auth.v1", value);
      expect(await store.getItem("sp.auth.v1")).toBe(value);
    }
  });
  it("round trips multi-byte text and keeps chunks under the 2048 byte store limit", async () => {
    const fake = new FakeSecureStore();
    const store = createChunkStore(fake);
    const value = "é€😀".repeat(400);
    await store.setItem("sp.auth.v1", value);
    expect(await store.getItem("sp.auth.v1")).toBe(value);
  });
  it("fails a value over 12 chunks with a write error and writes nothing (no fallback store)", async () => {
    const fake = new FakeSecureStore();
    const store = createChunkStore(fake);
    await expect(
      store.setItem("sp.auth.v1", big(CHUNK_SIZE * MAX_CHUNKS + 1)),
    ).rejects.toBeInstanceOf(StorageWriteError);
    expect(fake.data.size).toBe(0);
  });
  it("replaces a value, switching slots and removing the old one", async () => {
    const fake = new FakeSecureStore();
    const store = createChunkStore(fake);
    await store.setItem("sp.auth.v1", big(1500));
    await store.setItem("sp.auth.v1", "short");
    expect(await store.getItem("sp.auth.v1")).toBe("short");
    expect([...fake.data.keys()].sort()).toEqual(["sp.auth.v1.1.0", "sp.auth.v1.meta"].sort());
  });
  it("a crash at any write or delete leaves the old or the new complete value", async () => {
    const oldValue = big(1300);
    const newValue = big(900).toUpperCase();
    for (let failAt = 1; failAt <= 12; failAt++) {
      const fake = new FakeSecureStore();
      const store = createChunkStore(fake);
      await store.setItem("sp.auth.v1", oldValue);
      fake.ops = 0;
      fake.failAtOp = failAt;
      await store.setItem("sp.auth.v1", newValue).catch(() => undefined);
      fake.failAtOp = null;
      const read = await createChunkStore(fake).getItem("sp.auth.v1");
      expect([oldValue, newValue]).toContain(read);
      // Only keys inside the fixed key space remain, so a purge deletes them all.
      await createChunkStore(fake).purgeAll();
      expect([...fake.data.keys()]).toEqual([]);
    }
  });
  it("treats a missing or unparsable chunk or meta as absent and deletes the partial set", async () => {
    const fake = new FakeSecureStore();
    const store = createChunkStore(fake);
    await store.setItem("sp.auth.v1", big(1300));
    fake.data.delete("sp.auth.v1.0.1");
    expect(await store.getItem("sp.auth.v1")).toBeNull();
    expect(fake.data.size).toBe(0);
    fake.data.set("sp.auth.v1.meta", "not json");
    expect(await store.getItem("sp.auth.v1")).toBeNull();
  });
  it("reports unreadable storage as unavailable and deletes nothing", async () => {
    const fake = new FakeSecureStore();
    const store = createChunkStore(fake);
    await store.setItem("sp.auth.v1", "v");
    fake.readFails = true;
    expect(await store.getItem("sp.auth.v1")).toBeNull();
    expect(store.unavailable).toBe(true);
    await expect(store.setItem("sp.auth.v1", "w")).rejects.toBeInstanceOf(StorageWriteError);
    fake.readFails = false;
    expect(await store.getItem("sp.auth.v1")).toBe("v");
    expect(store.unavailable).toBe(false);
  });
  it("purges every key in the space, including the install marker and provider hint", async () => {
    const fake = new FakeSecureStore();
    const store = createChunkStore(fake);
    await store.setItem("sp.auth.v1", big(2000));
    await store.setItem("sp.auth.v1-code-verifier", "verifier");
    await fake.setItemAsync("sp.auth.v1.provider", "google");
    await fake.setItemAsync(INSTALL_MARKER_KEY, "1");
    expect(await store.purgeAll()).toBe(true);
    expect(fake.data.size).toBe(0);
  });
  it("purges the Task 013 binding record with everything else (T013-D15)", async () => {
    const fake = new FakeSecureStore();
    const store = createChunkStore(fake);
    await store.setItem("sp.auth.v1", "v");
    await fake.setItemAsync(BINDING_KEY, '{"v":1}');
    expect(await store.purgeAll()).toBe(true);
    expect(fake.data.size).toBe(0);
  });
  it("peekItem is read-only: it never deletes a partial set and never flips unavailable (TL-1)", async () => {
    const fake = new FakeSecureStore();
    const store = createChunkStore(fake);
    await store.setItem("sp.auth.v1", big(1300));
    const full = await store.peekItem("sp.auth.v1");
    expect(full).toBe(big(1300));
    fake.data.delete("sp.auth.v1.0.1");
    const before = fake.data.size;
    expect(await store.peekItem("sp.auth.v1")).toBeNull();
    expect(fake.data.size).toBe(before);
    fake.readFails = true;
    expect(await store.peekItem("sp.auth.v1")).toBeNull();
    expect(store.unavailable).toBe(false);
  });
  it("a peek racing setItem's slot switch deletes nothing and leaves the new session intact", async () => {
    const fake = new FakeSecureStore();
    const store = createChunkStore(fake);
    await store.setItem("sp.auth.v1", big(1300));
    const next = big(900) + "Z";
    const writing = store.setItem("sp.auth.v1", next);
    const peeks = await Promise.all(Array.from({ length: 12 }, () => store.peekItem("sp.auth.v1")));
    await writing;
    expect(peeks.every((p) => p === null || p === big(1300) || p === next)).toBe(true);
    expect(await store.getItem("sp.auth.v1")).toBe(next);
  });
  it("removeItem deletes both slots", async () => {
    const fake = new FakeSecureStore();
    const store = createChunkStore(fake);
    await store.setItem("sp.auth.v1", "a");
    await store.setItem("sp.auth.v1", "b");
    await store.removeItem("sp.auth.v1");
    expect(fake.data.size).toBe(0);
  });
});

describe("install marker", () => {
  it("writes the marker on first run and keeps credentials when it matches", async () => {
    const fake = new FakeSecureStore();
    const chunks = createChunkStore(fake);
    await chunks.setItem("sp.auth.v1", "session");
    expect(await ensureFreshInstall(fake, chunks, async () => new Date(1000))).toBe("kept");
    expect(await ensureFreshInstall(fake, chunks, async () => new Date(1000))).toBe("kept");
    expect(await chunks.getItem("sp.auth.v1")).toBe("session");
  });
  it("purges credentials that survived a reinstall (different install time)", async () => {
    const fake = new FakeSecureStore();
    const chunks = createChunkStore(fake);
    await ensureFreshInstall(fake, chunks, async () => new Date(1000));
    await chunks.setItem("sp.auth.v1", "session");
    expect(await ensureFreshInstall(fake, chunks, async () => new Date(2000))).toBe("purged");
    expect(await chunks.getItem("sp.auth.v1")).toBeNull();
    expect(await fake.getItemAsync(INSTALL_MARKER_KEY)).toBe("2000");
  });
  it("skips the check when the install time is unavailable", async () => {
    const fake = new FakeSecureStore();
    const chunks = createChunkStore(fake);
    await chunks.setItem("sp.auth.v1", "session");
    expect(await ensureFreshInstall(fake, chunks, async () => null)).toBe("skipped");
    expect(
      await ensureFreshInstall(fake, chunks, async () => {
        throw new Error("no");
      }),
    ).toBe("skipped");
    expect(await chunks.getItem("sp.auth.v1")).toBe("session");
  });
});
