// Task 016: best-effort in-process limit on recipe import calls, per household and kind. One process only
// (a known limit, R-016-3). The clock and limits come per call so tests can inject them.
const WINDOW_MS = 60_000;

export interface ImportLimits {
  previewsPerMinute: number;
  savesPerMinute: number;
}
export const DEFAULT_IMPORT_LIMITS: ImportLimits = { previewsPerMinute: 10, savesPerMinute: 5 };

const hits = new Map<string, number[]>();

/** True when the call may proceed; records it. A rejected call is not recorded. */
export function checkImportLimit(
  householdId: string,
  kind: "preview" | "save",
  now: number,
  limits: Partial<ImportLimits> = {},
): boolean {
  const max =
    kind === "preview"
      ? (limits.previewsPerMinute ?? DEFAULT_IMPORT_LIMITS.previewsPerMinute)
      : (limits.savesPerMinute ?? DEFAULT_IMPORT_LIMITS.savesPerMinute);
  const key = `${kind}:${householdId}`;
  // Entries older than the window are dropped; a clock that moves backwards only delays dropping.
  const recent = (hits.get(key) ?? []).filter((t) => t > now - WINDOW_MS);
  if (recent.length >= max) {
    hits.set(key, recent);
    return false;
  }
  recent.push(now);
  hits.set(key, recent);
  return true;
}

export function resetImportLimiterForTests(): void {
  hits.clear();
}
