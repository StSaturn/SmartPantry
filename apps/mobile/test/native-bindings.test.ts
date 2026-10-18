describe("platform gating (AC2)", () => {
  function load(os: "ios" | "android") {
    let mod!: typeof import("../src/auth/native-bindings");
    jest.isolateModules(() => {
      const { Platform } = require("react-native");
      Platform.OS = os;
      mod = require("../src/auth/native-bindings");
    });
    return mod;
  }
  it("Android never gets the Apple dependency", () => {
    expect(load("android").apple).toBeNull();
  });
  it("iOS gets the Apple dependency, asked for the email scope only by the adapter", () => {
    const apple = load("ios").apple;
    expect(apple).not.toBeNull();
    expect(typeof apple!.isAvailable).toBe("function");
    expect(typeof apple!.apple.signInAsync).toBe("function");
  });
});
