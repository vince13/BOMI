import { readSupabaseAuthConfig } from "./supabase-auth.server";

export type RefreshedSession = { accessToken: string; refreshToken: string; expiresIn: number };

/** Exchange a Supabase refresh token for a new access token (server-side only). */
export async function refreshSupabaseSession(
  refreshToken: string,
): Promise<RefreshedSession | null> {
  const config = readSupabaseAuthConfig();
  if (!config) return null;
  try {
    const response = await fetch(`${config.url}/auth/v1/token?grant_type=refresh_token`, {
      method: "POST",
      headers: {
        apikey: config.anonKey,
        Authorization: `Bearer ${config.anonKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ refresh_token: refreshToken }),
    });
    if (!response.ok) return null;
    const body = (await response.json()) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
    };
    if (!body.access_token) return null;
    return {
      accessToken: body.access_token,
      refreshToken: body.refresh_token ?? refreshToken,
      expiresIn: body.expires_in ?? 3600,
    };
  } catch {
    return null;
  }
}
