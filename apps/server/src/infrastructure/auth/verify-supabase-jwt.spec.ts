import { createHmac } from "node:crypto";
import { verifySupabaseAccessToken } from "./verify-supabase-jwt";

const secret = "local-test-secret";
const subject = "44444444-4444-4444-8444-444444444444";

function sign(payload: Record<string, unknown>, alg = "HS256", key = secret): string {
  const header = Buffer.from(JSON.stringify({ alg, typ: "JWT" })).toString("base64url");
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = createHmac("sha256", key).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${signature}`;
}

describe("Supabase access token verification", () => {
  const now = 1_700_000_000;

  it("accepts a signed unexpired subject", () => {
    const token = sign({ sub: subject, exp: now + 60 });
    expect(verifySupabaseAccessToken(token, secret, now)).toEqual({ subject });
  });

  it("rejects a bad signature, an expired token, alg none, and a non-uuid subject", () => {
    expect(verifySupabaseAccessToken(sign({ sub: subject, exp: now + 60 }, "HS256", "other"), secret, now)).toBeNull();
    expect(verifySupabaseAccessToken(sign({ sub: subject, exp: now - 1 }), secret, now)).toBeNull();
    const none = sign({ sub: subject, exp: now + 60 }, "none");
    expect(verifySupabaseAccessToken(none, secret, now)).toBeNull();
    expect(verifySupabaseAccessToken(sign({ sub: "not-a-uuid", exp: now + 60 }), secret, now)).toBeNull();
  });

  it("does not include the secret when the token is malformed", () => {
    expect(verifySupabaseAccessToken("not-a-token", secret, now)).toBeNull();
  });
});
