import { NextResponse, type NextRequest } from "next/server";
import { createCaller } from "@smartpantry/api";
import { exchangeCodeForSession } from "@/lib/auth/server";
import { createContext } from "@/lib/trpc-context";

export const dynamic = "force-dynamic";

function to(path: string, request: NextRequest) {
  return NextResponse.redirect(new URL(path, request.url));
}

/** Magic-link landing. Safe to hit repeatedly: provisioning is idempotent. */
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  if (!code) return to("/sign-in?reason=link-invalid", request);

  const session = await exchangeCodeForSession(code);
  if (session.status !== "active") return to("/sign-in?reason=link-invalid", request);

  try {
    await createCaller(await createContext()).account.bootstrap();
  } catch {
    return to("/sign-in?reason=setup-failed", request);
  }
  return to("/preferences", request);
}
