import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import * as announce from "../src/a11y/announce";
import { renderApp } from "./support/harness";
import { pantryFixture } from "./fixtures/parity";
import { TRPCClientError } from "@trpc/client";

jest.mock("../src/a11y/announce", () => ({ announce: jest.fn(), focusHeading: jest.fn() }));
const announced = announce.announce as jest.Mock;

const apiError = (code: string, message: string) =>
  new TRPCClientError(message, {
    result: { error: { message, code: 0, data: { code, httpStatus: 0 } } } as never,
  });

beforeEach(() => announced.mockClear());
const signedIn = { restore: async () => ({ kind: "session" as const }) };
const tabs = () =>
  screen.getAllByLabelText(/^(Pantry|Suggestions|Shopping list)$/).filter((n) => n.props.href);
const never = () => new Promise<never>(() => undefined);

describe("sign-in screen (AC1, AC2, AC10, AC20)", () => {
  it("shows the heading, explanation, D6 privacy wording, and a Google button; no Apple button when unavailable", async () => {
    await renderApp();
    expect(await screen.findByRole("header", { name: "Sign in" })).toBeTruthy();
    expect(screen.getByText(/Use Apple or Google to see your pantry/)).toBeTruthy();
    expect(
      screen.getByText(/your name and profile photo link are also shared with that service/),
    ).toBeTruthy();
    expect(screen.queryByText(/does not request or keep your name/)).toBeNull();
    expect(screen.getByRole("button", { name: "Continue with Google" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Continue with Apple" })).toBeNull();
    expect(screen.queryByText(/apple.*(unavailable|error)/i)).toBeNull();
  });
  it("shows Continue with Apple only when the native sheet is available", async () => {
    await renderApp({ auth: { appleAvailable: async () => true } });
    expect(await screen.findByRole("button", { name: "Continue with Apple" })).toBeTruthy();
  });
  it("a dismissed sheet shows no error and calls nothing on the API", async () => {
    const { mocks } = await renderApp({ auth: { signIn: async () => ({ kind: "cancelled" }) } });
    fireEvent.press(await screen.findByRole("button", { name: "Continue with Google" }));
    await screen.findByRole("header", { name: "Sign in" });
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Continue with Google" })).toBeEnabled(),
    );
    expect(screen.queryByRole("alert")).toBeNull();
    expect(mocks.bootstrap).not.toHaveBeenCalled();
  });
  it("a failed sign-in shows the message, announces it assertively, and keeps the buttons usable", async () => {
    await renderApp({ auth: { signIn: async () => ({ kind: "failed" }) } });
    fireEvent.press(await screen.findByRole("button", { name: "Continue with Google" }));
    expect(await screen.findByText("Sign-in did not complete. Try again.")).toBeTruthy();
    expect(announced).toHaveBeenCalledWith("Sign-in did not complete. Try again.", "assertive");
    expect(screen.getByRole("button", { name: "Continue with Google" })).toBeEnabled();
  });
  it("offline sign-in shows the No connection message", async () => {
    await renderApp({ auth: { signIn: async () => ({ kind: "offline" }) } });
    fireEvent.press(await screen.findByRole("button", { name: "Continue with Google" }));
    expect(
      await screen.findByText("No connection. Check your connection and try again."),
    ).toBeTruthy();
  });
  it("busy state while the sheet is open disables the buttons", async () => {
    await renderApp({ auth: { signIn: never } });
    fireEvent.press(await screen.findByRole("button", { name: "Continue with Google" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Continue with Google" })).toBeDisabled(),
    );
    expect(
      screen.getByRole("button", { name: "Continue with Google" }).props.accessibilityState,
    ).toMatchObject({ busy: true });
  });
  it("blocks sign-in when the API address would send a token over a cleartext LAN", async () => {
    await renderApp({ tokensAllowed: false });
    expect(await screen.findByText(/unencrypted network/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Continue with Google" })).toBeDisabled();
  });
});

describe("launch (Launch row)", () => {
  it("shows Opening… and announces it while the session is read", async () => {
    await renderApp({ auth: { restore: never } });
    expect(await screen.findByText("Opening…")).toBeTruthy();
    expect(announced).toHaveBeenCalledWith("Opening…", "polite");
  });
  it("offline with a stored session shows No connection with Retry, shows no data, does not sign out, and recovers", async () => {
    const restore = jest
      .fn()
      .mockResolvedValueOnce({ kind: "offline" })
      .mockResolvedValue({ kind: "session" });
    await renderApp({ auth: { restore } });
    expect(
      await screen.findByText("No connection. Check your connection and try again."),
    ).toBeTruthy();
    expect(screen.queryByText("Flour 2 lb · 907.18 g")).toBeNull();
    expect(screen.getByText("If this keeps failing, close and reopen the app.")).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByRole("header", { name: "Pantry" })).toBeTruthy();
  });
  it("a refused renewal shows the expired message and sign-in (AC6)", async () => {
    await renderApp({ auth: { restore: async () => ({ kind: "expired" }) } });
    expect(
      await screen.findByText("Your session expired. Sign in again to continue."),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Continue with Google" })).toBeTruthy();
  });
});

describe("account setup (AC1, AC3, AC10)", () => {
  it("calls account.bootstrap once after sign-in, shows Setting up, then lands on Pantry", async () => {
    const { mocks } = await renderApp();
    fireEvent.press(await screen.findByRole("button", { name: "Continue with Google" }));
    expect(await screen.findByRole("header", { name: "Pantry" })).toBeTruthy();
    expect(mocks.bootstrap).toHaveBeenCalledTimes(1);
    expect(announced).toHaveBeenCalledWith("Setting up your account…", "polite");
  });
  it("on failure keeps the session, offers Try again and Sign out, and retries only on the action", async () => {
    const bootstrap = jest
      .fn()
      .mockRejectedValueOnce(new Error("boom"))
      .mockResolvedValue({ householdId: "h" });
    const { mocks } = await renderApp({ api: { bootstrap } });
    fireEvent.press(await screen.findByRole("button", { name: "Continue with Google" }));
    expect(
      await screen.findByText(
        "We signed you in but could not finish setting up your account. Try again.",
      ),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Sign out" })).toBeTruthy();
    expect(mocks.bootstrap).toHaveBeenCalledTimes(1);
    fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("header", { name: "Pantry" })).toBeTruthy();
    expect(mocks.bootstrap).toHaveBeenCalledTimes(2);
  });
});

describe("tabs and states (AC13 to AC21)", () => {
  it("shows three tabs with a selected state, and Pantry rows with the API's data", async () => {
    await renderApp({ auth: signedIn });
    expect(await screen.findByText("Flour 2 lb · 907.18 g")).toBeTruthy();
    const bar = tabs();
    expect(bar.map((t) => t.props.accessibilityLabel)).toEqual([
      "Pantry",
      "Suggestions",
      "Shopping list",
    ]);
    expect(bar[0]!.props.accessibilityState).toMatchObject({ selected: true });
    expect(bar[1]!.props.accessibilityState).toMatchObject({ selected: false });
    fireEvent.press(bar[1]!);
    expect(await screen.findByText(/75% match\./)).toBeTruthy();
    fireEvent.press(tabs()[2]!);
    expect(await screen.findByText("Flour — 16 oz")).toBeTruthy();
  });
  it("loading text is shown and announced, never an empty state before the response (AC18)", async () => {
    let resolve!: (v: typeof pantryFixture) => void;
    await renderApp({ auth: signedIn, api: { pantry: () => new Promise((r) => (resolve = r)) } });
    expect(await screen.findByText("Loading your pantry…")).toBeTruthy();
    expect(screen.queryByText(/Your pantry is empty/)).toBeNull();
    expect(announced).toHaveBeenCalledWith("Loading your pantry…", "polite");
    await act(async () => resolve([] as unknown as typeof pantryFixture));
    expect(
      await screen.findByText(
        "Your pantry is empty. Add items on the web; this app cannot add them yet.",
      ),
    ).toBeTruthy();
  });
  it("empty states for suggestions and shopping", async () => {
    const { suggestionsFixtures: s, shoppingFixtures: sh } =
      jest.requireActual("./fixtures/parity");
    await renderApp({
      auth: signedIn,
      api: { suggestions: async () => s.emptyPantry, shopping: async () => sh.empty },
    });
    await screen.findByRole("header", { name: "Pantry" });
    fireEvent.press(tabs()[1]!);
    expect(await screen.findByText("No recipes match yet.")).toBeTruthy();
    expect(
      screen.getByText(/Your pantry is empty, so every ingredient shows as missing/),
    ).toBeTruthy();
    fireEvent.press(tabs()[2]!);
    expect(
      await screen.findByText("Your shopping list is empty. Build it from a recipe on the web."),
    ).toBeTruthy();
  });
  it("suggestions shows the exclusion notice and counts (AC15a)", async () => {
    const { suggestionsFixtures: s } = jest.requireActual("./fixtures/parity");
    await renderApp({ auth: signedIn, api: { suggestions: async () => s.exclusions } });
    await screen.findByRole("header", { name: "Pantry" });
    fireEvent.press(tabs()[1]!);
    expect(await screen.findByText(/not a safety guarantee/)).toBeTruthy();
    expect(screen.getByText("3 recipes are hidden by your exclusions.")).toBeTruthy();
    expect(screen.getByText("1 recipe hidden by your equipment")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /show|reveal|hidden/i })).toBeNull();
  });
  it("a server error shows the plain message with Retry that repeats the request, no technical text (AC19)", async () => {
    const pantry = jest
      .fn()
      .mockRejectedValueOnce(apiError("INTERNAL_SERVER_ERROR", "select * from secrets"))
      .mockResolvedValue(pantryFixture);
    await renderApp({ auth: signedIn, api: { pantry } });
    expect(await screen.findByText("Something went wrong. Try again.")).toBeTruthy();
    expect(screen.queryByText(/select/)).toBeNull();
    expect(announced).toHaveBeenCalledWith("Something went wrong. Try again.", "assertive");
    fireEvent.press(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Flour 2 lb · 907.18 g")).toBeTruthy();
    expect(pantry).toHaveBeenCalledTimes(2);
  });
  it("offline shows No connection with Retry and no earlier data as if current (AC20)", async () => {
    const pantry = jest
      .fn()
      .mockResolvedValueOnce(pantryFixture)
      .mockRejectedValueOnce(new TypeError("fetch failed"))
      .mockResolvedValue(pantryFixture);
    await renderApp({ auth: signedIn, api: { pantry } });
    await screen.findByText("Flour 2 lb · 907.18 g");
    fireEvent.press(screen.getByRole("button", { name: "Refresh" }));
    expect(
      await screen.findByText("No connection. Check your connection and try again."),
    ).toBeTruthy();
    expect(screen.queryByText("Flour 2 lb · 907.18 g")).toBeNull();
    expect(announced).toHaveBeenCalledWith(
      "No connection. Check your connection and try again.",
      "assertive",
    );
    fireEvent.press(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Flour 2 lb · 907.18 g")).toBeTruthy();
  });
  it("the Refresh control reloads like a fresh load (AC21)", async () => {
    const { mocks } = await renderApp({ auth: signedIn });
    await screen.findByText("Flour 2 lb · 907.18 g");
    fireEvent.press(screen.getByRole("button", { name: "Refresh" }));
    await waitFor(() => expect(mocks.pantry).toHaveBeenCalledTimes(2));
    expect(await screen.findByText("Flour 2 lb · 907.18 g")).toBeTruthy();
  });
  it("NO_HOUSEHOLD shows the setup message with zero data, Set up again, and Sign out (AC8)", async () => {
    const pantry = jest.fn().mockRejectedValueOnce(apiError("FORBIDDEN", "NO_HOUSEHOLD"));
    const { mocks } = await renderApp({ auth: signedIn, api: { pantry } });
    expect(
      await screen.findByText(
        "You do not have access to this household. Try setting up your account again.",
      ),
    ).toBeTruthy();
    expect(screen.queryByText(/Flour/)).toBeNull();
    expect(screen.getByRole("button", { name: "Sign out" })).toBeTruthy();
    pantry.mockResolvedValue(pantryFixture);
    fireEvent.press(screen.getByRole("button", { name: "Set up again" }));
    expect(await screen.findByText("Flour 2 lb · 907.18 g")).toBeTruthy();
    expect(mocks.bootstrap).toHaveBeenCalledTimes(1);
  });
  it("an expired session shows the expired message and no content remains (AC5, AC6)", async () => {
    const pantry = jest.fn().mockRejectedValue(apiError("UNAUTHORIZED", "SESSION_EXPIRED"));
    const purge = jest.fn(async () => undefined);
    await renderApp({ auth: { ...signedIn, purge }, api: { pantry } });
    expect(
      await screen.findByText("Your session expired. Sign in again to continue."),
    ).toBeTruthy();
    expect(screen.queryByText(/Flour/)).toBeNull();
    expect(screen.queryByLabelText("Suggestions")).toBeNull();
    expect(purge).toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Continue with Google" })).toBeTruthy();
  });
});

describe("account sheet and sign-out (AC4, AC11)", () => {
  it("shows the provider and email, the web note, the version, and signs out", async () => {
    await renderApp({ auth: signedIn });
    await screen.findByText("Flour 2 lb · 907.18 g");
    fireEvent.press(screen.getByRole("button", { name: "Account" }));
    expect(await screen.findByText("Signed in with Google as person@example.test")).toBeTruthy();
    expect(screen.getByText(/Edit items, exclusions, and recipe details on the web/)).toBeTruthy();
    expect(screen.getByText("App version 0.0.0")).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Sign out" }));
    expect(await screen.findByText("You signed out.")).toBeTruthy();
    expect(screen.queryByText(/Flour/)).toBeNull();
  });
  it("says the account is separate for a relay user", async () => {
    await renderApp({
      auth: {
        ...signedIn,
        accountInfo: async () => ({
          provider: "apple",
          email: null,
          privateEmail: true,
          separateAccount: true,
        }),
      },
    });
    await screen.findByText("Flour 2 lb · 907.18 g");
    fireEvent.press(screen.getByRole("button", { name: "Account" }));
    expect(await screen.findByText("Signed in with Apple (private email)")).toBeTruthy();
    expect(
      screen.getByText("This is a separate account from any account you use on the web"),
    ).toBeTruthy();
  });
  it("an offline sign-out says Signed out on this device", async () => {
    await renderApp({ auth: { ...signedIn, signOut: async () => ({ reachedServer: false }) } });
    await screen.findByText("Flour 2 lb · 907.18 g");
    fireEvent.press(screen.getByRole("button", { name: "Account" }));
    fireEvent.press(await screen.findByRole("button", { name: "Sign out" }));
    expect(await screen.findByText("Signed out on this device")).toBeTruthy();
  });
});
