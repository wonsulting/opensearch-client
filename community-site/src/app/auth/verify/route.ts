import { NextResponse, type NextRequest } from "next/server";
import { consumeMagicLink } from "@/lib/auth";

export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token");
  const origin = request.nextUrl.origin;

  if (!token) {
    return NextResponse.redirect(new URL("/login?error=invalid", origin));
  }

  const ok = await consumeMagicLink(token);
  if (!ok) {
    return NextResponse.redirect(new URL("/login?error=expired", origin));
  }

  // "/" dispatches to the right landing page (members → Start here first).
  return NextResponse.redirect(new URL("/", origin));
}
