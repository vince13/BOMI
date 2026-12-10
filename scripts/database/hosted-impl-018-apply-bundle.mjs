#!/usr/bin/env node
/**
 * Owner-authorised hosted apply for IMPL-018 migrations 0019/0020/0021.
 * Requires HOSTED_EXECUTION_APPROVED=1 and DATABASE_ADMIN_URL.
 * Optional: SKIP_BACKUP=1 to skip pre-backup (not recommended).
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnvLocal } from "./load-env-local.mjs";

loadEnvLocal();
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

if (process.env.HOSTED_EXECUTION_APPROVED !== "1") {
  console.error("HOSTED_EXECUTION_APPROVED=1 required");
  process.exit(2);
}
if (!process.env.DATABASE_ADMIN_URL?.trim()) {
  console.error("DATABASE_ADMIN_URL required");
  process.exit(2);
}

function run(label, script, extraEnv = {}) {
  console.log(`\n=== ${label} ===`);
  const r = spawnSync(process.execPath, [path.join(root, script)], {
    cwd: root,
    stdio: "inherit",
    env: { ...process.env, ...extraEnv },
  });
  if (r.status !== 0) {
    console.error(JSON.stringify({ event: "apply_bundle_failed", step: label, exit: r.status }));
    process.exit(r.status ?? 1);
  }
}

run("reconcile_preflight", "scripts/database/hosted-impl-018-reconcile.mjs");

if (process.env.SKIP_BACKUP !== "1") {
  run("backup_pre", "scripts/database/hosted-free-backup.mjs", {
    BACKUP_LABEL: process.env.BACKUP_LABEL ?? "pre-impl-018-0019-0021",
  });
}

run("apply_0019", "scripts/database/apply-onboarding-activation-migration.mjs");
run("apply_0020", "scripts/database/apply-tenant-member-provision-migration.mjs");
run("apply_0021", "scripts/database/apply-onboarding-activation-grants-migration.mjs");
run("apply_0022", "scripts/database/apply-provision-membership-0022-fix.mjs");

run("postflight", "scripts/database/hosted-impl-018-postflight.mjs");
run("reconcile_post", "scripts/database/hosted-impl-018-reconcile.mjs");

if (process.env.SKIP_BACKUP !== "1") {
  run("backup_post", "scripts/database/hosted-free-backup.mjs", {
    BACKUP_LABEL: process.env.BACKUP_LABEL_POST ?? "post-impl-018-0019-0021",
  });
}

console.log(JSON.stringify({ event: "impl_018_hosted_apply_bundle_ok" }));