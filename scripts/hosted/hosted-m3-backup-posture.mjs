#!/usr/bin/env node
/** M3.02 — record backup posture (Free tier manual pg_dump; no PITR claim). */
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { loadEnvLocal } from "../database/load-env-local.mjs";

loadEnvLocal();
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const report = {
  event: "m3_backup_posture",
  tier: "supabase_free_assumed",
  pitr: "not_available_on_free",
  manual_pg_dump: { documented: true, path: "npm run db:hosted-free-backup" },
  owner_deferred: ["M3-O-02 RPO/RTO", "M3-O-09 PITR purchase", "M3-O-10 paired R2+DB drill"],
  references: [
    "docs/operations/backup-and-recovery.md",
    "docs/operations/BOMI-BACKUP-RECOVERY-REHEARSAL-001.md",
    "docs/implementation/BOMI-MILESTONE-3-BACKUP-PITR-OPS-NOTE-001.md",
  ],
};

let dumpOk = false;
if (process.env.DATABASE_ADMIN_URL?.trim() && process.env.M3_BACKUP_PROBE !== "0") {
  const r = spawnSync("node", ["scripts/database/hosted-free-backup.mjs"], {
    cwd: root,
    env: { ...process.env, BACKUP_LABEL: "m3-posture-probe" },
    encoding: "utf8",
  });
  dumpOk = r.status === 0;
}
report.manual_pg_dump.probe_ran = Boolean(process.env.DATABASE_ADMIN_URL?.trim());
report.manual_pg_dump.probe_ok = dumpOk;

const localBackups = path.join(root, ".local/backups");
report.local_backup_dir_exists = existsSync(localBackups);

console.log(JSON.stringify(report, null, 2));
process.exit(0);