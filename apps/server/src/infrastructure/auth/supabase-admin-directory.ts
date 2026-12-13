import { ApiException } from "../../api/api-exception";

export interface SupabaseDirectoryUser {
  email: string | null;
  name: string | null;
  emailConfirmedAt: string | null;
  invitedAt: string | null;
  lastSignInAt: string | null;
}

const CACHE_MS = 60_000;
const MAX_PAGES = 20;
const PAGE_SIZE = 200;

let cache: { at: number; users: Map<string, SupabaseDirectoryUser> } | null = null;

function settings() {
  const url = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const serviceRole = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceRole) return null;
  return { url, serviceRole };
}

function readName(metadata: unknown): string | null {
  if (typeof metadata !== "object" || metadata === null) return null;
  const source = metadata as Record<string, unknown>;
  for (const key of ["full_name", "name", "display_name"]) {
    const value = source[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
}

/**
 * Read-only lookup of Supabase Auth users for directory labels. Cached briefly and
 * fail-open: a directory label must never block grant administration.
 */
export async function supabaseDirectoryUsers(): Promise<Map<string, SupabaseDirectoryUser>> {
  const config = settings();
  if (!config) return new Map();
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.users;

  const users = new Map<string, SupabaseDirectoryUser>();
  const headers = { apikey: config.serviceRole, Authorization: `Bearer ${config.serviceRole}` };
  try {
    for (let page = 1; page <= MAX_PAGES; page += 1) {
      const response = await fetch(
        `${config.url}/auth/v1/admin/users?page=${page}&per_page=${PAGE_SIZE}`,
        { headers, signal: AbortSignal.timeout(4_000) },
      );
      if (!response.ok) break;
      const body = (await response.json().catch(() => ({}))) as {
        users?: Array<{
          id?: string;
          email?: string | null;
          user_metadata?: unknown;
          email_confirmed_at?: string | null;
          invited_at?: string | null;
          last_sign_in_at?: string | null;
        }>;
      };
      const pageUsers = Array.isArray(body.users) ? body.users : [];
      for (const user of pageUsers) {
        if (!user?.id) continue;
        users.set(user.id, {
          email: typeof user.email === "string" && user.email.trim() ? user.email.trim() : null,
          name: readName(user.user_metadata),
          emailConfirmedAt:
            typeof user.email_confirmed_at === "string" ? user.email_confirmed_at : null,
          invitedAt: typeof user.invited_at === "string" ? user.invited_at : null,
          lastSignInAt: typeof user.last_sign_in_at === "string" ? user.last_sign_in_at : null,
        });
      }
      if (pageUsers.length < PAGE_SIZE) break;
    }
  } catch (error) {
    if (error instanceof ApiException) throw error;
    // Keep any partial map; the page still renders with staff names or a neutral label.
  }
  cache = { at: Date.now(), users };
  return users;
}

/** Fresh, uncached lookup used by the explicit resend action. */
export async function getSupabaseUserById(id: string): Promise<SupabaseDirectoryUser | null> {
  const config = settings();
  if (!config || !id) return null;
  try {
    const response = await fetch(`${config.url}/auth/v1/admin/users/${encodeURIComponent(id)}`, {
      headers: { apikey: config.serviceRole, Authorization: `Bearer ${config.serviceRole}` },
      signal: AbortSignal.timeout(4_000),
    });
    if (!response.ok) return null;
    const user = (await response.json().catch(() => null)) as {
      email?: string | null;
      user_metadata?: unknown;
      email_confirmed_at?: string | null;
      invited_at?: string | null;
      last_sign_in_at?: string | null;
    } | null;
    if (!user) return null;
    return {
      email: typeof user.email === "string" && user.email.trim() ? user.email.trim() : null,
      name: readName(user.user_metadata),
      emailConfirmedAt:
        typeof user.email_confirmed_at === "string" ? user.email_confirmed_at : null,
      invitedAt: typeof user.invited_at === "string" ? user.invited_at : null,
      lastSignInAt: typeof user.last_sign_in_at === "string" ? user.last_sign_in_at : null,
    };
  } catch {
    return null;
  }
}
