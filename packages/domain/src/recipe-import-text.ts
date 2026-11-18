// Task 016: text normalization and hygiene for pasted recipe data. Pure and deterministic: no I/O, no
// clock. Every scan is a single pass over a character class; none uses nested quantifiers.
import { err, ok, type Result } from "./result";

/** Why a string was refused. The id is stable; the wording never contains the input. */
export type HygieneRefusal =
  | "HYGIENE_CONTROL"
  | "HYGIENE_SURROGATE"
  | "HYGIENE_INVISIBLE"
  | "HYGIENE_MARKUP"
  | "HYGIENE_SCHEME";

const ENTITIES: Readonly<Record<string, string>> = {
  "&amp;": "&",
  "&quot;": '"',
  "&#39;": "'",
  "&apos;": "'",
  "&nbsp;": " ",
};
// One replacement over the original string: "&amp;#39;" becomes "&#39;" and is never decoded twice.
const ENTITY = /&(?:amp|quot|#39|apos|nbsp);/g;

const char = (code: number) => String.fromCodePoint(code);
const CONTROL = /\p{Cc}/u;
const LONE_SURROGATE = /\p{Cs}/u;
// Invisible or direction-changing code points, as inclusive ranges: soft hyphen; Arabic letter mark;
// zero-width and direction marks; line and paragraph separators; bidi embeddings; word joiner and invisible operators; bidi
// isolates; Mongolian vowel separator; byte-order mark; variation selectors; tag characters.
const INVISIBLE_RANGES: ReadonlyArray<readonly [number, number]> = [
  [0x00ad, 0x00ad],
  [0x061c, 0x061c],
  [0x180e, 0x180e],
  [0x200b, 0x200f],
  [0x2028, 0x2029],
  [0x202a, 0x202e],
  [0x2060, 0x2064],
  [0x2066, 0x2069],
  [0xfe00, 0xfe0f],
  [0xfeff, 0xfeff],
  [0xe0000, 0xe007f],
];
const INVISIBLE = new RegExp(
  `[${INVISIBLE_RANGES.map(([a, b]) => `${char(a)}-${char(b)}`).join("")}]`,
  "u",
);
const NBSP = new RegExp(char(0xa0), "g");
// "<" followed by a letter, "/", "!" or "?". A prose "x<y" is refused too; the member can reword it.
const MARKUP = /<[\p{L}/!?]/u;
// A scheme at a token start only, so "metadata:" prose is not caught by a word-internal match; a bare
// "data:" at a token start is a known, documented false positive.
const SCHEME = /(?:^|[\s(["'<>=])(?:javascript|vbscript|data)\s*:/i;

/**
 * Only space, tab, CR and LF collapse; other Unicode spaces pass through. A whitespace-only input
 * returns ok(""), so callers enforce non-empty fields themselves.
 *
 * Normalizes one string for storage, in this order: NFC; decode the five named entities once; turn
 * U+00A0 into a space; collapse runs of spaces, tabs and line breaks into one space; trim. Then refuses
 * (never repairs) control characters, lone surrogates, invisible or direction-changing characters,
 * markup-looking text, and script-like schemes.
 */
export function normalizeImportText(raw: string): Result<string, HygieneRefusal> {
  const decoded = raw
    .normalize("NFC")
    .replace(ENTITY, (m) => ENTITIES[m] ?? m)
    .replace(NBSP, " ");
  const text = decoded.replace(/[ \t\r\n]+/g, " ").trim();
  if (CONTROL.test(text)) return err("HYGIENE_CONTROL");
  if (LONE_SURROGATE.test(text)) return err("HYGIENE_SURROGATE");
  if (INVISIBLE.test(text)) return err("HYGIENE_INVISIBLE");
  if (MARKUP.test(text)) return err("HYGIENE_MARKUP");
  if (SCHEME.test(text)) return err("HYGIENE_SCHEME");
  return ok(text);
}
