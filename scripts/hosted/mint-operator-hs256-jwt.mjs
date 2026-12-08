#!/usr/bin/env node
// Mint a short-lived HS256 operator JWT for staging/production assurance (ADR-004 interim).
// Reads SUPABASE_JWT_SECRET, SUPABASE_JWT_ISSUER, SUPABASE_JWT_AUDIENCE from env. Never logs the secret.
import { createHmac } from "node:crypto";

const secret = process.env.SUPABASE_JWT_SECRET?.trim();
const issuer =
  process.env.SUPABASE_JWT_ISSUER?.trim() ?? "https://wadhuazwjgyvdcfceunu.supabase.co/auth/v1";
const audience = process.env.SUPABASE_JWT_AUDIENCE?.trim() ?? "authenticated";
const sub = process.argv[2] ?? process.env.HOSTED_SEED_SUBJECT_SUB;
const ttlSec = Number(process.env.JWT_TTL_SECONDS ?? 3600);

if (!secret) {
  console.error("SUPABASE_JWT_SECRET is required.");
  process.exit(1);
}
if (!sub || !/^[0-9a-f-]{36}$/i.test(sub)) {
  console.error("Usage: node mint-operator-hs256-jwt.mjs <subject-uuid>");
  process.exit(1);
}

const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
const exp = Math.floor(Date.now() / 1000) + ttlSec;
const body = Buffer.from(JSON.stringify({ sub, iss: issuer, aud: audience, exp })).toString(
  "base64url",
);
const sig = createHmac("sha256", secret).update(`${header}.${body}`).digest("base64url");
const token = `${header}.${body}.${sig}`;

console.log(`subject=${sub}`);
console.log(`issuer=${issuer}`);
console.log(`audience=${audience}`);
console.log(`exp_utc=${new Date(exp * 1000).toISOString()}`);
console.log(`token=${token}`);