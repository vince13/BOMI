import { cookies } from "next/headers";

export const ACCESS_COOKIE = "bomi_access_token";
export const TENANT_COOKIE = "bomi_tenant_id";
export interface LocalSession {
  token: string;
  tenantId: string;
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function readLocalSession(): Promise<LocalSession | null> {
  const jar = await cookies();
  const token = jar.get(ACCESS_COOKIE)?.value;
  const tenantId = jar.get(TENANT_COOKIE)?.value;
  if (!token || !tenantId || !UUID.test(tenantId)) return null;
  return { token, tenantId };
}

export function sessionCookieOptions(maxAge = 8 * 60 * 60) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge,
  };
}
