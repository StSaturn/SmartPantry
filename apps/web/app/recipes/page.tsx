import { AppNav } from "@/components/app-nav";
import { RecipeLibrary } from "@/components/recipe-library";
import { requireSession } from "@/lib/auth/require-session";

export const dynamic = "force-dynamic";

export default async function RecipesPage() {
  await requireSession();
  return (
    <>
      <AppNav current="recipes" />
      <h1>Recipes</h1>
      <RecipeLibrary />
    </>
  );
}
