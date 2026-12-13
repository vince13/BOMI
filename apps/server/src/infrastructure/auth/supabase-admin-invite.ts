import { ApiException } from "../../api/api-exception";

export interface SupabaseInviteResult {
  authUserId: string;
  invited: boolean;
}

function settings() {
  const url = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const serviceRole = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceRole) return null;
  return { url, serviceRole };
}

function inviteRedirectTo(): string | undefined {
  const raw = (process.env.BOMI_PUBLIC_APP_URL ?? process.env.BOMI_PRODUCTION_PWA_URL ?? "").trim();
  if (!raw) return undefined;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" && url.protocol !== "http:") return undefined;
    return `${url.origin}${url.pathname.replace(/\/$/, "")}/auth/callback`;
  } catch {
    return undefined;
  }
}

async function resolveAuthUserIdByEmail(
  url: string,
  serviceRole: string,
  email: string,
): Promise<string | null> {
  const wanted = email.trim().toLowerCase();
  const headers = { apikey: serviceRole, Authorization: `Bearer ${serviceRole}` };
  const filtered = await fetch(`${url}/auth/v1/admin/users?email=${encodeURIComponent(wanted)}`, {
    headers,
  });
  const first = (await filtered.json().catch(() => ({}))) as {
    users?: Array<{ id: string; email?: string }>;
  };
  const hit = (first.users ?? []).find((u) => String(u.email ?? "").toLowerCase() === wanted);
  if (hit?.id) return hit.id;
  // Fallback: paginate and exact-match. Never take an arbitrary first user.
  for (let page = 1; page <= 20; page += 1) {
    const res = await fetch(`${url}/auth/v1/admin/users?page=${page}&per_page=200`, { headers });
    if (!res.ok) break;
    const body = (await res.json().catch(() => ({}))) as {
      users?: Array<{ id: string; email?: string }>;
    };
    const users = body.users ?? [];
    const match = users.find((u) => String(u.email ?? "").toLowerCase() === wanted);
    if (match?.id) return match.id;
    if (users.length < 200) break;
  }
  return null;
}

/** Invite or resolve an existing Supabase Auth user by email (server-only credentials). */
export async function inviteOrResolveSupabaseUser(email: string): Promise<SupabaseInviteResult> {
  const config = settings();
  if (!config) {
    throw new ApiException(
      503,
      "provisioning_not_configured",
      "Supabase service credentials are not configured on the API service.",
    );
  }
  const normalised = email.trim().toLowerCase();
  const redirectTo = inviteRedirectTo();
  // Never send a second invitation to an email that already has an Auth user.
  // The caller links the existing login to the tenant instead.
  const existing = await resolveAuthUserIdByEmail(config.url, config.serviceRole, normalised);
  if (existing) {
    return { authUserId: existing, invited: false };
  }
  const inviteRes = await fetch(`${config.url}/auth/v1/invite`, {
    method: "POST",
    headers: {
      apikey: config.serviceRole,
      Authorization: `Bearer ${config.serviceRole}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email: normalised, ...(redirectTo ? { redirect_to: redirectTo } : {}) }),
  });
  const invited = (await inviteRes.json().catch(() => ({}))) as {
    id?: string;
    user?: { id: string };
    msg?: string;
  };
  if (inviteRes.ok) {
    const authUserId = invited.id ?? invited.user?.id;
    if (authUserId) return { authUserId, invited: true };
  }
  const resolvedAfterFailure = await resolveAuthUserIdByEmail(
    config.url,
    config.serviceRole,
    normalised,
  );
  if (resolvedAfterFailure) {
    return { authUserId: resolvedAfterFailure, invited: false };
  }
  throw new ApiException(
    400,
    "invite_failed",
    invited.msg ?? "The invitation could not be sent for this email.",
  );
}

/**
 * Explicit resend for an existing, unconfirmed Auth user.
 * Tries the admin invite endpoint first, then the supported resend endpoint.
 * The caller must verify the account is unconfirmed and the membership active.
 */
export async function resendSupabaseInvite(
  email: string,
): Promise<{ email: string; mechanism: "invite" | "resend" }> {
  const config = settings();
  if (!config) {
    throw new ApiException(
      503,
      "provisioning_not_configured",
      "Supabase service credentials are not configured on the API service.",
    );
  }
  const normalised = email.trim().toLowerCase();
  const redirectTo = inviteRedirectTo();
  const headers = {
    apikey: config.serviceRole,
    Authorization: `Bearer ${config.serviceRole}`,
    "Content-Type": "application/json",
  };
  const invite = await fetch(`${config.url}/auth/v1/invite`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      email: normalised,
      ...(redirectTo ? { redirect_to: redirectTo } : {}),
    }),
  });
  if (invite.ok) return { email: normalised, mechanism: "invite" };

  const resend = await fetch(`${config.url}/auth/v1/resend`, {
    method: "POST",
    headers,
    body: JSON.stringify({ type: "signup", email: normalised }),
  });
  if (resend.ok) return { email: normalised, mechanism: "resend" };
  const failure = (await resend.json().catch(() => ({}))) as { msg?: string; message?: string };
  throw new ApiException(
    400,
    "invite_resend_failed",
    failure.msg ?? failure.message ?? "The invitation could not be resent.",
  );
}
