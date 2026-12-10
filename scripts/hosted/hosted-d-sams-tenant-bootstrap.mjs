#!/usr/bin/env node
/**
 * Create D Sams tenant row + bootstrap accounts (admin SQL). No invented legal name.
 * Requires: DATABASE_ADMIN_URL, HOSTED_DSAMS_LEGAL_NAME, HOSTED_DSAMS_TENANT_PROVISION_APPROVED=1
 */
import { randomUUID } from "node:crypto";
import { writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal, pgSslOption } from "../database/load-env-local.mjs";
import { G_C4_TENANT } from "../database/g-c4-postflight.mjs";
import { PILOT } from "./hosted-impl-018-pilot-ids.mjs";

loadEnvLocal();

const legalName = process.env.HOSTED_DSAMS_LEGAL_NAME?.trim();
if (!legalName) {
  console.error(JSON.stringify({ event: "deferred", dependency: "O-02", need: "HOSTED_DSAMS_LEGAL_NAME" }));
  process.exit(3);
}
if (process.env.HOSTED_DSAMS_TENANT_PROVISION_APPROVED !== "1") {
  console.error(JSON.stringify({ event: "deferred", dependency: "O-11" }));
  process.exit(3);
}

const tenantId = process.env.HOSTED_DSAMS_TENANT?.trim() || randomUUID();
if (tenantId === G_C4_TENANT || tenantId === PILOT.tenantId) {
  console.error("tenant id collides with assurance or pilot");
  process.exit(2);
}

const adminUrl = process.env.DATABASE_ADMIN_URL?.trim();
if (!adminUrl) {
  console.error("DATABASE_ADMIN_URL required");
  process.exit(2);
}

const submitterUserId = process.env.HOSTED_DSAMS_SUBMITTER_USER_ID?.trim() || randomUUID();
const submitterSubject = process.env.HOSTED_DSAMS_SUBMITTER_SUBJECT?.trim() || randomUUID();
const operatorUserId = process.env.HOSTED_DSAMS_OPERATOR_USER_ID?.trim() || randomUUID();
const operatorSubject = process.env.HOSTED_DSAMS_OPERATOR_SUBJECT?.trim() || randomUUID();
const adminUserId = process.env.HOSTED_DSAMS_ADMIN_USER_ACCOUNT_ID?.trim() || submitterUserId;
const adminSubject = process.env.HOSTED_DSAMS_ADMIN_SUBJECT?.trim() || submitterSubject;

const client = new pg.Client({ connectionString: adminUrl, ssl: pgSslOption() });
await client.connect();

try {
  await client.query("BEGIN");
  await client.query("SET session_replication_role = replica");
  await client.query(
    `INSERT INTO tenants (id, legal_name, status) VALUES ($1::uuid, $2, 'active')
     ON CONFLICT (id) DO UPDATE SET legal_name = EXCLUDED.legal_name, status = 'active'`,
    [tenantId, legalName],
  );
  for (const [uid, sub] of [
    [submitterUserId, submitterSubject],
    [operatorUserId, operatorSubject],
    ...(adminUserId !== submitterUserId ? [[adminUserId, adminSubject]] : []),
  ]) {
    await client.query(
      `INSERT INTO user_accounts (id, supabase_user_id, status) VALUES ($1::uuid, $2::uuid, 'active')
       ON CONFLICT (id) DO UPDATE SET status = 'active'`,
      [uid, sub],
    );
    await client.query(
      `INSERT INTO tenant_memberships (tenant_id, user_account_id, status) VALUES ($1::uuid, $2::uuid, 'active')
       ON CONFLICT (tenant_id, user_account_id) DO UPDATE SET status = 'active'`,
      [tenantId, uid],
    );
  }
  await client.query(`SELECT bomi.bootstrap_grant_administrator($1::uuid, $2::uuid, 'tenant', NULL)`, [
    tenantId,
    operatorUserId,
  ]);
  for (const [actor, code] of [
    [submitterUserId, "workflow.submit"],
    [operatorUserId, "workflow.approve"],
  ]) {
    await client.query(
      `INSERT INTO workflow_permission_grants (
         tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id
       )
       SELECT $1::uuid, $2::uuid, p.id, 'tenant', NULL, 'active', $2::uuid FROM permissions p WHERE p.code = $3
         AND NOT EXISTS (
           SELECT 1 FROM workflow_permission_grants g
            WHERE g.tenant_id = $1::uuid AND g.actor_user_account_id = $2::uuid AND g.permission_id = p.id
              AND g.scope_type = 'tenant' AND g.scope_id IS NULL AND g.status = 'active'
         )`,
      [tenantId, actor, code],
    );
  }
  await client.query("SET session_replication_role = origin");
  await client.query("COMMIT");

  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
  const stateDir = path.join(root, ".local");
  mkdirSync(stateDir, { recursive: true });
  const state = {
    tenantId,
    legalName,
    submitterUserId,
    submitterSubject,
    operatorUserId,
    operatorSubject,
    adminUserAccountId: adminUserId,
    createdAt: new Date().toISOString(),
  };
  const statePath = path.join(stateDir, "d-sams-provision-state.json");
  writeFileSync(statePath, JSON.stringify(state, null, 2));

  console.log(JSON.stringify({ event: "dsams_tenant_bootstrap_ok", tenantId, statePath }));
} catch (e) {
  await client.query("ROLLBACK").catch(() => undefined);
  throw e;
} finally {
  await client.end();
}