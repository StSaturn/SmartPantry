import { describe, expect, it } from "vitest";
import { BARCODE_ERROR_MESSAGES, gs1CheckDigit, isBarcodeError, normalizeBarcode } from "../src";

const gtin = (raw: string) => {
  const r = normalizeBarcode(raw);
  return r.ok ? r.value.gtin14 : r.error;
};

describe("normalizeBarcode (Task 011, AC2)", () => {
  it("accepts UPC-A, EAN-13, EAN-8, and GTIN-14 and pads to GTIN-14", () => {
    expect(gtin("036000291452")).toBe("00036000291452");
    expect(gtin("016000275287")).toBe("00016000275287");
    expect(gtin("4006381333931")).toBe("04006381333931");
    expect(gtin("96385074")).toBe("00000096385074");
    expect(gtin("00016000275287")).toBe("00016000275287");
    expect(gtin("10016000275284")).toBe("10016000275284");
  });

  it("strips spaces and hyphens only", () => {
    expect(gtin(" 0 36000-291452 ")).toBe("00036000291452");
    expect(gtin("4006381 333931")).toBe("04006381333931");
  });

  it("names each problem", () => {
    expect(gtin("")).toBe("BARCODE_EMPTY");
    expect(gtin(" - - ")).toBe("BARCODE_EMPTY");
    expect(gtin("03600029145A")).toBe("BARCODE_NOT_DIGITS");
    expect(gtin("036000291452\n")).toBe("BARCODE_NOT_DIGITS"); // only spaces and hyphens are stripped
    expect(gtin("0360.00291452")).toBe("BARCODE_NOT_DIGITS");
    expect(gtin("１２３４５６７８")).toBe("BARCODE_NOT_DIGITS"); // full-width digits
    expect(gtin("1234567")).toBe("BARCODE_BAD_LENGTH");
    expect(gtin("123456789")).toBe("BARCODE_BAD_LENGTH");
    expect(gtin("123456789012345")).toBe("BARCODE_BAD_LENGTH");
    expect(gtin("036000291453")).toBe("BARCODE_BAD_CHECK_DIGIT");
    expect(gtin("96385075")).toBe("BARCODE_BAD_CHECK_DIGIT");
  });

  it("checks the digit for every accepted length and every wrong digit", () => {
    for (const good of ["036000291452", "4006381333931", "96385074", "00016000275287"]) {
      const payload = good.slice(0, -1);
      const check = gs1CheckDigit(payload);
      for (let d = 0; d < 10; d += 1) {
        const r = normalizeBarcode(`${payload}${d}`);
        expect(r.ok).toBe(d === check);
      }
    }
  });

  it("keeps leading zeros", () => {
    expect(gtin("00000000")).toBe("00000000000000");
    expect(gs1CheckDigit("0000000")).toBe(0);
  });

  it("has a user message for every error and recognises its codes", () => {
    expect(BARCODE_ERROR_MESSAGES.BARCODE_EMPTY).toBe("Enter a barcode");
    expect(BARCODE_ERROR_MESSAGES.BARCODE_NOT_DIGITS).toBe("Enter the digits only");
    expect(BARCODE_ERROR_MESSAGES.BARCODE_BAD_LENGTH).toBe("A barcode has 8, 12, 13, or 14 digits");
    expect(BARCODE_ERROR_MESSAGES.BARCODE_BAD_CHECK_DIGIT).toBe(
      "That barcode's check digit is wrong",
    );
    expect(isBarcodeError("BARCODE_EMPTY")).toBe(true);
    expect(isBarcodeError("toString")).toBe(false);
  });
});
