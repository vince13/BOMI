import { createHmac } from "node:crypto";
import { readSupabaseJwtSettings, verifySupabaseAccessToken, type SupabaseJwtSettings } from "./verify-supabase-jwt";

const secret = "local-test-secret";
const issuer = "https://project-ref.supabase.co/auth/v1";
const audience = "authenticated";
const subject = "44444444-4444-4444-8444-444444444444";
const settings: SupabaseJwtSettings = { secret, issuer, audience };

function sign(payload: Record<string, unknown>, alg = "HS256", key = secret): string {
  const header = Buffer.from(JSON.stringify({ alg, typ: "JWT" })).toString("base64url");
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = createHmac("sha256", key).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${signature}`;
}

function claims(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return { sub: subject, iss: issuer, aud: audience, exp: now + 60, ...overrides };
}

const now = 1_700_000_000;

describe("Supabase access token verification", () => {
  it("accepts a signed unexpired subject with the configured issuer and audience", () => {
    expect(verifySupabaseAccessToken(sign(claims()), settings, now)).toEqual({ subject });
  });

  it("accepts an audience array that contains the configured audience", () => {
    const token = sign(claims({ aud: ["other", audience] }));
    expect(verifySupabaseAccessToken(token, settings, now)).toEqual({ subject });
  });

  it("accepts a past nbf and a missing nbf", () => {
    expect(verifySupabaseAccessToken(sign(claims({ nbf: now - 10 })), settings, now)).toEqual({ subject });
    expect(verifySupabaseAccessToken(sign(claims()), settings, now)).toEqual({ subject });
  });

  it("rejects a bad signature, an altered payload, and a different secret", () => {
    expect(verifySupabaseAccessToken(sign(claims(), "HS256", "other-secret"), settings, now)).toBeNull();
    const [header, body, signature] = sign(claims()).split(".");
    const altered = Buffer.from(JSON.stringify(claims({ sub: subject })), "utf8").toString("base64url");
    expect(verifySupabaseAccessToken(`${header}.${altered}x.${signature}`, settings, now)).toBeNull();
    expect(body).not.toBe("");
  });

  it("rejects unsupported algorithms, including none", () => {
    expect(verifySupabaseAccessToken(sign(claims(), "none"), settings, now)).toBeNull();
    expect(verifySupabaseAccessToken(sign(claims(), "RS256"), settings, now)).toBeNull();
    expect(verifySupabaseAccessToken(sign(claims(), "HS384"), settings, now)).toBeNull();
  });

  it("rejects a missing, wrong, or non-string issuer", () => {
    const withoutIssuer = claims();
    delete withoutIssuer.iss;
    expect(verifySupabaseAccessToken(sign(withoutIssuer), settings, now)).toBeNull();
    expect(verifySupabaseAccessToken(sign(claims({ iss: "https://other.example/auth/v1" })), settings, now)).toBeNull();
    expect(verifySupabaseAccessToken(sign(claims({ iss: 1 })), settings, now)).toBeNull();
  });

  it("rejects a missing, wrong, empty, or mixed audience", () => {
    const withoutAudience = claims();
    delete withoutAudience.aud;
    expect(verifySupabaseAccessToken(sign(withoutAudience), settings, now)).toBeNull();
    expect(verifySupabaseAccessToken(sign(claims({ aud: "anon" })), settings, now)).toBeNull();
    expect(verifySupabaseAccessToken(sign(claims({ aud: [] })), settings, now)).toBeNull();
    expect(verifySupabaseAccessToken(sign(claims({ aud: [audience, 1] })), settings, now)).toBeNull();
    expect(verifySupabaseAccessToken(sign(claims({ aud: 1 })), settings, now)).toBeNull();
  });

  it("rejects expiry and not-before failures and invalid claim types", () => {
    expect(verifySupabaseAccessToken(sign(claims({ exp: now - 1 })), settings, now)).toBeNull();
    expect(verifySupabaseAccessToken(sign(claims({ exp: now })), settings, now)).toBeNull();
    const withoutExp = claims();
    delete withoutExp.exp;
    expect(verifySupabaseAccessToken(sign(withoutExp), settings, now)).toBeNull();
    expect(verifySupabaseAccessToken(sign(claims({ exp: "1700000060" })), settings, now)).toBeNull();
    expect(verifySupabaseAccessToken(sign(claims({ nbf: now + 30 })), settings, now)).toBeNull();
    expect(verifySupabaseAccessToken(sign(claims({ nbf: "1700000000" })), settings, now)).toBeNull();
    expect(verifySupabaseAccessToken(sign(claims({ sub: "not-a-uuid" })), settings, now)).toBeNull();
    expect(verifySupabaseAccessToken(sign(claims({ sub: 12 })), settings, now)).toBeNull();
  });

  it("rejects malformed segments and blank configuration", () => {
    expect(verifySupabaseAccessToken("not-a-token", settings, now)).toBeNull();
    expect(verifySupabaseAccessToken("a.b.", settings, now)).toBeNull();
    expect(verifySupabaseAccessToken("a.b.c.d", settings, now)).toBeNull();
    expect(verifySupabaseAccessToken(sign(claims()), { secret: " ", issuer, audience }, now)).toBeNull();
    expect(verifySupabaseAccessToken(sign(claims()), { secret, issuer: "", audience }, now)).toBeNull();
    expect(verifySupabaseAccessToken(sign(claims()), { secret, issuer, audience: " " }, now)).toBeNull();
  });

  it("fails closed when any required setting is missing", () => {
    expect(readSupabaseJwtSettings({ secret: " ", issuer, audience })).toBeNull();
    expect(readSupabaseJwtSettings({ secret, issuer: undefined, audience })).toBeNull();
    expect(readSupabaseJwtSettings({ secret, issuer, audience: "" })).toBeNull();
    expect(readSupabaseJwtSettings({ secret, issuer, audience })).toEqual(settings);
  });
});
