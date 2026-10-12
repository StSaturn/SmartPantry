import { AppNav } from "@/components/app-nav";
import { CookTonight } from "@/components/cook-tonight";
import { requireSession } from "@/lib/auth/require-session";

export const dynamic = "force-dynamic";

export default async function CookPage() {
  await requireSession();
  return (
    <>
      <AppNav current="cook" />
      <h1>What can I cook tonight?</h1>
      <CookTonight />
    </>
  );
}
