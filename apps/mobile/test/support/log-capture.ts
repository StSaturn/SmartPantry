/** Captures every sink the cache could leak into: console, error reporters, unhandled rejections (AC25). */
export function captureSinks() {
  const seen: string[] = [];
  const text = (a: unknown): string => {
    if (typeof a === "string") return a;
    try {
      return (
        JSON.stringify(a, (_k, v: unknown) =>
          v instanceof Error ? `${v.name}:${v.message}` : v,
        ) ?? String(a)
      );
    } catch {
      return String(a);
    }
  };
  const record = (...args: unknown[]) => void seen.push(args.map(text).join(" "));
  const spies = (["log", "info", "warn", "error", "debug"] as const).map((m) =>
    jest.spyOn(console, m).mockImplementation(record),
  );
  const g = globalThis as { reportError?: (e: unknown) => void };
  const priorReport = g.reportError;
  g.reportError = record;
  const onRejection = (reason: unknown) => record("unhandledRejection", reason);
  process.on("unhandledRejection", onRejection);
  return {
    seen,
    /** Returns the markers that reached any sink. */
    leaked: (markers: string[]) => markers.filter((m) => seen.some((s) => s.includes(m))),
    restore() {
      spies.forEach((s) => s.mockRestore());
      g.reportError = priorReport as never;
      process.off("unhandledRejection", onRejection);
    },
  };
}
