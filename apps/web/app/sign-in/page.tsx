import { redirect } from "next/navigation";
import { getSessionState } from "@/lib/auth/server";
import { SignInForm } from "@/components/sign-in-form";

export const dynamic = "force-dynamic";

const NOTICES: Record<string, { text: string; tone: "info" | "error" }> = {
  expired: { text: "Your session expired. Sign in again to continue.", tone: "error" },
  "signed-out": { text: "Sign in to continue.", tone: "info" },
  "signed-out-done": { text: "You are signed out.", tone: "info" },
  "link-invalid": {
    text: "That sign-in link is invalid or has expired. Request a new one, and open it in the same browser.",
    tone: "error",
  },
  "setup-failed": {
    text: "We signed you in but could not finish setting up your account. Try again.",
    tone: "error",
  },
};

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string }>;
}) {
  const session = await getSessionState();
  if (session.status === "active") redirect("/preferences");
  const { reason } = await searchParams;
  const notice = reason ? NOTICES[reason] : undefined;
  return (
    <>
      <h1>Sign in</h1>
      {notice ? (
        <p role={notice.tone === "error" ? "alert" : "status"} className="banner">
          {notice.text}
        </p>
      ) : null}
      <SignInForm />
    </>
  );
}
