import type { SecureStoreLike } from "../../src/auth/secure-chunk-store";

/** A keystore stand-in that enforces the real store's limits, with injectable failures. */
export class FakeSecureStore implements SecureStoreLike {
  readonly data = new Map<string, string>();
  ops = 0;
  /** Throw on the Nth write/delete/read from now (1-based), or on every read when readFails. */
  failAtOp: number | null = null;
  readFails = false;

  private tick() {
    this.ops += 1;
    if (this.failAtOp !== null && this.ops >= this.failAtOp) throw new Error("injected failure");
  }
  private checkKey(key: string) {
    if (!/^[A-Za-z0-9._-]+$/.test(key)) throw new Error(`illegal key: ${key}`);
  }
  async getItemAsync(key: string) {
    this.checkKey(key);
    if (this.readFails) throw new Error("locked");
    return this.data.get(key) ?? null;
  }
  async setItemAsync(key: string, value: string) {
    this.checkKey(key);
    if (Buffer.byteLength(value, "utf8") > 2048) throw new Error("value too large");
    this.tick();
    this.data.set(key, value);
  }
  async deleteItemAsync(key: string) {
    this.checkKey(key);
    this.tick();
    this.data.delete(key);
  }
}
