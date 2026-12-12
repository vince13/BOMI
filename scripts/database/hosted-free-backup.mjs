// Manual pre/post migration backup for Supabase Free (no PITR). Requires pg_dump on PATH + DATABASE_ADMIN_URL.
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnvLocal } from "./load-env-local.mjs";

loadEnvLocal();
const adminUrl = process.env.DATABASE_ADMIN_URL;
if (!adminUrl) throw new Error("DATABASE_ADMIN_URL required");

const label = process.env.BACKUP_LABEL ?? new Date().toISOString().replace(/[:.]/g, "-");
const outDir = process.env.BACKUP_DIR ?? path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../.local/backups");
mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, `bomi-staging-${label}.dump`);

const args = ["--dbname", adminUrl, "-Fc", "-f", outFile, "--no-owner", "--no-acl"];
execFileSync("pg_dump", args, { stdio: "inherit" });
console.log(`hosted-free-backup: wrote ${outFile}`);
console.log("hosted-free-backup: store off-repo; Free tier has no automatic backups");