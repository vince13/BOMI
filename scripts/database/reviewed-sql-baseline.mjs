// Shared reviewed SQL baseline (0001–0014 + policies + identity). Option A: privilege-aware role hardening.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

export const REVIEWED_SQL_BASELINE_FILES = [
  "database/migrations/0001_tenant_foundation.sql",
  "database/functions/001_tenant_access.sql",
  "database/migrations/0002_organisation_hierarchy.sql",
  "database/migrations/0003_evidence_audit_foundation.sql",
  "database/migrations/0004_workforce.sql",
  "database/migrations/0005_workflow.sql",
  "database/migrations/0006_grant_administration.sql",
  "database/migrations/0007_finance.sql",
  "database/migrations/0008_procurement_inventory_assets.sql",
  "database/migrations/0009_food_and_beverage.sql",
  "database/migrations/0010_reporting_assurance.sql",
  "database/migrations/0011_ai_intelligence.sql",
  "database/migrations/0012_hospitality.sql",
  "database/migrations/0013_construction.sql",
  "database/migrations/0014_r9_hardening.sql",
  "database/policies/001_rls_tenant_isolation.sql",
  "database/policies/002_organisation_rls.sql",
  "database/policies/003_evidence_audit_rls.sql",
  "database/policies/004_workforce_rls.sql",
  "database/policies/005_workflow_rls.sql",
  "database/policies/006_grant_administration_rls.sql",
  "database/policies/007_finance_rls.sql",
  "database/policies/008_procurement_inventory_assets_rls.sql",
  "database/policies/009_food_and_beverage_rls.sql",
  "database/policies/010_reporting_assurance_rls.sql",
  "database/policies/011_ai_intelligence_rls.sql",
  "database/policies/012_hospitality_rls.sql",
  "database/policies/013_construction_rls.sql",
  "database/policies/014_r9_hardening_rls.sql",
  "database/functions/002_subject_identity.sql",
  "database/functions/003_authorised_tenant_labels.sql",
  "database/roles/002_bomi_login.sql",
];

/** Redundant ALTER ROLE hardening duplicated in CREATE (0001, 002_bomi_login). */
export const SKIPPABLE_ROLE_HARDENING_ALTER = new Set([
  "ALTER ROLE bomi_app NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;",
  "ALTER ROLE bomi_login NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;",
]);

/** PostgreSQL flags expected after CREATE / ALTER hardening in reviewed SQL. */
export const EXPECTED_HARDENED_ROLE_FLAGS = {
  rolcanlogin: false,
  rolsuper: false,
  rolcreatedb: false,
  rolcreaterole: false,
  rolinherit: false,
  rolbypassrls: false,
};

export const ROLES_VERIFIED_AFTER_FILE = {
  "database/migrations/0001_tenant_foundation.sql": ["bomi_app"],
  "database/roles/002_bomi_login.sql": ["bomi_login"],
};

export async function migrationRoleIsSuperuser(client) {
  const r = await client.query(
    "SELECT rolsuper FROM pg_roles WHERE rolname = current_user",
  );
  if (r.rows.length === 0) {
    throw new Error("migration role: current_user not found in pg_roles");
  }
  return r.rows[0].rolsuper === true;
}

export function adaptSqlForMigrationSession(sql, { migrationRoleIsSuperuser: isSuper }) {
  if (isSuper) {
    return sql;
  }
  const lines = sql.split("\n");
  const out = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (SKIPPABLE_ROLE_HARDENING_ALTER.has(trimmed)) {
      out.push(
        `-- skipped redundant ALTER ROLE hardening (non-superuser migration session; verified after apply)`,
      );
      continue;
    }
    out.push(line);
  }
  return out.join("\n");
}

export async function verifyHardenedRoleAttributes(client, rolname) {
  const r = await client.query(
    `SELECT rolname, rolcanlogin, rolsuper, rolcreatedb, rolcreaterole, rolinherit, rolbypassrls
     FROM pg_roles WHERE rolname = $1`,
    [rolname],
  );
  if (r.rows.length === 0) {
    throw new Error(
      `role hardening verify: role "${rolname}" does not exist (CREATE ROLE must run before hardening)`,
    );
  }
  const row = r.rows[0];
  const mismatches = [];
  for (const [col, expected] of Object.entries(EXPECTED_HARDENED_ROLE_FLAGS)) {
    if (row[col] !== expected) {
      mismatches.push(`${col}=${row[col]} expected ${expected}`);
    }
  }
  if (mismatches.length > 0) {
    throw new Error(
      `role hardening verify: "${rolname}" has unexpected attributes: ${mismatches.join(", ")}`,
    );
  }
  return row;
}

export async function applyReviewedSqlBaseline(client, options = {}) {
  const { verbose = false, rootDir = root } = options;
  const isSuper = await migrationRoleIsSuperuser(client);
  if (verbose) {
    console.log(
      `migration session: ${isSuper ? "superuser (execute ALTER ROLE hardening)" : "non-superuser (skip ALTER ROLE; verify attributes)"}`,
    );
  }
  for (const rel of REVIEWED_SQL_BASELINE_FILES) {
    const sql = readFileSync(path.join(rootDir, rel), "utf8");
    const adapted = adaptSqlForMigrationSession(sql, { migrationRoleIsSuperuser: isSuper });
    if (verbose) {
      process.stdout.write(`apply ${rel} ... `);
    }
    await client.query(adapted);
    if (verbose) {
      console.log("ok");
    }
    const roles = ROLES_VERIFIED_AFTER_FILE[rel];
    if (roles) {
      for (const role of roles) {
        await verifyHardenedRoleAttributes(client, role);
      }
    }
  }
}