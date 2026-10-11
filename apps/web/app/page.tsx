import Link from "next/link";
import { redirect } from "next/navigation";
import { getSessionState } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const session = await getSessionState();
  if (session.status === "active") redirect("/preferences");
  return (
    <>
      <h1>Smart Pantry</h1>
      <p>Working name. Sign in to set up your household preferences.</p>
      <p>
        <Link href="/sign-in">Sign in with an email link</Link>
      </p>
    </>
  );
}
