import { AppNav } from "@/components/app-nav";
import { RecipeImport } from "@/components/recipe-import";
import { requireSession } from "@/lib/auth/require-session";

export const dynamic = "force-dynamic";

export default async function ImportRecipePage() {
  await requireSession();
  return (
    <>
      <AppNav current="recipes" />
      <h1>Import a recipe</h1>
      <RecipeImport />
    </>
  );
}
