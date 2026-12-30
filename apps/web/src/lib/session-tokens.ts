export const ACCESS_COOKIE = "bomi_access_token";
export const TENANT_COOKIE = "bomi_tenant_id";
export const OPERATING_BUSINESS_COOKIE = "bomi_operating_business_id";
export const REFRESH_COOKIE = "bomi_refresh_token";

/** Read a JWT expiry without verifying it (the API still verifies every request). */
export function accessTokenExpiresSoon(token: string, skewSeconds = 60): boolean {
  const parts = token.split(".");
  if (parts.length !== 3) return true;
  try {
    const payload = JSON.parse(atob(parts[1].replace(/-/g, "+").replace(/_/g, "/"))) as {
      exp?: number;
    };
    if (typeof payload.exp !== "number") return true;
    return payload.exp * 1000 <= Date.now() + skewSeconds * 1000;
  } catch {
    return true;
  }
}

export function accessCookieMaxAge(token: string, fallbackSeconds = 3600): number {
  const parts = token.split(".");
  if (parts.length !== 3) return fallbackSeconds;
  try {
    const payload = JSON.parse(atob(parts[1].replace(/-/g, "+").replace(/_/g, "/"))) as {
      exp?: number;
    };
    if (typeof payload.exp !== "number") return fallbackSeconds;
    return Math.max(60, payload.exp - Math.floor(Date.now() / 1000));
  } catch {
    return fallbackSeconds;
  }
}
