import { cookies } from "next/headers";
import {
  readLocalSession,
  readRefreshToken,
  sessionCookieOptions,
  type LocalSession,
} from "./session.server";
import { refreshSupabaseSession } from "./session-refresh.server";
import {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  accessCookieMaxAge,
  accessTokenExpiresSoon,
} from "./session-tokens";

const REFRESH_MAX_AGE = 30 * 24 * 60 * 60;

/** Returns a usable access token, refreshing cookies when the JWT is near expiry. */
export async function activeSessionWithRefresh(): Promise<LocalSession | null> {
  const session = await readLocalSession();
  if (!session) return null;
  if (!accessTokenExpiresSoon(session.token)) return session;

  const refreshToken = await readRefreshToken();
  const refreshed = refreshToken ? await refreshSupabaseSession(refreshToken) : null;
  if (!refreshed) return null;

  const jar = await cookies();
  jar.set(
    ACCESS_COOKIE,
    refreshed.accessToken,
    sessionCookieOptions(accessCookieMaxAge(refreshed.accessToken, refreshed.expiresIn)),
  );
  jar.set(REFRESH_COOKIE, refreshed.refreshToken, sessionCookieOptions(REFRESH_MAX_AGE));

  return {
    token: refreshed.accessToken,
    tenantId: session.tenantId,
    operatingBusinessId: session.operatingBusinessId,
  };
}