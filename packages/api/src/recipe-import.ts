// Task 016: permitted recipe import. Two household-scoped mutations on the shared API. The server parses
// the pasted text itself (preview and confirm both), so nothing from a preview is ever trusted back.
// Nothing here logs, stores, or echoes the pasted text; a failure is one of a fixed set of messages.
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import {
  buildImportRecipe,
  composeImportAttribution,
  parseRecipeImport,
  type BuildRefusal,
  type ImportAttestation,
  type ImportAttribution,
  type ImportDraft,
} from "@smartpantry/domain";
import { checkImportLimit } from "./recipe-import-limiter";
import { createPrivate } from "./recipe-write";
import { householdProcedure } from "./trpc";
import { recipeContentInput } from "./validation";

// The pasted text may hold up to 102,400 bytes, which is at most 307,200 UTF-16 units; the domain check
// is the exact bytes rule. Typed parts are bounded loosely here and exactly by the domain.
const typed = z.string().max(600).nullish();
export const recipeImportInput = z.strictObject({
  text: z.string().max(307_200),
  attestation: z.enum(["own", "permission"]).optional(),
  sourceTitle: typed,
  author: typed,
  url: typed,
  permissionNote: typed,
  title: typed,
  servings: z.number().nullish(),
});
type ImportInput = z.output<typeof recipeImportInput>;

export interface RecipeImportPreview {
  draft: ImportDraft;
  /** The exact strings that will be saved, or null while the attestation is incomplete. */
  attribution: ImportAttribution | null;
  attributionRefusal: BuildRefusal | null;
  /** Why the recipe cannot be saved yet (for example no servings), or null when it can. */
  buildRefusal: BuildRefusal | null;
}

const refuse = (r: BuildRefusal) =>
  new TRPCError({
    code: "BAD_REQUEST",
    message: [r.id, r.field, r.index].filter((x) => x !== undefined).join(":"),
  });

/** Counts-only operational line: an event name and nothing else. */
function logEvent(event: string): void {
  console.error(`recipe-import: ${event}`);
}

function attestationOf(i: ImportInput): ImportAttestation | null {
  if (i.attestation === "own") return { kind: "own" };
  if (i.attestation === "permission") {
    return {
      kind: "permission",
      sourceTitle: i.sourceTitle ?? "",
      author: i.author,
      url: i.url,
      permissionNote: i.permissionNote ?? "",
    };
  }
  return null;
}

interface Ctx {
  householdId: string;
  recipeImport?:
    | {
        now?: () => Date;
        limits?: Parameters<typeof checkImportLimit>[3];
      }
    | undefined;
}

/** Rate limit first, then the work; any unexpected failure becomes one fixed message with no cause. */
async function guarded<T>(
  ctx: Ctx,
  kind: "preview" | "save",
  work: () => T | Promise<T>,
): Promise<T> {
  const now = (ctx.recipeImport?.now ?? (() => new Date()))().getTime();
  if (!checkImportLimit(ctx.householdId, kind, now, ctx.recipeImport?.limits)) {
    logEvent("rate_limited");
    throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "TOO_MANY_REQUESTS" });
  }
  try {
    const result = await work();
    logEvent(`${kind}_ok`);
    return result;
  } catch (e) {
    if (e instanceof TRPCError) {
      logEvent(`${kind}_refused`);
      throw e;
    }
    logEvent("failed");
    throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "IMPORT_FAILED" });
  }
}

export const recipeImportProcedures = {
  /** Parses and previews. Reads and writes no recipe, pantry, shopping, or cooking table. */
  importPreview: householdProcedure
    .input(recipeImportInput)
    .mutation(({ ctx, input }): Promise<RecipeImportPreview> =>
      guarded(ctx, "preview", () => {
        const parsed = parseRecipeImport(input.text);
        if (!parsed.ok) throw refuse(parsed.error);
        const attribution = composeImportAttribution(attestationOf(input));
        if (!attribution.ok) {
          return {
            draft: parsed.value,
            attribution: null,
            attributionRefusal: attribution.error,
            buildRefusal: null,
          };
        }
        const built = buildImportRecipe(
          parsed.value,
          { title: input.title, servings: input.servings },
          attribution.value,
        );
        return {
          draft: parsed.value,
          attribution: attribution.value,
          attributionRefusal: null,
          buildRefusal: built.ok ? null : built.error,
        };
      }),
    ),

  /** Parses again, builds, validates through the recipe schema, and creates one private recipe. */
  importConfirm: householdProcedure.input(recipeImportInput).mutation(({ ctx, input }) =>
    guarded(ctx, "save", async () => {
      const parsed = parseRecipeImport(input.text);
      if (!parsed.ok) throw refuse(parsed.error);
      const attribution = composeImportAttribution(attestationOf(input));
      if (!attribution.ok) throw refuse(attribution.error);
      const built = buildImportRecipe(
        parsed.value,
        { title: input.title, servings: input.servings },
        attribution.value,
      );
      if (!built.ok) throw refuse(built.error);
      const valid = recipeContentInput.safeParse(built.value);
      if (!valid.success) throw new TRPCError({ code: "BAD_REQUEST", message: "IMPORT_INVALID" });
      return createPrivate(ctx.tx, ctx, valid.data, null);
    }),
  ),
};
