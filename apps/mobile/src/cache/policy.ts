/** Pure rules of the saved-data cache: bounds, age, wording. Takes `now` as a parameter, never reads a clock. */
export const MAX_AGE_MS = 604_800_000;
export const BACKWARD_TOLERANCE_MS = 300_000;
export const MAX_SNAPSHOT_BYTES = 1_048_576;

export type AgeClass = "eligible" | "expired" | "untrusted";

export function classifyAge(savedAt: number, now: number): AgeClass {
  const age = now - savedAt;
  if (age < -BACKWARD_TOLERANCE_MS) return "untrusted";
  return age > MAX_AGE_MS ? "expired" : "eligible";
}

const MINUTE = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;
const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"} ago`;

export function ageLabel(savedAt: number, now: number): string {
  const age = Math.max(0, now - savedAt);
  if (age < MINUTE) return "just now";
  if (age < HOUR) return plural(Math.floor(age / MINUTE), "minute");
  if (age < DAY) return plural(Math.floor(age / HOUR), "hour");
  return plural(Math.floor(age / DAY), "day");
}

/** Next moment (ms from now) the view must be re-checked: the first ineligible millisecond, the next label change, or 5 minutes. */
export function nextWakeMs(savedAt: number, now: number): number {
  const age = Math.max(0, now - savedAt);
  const untilExpiry = savedAt + MAX_AGE_MS + 1 - now;
  const step = age < HOUR ? MINUTE : age < DAY ? HOUR : DAY;
  const untilLabel = step - (age % step);
  return Math.max(1, Math.min(untilExpiry, untilLabel, BACKWARD_TOLERANCE_MS));
}

export const SAVED_TITLE = "Saved on this device";
export const SAVED_MAY_BE_OLD =
  "This may be out of date because another household member may have changed it.";
export const SAVED_NEEDS_CONNECTION = "Changes need a connection.";
export const SAVED_OLD_WARNING = "This is more than a day old.";
export const STILL_OFFLINE = "Still offline. Showing what was saved on this device.";
export const COULDNT_REFRESH = "Couldn't refresh. Showing what was saved on this device.";
export const RECONNECT_LABEL = "Try to reconnect";
export const RECONNECT_HINT = "If this keeps failing, close and reopen the app.";
export const SAVED_PANTRY_EMPTY = "Your pantry was empty when it was last saved on this device.";
export const SAVED_SHOPPING_EMPTY =
  "Your shopping list was empty when it was last saved on this device.";

/** The one accessible text of the banner. `when` is the injected local date-time formatter. */
export function bannerText(savedAt: number, now: number, when: (ms: number) => string): string {
  const old = Math.max(0, now - savedAt) >= DAY;
  return [
    `${SAVED_TITLE}.`,
    `Saved ${when(savedAt)}, ${ageLabel(savedAt, now)}.`,
    SAVED_MAY_BE_OLD,
    SAVED_NEEDS_CONNECTION,
    ...(old ? [SAVED_OLD_WARNING] : []),
  ].join(" ");
}
