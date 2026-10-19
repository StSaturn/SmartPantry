import type { PantryList, ShoppingResult } from "../api/allowed-api";
import { classifyAge } from "./policy";
import type {
  BindingStore,
  CipherPort,
  Clock,
  DigestPort,
  IdentitySource,
  SnapshotLifecycle,
  ViewName,
} from "./ports";
import { VIEWS } from "./ports";
import type { SnapshotBinding, SnapshotStore } from "./snapshot-store";

export type SnapshotStatus = "unknown" | "none" | "present";
export interface ViewSnapshot {
  status: SnapshotStatus;
  savedAt: number | null;
  payload: PantryList | ShoppingResult | null;
}
export interface LoadToken {
  generation: number;
  epoch: number;
  seq: number;
  userTag: string | null;
}
/** What the service needs to know of the session; set once the controller exists. */
export interface SessionProbe {
  epoch(): number;
  isReady(): boolean;
}

export interface ServiceDeps {
  store: SnapshotStore;
  binding: BindingStore;
  identity: IdentitySource;
  digest: DigestPort;
  cipher: CipherPort;
  clock: Clock;
  /** Local date-time text for the banner. Injected so tests are deterministic. */
  formatWhen: (ms: number) => string;
}
/** What the launch coordinator needs of the session controller. */
export interface SessionSource extends SessionProbe {
  tag(): string;
  subscribe(cb: () => void): () => void;
}

const UNKNOWN: ViewSnapshot = { status: "unknown", savedAt: null, payload: null };
const NONE: ViewSnapshot = { status: "none", savedAt: null, payload: null };

/**
 * The saved-data service: in-memory eligible snapshots, a generation counter that every purge bumps, and
 * the user/household binding rules. Hide before delete: a purge clears memory synchronously. Never logs.
 */
export class SavedDataService implements SnapshotLifecycle {
  session: SessionProbe = { epoch: () => 0, isReady: () => false };
  private views: Record<ViewName, ViewSnapshot> = { pantry: UNKNOWN, shopping: UNKNOWN };
  private generation = 0;
  private dirty = false;
  private started: Record<ViewName, number> = { pantry: 0, shopping: 0 };
  private boundUser: string | null = null;
  private loading: Promise<void> | null = null;
  private listeners = new Set<() => void>();
  private version = 0;
  private prepared: "idle" | "preparing" | "done" = "idle";
  private reconnect = false;
  private lastTag = "booting";

  constructor(private readonly d: ServiceDeps) {}

  subscribe = (cb: () => void): (() => void) => {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  };
  getVersion = (): number => this.version;
  private notify() {
    this.version++;
    this.listeners.forEach((l) => l());
  }
  private set(view: ViewName, next: ViewSnapshot) {
    this.views[view] = next;
    this.notify();
  }

  now = (): number => this.d.clock.now();
  when = (ms: number): string => this.d.formatWhen(ms);

  /** Follows the session machine: prepares saved data at offline launch and tracks a reconnect attempt. */
  attach(source: SessionSource): () => void {
    this.session = source;
    const onChange = () => {
      const tag = source.tag();
      const was = this.lastTag;
      this.lastTag = tag;
      if (tag === "offline-at-launch") {
        this.reconnect = false;
        // The first entry prepares; later entries (a failed reconnect, a device unlocked meanwhile) re-judge silently.
        if (this.prepared === "idle") void this.prepareLaunch();
        else void this.loadViews().catch(() => undefined);
      } else if (tag === "booting" && was === "offline-at-launch") this.reconnect = true;
      else {
        this.reconnect = false;
        if (tag === "signed-out") this.prepared = "idle";
      }
      this.notify();
    };
    return source.subscribe(onChange);
  }
  isReconnecting = (): boolean => this.reconnect;
  /** `preparing` until the disk read finishes; then `some` while any snapshot is eligible, else `none`. */
  launchView(now: number): "preparing" | "none" | "some" {
    if (this.prepared !== "done") return "preparing";
    return VIEWS.some((v) => this.peek(v, now)) ? "some" : "none";
  }
  /** Idempotent: re-entering offline launch keeps the earlier result instead of flashing a launch screen. */
  async prepareLaunch(): Promise<void> {
    if (this.prepared !== "idle") return;
    this.prepared = "preparing";
    this.notify();
    try {
      await this.loadViews();
    } finally {
      this.prepared = "done";
      this.notify();
    }
  }
  /** Reads from disk once, for a `ready` launch that skipped bootstrap. */
  async ensureLoaded(): Promise<void> {
    if (VIEWS.some((v) => this.views[v].status === "unknown"))
      await this.loadViews().catch(() => undefined);
  }

  /** Foreground: sweep expired and orphaned files and drop ineligible memory, whatever is displayed. */
  async onForeground(): Promise<void> {
    await this.sweep().catch(() => undefined);
    await this.reevaluate();
  }

  /** The current snapshot object; stable until it changes. */
  get(view: ViewName): ViewSnapshot {
    return this.views[view];
  }

  /** An eligible snapshot or null, judged against `now` on every call (never draws an ineligible one). */
  peek(view: ViewName, now: number): ViewSnapshot | null {
    const v = this.views[view];
    return v.status === "present" &&
      v.savedAt !== null &&
      classifyAge(v.savedAt, now) === "eligible"
      ? v
      : null;
  }

  private tag(kind: "user" | "household", id: string): Promise<string> {
    return this.d.digest.sha256Hex(`sp.cache.v1.${kind}:${id}`);
  }

  /** Positive match of the signed-in user to the binding record, or null (a hide). A provable mismatch purges. */
  private async evaluate(): Promise<SnapshotBinding | null> {
    const id = await this.d.identity.localIdentity().catch(() => null);
    const b = await this.d.binding.read();
    if (b.status !== "present" || !id) return null;
    const userTag = await this.tag("user", id.userId);
    if (userTag !== b.record.u) {
      await this.purge("all");
      return null;
    }
    this.boundUser = userTag;
    return { u: b.record.u, h: b.record.h, k: b.record.k };
  }

  /** Reads both snapshots from disk into memory. Idempotent while running. */
  loadViews(): Promise<void> {
    this.loading ??= this.doLoad().finally(() => {
      this.loading = null;
    });
    return this.loading;
  }
  private async doLoad() {
    const gen = this.generation;
    let b: SnapshotBinding | null = null;
    try {
      b = await this.evaluate();
    } catch {
      // An unreadable identity or digest is a hide, never a dead end.
    }
    for (const view of VIEWS) {
      const r = b
        ? await this.d.store.read(view, b).catch(() => ({ status: "none" }) as const)
        : ({ status: "none" } as const);
      if (gen !== this.generation) return;
      this.set(
        view,
        r.status === "ok" ? { status: "present", savedAt: r.savedAt, payload: r.payload } : NONE,
      );
    }
  }

  async sweep(): Promise<void> {
    const b = await this.d.binding.read();
    if (b.status === "present")
      await this.d.store.sweep({ u: b.record.u, h: b.record.h, k: b.record.k });
    else await this.d.store.sweep(b.status);
  }

  /** Drops any in-memory snapshot that has become ineligible and deletes its file. Call on foreground and every action. */
  async reevaluate(): Promise<void> {
    const now = this.d.clock.now();
    for (const view of VIEWS) {
      const v = this.views[view];
      if (
        v.status === "present" &&
        v.savedAt !== null &&
        classifyAge(v.savedAt, now) !== "eligible"
      ) {
        this.set(view, NONE);
        await this.d.store.remove(view);
      }
    }
  }

  beginLoad(view: ViewName): LoadToken {
    return {
      generation: this.generation,
      epoch: this.session.epoch(),
      seq: ++this.started[view],
      userTag: this.boundUser,
    };
  }

  /** Saves only if this is still the newest load of the view, in the same session epoch, generation and user. */
  async saveIfCurrent(view: ViewName, token: LoadToken, payload: unknown): Promise<void> {
    const current = () =>
      token.generation === this.generation &&
      token.epoch === this.session.epoch() &&
      token.seq === this.started[view] &&
      this.session.isReady();
    if (!current()) return;
    const b = await this.evaluate();
    if (!b || !current() || (token.userTag !== null && token.userTag !== b.u)) return;
    const savedAt = this.d.clock.now();
    const out = await this.d.store.save(view, b, payload, savedAt);
    if (token.generation !== this.generation) return;
    if (out === "saved") {
      this.set(view, { status: "present", savedAt, payload: payload as ViewSnapshot["payload"] });
    } else if (out === "too-large") this.set(view, NONE);
  }

  async purge(scope: "all" | "snapshots"): Promise<boolean> {
    this.generation++;
    this.dirty = true;
    this.boundUser = scope === "all" ? null : this.boundUser;
    this.views = { pantry: NONE, shopping: NONE };
    this.notify();
    let ok = true;
    if (scope === "all") ok = (await this.d.binding.remove()) || (await this.d.binding.remove());
    ok = (await this.d.store.removeAll()) && ok;
    if (ok) this.dirty = false;
    return ok;
  }

  async bind(householdId: string, stillCurrent: () => boolean): Promise<boolean> {
    try {
      const id = await this.d.identity.localIdentity();
      if (!id) return false;
      const u = await this.tag("user", id.userId);
      const h = await this.tag("household", householdId);
      const existing = await this.d.binding.read();
      if (existing.status === "unavailable" || !stillCurrent()) return false;
      if (
        existing.status === "present" &&
        !this.dirty &&
        existing.record.u === u &&
        existing.record.h === h
      ) {
        this.boundUser = u;
        return true;
      }
      // First binding, another user, another household, or an unfinished purge: nothing earlier stays readable.
      this.generation++;
      this.views = { pantry: NONE, shopping: NONE };
      this.notify();
      this.dirty = !(await this.d.store.removeAll());
      const k = await this.d.cipher.generateKey();
      if (!(await this.d.binding.write({ v: 1, u, h, k }))) return false;
      if (!stillCurrent()) {
        await this.d.binding.remove();
        return false;
      }
      this.boundUser = u;
      return true;
    } catch {
      return false;
    }
  }
}
