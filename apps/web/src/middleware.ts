import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const ACCESS_COOKIE = "bomi_access_token";
const TENANT_COOKIE = "bomi_tenant_id";

const OPERATIONAL_PREFIXES = [
  "/onboarding",
  "/management",
  "/workflow",
  "/finance",
  "/procurement",
  "/inventory",
  "/assets",
  "/food-and-beverage",
  "/evidence",
];

function isOperationalPath(pathname: string): boolean {
  return OPERATIONAL_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (!isOperationalPath(pathname)) {
    return NextResponse.next();
  }
  const token = request.cookies.get(ACCESS_COOKIE)?.value;
  const tenant = request.cookies.get(TENANT_COOKIE)?.value;
  if (token && tenant) {
    return NextResponse.next();
  }
  const login = request.nextUrl.clone();
  login.pathname = "/login";
  login.searchParams.set("next", pathname);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: [
    "/onboarding/:path*",
    "/management/:path*",
    "/workflow/:path*",
    "/finance/:path*",
    "/procurement/:path*",
    "/inventory/:path*",
    "/assets/:path*",
    "/food-and-beverage/:path*",
    "/evidence/:path*",
  ],
};