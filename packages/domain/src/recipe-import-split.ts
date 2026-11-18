// Task 016: splits one pasted ingredient line into an amount and a name. Pure and deterministic.
// The amount grammar is the existing `parseRecipeAmount`; this module only decides where the amount ends.
import { parseRecipeAmount } from "./recipe";

export interface SplitIngredientLine {
  /** The amount text as it will be stored (vulgar fractions mapped to ASCII); empty when none was read. */
  amount: string;
  /** The ingredient name; the whole original line when no amount was read. */
  name: string;
  /**
   * False when the line contains a number anywhere (a vulgar fraction counts) but no amount was read from
   * its start, for example a bare "oz" ("8 oz cheese"), a leading parenthetical size ("(14 oz) can"), or a
   * number later in the text ("Kosher salt (about 1 tsp)"). True when an amount was read, or the line
   * has no number at all. A parenthetical after a read amount ("1 (14 oz) can") stays in the name.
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

/** Expands a vulgar fraction to ASCII: "1½" becomes ["1", "1/2"], "½" becomes ["1/2"]. */
const expand = (token: string): string[] => {
  const out: string[] = [];
  let last = 0;
  for (const m of token.matchAll(VULGAR_AT)) {
    const [whole, digits = "", f = ""] = m;
    if (m.index > last) out.push(token.slice(last, m.index));
    if (digits !== "") out.push(digits);
    out.push(VULGAR[f] ?? f);
    last = m.index + whole.length;
  }
  if (last === 0) return [token];
  if (last < token.length) out.push(token.slice(last));
  return out;
};

/**
 * Splits one ingredient line. The input must already be normalized (`normalizeImportText`: single spaces).
 *
 * Tries the leading 4, 3, 2, then 1 whitespace-separated tokens as an amount, longest first. An amount
 * with no trailing noun is accepted; a number followed by words is not (so "3 medium ripe bananas" is
 * amount "3", name "medium ripe bananas", and "2-3 cloves garlic" is amount "2-3", name "cloves garlic").
 * A candidate that is an ambiguous unit (bare "oz") stops the search: the amount stays empty and the line
 * is flagged. An amount that would leave no name is not accepted either ("1 cup" has no name). Only the
 * tokens consumed into the amount are rewritten (vulgar fractions to ASCII); the name is cut from the
 * original text. A unit the amount grammar does not know ("1 T oil", "2 c flour") stays at the start of
 * the name, unflagged: the preview shows it and the member can fix it in Edit.
 */
export function splitIngredientLine(line: string): SplitIngredientLine {
  const unread: SplitIngredientLine = {
    amount: "",
    name: line,
    amountRead: !HAS_NUMBER.test(line),
  };
  const original = line.split(" ").filter((t) => t !== "");
  // Each mapped token remembers which original token it came from.
  const tokens: string[] = [];
  const origin: number[] = [];
  original.forEach((t, index) => {
    for (const piece of expand(t)) {
      tokens.push(piece);
      origin.push(index);
    }
  });
  const longest = Math.min(MAX_AMOUNT_TOKENS, tokens.length);
  for (let k = longest; k >= 1; k--) {
    // The cut must fall between original tokens, never inside "1½".
    if (k < tokens.length && origin[k] === origin[k - 1]) continue;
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
    let rest = original.slice(origin[k]);
    if (rest[0]?.toLowerCase() === "of" && rest.length > 1) rest = rest.slice(1);
    return { amount: candidate, name: rest.join(" "), amountRead: true };
  }
  return unread;
}
