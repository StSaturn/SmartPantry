import { describe, expect, it } from "vitest";
import { D, recoverSimpleFraction } from "../src/decimal";

describe("decimal arithmetic", () => {
  it("avoids the binary floating-point errors that native numbers have", () => {
    expect(0.1 + 0.2).not.toBe(0.3);
    expect(new D("0.1").plus("0.2").equals("0.3")).toBe(true);
    expect(new D("1.1").times(3).toString()).toBe("3.3");
    let sum = new D(0);
    for (let i = 0; i < 10; i++) sum = sum.plus("0.1");
    expect(sum.equals(1)).toBe(true);
  });

  it("never renders exponent notation", () => {
    expect(new D("0.0000000001").toString()).toBe("0.0000000001");
    expect(new D("1e21").toString()).toBe("1000000000000000000000");
  });
});

describe("recoverSimpleFraction", () => {
  it("recovers fractions from rounded repeating decimals", () => {
    expect(recoverSimpleFraction(new D(1).div(3))).toEqual({ numerator: 1n, denominator: 3n });
    expect(recoverSimpleFraction(new D(2).div(3))).toEqual({ numerator: 2n, denominator: 3n });
    expect(recoverSimpleFraction(new D(5).div(12))).toEqual({ numerator: 5n, denominator: 12n });
  });

  it("returns terminating decimals and integers in lowest terms", () => {
    expect(recoverSimpleFraction(new D("0.125"))).toEqual({ numerator: 1n, denominator: 8n });
    expect(recoverSimpleFraction(new D(7))).toEqual({ numerator: 7n, denominator: 1n });
  });

  it("does not snap a decimal the user typed that merely looks close", () => {
    expect(recoverSimpleFraction(new D("0.333"))).toBeNull();
    expect(recoverSimpleFraction(new D("0.3333333333"))).toBeNull();
  });

  it("gives up beyond the denominator limit", () => {
    expect(recoverSimpleFraction(new D(1).div(101))).toBeNull();
  });
});
