// Apply IMPL-017 onboarding batch only: 0015 → 015 → 0016 → 016 (after baseline through 0014).
// Requires DATABASE_ADMIN_URL. Set HOSTED_EXECUTION_APPROVED=1 to allow apply (safety gate).
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { execFileSync } from "node:child_process";

const { Client } = pg;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const adminUrl = process.env.DATABASE_ADMIN_URL;
const approved = process.env.HOSTED_EXECUTION_APPROVED === "1";

if (!adminUrl) throw new Error("DATABASE_ADMIN_URL required");
if (!approved) {
  throw new Error(
    "HOSTED_EXECUTION_APPROVED=1 required (owner authorised hosted migration execution)",
  );
}

const onboardingFiles = [
  "database/migrations/0015_onboarding_foundation.sql",
  "database/policies/015_onboarding_rls.sql",
  "database/migrations/0016_onboarding_wp02_enforcement.sql",
  "database/policies/016_onboarding_wp02_enforcement_rls.sql",
];

const check = execFileSync(process.execPath, ["scripts/database/hosted-migration-head-check.mjs"], {
  cwd: root,
  encoding: "utf8",
  env: { ...process.env, DATABASE_ADMIN_URL: adminUrl },
});
process.stdout.write(check);
const headLine = check.split("\n").find((l) => l.startsWith("migration_head="));
const head = headLine?.split("=")[1]?.trim();
if (head === "ONBOARDING_THROUGH_0016") {
  console.log("apply-onboarding: already at head ONBOARDING_THROUGH_0016 — skip");
  process.exit(0);
}
if (head !== "BASELINE_THROUGH_0014") {
  throw new Error(
    `refusing apply: expected migration_head=BASELINE_THROUGH_0014, got ${head ?? "unknown"}. Run apply-reviewed-sql-baseline.mjs first or reconcile drift.`,
  );
}

const client = new Client({ connectionString: adminUrl });
await client.connect();
try {
  for (const rel of onboardingFiles) {
    process.stdout.write(`apply ${rel} ... `);
    await client.query(readFileSync(path.join(root, rel), "utf8"));
    console.log("ok");
  }
  console.log("apply-onboarding: PASS");
} finally {
  await client.end();
}