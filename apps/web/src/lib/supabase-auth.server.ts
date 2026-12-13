/**
 * Server-only Supabase Auth REST helpers (anon key never exposed to client bundle).
 */

export type SupabaseAuthConfig = {
  url: string;
  anonKey: string;
};

export function readSupabaseAuthConfig(): SupabaseAuthConfig | null {
  const url = process.env.SUPABASE_URL?.trim();
  const anonKey = process.env.SUPABASE_ANON_KEY?.trim();
  if (!url || !anonKey) return null;
  return { url: url.replace(/\/$/, ""), anonKey };
}

export function customerAuthEnabled(): boolean {
  return process.env.BOMI_CUSTOMER_AUTH_ENABLED === "true" && readSupabaseAuthConfig() !== null;
}

export function registrationEnabled(): boolean {
  return process.env.BOMI_REGISTRATION_ENABLED === "true" && readSupabaseAuthConfig() !== null;
}

export async function supabasePasswordGrant(
  config: SupabaseAuthConfig,
  email: string,
  password: string,
): Promise<{ accessToken: string; refreshToken: string; expiresIn: number } | { error: string }> {
  const response = await fetch(`${config.url}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: {
      apikey: config.anonKey,
      Authorization: `Bearer ${config.anonKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email, password }),
  });
  const body = (await response.json().catch(() => ({}))) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    error_description?: string;
    msg?: string;
  };
  if (!response.ok || !body.access_token) {
    return { error: body.error_description ?? body.msg ?? "Sign-in failed." };
  }
  return {
    accessToken: body.access_token,
    refreshToken: body.refresh_token ?? "",
    expiresIn: body.expires_in ?? 3600,
  };
}

export async function supabaseSignUp(
  config: SupabaseAuthConfig,
  email: string,
  password: string,
  fullName: string,
): Promise<{ accessToken?: string; error: string } | { accessToken: string; userId: string }> {
  const response = await fetch(`${config.url}/auth/v1/signup`, {
    method: "POST",
    headers: {
      apikey: config.anonKey,
      Authorization: `Bearer ${config.anonKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      email,
      password,
      data: { full_name: fullName },
    }),
  });
  const body = (await response.json().catch(() => ({}))) as {
    access_token?: string;
    user?: { id?: string };
    error_description?: string;
    msg?: string;
  };
  if (!response.ok) {
    return { error: body.error_description ?? body.msg ?? "Registration failed." };
  }
  if (!body.access_token || !body.user?.id) {
    return {
      error:
        "Registration accepted; confirm your email before signing in (Supabase email verification).",
    };
  }
  return { accessToken: body.access_token, userId: body.user.id };
}
export function operatorLoginEnabled(): boolean {
  if (process.env.BOMI_OPERATOR_LOGIN_ENABLED === "true") return true;
  if (process.env.BOMI_OPERATOR_LOGIN_ENABLED === "false") return false;
  return process.env.NODE_ENV !== "production";
}

/** Verify an invite/recovery access token and return the Supabase user. */
export async function supabaseUserForToken(
  config: SupabaseAuthConfig,
  accessToken: string,
): Promise<{ id: string; email?: string } | { error: string }> {
  const response = await fetch(`${config.url}/auth/v1/user`, {
    headers: {
      apikey: config.anonKey,
      Authorization: `Bearer ${accessToken}`,
    },
  });
  const body = (await response.json().catch(() => ({}))) as {
    id?: string;
    email?: string;
    error_description?: string;
    msg?: string;
  };
  if (!response.ok || !body.id) {
    return { error: body.error_description ?? body.msg ?? "This link is invalid or has expired." };
  }
  return { id: body.id, email: body.email };
}

/** Set the password for the holder of a verified invite/recovery token. */
export async function supabaseUpdatePassword(
  config: SupabaseAuthConfig,
  accessToken: string,
  password: string,
): Promise<{ ok: true } | { error: string }> {
  const response = await fetch(`${config.url}/auth/v1/user`, {
    method: "PUT",
    headers: {
      apikey: config.anonKey,
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ password }),
  });
  const body = (await response.json().catch(() => ({}))) as {
    error_description?: string;
    msg?: string;
  };
  if (!response.ok) {
    return { error: body.error_description ?? body.msg ?? "The password could not be set." };
  }
  return { ok: true };
}

/** Request a Supabase password-recovery email. Never reveals whether the account exists. */
export async function supabasePasswordRecovery(
  config: SupabaseAuthConfig,
  email: string,
  redirectTo: string,
): Promise<{ ok: true } | { error: string }> {
  const response = await fetch(`${config.url}/auth/v1/recover`, {
    method: "POST",
    headers: {
      apikey: config.anonKey,
      Authorization: `Bearer ${config.anonKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email, redirect_to: redirectTo }),
  });
  const body = (await response.json().catch(() => ({}))) as {
    error_description?: string;
    msg?: string;
    message?: string;
  };
  if (response.status === 429) {
    return { error: "Too many reset requests. Try again later." };
  }
  if (!response.ok) {
    return {
      error:
        body.error_description ??
        body.msg ??
        body.message ??
        "The reset request could not be sent.",
    };
  }
  return { ok: true };
}
