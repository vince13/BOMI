#!/usr/bin/env node
/**
 * G3 — synthetic hosted AI governance smoke (tenant A only).
 * Grants the five new governance permissions to the synthetic requester, then exercises
 * read/write governance APIs with worker and schedule runner disabled.
 *
 * Does not enable G4 (live provider probe) unless HOSTED_G4_PROVIDER_TEST=1.
 *
 * Requires: HOSTED_EXECUTION_APPROVED=1, DATABASE_ADMIN_URL, SUPABASE_JWT_SECRET, BOMI_API_URL (optional)
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal, poolerPgClientOptions } from "../database/load-env-local.mjs";
import { mintSupabaseJwt } from "./hosted-jwt.mjs";

loadEnvLocal();

if (process.env.HOSTED_EXECUTION_APPROVED !== "1") {
  console.error(JSON.stringify({ event: "g3_refused", need: ["HOSTED_EXECUTION_APPROVED=1"] }));
  process.exit(2);
}

const TENANT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const BUSINESS = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab";
const REQUESTER_ACCOUNT = "00000000-0000-4000-8000-000000000001";
const GRANT_OWNER = "55555555-5555-4555-8555-555555555555";
/** Session actor for ai_permission_grants inserts (must hold access.manage_grants). */
const GRANT_ADMIN_ACCOUNT = "11111111-1111-4111-8111-111111111111";
const CONNECTION_ID = "a2287ede-679b-4b0d-886c-f2548fcae165";
const MODEL_ID = "c1703c09-e75a-445c-aafe-86d2cd9256d9";

const GOVERNANCE_CODES = [
  "ai.test_providers",
  "ai.manage_budgets",
  "ai.manage_schedules",
  "ai.submit_workflow",
  "ai.view_usage",
];

const apiBase = (process.env.BOMI_API_URL ?? "https://bomi-gtxf.onrender.com").replace(/\/$/, "");
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const evidencePath =
  process.env.G3_EVIDENCE_PATH?.trim() ??
  path.join(root, ".local/ai-activation/hosted-governance-g3-smoke.json");

const forbiddenResponseKeys = [
  "apiKey",
  "api_key",
  "ciphertext",
  "credential",
  "leaseToken",
  "lease_token",
  "iv",
  "tag",
];

function scanSecrets(value, pathPrefix = "") {
  const hits = [];
  if (value && typeof value === "object") {
    if (Array.isArray(value)) {
      value.forEach((item, index) => hits.push(...scanSecrets(item, `${pathPrefix}[${index}]`)));
    } else {
      for (const [key, child] of Object.entries(value)) {
        const keyPath = pathPrefix ? `${pathPrefix}.${key}` : key;
        if (forbiddenResponseKeys.some((f) => key.toLowerCase().includes(f.toLowerCase()))) {
          hits.push(keyPath);
        }
        hits.push(...scanSecrets(child, keyPath));
      }
    }
  }
  return hits;
}

async function grantGovernancePermissions() {
  const adminUrl = process.env.DATABASE_ADMIN_URL?.trim();
  if (!adminUrl) throw new Error("DATABASE_ADMIN_URL required");

  const poolerHost = process.env.SUPABASE_POOLER_HOST ?? "aws-0-eu-west-1.pooler.supabase.com";
  const poolerTenant = process.env.SUPABASE_POOLER_TENANT ?? "wadhuazwjgyvdcfceunu";
  const poolerPort = process.env.SUPABASE_POOLER_APP_PORT ?? "6543";
  const poolerSslMode =
    process.env.SUPABASE_POOLER_SSLMODE ??
    (process.env.SUPABASE_POOLER_SSL_NO_VERIFY === "1" ? "no-verify" : "require");
  const adminParsed = new URL(adminUrl);
  const poolerPassword =
    process.env.BOMI_LOGIN_POOLER_PASSWORD?.trim() || adminParsed.password || "";
  if (!poolerPassword) throw new Error("BOMI_LOGIN_POOLER_PASSWORD or DATABASE_ADMIN_URL password required");

  function poolerUrlForDbUser(dbUser) {
    const u = new URL(`postgresql://${poolerHost}:${poolerPort}/postgres`);
    u.username = `${dbUser}.${poolerTenant}`;
    u.password = poolerPassword;
    u.searchParams.set("sslmode", poolerSslMode);
    if (poolerSslMode === "require" && process.env.SUPABASE_POOLER_LIBPQ_COMPAT !== "0") {
      u.searchParams.set("uselibpqcompat", "true");
    }
    return u.toString();
  }

  const login = new pg.Client(
    poolerSslMode === "no-verify"
      ? { connectionString: poolerUrlForDbUser("bomi_login"), ssl: { rejectUnauthorized: false } }
      : { connectionString: poolerUrlForDbUser("bomi_login") },
  );
  await login.connect();
  try {
    await login.query("BEGIN");
    await login.query("SET LOCAL ROLE bomi_app");
    await login.query("SELECT set_config('bomi.tenant_id', $1, true)", [TENANT]);
    await login.query("SELECT set_config('bomi.user_account_id', $1, true)", [GRANT_ADMIN_ACCOUNT]);
    const inserted = await login.query(
      `INSERT INTO ai_permission_grants (
         tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id
       )
       SELECT $1::uuid, $2::uuid, perm.id, 'business', $3::uuid, 'active', $4::uuid
         FROM permissions AS perm
        WHERE perm.code = ANY($5::text[])
          AND NOT EXISTS (
            SELECT 1 FROM ai_permission_grants AS g
             WHERE g.tenant_id = $1::uuid
               AND g.actor_user_account_id = $2::uuid
               AND g.permission_id = perm.id
               AND g.scope_type = 'business'
               AND g.scope_id = $3::uuid
               AND g.status = 'active'
          )
       RETURNING (SELECT code FROM permissions WHERE id = permission_id) AS code`,
      [TENANT, REQUESTER_ACCOUNT, BUSINESS, GRANT_OWNER, GOVERNANCE_CODES],
    );
    await login.query("COMMIT");
    return { inserted: inserted.rows.map((r) => r.code) };
  } catch (error) {
    await login.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    await login.end();
  }
}

async function resolveJwtSubject() {
  const admin = new pg.Client(poolerPgClientOptions(process.env.DATABASE_ADMIN_URL));
  await admin.connect();
  const row = await admin.query(
    `SELECT supabase_user_id::text AS sub FROM user_accounts WHERE id = $1::uuid`,
    [REQUESTER_ACCOUNT],
  );
  await admin.end();
  const sub = row.rows[0]?.sub;
  if (!sub) throw new Error("synthetic requester supabase_user_id not found");
  return sub;
}

async function api(jwt, method, path, body) {
  const res = await fetch(`${apiBase}${path}`, {
    method,
    headers: {
      authorization: `Bearer ${jwt}`,
      "x-tenant-id": TENANT,
      accept: "application/json",
      ...(body ? { "content-type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(120_000),
  });
  let data = null;
  const text = await res.text();
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { _nonJson: text.slice(0, 200) };
  }
  return { status: res.status, data };
}

const checks = [];
function record(name, ok, detail) {
  checks.push({ name, ok, ...detail });
}

try {
  const grants = await grantGovernancePermissions();
  const subject = await resolveJwtSubject();
  const jwt = mintSupabaseJwt(subject);

  record("grants_inserted", true, { inserted: grants.inserted });

  const listBudgets = await api(jwt, "GET", "/api/v1/ai/usage-budgets");
  record("get_usage_budgets", listBudgets.status === 200, { status: listBudgets.status });
  record("usage_budgets_no_secrets", scanSecrets(listBudgets.data).length === 0, {
    hits: scanSecrets(listBudgets.data),
  });

  const budgetBody = {
    name: `G3 smoke ${new Date().toISOString().slice(0, 10)}`,
    monthlyLimitUsd: 50,
    warningThresholdPercent: 80,
    enforcementMode: "monitor",
    scopeType: "business",
    scopeId: BUSINESS,
  };
  const createBudget = await api(jwt, "POST", "/api/v1/ai/usage-budgets", budgetBody);
  let budgetId = createBudget.data?.id ?? createBudget.data?.budget?.id;
  const budgetCreated =
    createBudget.status === 201 && Boolean(budgetId);
  const budgetReused =
    createBudget.status === 409 &&
    (createBudget.data?.code === "ai_usage_budget_conflict" ||
      String(createBudget.data?.message ?? "").includes("budget"));
  if (budgetReused) {
    const existing = await api(
      jwt,
      "GET",
      `/api/v1/ai/usage-budgets?scopeType=business&scopeId=${BUSINESS}`,
    );
    const rows = Array.isArray(existing.data)
      ? existing.data
      : (existing.data?.items ?? existing.data?.budgets ?? []);
    const active = rows.find((row) => row?.status === "active");
    budgetId = active?.id ?? null;
  }
  record("create_usage_budget", budgetCreated || (budgetReused && Boolean(budgetId)), {
    status: createBudget.status,
    budgetId: budgetId ?? null,
    reusedActiveBudget: budgetReused,
  });

  if (budgetId) {
    const updateBudget = await api(jwt, "POST", `/api/v1/ai/usage-budgets/${budgetId}`, {
      monthlyLimitUsd: 55,
      warningThresholdPercent: 85,
      enforcementMode: "monitor",
      status: "active",
    });
    record("update_usage_budget", updateBudget.status === 200 || updateBudget.status === 201, {
      status: updateBudget.status,
    });
  }

  const listDefaults = await api(jwt, "GET", "/api/v1/ai/default-models");
  record("get_default_models", listDefaults.status === 200, { status: listDefaults.status });

  const setDefault = await api(jwt, "POST", "/api/v1/ai/default-models", { modelId: MODEL_ID });
  record("set_default_model", setDefault.status === 200 || setDefault.status === 201, {
    status: setDefault.status,
  });

  const scheduleBody = {
    name: `G3 weekly inventory ${Date.now()}`,
    taskKey: "inventory",
    modelId: MODEL_ID,
    parameters: { periodDays: 14, maxRecords: 10 },
    cadence: "weekly",
    scopeType: "business",
    scopeId: BUSINESS,
    firstRunAt: new Date(Date.now() + 86_400_000).toISOString(),
  };
  const createSchedule = await api(jwt, "POST", "/api/v1/ai/analysis-schedules", scheduleBody);
  const scheduleId = createSchedule.data?.id ?? createSchedule.data?.schedule?.id;
  record("create_analysis_schedule", createSchedule.status === 201 && Boolean(scheduleId), {
    status: createSchedule.status,
    scheduleId: scheduleId ?? null,
  });

  if (scheduleId) {
    const pause = await api(jwt, "POST", `/api/v1/ai/analysis-schedules/${scheduleId}/status`, {
      status: "paused",
    });
    record("pause_schedule", pause.status === 200 || pause.status === 201, { status: pause.status });

    const resume = await api(jwt, "POST", `/api/v1/ai/analysis-schedules/${scheduleId}/status`, {
      status: "active",
    });
    record("resume_schedule", resume.status === 200 || resume.status === 201, { status: resume.status });

    const queue = await api(jwt, "POST", `/api/v1/ai/analysis-schedules/${scheduleId}/run`, {});
    const runId = queue.data?.taskRunId ?? queue.data?.runId ?? queue.data?.id;
    record("queue_schedule_run_worker_off", queue.status === 200 || queue.status === 201, {
      status: queue.status,
      taskRunId: runId ?? null,
    });

    if (runId) {
      const runDetail = await api(jwt, "GET", `/api/v1/ai/task-runs/${runId}`);
      const runStatus = runDetail.data?.status ?? runDetail.data?.run?.status;
      record(
        "queued_run_stays_queued",
        runDetail.status === 200 && (runStatus === "queued" || runStatus === "pending"),
        { status: runDetail.status, runStatus: runStatus ?? null },
      );
    }
  }

  const listSchedules = await api(jwt, "GET", "/api/v1/ai/analysis-schedules");
  record("get_analysis_schedules", listSchedules.status === 200, { status: listSchedules.status });

  const listTests = await api(jwt, "GET", "/api/v1/ai/provider-connection-tests");
  record("get_provider_connection_tests", listTests.status === 200, { status: listTests.status });

  const usage = await api(
    jwt,
    "GET",
    `/api/v1/ai/usage?scopeType=business&scopeId=${BUSINESS}`,
  );
  record("get_usage_summary", usage.status === 200, { status: usage.status });

  if (process.env.HOSTED_G4_PROVIDER_TEST === "1") {
    const probe = await api(jwt, "POST", `/api/v1/ai/provider-connections/${CONNECTION_ID}/test`, {
      modelId: MODEL_ID,
    });
    record("g4_provider_connection_test", probe.status === 200 || probe.status === 201, {
      status: probe.status,
      outcome: probe.data?.status ?? null,
    });
    record("provider_test_no_secrets", scanSecrets(probe.data).length === 0, {
      hits: scanSecrets(probe.data),
    });
  } else {
    record("g4_provider_connection_test", true, { skipped: true, reason: "HOSTED_G4_PROVIDER_TEST!=1" });
  }

  const ok = checks.every((c) => c.ok);
  const payload = {
    event: ok ? "hosted_governance_g3_smoke_ok" : "hosted_governance_g3_smoke_failed",
    ok,
    tenant: TENANT,
    business: BUSINESS,
    actorUserAccountId: REQUESTER_ACCOUNT,
    apiBase,
    workerEnabledAssumed: false,
    g4Ran: process.env.HOSTED_G4_PROVIDER_TEST === "1",
    checks,
    at: new Date().toISOString(),
  };
  mkdirSync(path.dirname(evidencePath), { recursive: true });
  writeFileSync(evidencePath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
  console.log(JSON.stringify(payload));
  process.exitCode = ok ? 0 : 1;
} catch (error) {
  console.log(
    JSON.stringify({
      event: "hosted_governance_g3_smoke_failed",
      ok: false,
      message: String(error.message ?? error).slice(0, 500),
      checks,
    }),
  );
  process.exitCode = 1;
}