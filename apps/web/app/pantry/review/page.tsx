import { redirect } from "next/navigation";
import { AppNav } from "@/components/app-nav";
import { PantryReview } from "@/components/pantry-review";
import { getSessionState } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

export default async function PantryReviewPage() {
  const session = await getSessionState();
  if (session.status === "signed-out") redirect("/sign-in?reason=signed-out");
  if (session.status === "expired") redirect("/sign-in?reason=expired");
  return (
    <>
      <AppNav current="pantry" />
      <h1>Review pantry</h1>
      <PantryReview />
    </>
  );
}
