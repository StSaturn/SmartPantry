import { describeAccount } from "../src/auth/account-info";
import { accountLines } from "../src/screens/screens";
import { colorPairs, contrastRatio, darkPalette, lightPalette, touchTarget } from "../src/ui/theme";

describe("account info (AC4)", () => {
  it("Google with a verified email", () => {
    expect(
      describeAccount({ email: "a@example.test", app_metadata: { provider: "google" } }, "google"),
    ).toEqual({
      provider: "google",
      email: "a@example.test",
      privateEmail: false,
      separateAccount: false,
    });
  });
  it("the stored hint wins over app metadata of an earlier web account", () => {
    expect(
      describeAccount({ email: "a@example.test", app_metadata: { provider: "email" } }, "apple")
        .provider,
    ).toBe("apple");
    expect(
      describeAccount({ email: "a@example.test", app_metadata: { provider: "google" } }, null)
        .provider,
    ).toBe("google");
    expect(describeAccount({ email: "a@example.test" }, null).provider).toBe("unknown");
  });
  it("Apple private relay (flag or domain) is hidden and a separate account", () => {
    const a = describeAccount(
      { email: "x@privaterelay.appleid.com", user_metadata: { is_private_email: "true" } },
      "apple",
    );
    expect(a).toMatchObject({ email: null, privateEmail: true, separateAccount: true });
    expect(describeAccount({ email: "y@privaterelay.appleid.com" }, "apple").privateEmail).toBe(
      true,
    );
    expect(
      describeAccount(
        { email: "z@example.test", user_metadata: { is_private_email: true } },
        "apple",
      ).privateEmail,
    ).toBe(true);
  });
  it("no email is a separate account", () => {
    expect(describeAccount({ email: "  " }, "apple")).toMatchObject({
      email: null,
      separateAccount: true,
      privateEmail: false,
    });
    expect(describeAccount(null, null)).toMatchObject({
      provider: "unknown",
      email: null,
      separateAccount: true,
    });
  });
  it("account screen wording", () => {
    expect(
      accountLines({
        provider: "google",
        email: "a@example.test",
        privateEmail: false,
        separateAccount: false,
      }),
    ).toEqual({ signedInWith: "Signed in with Google as a@example.test", separate: null });
    expect(
      accountLines({ provider: "apple", email: null, privateEmail: true, separateAccount: true }),
    ).toEqual({
      signedInWith: "Signed in with Apple (private email)",
      separate: "This is a separate account from any account you use on the web",
    });
  });
});

describe("theme tokens (AC26)", () => {
  it("every color pair in use meets 4.5:1 for text and 3:1 for boundaries, in light and dark", () => {
    for (const [name, palette] of [
      ["light", lightPalette],
      ["dark", darkPalette],
    ] as const) {
      for (const { fg, bg, min } of colorPairs) {
        const ratio = contrastRatio(palette[fg], palette[bg]);
        if (ratio < min)
          throw new Error(`${name} ${fg} on ${bg} is ${ratio.toFixed(2)}, needs ${min}`);
      }
    }
  });
  it("the contrast function is right", () => {
    expect(contrastRatio("#000000", "#FFFFFF")).toBeCloseTo(21, 0);
    expect(contrastRatio("#777777", "#888888")).toBeLessThan(2);
  });
  it("a known-bad pair would fail", () => {
    expect(contrastRatio("#999999", "#FFFFFF")).toBeLessThan(4.5);
  });
  it("touch target is at least 48 dp (and so at least 44 pt)", () => {
    expect(touchTarget).toBeGreaterThanOrEqual(48);
  });
});
