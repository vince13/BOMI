import { createHmac, timingSafeEqual } from "node:crypto";

const SUBJECT = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface VerifiedSubject {
  subject: string;
}

/** Checks a Supabase-shaped HMAC token. A missing or invalid token is not an identity. */
export function verifySupabaseAccessToken(
  token: string,
  secret: string,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): VerifiedSubject | null {
  const parts = token.split(".");
  if (parts.length !== 3 || parts.some((part) => part.length === 0)) {
    return null;
  }
  let header: { alg?: unknown };
  let payload: { sub?: unknown; exp?: unknown; nbf?: unknown };
  try {
    header = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8")) as { alg?: unknown };
    payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as {
      sub?: unknown;
      exp?: unknown;
      nbf?: unknown;
    };
  } catch {
    return null;
  }
  if (header.alg !== "HS256") {
    return null;
  }
  const expected = createHmac("sha256", secret).update(`${parts[0]}.${parts[1]}`).digest();
  const actual = Buffer.from(parts[2], "base64url");
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    return null;
  }
  if (typeof payload.sub !== "string" || !SUBJECT.test(payload.sub)) {
    return null;
  }
  if (typeof payload.exp !== "number" || payload.exp <= nowSeconds) {
    return null;
  }
  if (payload.nbf !== undefined && (typeof payload.nbf !== "number" || payload.nbf > nowSeconds)) {
    return null;
  }
  return { subject: payload.sub };
}
