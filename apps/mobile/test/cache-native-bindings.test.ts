// ADAPTER WIRING AGAINST MOCKS, NOT NATIVE EVIDENCE (QA-6): proves argument shapes and the cache-directory
// choice only. Native file and AES behavior (including Hermes) is Not run until a device build exists.
const mockAccessed: string[] = [];
const mockFs = new Map<string, string>();
const mockDirs = new Set<string>();

jest.mock("expo-file-system", () => {
  const join = (parts: unknown[]) =>
    parts
      .map((p) => (typeof p === "string" ? p : (p as { uri: string }).uri))
      .join("/")
      .replace(/\/+/g, "/");
  class Directory {
    uri: string;
    constructor(...parts: unknown[]) {
      this.uri = join(parts);
    }
    get exists() {
      return mockDirs.has(this.uri);
    }
    create() {
      mockDirs.add(this.uri);
    }
    delete() {
      mockDirs.delete(this.uri);
      for (const k of [...mockFs.keys()]) if (k.startsWith(this.uri + "/")) mockFs.delete(k);
    }
    list() {
      return [...mockFs.keys()]
        .filter((k) => k.startsWith(this.uri + "/"))
        .map((k) => ({ name: k.slice(this.uri.length + 1) }));
    }
  }
  class File {
    uri: string;
    constructor(...parts: unknown[]) {
      this.uri = join(parts);
    }
    get exists() {
      return mockFs.has(this.uri);
    }
    get size() {
      return mockFs.get(this.uri)!.length;
    }
    create() {
      if (!mockFs.has(this.uri)) mockFs.set(this.uri, "");
    }
    async write(text: string) {
      mockFs.set(this.uri, text);
    }
    async text() {
      return mockFs.get(this.uri)!;
    }
    delete() {
      mockFs.delete(this.uri);
    }
    async move(to: File) {
      mockFs.set(to.uri, mockFs.get(this.uri)!);
      mockFs.delete(this.uri);
    }
  }
  const Paths = {
    get cache() {
      mockAccessed.push("cache");
      return { uri: "file:///app/Caches" };
    },
    get document() {
      mockAccessed.push("document");
      return { uri: "file:///app/Documents" };
    },
    get bundle() {
      mockAccessed.push("bundle");
      return { uri: "file:///app/Bundle" };
    },
  };
  return { Directory, File, Paths };
});

jest.mock("expo-crypto", () => {
  const nodeCrypto = jest.requireActual("node:crypto") as typeof import("node:crypto");
  const calls: Array<{ aad: number[]; key: string }> = [];
  class AESEncryptionKey {
    b64: string;
    constructor(b64: string) {
      this.b64 = b64;
    }
    static async generate() {
      return new AESEncryptionKey(nodeCrypto.randomBytes(32).toString("base64"));
    }
    static async import(b64: string, enc: string) {
      if (enc !== "base64") throw new Error("encoding");
      return new AESEncryptionKey(b64);
    }
    async encoded() {
      return this.b64;
    }
  }
  class AESSealedData {
    b64: string;
    constructor(b64: string) {
      this.b64 = b64;
    }
    static fromCombined(b64: string) {
      return new AESSealedData(b64);
    }
    async combined() {
      return this.b64;
    }
  }
  return {
    AESEncryptionKey,
    AESSealedData,
    CryptoDigestAlgorithm: { SHA256: "SHA-256" },
    __calls: calls,
    digestStringAsync: async (_a: string, t: string) =>
      nodeCrypto.createHash("sha256").update(t).digest("hex"),
    aesEncryptAsync: async (
      plain: Uint8Array,
      key: AESEncryptionKey,
      o: { additionalData: Uint8Array },
    ) => {
      calls.push({ aad: Array.from(o.additionalData), key: key.b64 });
      const iv = nodeCrypto.randomBytes(12);
      const c = nodeCrypto.createCipheriv("aes-256-gcm", Buffer.from(key.b64, "base64"), iv);
      c.setAAD(Buffer.from(o.additionalData));
      const body = Buffer.concat([c.update(Buffer.from(plain)), c.final()]);
      return new AESSealedData(Buffer.concat([iv, body, c.getAuthTag()]).toString("base64"));
    },
    aesDecryptAsync: async (
      s: AESSealedData,
      key: AESEncryptionKey,
      o: { additionalData: Uint8Array },
    ) => {
      const all = Buffer.from(s.b64, "base64");
      const d = nodeCrypto.createDecipheriv(
        "aes-256-gcm",
        Buffer.from(key.b64, "base64"),
        all.subarray(0, 12),
      );
      d.setAAD(Buffer.from(o.additionalData));
      d.setAuthTag(all.subarray(all.length - 16));
      return new Uint8Array(
        Buffer.concat([d.update(all.subarray(12, all.length - 16)), d.final()]),
      );
    },
  };
});

import {
  cacheCipher,
  cacheDigest,
  cacheFiles,
  formatWhen,
  systemClock,
} from "../src/cache/native-bindings";

beforeEach(() => {
  mockFs.clear();
  mockDirs.clear();
  mockAccessed.length = 0;
});

describe("cache files adapter (adapter wiring against a mock)", () => {
  it("uses only the cache directory, never document or bundle, and the sp-cache-v1 folder", async () => {
    await cacheFiles.write("pantry.tmp", "x");
    await cacheFiles.move("pantry.tmp", "pantry.snap");
    expect(await cacheFiles.read("pantry.snap")).toBe("x");
    expect(await cacheFiles.size("pantry.snap")).toBe(1);
    expect([...mockFs.keys()]).toEqual(["file:/app/Caches/sp-cache-v1/pantry.snap"]);
    expect(mockAccessed.every((a) => a === "cache")).toBe(true);
    expect(mockAccessed).not.toContain("document");
    expect(mockAccessed).not.toContain("bundle");
  });
  it("reports missing files as null and an absent directory as empty", async () => {
    expect(await cacheFiles.size("none.snap")).toBeNull();
    expect(await cacheFiles.read("none.snap")).toBeNull();
    expect(await cacheFiles.list()).toEqual([]);
    await cacheFiles.remove("none.snap");
    await cacheFiles.removeAll();
  });
  it("lists, removes one file and removes the directory whole", async () => {
    await cacheFiles.write("a.snap", "1");
    await cacheFiles.write("b.snap", "2");
    expect((await cacheFiles.list()).sort()).toEqual(["a.snap", "b.snap"]);
    await cacheFiles.remove("a.snap");
    expect(await cacheFiles.list()).toEqual(["b.snap"]);
    await cacheFiles.removeAll();
    expect(mockFs.size).toBe(0);
  });
});

describe("cache cipher and digest adapter (adapter wiring against a mock)", () => {
  it("round-trips text with the associated data passed as UTF-8 bytes and a base64 key", async () => {
    const key = await cacheCipher.generateKey();
    const sealed = await cacheCipher.seal(key, "héllo €", "sp.cache.v1|pantry|u|h");
    expect(await cacheCipher.open(key, sealed, "sp.cache.v1|pantry|u|h")).toBe("héllo €");
    const calls = (jest.requireMock("expo-crypto") as { __calls: Array<{ aad: number[] }> })
      .__calls;
    expect(Buffer.from(calls.at(-1)!.aad).toString("utf8")).toBe("sp.cache.v1|pantry|u|h");
  });
  it("opens to null for a wrong key, other associated data or garbage", async () => {
    const key = await cacheCipher.generateKey();
    const sealed = await cacheCipher.seal(key, "x", "aad");
    expect(await cacheCipher.open(await cacheCipher.generateKey(), sealed, "aad")).toBeNull();
    expect(await cacheCipher.open(key, sealed, "other")).toBeNull();
    expect(await cacheCipher.open(key, "!!!", "aad")).toBeNull();
  });
  it("hashes to lowercase hex and the clock and formatter are defined", async () => {
    expect(await cacheDigest.sha256Hex("a")).toMatch(/^[0-9a-f]{64}$/);
    expect(typeof systemClock.now()).toBe("number");
    expect(typeof formatWhen(0)).toBe("string");
  });
});
