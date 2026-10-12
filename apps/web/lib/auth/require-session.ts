import { redirect } from "next/navigation";
import { getSessionState } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

export async function requireSession() {
  const session = await getSessionState();
  if (session.status === "signed-out") redirect("/sign-in?reason=signed-out");
  if (session.status === "expired") redirect("/sign-in?reason=expired");
}
