import { cookies } from "next/headers";
import {
  ACCESS_COOKIE,
  TENANT_COOKIE,
  OPERATING_BUSINESS_COOKIE,
  REFRESH_COOKIE,
} from "./session-tokens";

export {
  ACCESS_COOKIE,
  TENANT_COOKIE,
  OPERATING_BUSINESS_COOKIE,
  REFRESH_COOKIE,
} from "./session-tokens";
export interface LocalSession {
  token: string;
  tenantId: string;
  operatingBusinessId?: string;
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function readLocalSession(): Promise<LocalSession | null> {
  const jar = await cookies();
  const token = jar.get(ACCESS_COOKIE)?.value;
  const tenantId = jar.get(TENANT_COOKIE)?.value;
  if (!token || !tenantId || !UUID.test(tenantId)) return null;
  const operatingRaw = jar.get(OPERATING_BUSINESS_COOKIE)?.value;
  const operatingBusinessId =
    operatingRaw && UUID.test(operatingRaw) ? operatingRaw : undefined;
  return { token, tenantId, operatingBusinessId };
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

export async function readRefreshToken(): Promise<string | null> {
  const jar = await cookies();
  return jar.get(REFRESH_COOKIE)?.value ?? null;
}
