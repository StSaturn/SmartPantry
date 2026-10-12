import { AppNav } from "@/components/app-nav";
import { RecipeForm } from "@/components/recipe-form";
import { requireSession } from "@/lib/auth/require-session";

export const dynamic = "force-dynamic";

export default async function EditRecipePage({ params }: { params: Promise<{ id: string }> }) {
  await requireSession();
  const { id } = await params;
  return (
    <>
      <AppNav current="recipes" />
      <h1>Edit recipe</h1>
      <RecipeForm recipeId={id} />
    </>
  );
}
