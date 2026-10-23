// ---------------------------------------------------------------------------
// Wording for the shopping-list export (task 014), shared by web and mobile.
// Constants and pure functions only. Never says or implies an order or purchase.
// ---------------------------------------------------------------------------

const noun = (n: number): string => (n === 1 ? "item" : "items");

export const EXPORT_CONTROL_LABEL = "Export as text";
export const EXPORT_LOADING_REASON = "Export is available once your list has loaded.";
export const PREVIEW_HEADING = "Text version of your list";
export const TEXT_BLOCK_NAME = "Exact text that Copy and Share will use";
export const CONTENT_LINE =
  "Only item names and amounts are included. Nothing from recipes, your pantry, or your household is added. Anything you typed into an item is included as you wrote it.";
export const DISCLOSURE =
  "Once you copy or share this text, it leaves Smart Pantry. Other apps can read copied text, and your device may keep or sync its clipboard. Smart Pantry does not see where it goes.";
export const COPY_BUTTON = "Copy text";
export const SHARE_BUTTON = "Share";
export const CLOSE_PREVIEW_BUTTON = "Close preview";
export const REFRESH_PREVIEW_BUTTON = "Refresh preview";
export const NO_NAME_PLACEHOLDER = "(no name)";
export const COPY_UNAVAILABLE =
  "Copying isn't available here. Select the text above and copy it yourself.";
export const SHARE_UNAVAILABLE =
  "Sharing isn't available on this device or browser. You can copy the text instead.";
export const EMPTY_LIST_MESSAGE = "Your shopping list is empty. There is nothing to export.";
export const EMPTY_CONTROLS_REASON =
  "Copy and Share are unavailable until there is something to export.";
export const LIST_CHANGED_NOTICE = "Your list changed. Refresh the preview to see the update.";
export const PREPARE_FAILED_MESSAGE = "Couldn't prepare the text version of your list.";
export const PREVIEW_CLOSED_ANNOUNCEMENT = "Preview closed.";

export type ExportOutcome =
  "copied" | "copy-failed" | "share-closed" | "share-cancelled" | "share-failed";

export const EXPORT_OUTCOME_TEXT: Record<ExportOutcome, string> = {
  copied: "Copied to the clipboard.",
  "copy-failed": "Couldn't copy. You can select the text above and copy it yourself.",
  "share-closed": "Share menu closed. Smart Pantry can't see whether or where it was shared.",
  "share-cancelled": "Sharing cancelled. Nothing was sent.",
  "share-failed": "Couldn't open sharing. You can still copy the text.",
};

/** `n` open items included, `m` checked items left out. */
export function scopeLine(n: number, m: number): string {
  const included = `Includes ${n} open ${noun(n)}.`;
  return m > 0
    ? `${included} Left out: ${m} checked ${noun(m)}.`
    : `${included} Nothing is left out.`;
}

export function allCheckedMessage(n: number): string {
  return n === 1
    ? "Your 1 item is checked off, so there is nothing left to export."
    : `All ${n} items are checked off, so there is nothing left to export.`;
}

/** `age` is the saved-data banner's age label, for example `3 hours ago`. */
export function savedCopyNotice(age: string): string {
  return `Saved copy from ${age}. It may be out of date.`;
}

export function previewOpenedAnnouncement(n: number): string {
  return `Preview opened. ${n} ${noun(n)} included.`;
}
