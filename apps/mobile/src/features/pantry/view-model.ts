import { describeStoredQuantity, describeUncertainty } from "@smartpantry/domain";
import type { PantryList } from "../../api/allowed-api";

export interface RowViewModel {
  id: string;
  /** All visible lines, first is the title line. */
  lines: string[];
  /** One reading for screen readers. */
  label: string;
}

/**
 * Read-only pantry rows (AC13), in the API's order. Text comes from the domain formatters; the
 * "You entered", "Package size", and expiry glue mirrors the web row (parity-tested, AC24).
 * Storage location is not shown: its lookup is not on the allow-list.
 */
export function pantryRows(items: PantryList): RowViewModel[] {
  return items.map((item) => {
    const d = describeStoredQuantity(item.quantity);
    const uncertainty = describeUncertainty(item.quantity);
    const approx = d.approximate && item.quantity.value === null ? " (approximate)" : "";
    const lines = [`${item.name} ${d.primary}${approx}${d.normalized ? ` · ${d.normalized}` : ""}`];
    if (uncertainty) lines.push(uncertainty);
    if (item.packageSize) lines.push(`Package size: ${item.packageSize.originalText}`);
    const detail = [
      item.quantity.originalText.trim() !== ""
        ? `You entered: “${item.quantity.originalText}”.`
        : "",
      item.linked ? "" : "Not linked to an ingredient.",
      item.expiryDate ? `Expires ${item.expiryDate}.` : "",
      item.notes ? `Note: ${item.notes}` : "",
    ].filter((s) => s !== "");
    if (detail.length > 0) lines.push(detail.join(" "));
    return { id: item.id, lines, label: lines.join(". ") };
  });
}

export const PANTRY_EMPTY =
  "Your pantry is empty. Add items on the web; this app cannot add them yet.";
export const PANTRY_LOADING = "Loading your pantry…";
