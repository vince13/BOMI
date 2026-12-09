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

async function resolveAuthUserIdByEmail(
  url: string,
  serviceRole: string,
  email: string,
): Promise<string | null> {
  const listRes = await fetch(`${url}/auth/v1/admin/users?email=${encodeURIComponent(email)}`, {
    headers: { apikey: serviceRole, Authorization: `Bearer ${serviceRole}` },
  });
  const list = (await listRes.json().catch(() => ({}))) as { users?: Array<{ id: string }> };
  return list.users?.[0]?.id ?? null;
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
  const inviteRes = await fetch(`${config.url}/auth/v1/invite`, {
    method: "POST",
    headers: {
      apikey: config.serviceRole,
      Authorization: `Bearer ${config.serviceRole}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email: normalised }),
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
  const existing = await resolveAuthUserIdByEmail(config.url, config.serviceRole, normalised);
  if (existing) return { authUserId: existing, invited: false };
  throw new ApiException(
    400,
    "invite_failed",
    invited.msg ?? "The invitation could not be sent for this email.",
  );
}