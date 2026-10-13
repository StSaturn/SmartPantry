import { AppNav } from "@/components/app-nav";
import { CookReview } from "@/components/cook-review";
import { requireSession } from "@/lib/auth/require-session";

export const dynamic = "force-dynamic";

export default async function CookedRecipePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ servings?: string }>;
}) {
  await requireSession();
  const { id } = await params;
  const { servings } = await searchParams;
  return (
    <>
      <AppNav current="recipes" />
      <CookReview
        recipeId={id}
        initialServings={servings && /^\d{1,3}$/.test(servings) ? Number(servings) : undefined}
      />
    </>
  );
}
