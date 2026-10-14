import Link from "next/link";
import { redirect } from "next/navigation";
import { AppNav } from "@/components/app-nav";
import { PantryScreen } from "@/components/pantry-screen";
import { getSessionState } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

export default async function PantryPage() {
  const session = await getSessionState();
  if (session.status === "signed-out") redirect("/sign-in?reason=signed-out");
  if (session.status === "expired") redirect("/sign-in?reason=expired");
  return (
    <>
      <AppNav current="pantry" />
      <h1>Pantry</h1>
      <p>
        <Link href="/pantry/review">Review pantry</Link>
      </p>
      <PantryScreen />
      <form action="/auth/sign-out" method="post">
        <button type="submit">Sign out</button>
      </form>
    </>
  );
}
