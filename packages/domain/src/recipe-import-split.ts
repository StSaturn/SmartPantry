// Task 016: splits one pasted ingredient line into an amount and a name. Pure and deterministic.
// The amount grammar is the existing `parseRecipeAmount`; this module only decides where the amount ends.
import { parseRecipeAmount } from "./recipe";

export interface SplitIngredientLine {
  /** The amount text as it will be stored (vulgar fractions mapped to ASCII); empty when none was read. */
  amount: string;
  /** The ingredient name; the whole original line when no amount was read. */
  name: string;
  /**
   * False when the line contained a number that could not be read as an amount (for example a bare
   * "oz", or a parenthetical size). True when an amount was read or the line has no number at all.
   */
  amountRead: boolean;
}

const VULGAR: Readonly<Record<string, string>> = Object.fromEntries(
  (
    [
      [0xbc, "1/4"],
      [0xbd, "1/2"],
      [0xbe, "3/4"],
      [0x2153, "1/3"],
      [0x2154, "2/3"],
      [0x215b, "1/8"],
      [0x215c, "3/8"],
      [0x215d, "5/8"],
      [0x215e, "7/8"],
    ] as const
  ).map(([code, ascii]) => [String.fromCodePoint(code), ascii]),
);
const VULGAR_CLASS = Object.keys(VULGAR).join("");
const VULGAR_AT = new RegExp(`(\\d*)([${VULGAR_CLASS}])`, "g");
const HAS_NUMBER = new RegExp(`[0-9${VULGAR_CLASS}]`);
const MAX_AMOUNT_TOKENS = 4;

const asAscii = (line: string): string =>
  line.replace(VULGAR_AT, (_m, digits: string, f: string) =>
    digits === "" ? (VULGAR[f] ?? f) : `${digits} ${VULGAR[f] ?? f}`,
  );

/**
 * Tries the leading 4, 3, 2, then 1 whitespace-separated tokens as an amount, longest first. An amount
 * with no trailing noun is accepted; a number followed by words is not (so "3 medium ripe bananas" is
 * amount "3", name "medium ripe bananas", and "2-3 cloves garlic" is amount "2-3", name "cloves garlic").
 * A candidate that is an ambiguous
 * unit (bare "oz") stops the search: the amount stays empty and the line is flagged. An amount that would
 * leave no name is not accepted either ("1 cup" has no name).
 */
export function splitIngredientLine(line: string): SplitIngredientLine {
  const unread: SplitIngredientLine = {
    amount: "",
    name: line,
    amountRead: !HAS_NUMBER.test(line),
  };
  const tokens = asAscii(line)
    .split(" ")
    .filter((t) => t !== "");
  const longest = Math.min(MAX_AMOUNT_TOKENS, tokens.length);
  for (let k = longest; k >= 1; k--) {
    const candidate = tokens.slice(0, k).join(" ");
    const parsed = parseRecipeAmount(candidate);
    if (!parsed.ok) {
      if (parsed.error === "ambiguous_unit" && k >= 2) return unread;
      continue;
    }
    const { kind, unitWord } = parsed.value;
    // A noun after the number ("3 eggs", "2-3 cloves") belongs to the name, not the amount.
    if (kind === "text" || unitWord !== null) continue;
    // The amount would consume the whole line ("1 cup"): there is no name, so read nothing.
    if (k === tokens.length) return unread;
    let rest = tokens.slice(k);
    if (rest[0]?.toLowerCase() === "of" && rest.length > 1) rest = rest.slice(1);
    return { amount: candidate, name: rest.join(" "), amountRead: true };
  }
  return unread;
}
