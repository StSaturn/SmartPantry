import { AppNav } from "@/components/app-nav";
import { ShortfallReview } from "@/components/shortfall-review";
import { requireSession } from "@/lib/auth/require-session";

export const dynamic = "force-dynamic";

export default async function ShopForRecipePage({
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
      <AppNav current="shopping" />
      <ShortfallReview
        recipeId={id}
        initialServings={servings && /^\d{1,3}$/.test(servings) ? Number(servings) : undefined}
      />
    </>
  );
}
