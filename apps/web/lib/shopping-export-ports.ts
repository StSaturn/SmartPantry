export type ShareResult = "closed" | "cancelled";

export interface ExportPorts {
  /** null = no clipboard write here: Copy is disabled with its reason. */
  copy: ((text: string) => Promise<void>) | null;
  /** null = no share facility: Share is disabled with its reason. */
  share: ((text: string) => Promise<ShareResult>) | null;
  /** Epoch ms; the only clock the export code reads. */
  now: () => number;
}

export interface BrowserEnv {
  clipboard?: { writeText?: (text: string) => Promise<void> };
  share?: (data: { text: string }) => Promise<void>;
  now: () => number;
}

export function createBrowserPorts(env: BrowserEnv): ExportPorts {
  const { clipboard, share } = env;
  return {
    copy: clipboard?.writeText ? (text) => clipboard.writeText!(text) : null,
    share: share
      ? async (text) => {
          try {
            await share({ text });
            return "closed";
          } catch (e) {
            if ((e as { name?: string } | null)?.name === "AbortError") return "cancelled";
            throw e;
          }
        }
      : null,
    now: env.now,
  };
}

/** The only place `navigator` is read. Called when a preview opens, never during render. */
export function browserPorts(): ExportPorts {
  return createBrowserPorts({
    clipboard: navigator.clipboard,
    share: navigator.share?.bind(navigator),
    now: () => Date.now(),
  });
}

/** Device-local `YYYY-MM-DD`. `offsetMinutes` follows `getTimezoneOffset()` (positive west of UTC). */
export function localIsoDate(
  ms: number,
  offsetMinutes: number = new Date(ms).getTimezoneOffset(),
): string {
  const d = new Date(ms - offsetMinutes * 60000);
  if (Number.isNaN(d.getTime())) return "invalid";
  const pad = (n: number, width: number) => String(n).padStart(width, "0");
  return `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1, 2)}-${pad(d.getUTCDate(), 2)}`;
}
