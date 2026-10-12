import { AppNav } from "@/components/app-nav";
import { RecipeForm } from "@/components/recipe-form";
import { requireSession } from "@/lib/auth/require-session";

export const dynamic = "force-dynamic";

export default async function NewRecipePage() {
  await requireSession();
  return (
    <>
      <AppNav current="recipes" />
      <h1>New recipe</h1>
      <RecipeForm />
    </>
  );
}
