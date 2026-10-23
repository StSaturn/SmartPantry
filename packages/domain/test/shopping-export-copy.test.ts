import { describe, expect, it } from "vitest";
import {
  CLOSE_PREVIEW_BUTTON,
  CONTENT_LINE,
  COPY_BUTTON,
  COPY_UNAVAILABLE,
  DISCLOSURE,
  EMPTY_CONTROLS_REASON,
  EMPTY_LIST_MESSAGE,
  EXPORT_CONTROL_LABEL,
  EXPORT_LOADING_REASON,
  EXPORT_OUTCOME_TEXT,
  LIST_CHANGED_NOTICE,
  NO_NAME_PLACEHOLDER,
  NO_QUANTITY,
  PREPARE_FAILED_MESSAGE,
  PREVIEW_CLOSED_ANNOUNCEMENT,
  PREVIEW_HEADING,
  REFRESH_PREVIEW_BUTTON,
  SHARE_BUTTON,
  SHARE_UNAVAILABLE,
  TEXT_BLOCK_NAME,
  allCheckedMessage,
  formatShoppingListText,
  previewOpenedAnnouncement,
  savedCopyNotice,
  scopeLine,
} from "../src";

// The Specification wording table, held as independent literals (task 014, "Exact user-facing wording").
describe("wording equals the Specification verbatim (AC19)", () => {
  it("fixed strings", () => {
    expect(EXPORT_CONTROL_LABEL).toBe("Export as text");
    expect(EXPORT_LOADING_REASON).toBe("Export is available once your list has loaded.");
    expect(PREVIEW_HEADING).toBe("Text version of your list");
    expect(TEXT_BLOCK_NAME).toBe("Exact text that Copy and Share will use");
    expect(CONTENT_LINE).toBe(
      "Only item names and amounts are included. Nothing from recipes, your pantry, or your household is added. Anything you typed into an item is included as you wrote it.",
    );
    expect(DISCLOSURE).toBe(
      "Once you copy or share this text, it leaves Smart Pantry. Other apps can read copied text, and your device may keep or sync its clipboard. Smart Pantry does not see where it goes.",
    );
    expect(COPY_BUTTON).toBe("Copy text");
    expect(SHARE_BUTTON).toBe("Share");
    expect(CLOSE_PREVIEW_BUTTON).toBe("Close preview");
    expect(REFRESH_PREVIEW_BUTTON).toBe("Refresh preview");
    expect(COPY_UNAVAILABLE).toBe(
      "Copying isn't available here. Select the text above and copy it yourself.",
    );
    expect(SHARE_UNAVAILABLE).toBe(
      "Sharing isn't available on this device or browser. You can copy the text instead.",
    );
    expect(EMPTY_LIST_MESSAGE).toBe("Your shopping list is empty. There is nothing to export.");
    expect(EMPTY_CONTROLS_REASON).toBe(
      "Copy and Share are unavailable until there is something to export.",
    );
    expect(LIST_CHANGED_NOTICE).toBe("Your list changed. Refresh the preview to see the update.");
    expect(PREPARE_FAILED_MESSAGE).toBe("Couldn't prepare the text version of your list.");
    expect(PREVIEW_CLOSED_ANNOUNCEMENT).toBe("Preview closed.");
    expect(NO_NAME_PLACEHOLDER).toBe("(no name)");
  });
  it("outcomes", () => {
    expect(EXPORT_OUTCOME_TEXT).toEqual({
      copied: "Copied to the clipboard.",
      "copy-failed": "Couldn't copy. You can select the text above and copy it yourself.",
      "share-closed": "Share menu closed. Smart Pantry can't see whether or where it was shared.",
      "share-cancelled": "Sharing cancelled. Nothing was sent.",
      "share-failed": "Couldn't open sharing. You can still copy the text.",
    });
  });
  it("scope line, singular and plural", () => {
    expect(scopeLine(3, 2)).toBe("Includes 3 open items. Left out: 2 checked items.");
    expect(scopeLine(1, 1)).toBe("Includes 1 open item. Left out: 1 checked item.");
    expect(scopeLine(1, 0)).toBe("Includes 1 open item. Nothing is left out.");
    expect(scopeLine(4, 0)).toBe("Includes 4 open items. Nothing is left out.");
    expect(scopeLine(0, 0)).toBe("Includes 0 open items. Nothing is left out.");
    expect(scopeLine(2, 5)).toBe("Includes 2 open items. Left out: 5 checked items.");
  });
  it("only-checked message, singular and plural", () => {
    expect(allCheckedMessage(1)).toBe(
      "Your 1 item is checked off, so there is nothing left to export.",
    );
    expect(allCheckedMessage(2)).toBe(
      "All 2 items are checked off, so there is nothing left to export.",
    );
    expect(allCheckedMessage(12)).toBe(
      "All 12 items are checked off, so there is nothing left to export.",
    );
  });
  it("saved notice and announcements", () => {
    expect(savedCopyNotice("3 hours ago")).toBe(
      "Saved copy from 3 hours ago. It may be out of date.",
    );
    expect(savedCopyNotice("just now")).toBe("Saved copy from just now. It may be out of date.");
    expect(previewOpenedAnnouncement(1)).toBe("Preview opened. 1 item included.");
    expect(previewOpenedAnnouncement(0)).toBe("Preview opened. 0 items included.");
    expect(previewOpenedAnnouncement(5)).toBe("Preview opened. 5 items included.");
  });
});

describe("exported-text templates (AC19)", () => {
  const out = (savedOn: string | null) => {
    const r = formatShoppingListText({
      items: [
        { name: "", quantity: NO_QUANTITY, checked: false },
        { name: "Milk", quantity: NO_QUANTITY, checked: false },
      ],
      measurementSystem: "metric",
      generatedOn: "2026-10-20",
      savedOn,
    });
    if (!r.ok) throw new Error("unexpected");
    return r.value.text;
  };
  it("header, saved line, and placeholder equal the Specification", () => {
    expect(out(null)).toBe("Shopping list, 2026-10-20\n\n- (no name)\n- Milk");
    expect(out("2026-10-18")).toBe(
      "Shopping list, 2026-10-20\nSaved copy from 2026-10-18. It may be out of date.\n\n- (no name)\n- Milk",
    );
  });
  it("the placeholder constant matches what the formatter writes", () => {
    expect(out(null)).toContain(`- ${NO_NAME_PLACEHOLDER}\n`);
  });
  it("names no app and holds no link", () => {
    for (const t of [out(null), out("2026-10-18")]) {
      expect(t).not.toMatch(/smart\s*pantry/i);
      expect(t).not.toMatch(/https?:|www\.|\.com\b|\.app\b|:\/\//i);
    }
  });
});

describe("no wording implies an order, purchase, or 'bought' (AC19)", () => {
  const forbidden =
    /\b(order\w*|purchas\w*|bought|buy\w*|paid|pay\w*|checkout|cart|shipp\w*|deliver\w*)\b/i;
  const all = [
    EXPORT_CONTROL_LABEL,
    EXPORT_LOADING_REASON,
    PREVIEW_HEADING,
    TEXT_BLOCK_NAME,
    CONTENT_LINE,
    DISCLOSURE,
    COPY_BUTTON,
    SHARE_BUTTON,
    CLOSE_PREVIEW_BUTTON,
    REFRESH_PREVIEW_BUTTON,
    COPY_UNAVAILABLE,
    SHARE_UNAVAILABLE,
    EMPTY_LIST_MESSAGE,
    EMPTY_CONTROLS_REASON,
    LIST_CHANGED_NOTICE,
    PREPARE_FAILED_MESSAGE,
    PREVIEW_CLOSED_ANNOUNCEMENT,
    NO_NAME_PLACEHOLDER,
    ...Object.values(EXPORT_OUTCOME_TEXT),
    ...[0, 1, 2, 9].flatMap((n) => [
      allCheckedMessage(n),
      previewOpenedAnnouncement(n),
      scopeLine(n, 0),
      scopeLine(n, 3),
    ]),
    savedCopyNotice("3 hours ago"),
  ];
  it("scans every string", () => {
    for (const s of all) expect(s).not.toMatch(forbidden);
  });
  it("the scan catches what it should", () => {
    for (const s of ["Order placed", "You bought it", "Purchase items", "Buying milk"]) {
      expect(s).toMatch(forbidden);
    }
  });
});
