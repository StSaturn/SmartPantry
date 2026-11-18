// Task 016 AC14: the shared API types for recipe import are available to the mobile workspace. This file is
// checked by `tsc` (the typecheck covers every test file), so a change that breaks the types fails the build.
import type { AppRouter } from "@smartpantry/api";
import type { inferRouterInputs, inferRouterOutputs } from "@trpc/server";

type In = inferRouterInputs<AppRouter>["recipes"];
type Out = inferRouterOutputs<AppRouter>["recipes"];
type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
const yes = <T extends true>(): T | undefined => undefined;

yes<Equal<In["importPreview"], In["importConfirm"]>>();
yes<Equal<In["importPreview"]["text"], string>>();
yes<Equal<In["importPreview"]["attestation"], "own" | "permission" | undefined>>();
yes<Equal<Out["importConfirm"]["id"], string>>();
yes<Equal<Out["importPreview"]["draft"]["lines"][number]["amountRead"], boolean>>();
yes<Equal<Out["importPreview"]["draft"]["servings"], number | null>>();

describe("recipe import API types", () => {
  it("compiles against the shared router", () => {
    expect(true).toBe(true);
  });
});
