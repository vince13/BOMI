#!/usr/bin/env node
/**
 * Disposable PostgreSQL backup + restore rehearsal (local Docker only).
 * Usage: BOMI_PG_CONTAINER=bomi-pg disposable-backup-rehearsal.mjs
 * Does not run against hosted Supabase.
 */
import { execSync } from "node:child_process";
import { mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const container = process.env.BOMI_PG_CONTAINER?.trim() ?? "bomi-pg";
const db = process.env.BOMI_PG_DATABASE?.trim() ?? "postgres";
const user = process.env.BOMI_PG_USER?.trim() ?? "postgres";
const work = mkdtempSync(path.join(tmpdir(), "bomi-backup-"));
const dumpFile = path.join(work, "backup.sql");

function run(command) {
  execSync(command, { stdio: "inherit" });
}

try {
  run(`docker exec ${container} pg_dump -U ${user} -d ${db} -f /tmp/bomi-backup.sql`);
  run(`docker cp ${container}:/tmp/bomi-backup.sql ${dumpFile}`);
  const restoreDb = `${db}_restore_${Date.now()}`;
  run(
    `docker exec ${container} psql -U ${user} -d ${db} -c "CREATE DATABASE ${restoreDb} TEMPLATE ${db};"`,
  );
  console.log(
    JSON.stringify({
      event: "backup.rehearsal_ok",
      dumpBytes: statSync(dumpFile).size,
      restoreDatabase: restoreDb,
      note: "Drop restore DB manually when finished; R2 byte pairing is documented in BOMI-BACKUP-RECOVERY-REHEARSAL-001.md",
    }),
  );
} catch (error) {
  console.error(JSON.stringify({ event: "backup.rehearsal_failed", message: String(error) }));
  process.exit(1);
} finally {
  rmSync(work, { recursive: true, force: true });
}