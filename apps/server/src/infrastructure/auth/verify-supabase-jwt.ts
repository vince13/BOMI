import { createHmac, timingSafeEqual } from "node:crypto";

const SUBJECT = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_TOKEN_LENGTH = 8192;

/**
 * Supabase Auth access tokens signed with the project's legacy JWT secret.
 * This checks HS256 only. It does not fetch JWKS and does not accept RS256/ES256.
 * Asymmetric signing keys would be a separate owner decision.
 */
export interface SupabaseJwtSettings {
  secret: string;
  issuer: string;
  audience: string;
}

export interface VerifiedSubject {
  subject: string;
}

export function readSupabaseJwtSettings(input: {
  secret: string | undefined;
  issuer: string | undefined;
  audience: string | undefined;
}): SupabaseJwtSettings | null {
  const secret = input.secret?.trim() ?? "";
  const issuer = input.issuer?.trim() ?? "";
  const audience = input.audience?.trim() ?? "";
  if (!secret || !issuer || !audience) {
    return null;
  }
  return { secret, issuer, audience };
}

/** A missing or invalid token is not an identity. Configuration values come from the caller, not from the token. */
export function verifySupabaseAccessToken(
  token: string,
  settings: SupabaseJwtSettings,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): VerifiedSubject | null {
  if (!settings.secret.trim() || !settings.issuer.trim() || !settings.audience.trim()) {
    return null;
  }
  if (token.length === 0 || token.length > MAX_TOKEN_LENGTH) {
    return null;
  }
  const parts = token.split(".");
  if (parts.length !== 3 || parts.some((part) => part.length === 0)) {
    return null;
  }
  let header: Record<string, unknown>;
  let payload: Record<string, unknown>;
  try {
    header = parseObject(parts[0]);
    payload = parseObject(parts[1]);
  } catch {
    return null;
  }
  if (header.alg !== "HS256" || header.crit !== undefined) {
    return null;
  }
  const expected = createHmac("sha256", settings.secret).update(`${parts[0]}.${parts[1]}`).digest();
  let actual: Buffer;
  try {
    actual = Buffer.from(parts[2], "base64url");
  } catch {
    return null;
  }
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    return null;
  }
  if (typeof payload.sub !== "string" || !SUBJECT.test(payload.sub)) {
    return null;
  }
  if (payload.iss !== settings.issuer) {
    return null;
  }
  if (!audienceMatches(payload.aud, settings.audience)) {
    return null;
  }
  if (typeof payload.exp !== "number" || !Number.isFinite(payload.exp) || payload.exp <= nowSeconds) {
    return null;
  }
  if (payload.nbf !== undefined && (typeof payload.nbf !== "number" || !Number.isFinite(payload.nbf) || payload.nbf > nowSeconds)) {
    return null;
  }
  return { subject: payload.sub };
}

function parseObject(segment: string): Record<string, unknown> {
  const value: unknown = JSON.parse(Buffer.from(segment, "base64url").toString("utf8"));
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("malformed");
  }
  return value as Record<string, unknown>;
}

function audienceMatches(audience: unknown, expected: string): boolean {
  if (typeof audience === "string") {
    return audience === expected;
  }
  if (!Array.isArray(audience) || audience.length === 0) {
    return false;
  }
  if (!audience.every((entry) => typeof entry === "string")) {
    return false;
  }
  return audience.includes(expected);
}
