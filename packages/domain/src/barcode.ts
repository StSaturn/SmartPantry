import { err, ok, type Result } from "./result";

// ---------------------------------------------------------------------------
// Task 011: barcode normalization. Pure; no I/O. A barcode identifies a product,
// never an amount. Only a digits-only GTIN of 8, 12, 13, or 14 digits with a valid
// GS1 check digit is accepted. UPC-E is out of scope and is not expanded (an
// 8-digit code is treated as EAN-8).
// ---------------------------------------------------------------------------

export type BarcodeError =
  "BARCODE_EMPTY" | "BARCODE_NOT_DIGITS" | "BARCODE_BAD_LENGTH" | "BARCODE_BAD_CHECK_DIGIT";

export const BARCODE_ERROR_MESSAGES: Readonly<Record<BarcodeError, string>> = {
  BARCODE_EMPTY: "Enter a barcode",
  BARCODE_NOT_DIGITS: "Enter the digits only",
  BARCODE_BAD_LENGTH: "A barcode has 8, 12, 13, or 14 digits",
  BARCODE_BAD_CHECK_DIGIT: "That barcode's check digit is wrong",
};

export const BARCODE_LENGTHS: readonly number[] = [8, 12, 13, 14];

export function isBarcodeError(value: string): value is BarcodeError {
  return Object.hasOwn(BARCODE_ERROR_MESSAGES, value);
}

/** GS1 check digit for the digits before it (weights 3, 1, 3, 1, ... from the right). */
export function gs1CheckDigit(payload: string): number {
  let sum = 0;
  for (let i = 0; i < payload.length; i += 1) {
    const digit = payload.charCodeAt(payload.length - 1 - i) - 48;
    sum += digit * (i % 2 === 0 ? 3 : 1);
  }
  return (10 - (sum % 10)) % 10;
}

/** Strips spaces and hyphens, validates, and returns the zero-padded GTIN-14. */
export function normalizeBarcode(raw: string): Result<{ gtin14: string }, BarcodeError> {
  const text = raw.replace(/[\s-]/g, "");
  if (text === "") return err("BARCODE_EMPTY");
  if (!/^[0-9]+$/.test(text)) return err("BARCODE_NOT_DIGITS");
  if (!BARCODE_LENGTHS.includes(text.length)) return err("BARCODE_BAD_LENGTH");
  const check = text.charCodeAt(text.length - 1) - 48;
  if (gs1CheckDigit(text.slice(0, -1)) !== check) return err("BARCODE_BAD_CHECK_DIGIT");
  return ok({ gtin14: text.padStart(14, "0") });
}
