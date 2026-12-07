// Build staging server env from root .env.local (DATABASE_ADMIN_URL + JWT). Do not log secrets.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const localPath = path.join(root, ".env.local");
const text = readFileSync(localPath, "utf8");
const env = {};
for (const line of text.split("\n")) {
  const t = line.trim();
  if (!t || t.startsWith("#")) continue;
  const i = t.indexOf("=");
  if (i < 0) continue;
  const k = t.slice(0, i);
  let v = t.slice(i + 1).trim();
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
    v = v.slice(1, -1);
  }
  env[k] = v;
}

const admin = env.DATABASE_ADMIN_URL;
if (!admin) throw new Error("DATABASE_ADMIN_URL missing in .env.local");

const u = new URL(admin);
const password = env.BOMI_LOGIN_POOLER_PASSWORD?.trim() || u.password;
const host = process.env.SUPABASE_POOLER_HOST ?? "aws-0-eu-west-1.pooler.supabase.com";
const tenant = process.env.SUPABASE_POOLER_TENANT ?? "wadhuazwjgyvdcfceunu";
const port = process.env.SUPABASE_POOLER_APP_PORT ?? "6543";
const loginUser = `bomi_login.${tenant}`;

const pool = new URL(`postgresql://${host}:${port}/postgres`);
pool.username = loginUser;
pool.password = password;
pool.searchParams.set("sslmode", "require");

const out = {
  ...process.env,
  NODE_ENV: "production",
  PORT: process.env.PORT ?? "4000",
  DATABASE_URL_APP: pool.toString(),
  DATABASE_POOL_MAX: process.env.DATABASE_POOL_MAX ?? "5",
  SUPABASE_JWT_SECRET: env.SUPABASE_JWT_SECRET,
  SUPABASE_JWT_ISSUER:
    env.SUPABASE_JWT_ISSUER ?? "https://wadhuazwjgyvdcfceunu.supabase.co/auth/v1",
  SUPABASE_JWT_AUDIENCE: env.SUPABASE_JWT_AUDIENCE ?? "authenticated",
};

if (!out.SUPABASE_JWT_SECRET?.trim()) {
  throw new Error("SUPABASE_JWT_SECRET missing in .env.local (Supabase Dashboard → API → JWT Secret)");
}

console.log(JSON.stringify({ ok: true, database_url_app_set: true, jwt_set: true }));
export { out as stagingServerEnv };