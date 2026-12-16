import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

/** Load .env.local without overwriting already-set process.env. Never logs values. */
export function loadEnvLocal() {
  const file = path.join(root, ".env.local");
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const i = t.indexOf("=");
    if (i < 1) continue;
    const key = t.slice(0, i);
    if (process.env[key]?.trim()) continue;
    let v = t.slice(i + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    process.env[key] = v;
  }
}

/**
 * Optional local/CI bypass for Supabase pooler TLS chain issues.
 * **Not used on Render** — production/staging services use `sslmode=require` on the
 * connection string and do not set this variable (certificate verification remains on).
 */
export function pgSslOption() {
  return process.env.SUPABASE_POOLER_SSL_NO_VERIFY === "1"
    ? { rejectUnauthorized: false }
    : undefined;
}

/** Normalise Supabase pooler URLs for the `pg` driver (libpq compatibility). */
export function poolerPgClientOptions(connectionString) {
  const url = new URL(connectionString.trim().replace(/^postgresql:/, "postgres:"));
  if (!url.searchParams.has("sslmode")) {
    url.searchParams.set("sslmode", "require");
  }
  url.searchParams.set("uselibpqcompat", "true");
  const normalized = url.toString().replace(/^postgres:/, "postgresql:");
  const ssl = pgSslOption();
  return { connectionString: normalized, ssl };
}