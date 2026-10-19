import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import type {
  BindingRead,
  BindingRecord,
  BindingStore,
  CipherPort,
  Clock,
  DigestPort,
  FilesPort,
} from "../../src/cache/ports";

export class FakeClock implements Clock {
  constructor(public t = 1_700_000_000_000) {}
  now() {
    return this.t;
  }
  advance(ms: number) {
    this.t += ms;
  }
}

/** In-memory files with failure, deferral, call-log and tamper injection (QA-7). Synthetic content only. */
export class FakeFiles implements FilesPort {
  readonly data = new Map<string, string>();
  readonly log: string[] = [];
  private failures = new Map<string, number>();
  private deferred = new Map<string, Promise<void>>();
  failNext(op: string, n = 1) {
    this.failures.set(op, n);
  }
  deferNext(op: string): () => void {
    let release!: () => void;
    this.deferred.set(op, new Promise<void>((r) => (release = r)));
    return release;
  }
  private async gate(op: string, name = "") {
    this.log.push(`${op}:${name}`);
    const d = this.deferred.get(op);
    if (d) {
      this.deferred.delete(op);
      await d;
    }
    const n = this.failures.get(op) ?? 0;
    if (n > 0) {
      this.failures.set(op, n - 1);
      throw new Error("injected");
    }
  }
  async size(name: string) {
    await this.gate("size", name);
    const v = this.data.get(name);
    return v === undefined ? null : v.length;
  }
  async read(name: string) {
    await this.gate("read", name);
    return this.data.get(name) ?? null;
  }
  async write(name: string, text: string) {
    await this.gate("write", name);
    this.data.set(name, text);
  }
  async move(from: string, to: string) {
    await this.gate("move", `${from}>${to}`);
    const v = this.data.get(from);
    if (v === undefined) throw new Error("missing");
    this.data.set(to, v);
    this.data.delete(from);
  }
  async remove(name: string) {
    await this.gate("remove", name);
    this.data.delete(name);
  }
  async removeAll() {
    await this.gate("removeAll");
    this.data.clear();
  }
  async list() {
    await this.gate("list");
    return [...this.data.keys()];
  }
  tamper(name: string) {
    const v = this.data.get(name);
    if (v !== undefined)
      this.data.set(name, v.slice(0, -4) + (v.endsWith("AAAA") ? "BBBB" : "AAAA"));
  }
}

/** Real AES-256-GCM through Node: proves tamper, wrong-key and associated-data behavior. Exposes plaintext given to seal. */
export class NodeCipher implements CipherPort {
  readonly sealed: string[] = [];
  readonly keys: string[] = [];
  async generateKey() {
    const k = randomBytes(32).toString("base64");
    this.keys.push(k);
    return k;
  }
  async seal(key: string, plaintext: string, aad: string) {
    this.sealed.push(plaintext);
    const iv = randomBytes(12);
    const c = createCipheriv("aes-256-gcm", Buffer.from(key, "base64"), iv);
    c.setAAD(Buffer.from(aad));
    const body = Buffer.concat([c.update(plaintext, "utf8"), c.final()]);
    return Buffer.concat([iv, body, c.getAuthTag()]).toString("base64");
  }
  async open(key: string, sealed: string, aad: string) {
    try {
      const all = Buffer.from(sealed, "base64");
      const d = createDecipheriv("aes-256-gcm", Buffer.from(key, "base64"), all.subarray(0, 12));
      d.setAAD(Buffer.from(aad));
      d.setAuthTag(all.subarray(all.length - 16));
      return Buffer.concat([d.update(all.subarray(12, all.length - 16)), d.final()]).toString(
        "utf8",
      );
    } catch {
      return null;
    }
  }
}

export const nodeDigest: DigestPort = {
  sha256Hex: async (t) => createHash("sha256").update(t).digest("hex"),
};

export class FakeBinding implements BindingStore {
  record: BindingRecord | null = null;
  locked = false;
  failWrite = false;
  failRemove = false;
  async read(): Promise<BindingRead> {
    if (this.locked) return { status: "unavailable" };
    return this.record ? { status: "present", record: this.record } : { status: "absent" };
  }
  async write(r: BindingRecord) {
    if (this.failWrite) return false;
    this.record = r;
    return true;
  }
  async remove() {
    if (this.failRemove) return false;
    this.record = null;
    return true;
  }
}
