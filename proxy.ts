import { NextResponse, type NextRequest } from "next/server";
import { readSessionToken } from "@/lib/session";

export function proxy(request: NextRequest) {
  const session = readSessionToken(request.cookies.get("northstar_session")?.value, Date.now());
  const { pathname } = request.nextUrl;
  const isInvestorPage = pathname.startsWith("/profile");
  const isManagerPage = pathname.startsWith("/analytics");
  if ((isInvestorPage || isManagerPage) && !session) return NextResponse.redirect(new URL("/login", request.url));
  if (isInvestorPage && session?.role !== "investor") return NextResponse.redirect(new URL(session?.role === "manager" ? "/analytics" : "/login", request.url));
  if (isManagerPage && session?.role !== "manager") return NextResponse.redirect(new URL(session?.role === "investor" ? "/profile" : "/login", request.url));
  if ((pathname === "/login" || pathname === "/signup") && session) return NextResponse.redirect(new URL(session.role === "manager" ? "/analytics" : "/profile", request.url));
  return NextResponse.next();
}

export const config = { matcher: ["/login", "/signup", "/profile/:path*", "/analytics/:path*"] };