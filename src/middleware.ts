import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

// Optimistic check only: no cookie → login. The real authorization runs on the
// server in each area's layout and page (requireArea), which reads the database.
export function middleware(request: NextRequest) {
  if (getSessionCookie(request)) return NextResponse.next();

  const loginUrl = request.nextUrl.clone();
  loginUrl.pathname = "/login";
  loginUrl.search = "";
  loginUrl.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
  // Next turns same-origin middleware redirects into a relative Location, so
  // this also works behind the Tailscale proxy.
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: ["/admin/:path*", "/expositor/:path*", "/investidor/:path*"],
};
