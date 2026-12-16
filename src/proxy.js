import { NextResponse } from "next/server";

// Deny by default: every route needs a session cookie except the few public ones below.
// This is only the first gate. Every page and server action still checks the session
// and can(user, module, action) on the server.
const PUBLIC_PATHS = ["/login", "/forgot-password", "/reset-password", "/api/health"];
const SESSION_COOKIE = "shastho_session";

export function proxy(request) {
  const { pathname, search } = request.nextUrl;
  if (PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return NextResponse.next();
  }
  if (!request.cookies.has(SESSION_COOKIE)) {
    const url = new URL("/login", request.url);
    if (pathname !== "/") url.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(url);
  }
  // The Access denied page reads the path to offer break-glass on patient and visit pages.
  const headers = new Headers(request.headers);
  headers.set("x-pathname", pathname);
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|ico|css|js)$).*)"],
};
