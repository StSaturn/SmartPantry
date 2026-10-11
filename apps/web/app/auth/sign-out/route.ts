import { NextResponse, type NextRequest } from "next/server";
import { signOut } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  await signOut();
  return NextResponse.redirect(new URL("/sign-in?reason=signed-out-done", request.url), 303);
}
