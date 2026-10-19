import type { PantryList, ShoppingResult } from "../api/allowed-api";
import { decodeEnvelope, encodeEnvelope, FORMAT_VERSION, parsePayload, utf8Length } from "./codec";
import { classifyAge, MAX_SNAPSHOT_BYTES } from "./policy";
import type { CipherPort, Clock, FilesPort, ViewName } from "./ports";

/** The most a maximal snapshot can occupy sealed and base64-encoded: 4 * ceil((1 MiB + 28) / 3). */
export const MAX_FILE_BYTES = 1_398_140;

export interface SnapshotBinding {
  u: string;
  h: string;
  k: string;
}

export type SnapshotRead =
  { status: "ok"; savedAt: number; payload: PantryList | ShoppingResult } | { status: "none" };

export type SaveOutcome = "saved" | "too-large" | "failed";

const snap = (view: ViewName) => `${view}.snap`;
const tmp = (view: ViewName) => `${view}.tmp`;
const aad = (view: ViewName, b: SnapshotBinding) =>
  `sp.cache.v${FORMAT_VERSION}|${view}|${b.u}|${b.h}`;

/**
 * Encrypted snapshot files, one per view, behind ports. Every operation runs on one serial queue, so
 * a purge and a save can never interleave. Nothing here logs, and every failure is a value, never text.
 */
export function createSnapshotStore(deps: { files: FilesPort; cipher: CipherPort; clock: Clock }) {
  const { files, cipher, clock } = deps;
  let queue: Promise<unknown> = Promise.resolve();
  const serial = <T>(work: () => Promise<T>): Promise<T> => {
    const next = queue.then(work, work);
    queue = next.catch(() => undefined);
    return next;
  };
  const quiet = (p: Promise<unknown>) =>
    p.then(
      () => true,
      () => false,
    );

  async function readNow(view: ViewName, b: SnapshotBinding): Promise<SnapshotRead> {
    const none: SnapshotRead = { status: "none" };
    const discard = async (): Promise<SnapshotRead> => {
      await quiet(files.remove(snap(view)));
      return none;
    };
    try {
      const size = await files.size(snap(view));
      if (size === null) return none;
      if (size > MAX_FILE_BYTES) return await discard();
      const sealed = await files.read(snap(view));
      if (sealed === null) return none;
      const text = await cipher.open(b.k, sealed, aad(view, b));
      const env = text === null ? null : decodeEnvelope(text);
      if (!env || env.view !== view || env.userTag !== b.u || env.householdTag !== b.h) {
        return await discard();
      }
      if (classifyAge(env.savedAt, clock.now()) !== "eligible") return await discard();
      const payload = parsePayload(view, env.payload);
      return payload === null ? await discard() : { status: "ok", savedAt: env.savedAt, payload };
    } catch {
      return await discard();
    }
  }

  return {
    save: (
      view: ViewName,
      b: SnapshotBinding,
      payload: unknown,
      savedAt: number,
    ): Promise<SaveOutcome> =>
      serial(async () => {
        try {
          const text = encodeEnvelope({
            v: FORMAT_VERSION,
            view,
            savedAt,
            userTag: b.u,
            householdTag: b.h,
            payload,
          });
          if (utf8Length(text) > MAX_SNAPSHOT_BYTES) {
            // An older copy must never masquerade as the newest.
            await quiet(files.remove(snap(view)));
            return "too-large";
          }
          await files.write(tmp(view), await cipher.seal(b.k, text, aad(view, b)));
          await files.move(tmp(view), snap(view));
          return "saved";
        } catch {
          await quiet(files.remove(tmp(view)));
          return "failed";
        }
      }),
    read: (view: ViewName, b: SnapshotBinding): Promise<SnapshotRead> =>
      serial(() => readNow(view, b)),
    remove: (view: ViewName) => serial(() => quiet(files.remove(snap(view)))),
    /** Removes the whole cache directory. Retried once. */
    removeAll: () =>
      serial(async () => (await quiet(files.removeAll())) || (await quiet(files.removeAll()))),
    /**
     * Startup and foreground sweep: stray temp files always; every file when the binding is absent;
     * expired, untrusted or unreadable files when it is present. An unavailable keystore changes nothing else.
     */
    sweep: (binding: SnapshotBinding | "absent" | "unavailable") =>
      serial(async () => {
        try {
          for (const name of await files.list()) {
            if (name.endsWith(".tmp") || binding === "absent") await quiet(files.remove(name));
          }
          if (binding === "absent" || binding === "unavailable") return;
          for (const view of ["pantry", "shopping"] as const) await readNow(view, binding);
        } catch {
          // A sweep that cannot list or read changes nothing; the render-time check still guards the screen.
        }
      }),
  };
}

export type SnapshotStore = ReturnType<typeof createSnapshotStore>;
