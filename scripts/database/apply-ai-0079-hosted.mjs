#!/usr/bin/env node
/**
 * Apply migration 0079 (archive executable model + allowlist auto-archive) on hosted Postgres.
 * Temporarily transfers worker-owned functions to postgres, applies SQL, restores owners in-file.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal, poolerPgClientOptions } from "./load-env-local.mjs";

loadEnvLocal();

if (process.env.HOSTED_EXECUTION_APPROVED !== "1") {
  console.error(JSON.stringify({ event: "ai_0079_refused", need: ["HOSTED_EXECUTION_APPROVED=1"] }));
  process.exit(2);
}

const url = process.env.DATABASE_ADMIN_URL?.trim();
if (!url) {
  console.error(JSON.stringify({ event: "ai_0079_refused", need: ["DATABASE_ADMIN_URL"] }));
  process.exit(2);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const sqlPath = "database/migrations/0079_ai_executable_model_archive_and_allowlist_auto_archive.sql";

const FUNCTIONS = ["update_ai_provider_connection"];

const client = new pg.Client(poolerPgClientOptions(url));
await client.connect();

function log(event, detail = {}) {
  console.log(JSON.stringify({ event, ...detail }));
}

async function transferWorkerFunctionsToPostgres(functionNames) {
  const found = await client.query(
    `SELECT n.nspname AS schema_name,
            p.proname AS function_name,
            pg_catalog.pg_get_function_identity_arguments(p.oid) AS args
       FROM pg_catalog.pg_proc p
       JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
       JOIN pg_catalog.pg_roles owner ON owner.oid = p.proowner
      WHERE owner.rolname = 'bomi_ai_task_worker_owner'
        AND n.nspname = 'bomi'
        AND p.proname = ANY($1::text[])`,
    [functionNames],
  );
  const transferred = [];
  for (const row of found.rows) {
    const ident = `${row.schema_name}.${row.function_name}(${row.args})`;
    await client.query(`ALTER FUNCTION ${ident} OWNER TO postgres`);
    transferred.push(ident);
  }
  return transferred;
}

try {
  const xfer = await transferWorkerFunctionsToPostgres(FUNCTIONS);
  log("ai_0079_transfer_functions", { count: xfer.length, functions: xfer });

  const sql = readFileSync(path.join(root, sqlPath), "utf8");
  log("ai_0079_apply_start", { file: sqlPath });
  await client.query(sql);
  log("ai_0079_apply_done", { ok: true });

  const verify = await client.query(
    `SELECT p.proname
       FROM pg_proc p
       JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'bomi'
        AND p.proname IN ('archive_ai_executable_model', 'update_ai_provider_connection')`,
  );
  log("ai_0079_verify", { functions: verify.rows.map((r) => r.proname).sort() });
} catch (error) {
  log("ai_0079_failed", {
    code: error.code,
    message: String(error.message ?? error).slice(0, 500),
  });
  process.exitCode = 1;
} finally {
  await client.end();
}