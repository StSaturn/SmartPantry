import { AppNav } from "@/components/app-nav";
import { RecipeDetail } from "@/components/recipe-detail";
import { requireSession } from "@/lib/auth/require-session";

export const dynamic = "force-dynamic";

export default async function RecipePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ version?: string }>;
}) {
  await requireSession();
  const { id } = await params;
  const { version } = await searchParams;
  const versionNumber = version && /^\d+$/.test(version) ? Number(version) : undefined;
  return (
    <>
      <AppNav current="recipes" />
      <RecipeDetail id={id} versionNumber={versionNumber} />
    </>
  );
}
