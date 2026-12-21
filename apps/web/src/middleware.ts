import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  TENANT_COOKIE,
  accessTokenExpiresSoon,
} from "./lib/session-tokens";
import { refreshSupabaseSession } from "./lib/session-refresh.server";

const PUBLIC_PREFIXES = ["/login", "/register", "/auth", "/f", "/store", "/storefront-studio", "/brand"];
const REFRESH_MAX_AGE = 30 * 24 * 60 * 60;

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

function cookieBase() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
  };
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (isPublicPath(pathname) || pathname.startsWith("/api")) {
    return NextResponse.next();
  }
  const access = request.cookies.get(ACCESS_COOKIE)?.value;
  const tenant = request.cookies.get(TENANT_COOKIE)?.value;
  const refresh = request.cookies.get(REFRESH_COOKIE)?.value;

  if (access && tenant && !accessTokenExpiresSoon(access)) {
    return NextResponse.next();
  }

  if (tenant && refresh) {
    const refreshed = await refreshSupabaseSession(refresh);
    if (refreshed) {
      request.cookies.set(ACCESS_COOKIE, refreshed.accessToken);
      request.cookies.set(REFRESH_COOKIE, refreshed.refreshToken);
      const headers = new Headers(request.headers);
      headers.set("cookie", request.cookies.toString());
      const response = NextResponse.next({ request: { headers } });
      response.cookies.set(ACCESS_COOKIE, refreshed.accessToken, {
        ...cookieBase(),
        maxAge: refreshed.expiresIn,
      });
      response.cookies.set(REFRESH_COOKIE, refreshed.refreshToken, {
        ...cookieBase(),
        maxAge: REFRESH_MAX_AGE,
      });
      return response;
    }
  }

  const login = request.nextUrl.clone();
  login.pathname = "/login";
  login.searchParams.set("next", pathname);
  const response = NextResponse.redirect(login);
  response.cookies.set(ACCESS_COOKIE, "", { ...cookieBase(), maxAge: 0 });
  response.cookies.set(REFRESH_COOKIE, "", { ...cookieBase(), maxAge: 0 });
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|brand/|sw.js|offline.html).*)"],
};
