import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

// Optimistic check only: no cookie → login. The real authorization runs on the
// server in each area's layout and page (requireArea), which reads the database.
export function middleware(request: NextRequest) {
  if (getSessionCookie(request)) return NextResponse.next();

  // Behind Tailscale the server sees its internal address (localhost:3000), so
  // request.nextUrl cannot be used to build the redirect: the login must open
  // on the public origin the browser is using, which is BETTER_AUTH_URL.
  const origin = process.env.BETTER_AUTH_URL ?? request.nextUrl.origin;
  const loginUrl = new URL("/login", origin);
  loginUrl.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: ["/admin/:path*", "/expositor/:path*", "/investidor/:path*"],
};
