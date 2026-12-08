import { createHmac, timingSafeEqual } from "node:crypto";

const SUBJECT = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_TOKEN_LENGTH = 8192;

/**
 * Verifies Supabase Auth access tokens:
 * - HS256 via legacy JWT secret (operator assurance mint path).
 * - ES256 / RS256 via Supabase JWKS (customer Supabase Auth tokens).
 * Rejects alg:none, unknown algorithms, and signature failures. No insecure fallback.
 */
export interface SupabaseJwtSettings {
  secret: string;
  issuer: string;
  audience: string;
  jwksUrl: string;
}

export interface VerifiedSubject {
  subject: string;
}

const jwksCache = new Map<string, unknown>();

function jwksFor(
  url: string,
  createRemoteJWKSet: (u: URL) => unknown,
): unknown {
  const cached = jwksCache.get(url);
  if (cached) {
    return cached;
  }
  const set = createRemoteJWKSet(new URL(url));
  jwksCache.set(url, set);
  return set;
}

export function readSupabaseJwtSettings(input: {
  secret: string | undefined;
  issuer: string | undefined;
  audience: string | undefined;
  jwksUrl?: string | undefined;
}): SupabaseJwtSettings | null {
  const secret = input.secret?.trim() ?? "";
  const issuer = input.issuer?.trim() ?? "";
  const audience = input.audience?.trim() ?? "";
  if (!issuer || !audience) {
    return null;
  }
  const jwksUrl =
    input.jwksUrl?.trim() ||
    (issuer.endsWith("/") ? `${issuer}.well-known/jwks.json` : `${issuer}/.well-known/jwks.json`);
  if (!secret && !jwksUrl) {
    return null;
  }
  return { secret, issuer, audience, jwksUrl };
}

export async function verifySupabaseAccessToken(
  token: string,
  settings: SupabaseJwtSettings,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): Promise<VerifiedSubject | null> {
  if (!settings.issuer.trim() || !settings.audience.trim()) {
    return null;
  }
  if (token.length === 0 || token.length > MAX_TOKEN_LENGTH) {
    return null;
  }
  const parts = token.split(".");
  if (parts.length !== 3 || parts.some((part) => part.length === 0)) {
    return null;
  }
  const headerAlg = readJwtAlgorithm(token);
  if (!headerAlg) {
    return null;
  }
  if (headerAlg === "HS256") {
    return verifyHs256Token(token, settings, nowSeconds);
  }
  if (headerAlg === "ES256" || headerAlg === "RS256") {
    return verifyJwksToken(token, settings, nowSeconds);
  }
  return null;
}

/** @deprecated Use async verifySupabaseAccessToken. HS256-only synchronous check for unit tests. */
export function verifySupabaseAccessTokenSync(
  token: string,
  settings: SupabaseJwtSettings,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): VerifiedSubject | null {
  return verifyHs256Token(token, settings, nowSeconds);
}

function verifyHs256Token(
  token: string,
  settings: SupabaseJwtSettings,
  nowSeconds: number,
): VerifiedSubject | null {
  if (!settings.secret.trim()) {
    return null;
  }
  const parts = token.split(".");
  let header: Record<string, unknown>;
  let payload: Record<string, unknown>;
  try {
    header = parseObject(parts[0]!);
    payload = parseObject(parts[1]!);
  } catch {
    return null;
  }
  if (header.alg !== "HS256" || header.crit !== undefined) {
    return null;
  }
  const expected = createHmac("sha256", settings.secret).update(`${parts[0]}.${parts[1]}`).digest();
  let actual: Buffer;
  try {
    actual = Buffer.from(parts[2]!, "base64url");
  } catch {
    return null;
  }
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    return null;
  }
  return validateClaims(payload, settings, nowSeconds);
}

async function verifyJwksToken(
  token: string,
  settings: SupabaseJwtSettings,
  nowSeconds: number,
): Promise<VerifiedSubject | null> {
  if (!settings.jwksUrl.trim()) {
    return null;
  }
  try {
    const jose = await import("jose");
    const jwks = jwksFor(settings.jwksUrl, jose.createRemoteJWKSet) as ReturnType<
      typeof jose.createRemoteJWKSet
    >;
    const { payload } = await jose.jwtVerify(token, jwks, {
      issuer: settings.issuer,
      audience: settings.audience,
      algorithms: ["ES256", "RS256"],
      currentDate: new Date(nowSeconds * 1000),
    });
    return validateClaims(payload as Record<string, unknown>, settings, nowSeconds);
  } catch {
    return null;
  }
}

function readJwtAlgorithm(token: string): string | null {
  const [header] = token.split(".");
  if (!header) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(header, "base64url").toString("utf8")) as { alg?: unknown };
    return typeof parsed.alg === "string" ? parsed.alg : null;
  } catch {
    return null;
  }
}

function validateClaims(
  payload: Record<string, unknown>,
  settings: SupabaseJwtSettings,
  nowSeconds: number,
): VerifiedSubject | null {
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
  if (
    payload.nbf !== undefined &&
    (typeof payload.nbf !== "number" || !Number.isFinite(payload.nbf) || payload.nbf > nowSeconds)
  ) {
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