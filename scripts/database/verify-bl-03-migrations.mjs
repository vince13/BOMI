#!/usr/bin/env node
/**
 * BL-03 migration verification on disposable PostgreSQL 16 and 17.
 *
 * For each engine:
 * 1. Apply the complete pre-0098 BL-03 disposable schema (including notification,
 *    recruitment business-settings, and AI provider infrastructure objects).
 * 2. Apply 0098 inside BEGIN / ROLLBACK and verify no BL-03 objects/changes remain.
 * 3. Apply 0098 inside BEGIN / COMMIT and verify objects, constraints, grants,
 *    function ownership/ACLs, lifecycle worker filters, and FORCE RLS.
 * 4. Re-apply 0098 on top of itself and verify idempotent state (no duplicate
 *    permission rows and unchanged ownership/ACLs).
 *
 * Never connects to a hosted database. Only local disposable Docker containers.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { BL_03_MIGRATION, BL_03_SCHEMA_FILES_WITHOUT_0098 } from "./bl-03-disposable-schema.mjs";

const { Client } = pg;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const migrationSql = readFileSync(path.join(root, BL_03_MIGRATION), "utf8");

const results = [];
const record = (ok, name, extra = "") => {
  results.push({ ok: Boolean(ok), name, extra });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${extra ? `: ${extra}` : ""}`);
};

function docker(args) {
  return execFileSync("docker", args, { stdio: "pipe", encoding: "utf8" });
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitForDatabase(url, label) {
  for (let attempt = 1; attempt <= 45; attempt += 1) {
    const client = new Client({ connectionString: url, connectionTimeoutMillis: 2000 });
    try {
      await client.connect();
      await client.query("SELECT 1");
      await client.end();
      return;
    } catch {
      await client.end().catch(() => undefined);
      await sleep(500);
    }
  }
  throw new Error(`PostgreSQL did not become ready for ${label}`);
}

async function verifyVersion(version) {
  const container = `bomi-bl-03-migrations-pg${version}`;
  const port = version === "16" ? 54339 : 54340;
  const databaseName = `bomi_bl03_mig_pg${version}`;
  const adminUrl = `postgresql://postgres@127.0.0.1:${port}/postgres`;
  const databaseUrl = `postgresql://postgres@127.0.0.1:${port}/${databaseName}`;
  const image = `postgres:${version}-alpine`;

  try {
    docker(["rm", "-f", container]);
  } catch {
    // ignore
  }
  docker([
    "run",
    "-d",
    "--name",
    container,
    "-e",
    "POSTGRES_HOST_AUTH_METHOD=trust",
    "-p",
    `127.0.0.1:${port}:5432`,
    image,
  ]);

  try {
    await waitForDatabase(adminUrl, image);
    const admin = new Client({ connectionString: adminUrl });
    await admin.connect();
    await admin.query(`CREATE DATABASE ${databaseName}`);
    await admin.end();

    const client = new Client({ connectionString: databaseUrl });
    await client.connect();
    try {
      const serverVersion = (await client.query("SHOW server_version")).rows[0]?.server_version;
      console.log(`\n=== PostgreSQL ${version} (${serverVersion}) ===`);

      for (const file of BL_03_SCHEMA_FILES_WITHOUT_0098) {
        await client.query(readFileSync(path.join(root, file), "utf8"));
      }
      record(
        true,
        `PG ${version} pre-0098 schema applied`,
        `${BL_03_SCHEMA_FILES_WITHOUT_0098.length} files`,
      );

      const permissionCountBefore = Number(
        (await client.query("SELECT count(*)::int AS count FROM public.permissions")).rows[0]
          ?.count,
      );

      const preState = await lifecycleState(client);
      record(
        preState.noBl03Objects &&
          preState.businessStatusConstraintAllowsSuspended === false &&
          preState.notificationClaimHasLifecycleFilter === false &&
          preState.aiClaimHasLifecycleFilter === false &&
          preState.authorisedTenantLabelsHasRecovery === false,
        `PG ${version} pre-0098 state is expected`,
      );

      // 1. Atomic rollback check.
      await client.query("BEGIN");
      try {
        await client.query(migrationSql);
      } finally {
        await client.query("ROLLBACK");
      }
      const afterRollback = await lifecycleState(client);
      const permissionCountAfterRollback = Number(
        (await client.query("SELECT count(*)::int AS count FROM public.permissions")).rows[0]
          ?.count,
      );
      record(
        afterRollback.noBl03Objects &&
          afterRollback.businessStatusConstraintAllowsSuspended === false &&
          afterRollback.notificationClaimHasLifecycleFilter === false &&
          afterRollback.aiClaimHasLifecycleFilter === false &&
          afterRollback.authorisedTenantLabelsHasRecovery === false &&
          afterRollback.businessStatusConstraintDefinition ===
            preState.businessStatusConstraintDefinition &&
          permissionCountAfterRollback === permissionCountBefore,
        `PG ${version} 0098 BEGIN/ROLLBACK clean`,
      );

      // 2. Atomic apply check.
      await client.query("BEGIN");
      try {
        await client.query(migrationSql);
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK").catch(() => undefined);
        throw error;
      }
      const afterApply = await lifecycleState(client);
      const appliedPermissions = Number(
        (await client.query("SELECT count(*)::int AS count FROM public.permissions")).rows[0]
          ?.count,
      );
      record(
        afterApply.noBl03Objects === false &&
          afterApply.businessStatusConstraintAllowsSuspended === true &&
          afterApply.notificationClaimHasLifecycleFilter === true &&
          afterApply.aiClaimHasLifecycleFilter === true &&
          afterApply.authorisedTenantLabelsHasRecovery === true &&
          appliedPermissions === permissionCountBefore,
        `PG ${version} 0098 BEGIN/COMMIT clean`,
      );

      const privilegeState = await privilegeAndOwnershipState(client);
      record(
        privilegeState.transitionGrantsOk &&
          privilegeState.helperPrivilegesOk &&
          privilegeState.notificationOwnerOk &&
          privilegeState.notificationWorkerAclOk &&
          privilegeState.aiOwnerOk &&
          privilegeState.aiWorkerAclOk &&
          privilegeState.forceRlsOk,
        `PG ${version} 0098 ownership, ACLs and FORCE RLS`,
        JSON.stringify(privilegeState.failures),
      );

      // 3. Idempotent reapply.
      await client.query(migrationSql);
      const afterReapply = await lifecycleState(client);
      const privilegeAfterReapply = await privilegeAndOwnershipState(client);
      const reappliedPermissions = Number(
        (await client.query("SELECT count(*)::int AS count FROM public.permissions")).rows[0]
          ?.count,
      );
      record(
        afterReapply.noBl03Objects === false &&
          afterReapply.businessStatusConstraintAllowsSuspended === true &&
          afterReapply.notificationClaimHasLifecycleFilter === true &&
          afterReapply.aiClaimHasLifecycleFilter === true &&
          afterReapply.authorisedTenantLabelsHasRecovery === true &&
          reappliedPermissions === permissionCountBefore &&
          JSON.stringify(privilegeAfterReapply) === JSON.stringify(privilegeState),
        `PG ${version} 0098 idempotent reapply clean`,
      );
    } finally {
      await client.end().catch(() => undefined);
    }
  } finally {
    try {
      docker(["rm", "-f", container]);
    } catch {
      // ignore
    }
  }
}

async function lifecycleState(client) {
  const objectRow = (
    await client.query(
      `SELECT
         to_regprocedure('bomi.transition_business_lifecycle_status(uuid,text,text)') IS NULL AS no_business_transition,
         to_regprocedure('bomi.transition_tenant_lifecycle_status(text,text)') IS NULL AS no_tenant_transition,
         to_regprocedure('bomi.business_lifecycle_impact_counts(uuid)') IS NULL AS no_business_preview,
         to_regprocedure('bomi.tenant_lifecycle_impact_counts()') IS NULL AS no_tenant_preview,
         to_regprocedure('bomi.storefront_hierarchy_active(uuid)') IS NULL AS no_storefront_gate,
         to_regprocedure('bomi.organisation_lifecycle_scope_active(uuid,text,uuid)') IS NULL AS no_scope_gate,
         to_regprocedure('bomi.user_has_tenant_root_lifecycle_authority(uuid,uuid)') IS NULL AS no_authority_helper,
         to_regprocedure('bomi.current_actor_may_manage_lifecycle()') IS NULL AS no_actor_lifecycle`,
    )
  ).rows[0];
  const noBl03Objects =
    objectRow.no_business_transition &&
    objectRow.no_tenant_transition &&
    objectRow.no_business_preview &&
    objectRow.no_tenant_preview &&
    objectRow.no_storefront_gate &&
    objectRow.no_scope_gate &&
    objectRow.no_authority_helper &&
    objectRow.no_actor_lifecycle;

  const constraintDefs = (
    await client.query(
      `SELECT pg_get_constraintdef(c.oid) AS def
         FROM pg_constraint AS c
         JOIN pg_class AS r ON r.oid = c.conrelid
         JOIN pg_namespace AS n ON n.oid = r.relnamespace
        WHERE n.nspname = 'public'
          AND r.relname = 'businesses'
          AND c.contype = 'c'
          AND pg_get_constraintdef(c.oid) ~* '\\mstatus\\M'
        ORDER BY c.conname`,
    )
  ).rows.map((row) => row.def);
  const businessStatusConstraintDefinition = constraintDefs.join(" | ");
  const businessStatusConstraintAllowsSuspended = /'suspended'/.test(
    businessStatusConstraintDefinition,
  );

  const notificationDef = await functionDefinition(
    client,
    "bomi.notification_claim_due(integer,integer)",
  );
  const aiDef = await functionDefinition(client, "bomi.claim_ai_task_run(text,integer)");
  const labelsDef = await functionDefinition(client, "bomi.authorised_tenant_labels(uuid)");

  return {
    noBl03Objects,
    businessStatusConstraintDefinition,
    businessStatusConstraintAllowsSuspended,
    notificationClaimHasLifecycleFilter: /organisation_lifecycle_scope_active/.test(
      notificationDef,
    ),
    aiClaimHasLifecycleFilter: /organisation_lifecycle_scope_active/.test(aiDef),
    authorisedTenantLabelsHasRecovery: /user_has_tenant_root_lifecycle_authority/.test(labelsDef),
  };
}

async function functionDefinition(client, signature) {
  const result = await client.query(`SELECT pg_get_functiondef($1::regprocedure) AS def`, [
    signature,
  ]);
  return result.rows[0]?.def ?? "";
}

async function privilegeAndOwnershipState(client) {
  const failures = [];

  const fnPrivs = (
    await client.query(
      `SELECT
         has_function_privilege('bomi_app','bomi.transition_business_lifecycle_status(uuid,text,text)','EXECUTE') AS biz_transition_app,
         has_function_privilege('public','bomi.transition_business_lifecycle_status(uuid,text,text)','EXECUTE') AS biz_transition_public,
         has_function_privilege('bomi_app','bomi.transition_tenant_lifecycle_status(text,text)','EXECUTE') AS tenant_transition_app,
         has_function_privilege('public','bomi.transition_tenant_lifecycle_status(text,text)','EXECUTE') AS tenant_transition_public,
         has_function_privilege('bomi_app','bomi.business_lifecycle_impact_counts(uuid)','EXECUTE') AS biz_preview_app,
         has_function_privilege('bomi_app','bomi.tenant_lifecycle_impact_counts()','EXECUTE') AS tenant_preview_app,
         has_function_privilege('bomi_app','bomi.storefront_hierarchy_active(uuid)','EXECUTE') AS storefront_gate_app,
         has_function_privilege('bomi_app','bomi.current_actor_may_manage_lifecycle()','EXECUTE') AS actor_lifecycle_app,
         has_function_privilege('bomi_app','bomi.user_has_tenant_root_lifecycle_authority(uuid,uuid)','EXECUTE') AS authority_helper_app,
         has_function_privilege('public','bomi.user_has_tenant_root_lifecycle_authority(uuid,uuid)','EXECUTE') AS authority_helper_public,
         has_function_privilege('public','bomi.current_actor_may_manage_lifecycle()','EXECUTE') AS actor_lifecycle_public,
         has_function_privilege('public','bomi.storefront_hierarchy_active(uuid)','EXECUTE') AS storefront_gate_public`,
    )
  ).rows[0];
  const transitionGrantsOk =
    fnPrivs.biz_transition_app === true &&
    fnPrivs.biz_transition_public === false &&
    fnPrivs.tenant_transition_app === true &&
    fnPrivs.tenant_transition_public === false &&
    fnPrivs.biz_preview_app === true &&
    fnPrivs.tenant_preview_app === true;
  if (!transitionGrantsOk) failures.push("transitionGrantsOk");
  const helperPrivilegesOk =
    fnPrivs.storefront_gate_app === true &&
    fnPrivs.actor_lifecycle_app === true &&
    fnPrivs.authority_helper_app === false &&
    fnPrivs.authority_helper_public === false &&
    fnPrivs.actor_lifecycle_public === false &&
    fnPrivs.storefront_gate_public === false;
  if (!helperPrivilegesOk) failures.push("helperPrivilegesOk");

  const owners = (
    await client.query(
      `SELECT
         (SELECT proowner::regrole::text FROM pg_proc WHERE oid = 'bomi.notification_claim_due(integer,integer)'::regprocedure) AS notification_claim_owner,
         (SELECT proowner::regrole::text FROM pg_proc WHERE oid = 'bomi.claim_ai_task_run(text,integer)'::regprocedure) AS ai_claim_owner,
         (SELECT proowner::regrole::text FROM pg_proc WHERE oid = 'bomi.transition_business_lifecycle_status(uuid,text,text)'::regprocedure) AS business_transition_owner,
         (SELECT proowner::regrole::text FROM pg_proc WHERE oid = 'bomi.transition_tenant_lifecycle_status(text,text)'::regprocedure) AS tenant_transition_owner`,
    )
  ).rows[0];

  const notificationOwnerOk = owners.notification_claim_owner === "bomi_notification_owner";
  if (!notificationOwnerOk)
    failures.push(`notification_claim_owner=${owners.notification_claim_owner}`);

  const notificationAcl = (
    await client.query(
      `SELECT
         has_function_privilege('bomi_notification_worker','bomi.notification_claim_due(integer,integer)','EXECUTE') AS worker_exec,
         has_function_privilege('bomi_app','bomi.notification_claim_due(integer,integer)','EXECUTE') AS app_exec,
         has_function_privilege('public','bomi.notification_claim_due(integer,integer)','EXECUTE') AS public_exec,
         has_function_privilege('bomi_notification_owner','bomi.organisation_lifecycle_scope_active(uuid,text,uuid)','EXECUTE') AS owner_scope_exec`,
    )
  ).rows[0];
  const notificationWorkerAclOk =
    notificationAcl.worker_exec === true &&
    notificationAcl.app_exec === false &&
    notificationAcl.public_exec === false &&
    notificationAcl.owner_scope_exec === true;
  if (!notificationWorkerAclOk) failures.push("notificationWorkerAclOk");

  const aiOwnerOk = owners.ai_claim_owner === "bomi_ai_task_worker_owner";
  if (!aiOwnerOk) failures.push(`ai_claim_owner=${owners.ai_claim_owner}`);

  const aiAcl = (
    await client.query(
      `SELECT
         has_function_privilege('bomi_ai_task_worker','bomi.claim_ai_task_run(text,integer)','EXECUTE') AS worker_exec,
         has_function_privilege('bomi_app','bomi.claim_ai_task_run(text,integer)','EXECUTE') AS app_exec,
         has_function_privilege('public','bomi.claim_ai_task_run(text,integer)','EXECUTE') AS public_exec,
         has_function_privilege('bomi_ai_task_worker_owner','bomi.organisation_lifecycle_scope_active(uuid,text,uuid)','EXECUTE') AS owner_scope_exec`,
    )
  ).rows[0];
  const aiWorkerAclOk =
    aiAcl.worker_exec === true &&
    aiAcl.app_exec === false &&
    aiAcl.public_exec === false &&
    aiAcl.owner_scope_exec === true;
  if (!aiWorkerAclOk) failures.push("aiWorkerAclOk");

  const rlsRows = (
    await client.query(
      `SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity
         FROM pg_class AS c
         JOIN pg_namespace AS n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public'
          AND c.relname = ANY($1::text[])`,
      [
        [
          "businesses",
          "tenants",
          "legal_entities",
          "commerce_storefronts",
          "recruitment_openings",
          "commerce_notifications",
          "ai_task_runs",
          "audit_events",
        ],
      ],
    )
  ).rows;
  const forceRlsOk =
    rlsRows.length === 8 &&
    rlsRows.every((row) => row.relrowsecurity === true && row.relforcerowsecurity === true);
  if (!forceRlsOk) failures.push("forceRlsOk");

  return {
    transitionGrantsOk,
    helperPrivilegesOk,
    notificationOwnerOk,
    notificationWorkerAclOk,
    aiOwnerOk,
    aiWorkerAclOk,
    forceRlsOk,
    failures,
  };
}

async function main() {
  for (const version of ["16", "17"]) {
    await verifyVersion(version);
  }
  const failed = results.filter((row) => !row.ok);
  console.log(
    `\nBL-03 migration verification: ${results.length - failed.length}/${results.length} PASS`,
  );
  if (failed.length > 0) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
