import type { MeasurementSystem } from "./recipe";
import { err, ok, type Result } from "./result";
import { describeShoppingQuantity, type ShoppingQuantity } from "./shopping";

// ---------------------------------------------------------------------------
// Plain-text export of the shopping list (task 014). Pure: no I/O, no clock, no locale.
// ---------------------------------------------------------------------------

/** The fields of a shopping item the export reads; `ShoppingItemDTO` satisfies this structurally. */
export interface ShoppingExportItem {
  readonly name: string;
  readonly quantity: ShoppingQuantity;
  readonly checked: boolean;
}

export interface ShoppingExportInput {
  /** The `shopping.get` items, in the order the API returned them. */
  readonly items: readonly ShoppingExportItem[];
  readonly measurementSystem: MeasurementSystem;
  /** `YYYY-MM-DD`, device-local date, caller-supplied. */
  readonly generatedOn: string;
  /** `YYYY-MM-DD` of a displayed saved copy, or null for live data. */
  readonly savedOn: string | null;
}

export interface ShoppingExportText {
  readonly text: string;
  readonly includedCount: number;
  readonly omittedCheckedCount: number;
}

export type ShoppingExportError =
  { readonly code: "invalid_generated_on" } | { readonly code: "invalid_saved_on" };

const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** Gregorian calendar validity, year 0001 to 9999, by arithmetic alone. */
function isCalendarDay(s: string): boolean {
  const m = ISO_DAY.exec(s);
  if (m === null) return false;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (year < 1 || month < 1 || month > 12 || day < 1) return false;
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  return day <= (month === 2 && leap ? 29 : DAYS_IN_MONTH[month - 1]!);
}

// Whitespace set, C0, DEL, and C1 as two ranges: U+0000-0020 and U+007F-00A0 (U+00AD stays out),
// plus U+1680, U+2000-200A, U+2028, U+2029, U+202F, U+205F, U+3000.
const SPACE_RUNS =
  // eslint-disable-next-line no-control-regex -- the control characters are the point
  /[\u0000-\u0020\u007F-\u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000]+/g;
// Direction-forcing and invisible characters, and the Tags block. ZWJ, variation selectors,
// U+200E, U+200F, U+061C, ZWNJ, and U+00AD are kept.
const REMOVED = /[\u202A-\u202E\u2066-\u2069\uFEFF\u200B\u2060\u{E0000}-\u{E007F}]/gu;

function neutralize(s: string): string {
  return s
    .replace(SPACE_RUNS, " ")
    .replace(REMOVED, "")
    .replace(/^ +| +$/g, "");
}

function itemLine(item: ShoppingExportItem, system: MeasurementSystem): string {
  const name = neutralize(item.name) || "(no name)";
  const quantity = neutralize(describeShoppingQuantity(item.quantity, system));
  return quantity === "" ? `- ${name}` : `- ${name}: ${quantity}`;
}

/**
 * The plain text of the unchecked items, in input order. Quantity words come from
 * `describeShoppingQuantity` and are never converted, merged, or rounded. Invalid
 * dates are an error even when nothing is exportable; no items gives `text: ""`.
 */
export function formatShoppingListText(
  input: ShoppingExportInput,
): Result<ShoppingExportText, ShoppingExportError> {
  if (!isCalendarDay(input.generatedOn)) return err({ code: "invalid_generated_on" });
  if (input.savedOn !== null && !isCalendarDay(input.savedOn)) {
    return err({ code: "invalid_saved_on" });
  }
  const open = input.items.filter((item) => !item.checked);
  const omittedCheckedCount = input.items.length - open.length;
  if (open.length === 0) return ok({ text: "", includedCount: 0, omittedCheckedCount });
  const lines = [`Shopping list, ${input.generatedOn}`];
  if (input.savedOn !== null)
    lines.push(`Saved copy from ${input.savedOn}. It may be out of date.`);
  lines.push("", ...open.map((item) => itemLine(item, input.measurementSystem)));
  return ok({ text: lines.join("\n"), includedCount: open.length, omittedCheckedCount });
}
