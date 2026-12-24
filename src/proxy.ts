import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIE = "saif_admin_session";

/**
 * Fast edge guard for /admin and /api/admin: visitors without any session
 * cookie are redirected to the login page (or answered 401 for API routes)
 * before rendering. Real session verification happens server-side in the
 * admin layout and API handlers against the hashed token in MongoDB.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const hasCookie = Boolean(request.cookies.get(SESSION_COOKIE)?.value);

  if (pathname === "/admin/login") {
    return NextResponse.next();
  }

  if (hasCookie) {
    return NextResponse.next();
  }

  if (pathname.startsWith("/api/admin")) {
    return NextResponse.json(
      { error: { code: "unauthorized", message: "Admin authentication required." } },
      { status: 401, headers: { "cache-control": "no-store" } },
    );
  }

  if (pathname.startsWith("/admin")) {
    const loginUrl = new URL("/admin/login", request.url);
    const next = `${pathname}${search}`;
    if (next && next !== "/admin") loginUrl.searchParams.set("next", next);
    const response = NextResponse.redirect(loginUrl);
    response.headers.set("cache-control", "no-store");
    return response;
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*", "/api/admin/:path*"],
};
