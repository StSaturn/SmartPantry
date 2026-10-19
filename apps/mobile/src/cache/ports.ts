/** Ports of the saved-data cache. Production binds them in `native-bindings.ts`; tests bind fakes. */
export interface Clock {
  now(): number;
}

export type ViewName = "pantry" | "shopping";
export const VIEWS: readonly ViewName[] = ["pantry", "shopping"];

export interface FilesPort {
  /** Size in bytes, or null when the file does not exist. */
  size(name: string): Promise<number | null>;
  read(name: string): Promise<string | null>;
  write(name: string, text: string): Promise<void>;
  /** Replaces the destination. */
  move(from: string, to: string): Promise<void>;
  remove(name: string): Promise<void>;
  /** Removes the whole cache directory. */
  removeAll(): Promise<void>;
  list(): Promise<string[]>;
}

/** AES-256-GCM. `key` is the base64 key from the binding record; `aad` is authenticated, not secret. */
export interface CipherPort {
  generateKey(): Promise<string>;
  seal(key: string, plaintext: string, aad: string): Promise<string>;
  /** Null when authentication fails for any reason. */
  open(key: string, sealed: string, aad: string): Promise<string | null>;
}

export interface DigestPort {
  sha256Hex(text: string): Promise<string>;
}

/** One-way tags of the user and household ids, plus the cache key. Nothing else. */
export interface BindingRecord {
  v: 1;
  u: string;
  h: string;
  k: string;
}

export type BindingRead =
  { status: "absent" } | { status: "unavailable" } | { status: "present"; record: BindingRecord };

export interface BindingStore {
  read(): Promise<BindingRead>;
  write(record: BindingRecord): Promise<boolean>;
  remove(): Promise<boolean>;
}

export interface IdentitySource {
  localIdentity(): Promise<{ userId: string } | null>;
}

/** What the session controller asks of the cache. */
export interface SnapshotLifecycle {
  /** Binds the cache to the signed-in user and the server-confirmed household. `stillCurrent` is checked before and after the write. */
  bind(householdId: string, stillCurrent: () => boolean): Promise<boolean>;
  purge(scope: "all" | "snapshots"): Promise<boolean>;
}
