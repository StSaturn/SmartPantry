import type { BindingRead, BindingStore } from "../cache/ports";
import { BINDING_KEY, type SecureStoreLike } from "./secure-chunk-store";

/** The one plain keystore item that binds the cache to a user and household (tags and key only). */
export function createBindingStore(store: SecureStoreLike): BindingStore {
  return {
    async read(): Promise<BindingRead> {
      let raw: string | null;
      try {
        raw = await store.getItemAsync(BINDING_KEY);
      } catch {
        return { status: "unavailable" };
      }
      if (raw === null) return { status: "absent" };
      try {
        const r: unknown = JSON.parse(raw);
        const o = r as Record<string, unknown>;
        if (
          o?.v === 1 &&
          typeof o.u === "string" &&
          typeof o.h === "string" &&
          typeof o.k === "string"
        ) {
          return { status: "present", record: { v: 1, u: o.u, h: o.h, k: o.k } };
        }
      } catch {
        // fall through: an unreadable record is unusable, which is the same as absent
      }
      return { status: "absent" };
    },
    write: (record) =>
      store.setItemAsync(BINDING_KEY, JSON.stringify(record)).then(
        () => true,
        () => false,
      ),
    remove: () =>
      store.deleteItemAsync(BINDING_KEY).then(
        () => true,
        () => false,
      ),
  };
}
