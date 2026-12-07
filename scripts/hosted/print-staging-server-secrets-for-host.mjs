// Emit Fly/Render env lines (values from .env.local). stdout only — do not log.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const text = readFileSync(path.join(root, ".env.local"), "utf8");
const env = {};
for (const line of text.split("\n")) {
  const t = line.trim();
  if (!t || t.startsWith("#")) continue;
  const i = t.indexOf("=");
  if (i < 0) continue;
  let v = t.slice(i + 1).trim();
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
  env[t.slice(0, i)] = v;
}

const admin = env.DATABASE_ADMIN_URL;
if (!admin) throw new Error("DATABASE_ADMIN_URL missing");
const poolPwd = env.BOMI_LOGIN_POOLER_PASSWORD?.trim() || new URL(admin).password;
const host = env.SUPABASE_POOLER_HOST ?? "aws-0-eu-west-1.pooler.supabase.com";
const tenant = env.SUPABASE_POOLER_TENANT ?? "wadhuazwjgyvdcfceunu";
const port = env.SUPABASE_POOLER_APP_PORT ?? "6543";
const pool = new URL(`postgresql://${host}:${port}/postgres`);
pool.username = `bomi_login.${tenant}`;
pool.password = poolPwd;
pool.searchParams.set("sslmode", "require");
pool.searchParams.set("uselibpqcompat", "true");

const lines = [
  `DATABASE_URL_APP=${pool.toString()}`,
  `DATABASE_POOL_MAX=5`,
  `NODE_ENV=production`,
  `PORT=4000`,
  `SUPABASE_JWT_SECRET=${env.SUPABASE_JWT_SECRET ?? ""}`,
  `SUPABASE_JWT_ISSUER=${env.SUPABASE_JWT_ISSUER ?? ""}`,
  `SUPABASE_JWT_AUDIENCE=${env.SUPABASE_JWT_AUDIENCE ?? "authenticated"}`,
];
if (!env.SUPABASE_JWT_SECRET?.trim()) {
  throw new Error("SUPABASE_JWT_SECRET missing in .env.local");
}
process.stdout.write(lines.join("\n") + "\n");