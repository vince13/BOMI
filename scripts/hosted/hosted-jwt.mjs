import { createHmac } from "node:crypto";

export function mintSupabaseJwt(subject, env = process.env) {
  const secret = env.SUPABASE_JWT_SECRET?.trim();
  if (!secret) throw new Error("SUPABASE_JWT_SECRET required");
  const issuer = env.SUPABASE_JWT_ISSUER ?? "";
  const audience = env.SUPABASE_JWT_AUDIENCE ?? "authenticated";
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(
    JSON.stringify({
      sub: subject,
      iss: issuer,
      aud: audience,
      exp: Math.floor(Date.now() / 1000) + 3600,
    }),
  ).toString("base64url");
  const signature = createHmac("sha256", secret).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${signature}`;
}