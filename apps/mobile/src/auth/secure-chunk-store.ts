/**
 * Keystore-only storage for the auth library (design note section 6). Every value is written in
 * chunks into one of two slots; the slot is switched only after all chunks are in place, so a crash
 * leaves the old or the new complete value. The key space is finite (the store cannot enumerate
 * keys), so a purge can delete everything. There is no fallback to any other store.
 */
export interface SecureStoreLike {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
  deleteItemAsync(key: string): Promise<void>;
}

export const CHUNK_SIZE = 512;
export const MAX_CHUNKS = 12;
export const AUTH_STORAGE_KEY = "sp.auth.v1";
export const PKCE_STORAGE_KEY = `${AUTH_STORAGE_KEY}-code-verifier`;
export const INSTALL_MARKER_KEY = `${AUTH_STORAGE_KEY}.install`;
export const PROVIDER_HINT_KEY = `${AUTH_STORAGE_KEY}.provider`;
/** Task 013: one-way user/household tags and the saved-data key. Deleted by every credential purge. */
export const BINDING_KEY = `${AUTH_STORAGE_KEY}.binding`;
/** Every library key the client can write. `-user` is reserved by the library and never used here. */
const LIBRARY_KEYS = [AUTH_STORAGE_KEY, PKCE_STORAGE_KEY, `${AUTH_STORAGE_KEY}-user`];

class StorageUnavailableError extends Error {
  constructor() {
    super("secure storage unavailable");
    this.name = "StorageUnavailableError";
  }
}
export class StorageWriteError extends Error {
  constructor() {
    super("secure storage write failed");
    this.name = "StorageWriteError";
  }
}

const metaKey = (name: string) => `${name}.meta`;
const chunkKey = (name: string, slot: number, index: number) => `${name}.${slot}.${index}`;

interface Meta {
  slot: 0 | 1;
  count: number;
}

function parseMeta(raw: string | null): Meta | null {
  if (raw === null) return null;
  try {
    const m: unknown = JSON.parse(raw);
    if (typeof m !== "object" || m === null) return null;
    const { slot, count } = m as Record<string, unknown>;
    if ((slot !== 0 && slot !== 1) || !Number.isInteger(count)) return null;
    if ((count as number) < 0 || (count as number) > MAX_CHUNKS) return null;
    return { slot, count: count as number };
  } catch {
    return null;
  }
}

export interface AuthStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

export interface ChunkStore extends AuthStorage {
  /** Read-only twin of `getItem`: never deletes, never touches `unavailable`; null on any problem. */
  peekItem(key: string): Promise<string | null>;
  /** Deletes every key in the fixed space, ignoring individual failures. Returns true if all deletes worked. */
  purgeAll(): Promise<boolean>;
  /** True when the last read threw (for example the device is locked). */
  readonly unavailable: boolean;
}

/** Splits at 512 UTF-16 units without cutting a surrogate pair, so each chunk is valid text in a UTF-8 keystore. */
export function splitChunks(value: string): string[] {
  if (value.length === 0) return [""];
  const parts: string[] = [];
  let start = 0;
  while (start < value.length) {
    let end = Math.min(start + CHUNK_SIZE, value.length);
    const last = value.charCodeAt(end - 1);
    if (end < value.length && last >= 0xd800 && last <= 0xdbff) end -= 1;
    parts.push(value.slice(start, end));
    start = end;
  }
  return parts;
}

export function createChunkStore(store: SecureStoreLike): ChunkStore {
  let unavailable = false;

  async function readMeta(name: string): Promise<Meta | null> {
    let raw: string | null;
    try {
      raw = await store.getItemAsync(metaKey(name));
    } catch {
      unavailable = true;
      throw new StorageUnavailableError();
    }
    unavailable = false;
    return parseMeta(raw);
  }

  async function deleteSlot(name: string, slot: number, count: number) {
    for (let i = 0; i < count; i++) {
      await store.deleteItemAsync(chunkKey(name, slot, i)).catch(() => undefined);
    }
  }

  async function removeAll(name: string): Promise<boolean> {
    let ok = true;
    // Chunks first and meta last: a failure part-way never leaves token chunks that nothing points at.
    for (const key of [
      ...[0, 1].flatMap((s) => Array.from({ length: MAX_CHUNKS }, (_, i) => chunkKey(name, s, i))),
      metaKey(name),
    ]) {
      try {
        await store.deleteItemAsync(key);
      } catch {
        ok = false;
      }
    }
    return ok;
  }

  return {
    get unavailable() {
      return unavailable;
    },
    /**
     * Never throws for an unreadable keystore (the library would surface an unhandled rejection):
     * it reports "absent", sets `unavailable`, and deletes nothing, so the app shows sign-in.
     */
    async getItem(name) {
      let meta: Meta | null;
      try {
        meta = await readMeta(name);
      } catch {
        return null;
      }
      if (!meta) return null;
      const parts: string[] = [];
      try {
        for (let i = 0; i < meta.count; i++) {
          const part = await store.getItemAsync(chunkKey(name, meta.slot, i));
          if (part === null) {
            await removeAll(name);
            return null;
          }
          parts.push(part);
        }
      } catch {
        unavailable = true;
        return null;
      }
      return parts.join("");
    },
    async peekItem(name) {
      try {
        const meta = parseMeta(await store.getItemAsync(metaKey(name)));
        if (!meta) return null;
        const parts: string[] = [];
        for (let i = 0; i < meta.count; i++) {
          const part = await store.getItemAsync(chunkKey(name, meta.slot, i));
          if (part === null) return null;
          parts.push(part);
        }
        return parts.join("");
      } catch {
        return null;
      }
    },
    async setItem(name, value) {
      const parts = splitChunks(value);
      const count = parts.length;
      if (count > MAX_CHUNKS) throw new StorageWriteError();
      const current = await readMeta(name).catch(() => {
        throw new StorageWriteError();
      });
      const next: 0 | 1 = current ? (current.slot === 0 ? 1 : 0) : 0;
      try {
        for (let i = 0; i < count; i++) {
          await store.setItemAsync(chunkKey(name, next, i), parts[i]!);
        }
        await store.setItemAsync(metaKey(name), JSON.stringify({ slot: next, count }));
      } catch {
        await deleteSlot(name, next, count);
        throw new StorageWriteError();
      }
      if (current) await deleteSlot(name, current.slot, current.count);
    },
    async removeItem(name) {
      await removeAll(name);
    },
    async purgeAll() {
      let ok = true;
      for (const name of LIBRARY_KEYS) ok = (await removeAll(name)) && ok;
      for (const key of [INSTALL_MARKER_KEY, PROVIDER_HINT_KEY, BINDING_KEY]) {
        try {
          await store.deleteItemAsync(key);
        } catch {
          ok = false;
        }
      }
      return ok;
    },
  };
}

/**
 * A reinstall on iOS can leave Keychain data behind. The marker holds the install time; a mismatch
 * purges the fixed key space before the auth library starts. If the install time is unavailable the
 * check is skipped (recorded as Unverified until the first device run).
 */
export async function ensureFreshInstall(
  store: SecureStoreLike,
  chunks: ChunkStore,
  installTime: () => Promise<Date | null>,
): Promise<"purged" | "kept" | "skipped"> {
  let current: Date | null;
  try {
    current = await installTime();
  } catch {
    return "skipped";
  }
  if (!current || Number.isNaN(current.getTime())) return "skipped";
  const stamp = String(current.getTime());
  try {
    const stored = await store.getItemAsync(INSTALL_MARKER_KEY);
    if (stored !== null && stored !== stamp) {
      await chunks.purgeAll();
      await store.setItemAsync(INSTALL_MARKER_KEY, stamp);
      return "purged";
    }
    if (stored === null) await store.setItemAsync(INSTALL_MARKER_KEY, stamp);
    return "kept";
  } catch {
    return "skipped";
  }
}
