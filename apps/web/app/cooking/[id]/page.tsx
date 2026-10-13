import { AppNav } from "@/components/app-nav";
import { CookConfirmation } from "@/components/cook-confirmation";
import { requireSession } from "@/lib/auth/require-session";

export const dynamic = "force-dynamic";

export default async function CookingRecordPage({ params }: { params: Promise<{ id: string }> }) {
  await requireSession();
  const { id } = await params;
  return (
    <>
      <AppNav current="pantry" />
      <CookConfirmation id={id} />
    </>
  );
}
