import { describeShoppingQuantity } from "@smartpantry/domain";
import type { ShoppingResult } from "../../api/allowed-api";
import type { RowViewModel } from "../pantry/view-model";

export const SHOPPING_LOADING = "Loading your shopping list…";
export const SHOPPING_EMPTY = "Your shopping list is empty. Build it from a recipe on the web.";

export interface ShoppingRow extends RowViewModel {
  checked: boolean;
}

/** Open items before checked, exactly as the API orders them; the checked state is text, never color. */
export function shoppingRows(r: ShoppingResult): ShoppingRow[] {
  return r.items.map((item) => {
    const qty = describeShoppingQuantity(item.quantity, r.measurementSystem);
    const lines = [
      `${item.name}${qty ? ` — ${qty}` : ""}`,
      item.checked ? "Checked" : "Not checked",
    ];
    if (item.sources.length > 0) {
      lines.push(
        `For ${item.sources.map((s) => `${s.title} (${s.servings} servings)`).join(", ")}${
          item.edited ? " · you edited this amount" : ""
        }`,
      );
    } else if (item.edited) {
      lines.push("You edited this item");
    }
    return { id: item.id, lines, label: lines.join(". "), checked: item.checked };
  });
}
