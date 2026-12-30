#!/usr/bin/env node
/** Disposable PostgreSQL + HTTP integration + optional Playwright for Forms slice 4. */
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { FORMS_SCHEMA_FILES } from "./forms-disposable-schema.mjs";
import {
  root,
  startDisposablePostgres,
  startDisposablePostgresFromServer,
  stopDisposablePostgres,
} from "./disposable-postgres.mjs";

const container = "bomi-forms-slice4-pg";
const hostPort = 54348;
const databaseName = "bomi_forms_slice4";
const apiPort = 4524;
const webPort = 3124;
const secret = "forms-slice4-disposable-secret";
const issuer = "https://project-ref.supabase.co/auth/v1";
const audience = "authenticated";
const logDir = path.join(root, "docs/implementation/frontend-screenshots/forms-slice4");
const vendorPromotionScreenshotDir = path.join(
  root,
  "docs/implementation/frontend-screenshots/forms-vendor-promotion",
);
const resultsPath = path.join(root, "docs/implementation/BOMI-FORMS-SLICE-4-VERIFICATION-RESULTS.json");

const jestEnv = {
  DATABASE_URL_APP: "",
  DATABASE_ADMIN_URL: "",
  SUPABASE_JWT_SECRET: secret,
  SUPABASE_JWT_ISSUER: issuer,
  SUPABASE_JWT_AUDIENCE: audience,
  FORMS_POSTING_STALE_SECONDS: "0",
};

async function main() {
  mkdirSync(logDir, { recursive: true });
  mkdirSync(vendorPromotionScreenshotDir, { recursive: true });
  const started = Date.now();
  const evidence = {
    startedAt: new Date().toISOString(),
    migrations: FORMS_SCHEMA_FILES,
    disposableSql: null,
    httpIntegration: null,
    playwrightIntegrated: null,
    regressionJest: null,
  };

  let activeContainer = container;
  let databaseBackend = "docker";
  let dbStarted;
  try {
    dbStarted = await startDisposablePostgres({
      container,
      hostPort,
      databaseName,
      sqlFiles: FORMS_SCHEMA_FILES,
    });
  } catch (dockerError) {
    const fallbackAdmin =
      process.env.FORMS_SLICE4_FALLBACK_PG_ADMIN?.trim() ??
      "postgresql://postgres:postgres@127.0.0.1:54329/postgres";
    console.warn(
      JSON.stringify({
        event: "slice4_docker_unavailable",
        message: dockerError instanceof Error ? dockerError.message : String(dockerError),
        fallbackAdmin: fallbackAdmin.replace(/:[^:@]+@/, ":***@"),
      }),
    );
    dbStarted = await startDisposablePostgresFromServer({
      adminUrl: fallbackAdmin,
      databaseName,
      sqlFiles: FORMS_SCHEMA_FILES,
    });
    activeContainer = null;
    databaseBackend = "existing-postgres-server";
  }
  const { databaseAdminUrl, appUrl } = dbStarted;
  jestEnv.DATABASE_URL_APP = appUrl;
  jestEnv.DATABASE_ADMIN_URL = databaseAdminUrl;
  evidence.databaseBackend = databaseBackend;

  try {
    const jestBin = path.join(root, "node_modules/.bin/jest");
    const http = spawnSync(
      jestBin,
      ["--runInBand", "apps/server/test/forms-canonical-posting-http-database.spec.ts"],
      { cwd: root, stdio: "inherit", env: { ...process.env, ...jestEnv } },
    );
    evidence.httpIntegration = { exitCode: http.status ?? 1, executed: http.status === 0, mocked: false };

    const vendorPromotion = spawnSync(
      jestBin,
      ["--runInBand", "apps/server/test/forms-vendor-procurement-promotion-http-database.spec.ts"],
      { cwd: root, stdio: "inherit", env: { ...process.env, ...jestEnv } },
    );
    evidence.vendorProcurementPromotionHttp = {
      exitCode: vendorPromotion.status ?? 1,
      executed: vendorPromotion.status === 0,
      mocked: false,
    };

    const disposable = spawnSync(
      "node",
      ["scripts/database/forms-canonical-posting-disposable-test.mjs"],
      {
        cwd: root,
        stdio: "inherit",
        env: {
          ...process.env,
          ...jestEnv,
          FORMS_SLICE4_SKIP_DOCKER: "1",
          FORMS_SLICE4_DATABASE_ADMIN_URL: databaseAdminUrl,
        },
      },
    );
    evidence.disposableSql = { exitCode: disposable.status ?? 1, executed: disposable.status === 0 };

    const regression = spawnSync(
      jestBin,
      [
        "--runInBand",
        "tests/web/form-submit-readiness.spec.ts",
        "tests/forms-canonical-posting.spec.ts",
        "tests/form-workbench-sync.spec.ts",
      ],
      { cwd: root, stdio: "inherit", env: { ...process.env } },
    );
    evidence.regressionJest = { exitCode: regression.status ?? 1, executed: regression.status === 0 };

    await seedVendorPromotionUiGrants(databaseAdminUrl);
    await runPlaywrightIntegrated(evidence);
  } finally {
    if (activeContainer) stopDisposablePostgres(activeContainer);
    else if (databaseBackend === "existing-postgres-server") {
      const adminUrl =
        process.env.FORMS_SLICE4_FALLBACK_PG_ADMIN?.trim() ??
        "postgresql://postgres:postgres@127.0.0.1:54329/postgres";
      const { Client } = await import("pg");
      const admin = new Client({ connectionString: adminUrl });
      await admin.connect().catch(() => undefined);
      await admin
        ?.query(
          `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()`,
          [databaseName],
        )
        .catch(() => undefined);
      await admin?.query(`DROP DATABASE IF EXISTS ${databaseName}`).catch(() => undefined);
      await admin?.end().catch(() => undefined);
    }
  }

  evidence.durationMs = Date.now() - started;
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultsPath, `${JSON.stringify(evidence, null, 2)}\n`);
  const failed =
    !evidence.disposableSql?.executed ||
    !evidence.httpIntegration?.executed ||
    !evidence.vendorProcurementPromotionHttp?.executed ||
    !evidence.regressionJest?.executed ||
    evidence.playwrightIntegrated?.executed === false ||
    evidence.playwrightVendorPromotion?.executed === false;
  process.exitCode = failed ? 1 : 0;
  console.log(JSON.stringify({ event: failed ? "slice4_verification_fail" : "slice4_verification_ok", evidence }));
}

async function seedVendorPromotionUiGrants(adminUrl) {
  const slice4Tenant = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const slice4Business = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab";
  const slice4Submitter = "11111111-1111-4111-8111-111111111111";
  const { Client } = await import("pg");
  const admin = new Client({ connectionString: adminUrl });
  await admin.connect();
  try {
    await admin.query("BEGIN");
    await admin.query("SET LOCAL session_replication_role = replica");
    await admin.query(
      `INSERT INTO procurement_permission_grants
         (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       SELECT $1, $2, perm.id, 'business', $3::uuid, 'active', $2
         FROM permissions AS perm
        WHERE perm.code IN ('procurement.manage_suppliers', 'procurement.read')
          AND NOT EXISTS (
            SELECT 1 FROM procurement_permission_grants AS g
             WHERE g.tenant_id = $1
               AND g.actor_user_account_id = $2
               AND g.permission_id = perm.id
               AND g.scope_type = 'business'
               AND g.scope_id = $3::uuid
               AND g.status = 'active'
          )`,
      [slice4Tenant, slice4Submitter, slice4Business],
    );
    await admin.query("COMMIT");
  } catch (error) {
    await admin.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    await admin.end();
  }
}

async function waitForHttp(url, attempts = 40, delayMs = 500) {
  for (let i = 0; i < attempts; i += 1) {
    try {
      const res = await fetch(url);
      if (res.ok || res.status < 500) return true;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, delayMs));
  }
  return false;
}

async function runPlaywrightIntegrated(evidence) {
  spawnSync("pnpm", ["--filter", "@bomi/validation", "build"], { cwd: root, stdio: "inherit" });
  spawnSync("pnpm", ["--filter", "@bomi/server", "build"], { cwd: root, stdio: "inherit" });
  await new Promise((resolve) => {
    const server = spawn("node", ["apps/server/dist/main.js"], {
      cwd: root,
      env: {
        ...process.env,
        ...jestEnv,
        PORT: String(apiPort),
        DATABASE_URL: jestEnv.DATABASE_URL_APP,
        DATABASE_URL_APP: jestEnv.DATABASE_URL_APP,
        SUPABASE_JWT_SECRET: secret,
        SUPABASE_JWT_ISSUER: issuer,
        SUPABASE_JWT_AUDIENCE: audience,
      },
      stdio: "inherit",
    });
    let web;
    const timer = setTimeout(() => startWeb(), 4000);
    function startWeb() {
      web = spawn(
        "node",
        ["node_modules/next/dist/bin/next", "dev", "--port", String(webPort)],
        {
          cwd: path.join(root, "apps/web"),
          env: {
            ...process.env,
            BOMI_API_URL: `http://127.0.0.1:${apiPort}`,
            BOMI_CUSTOMER_AUTH_ENABLED: "false",
            BOMI_OPERATOR_LOGIN_ENABLED: "true",
            SUPABASE_JWT_SECRET: secret,
          },
          stdio: "inherit",
        },
      );
      void readyThenPw();
    }
    async function readyThenPw() {
      const apiReady = await waitForHttp(`http://127.0.0.1:${apiPort}/health`);
      const webReady = await waitForHttp(`http://127.0.0.1:${webPort}/`);
      if (!apiReady || !webReady) {
        evidence.playwrightIntegrated = {
          executed: false,
          exitCode: 1,
          mocked: false,
          reason: !apiReady ? "API not ready" : "Web not ready",
          screenshotsDir: logDir,
        };
        web?.kill("SIGTERM");
        server.kill("SIGTERM");
        clearTimeout(timer);
        resolve();
        return;
      }
      runPw();
    }
    function runPw() {
      const pwEnv = {
        ...process.env,
        PLAYWRIGHT_CHROME: process.env.PLAYWRIGHT_CHROME ?? "chrome",
        FORMS_SLICE4_SCREENSHOT_DIR: logDir,
        FORMS_VENDOR_PROMOTION_SCREENSHOT_DIR: vendorPromotionScreenshotDir,
        SUPABASE_JWT_SECRET: secret,
        FORMS_SLICE4_WEB_PORT: String(webPort),
        FORMS_SLICE4_API_PORT: String(apiPort),
        FORMS_VENDOR_PROMOTION_WEB_PORT: String(webPort),
        FORMS_VENDOR_PROMOTION_API_PORT: String(apiPort),
        FORMS_SLICE4_TENANT: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      };
      const pw = spawnSync(
        "pnpm",
        [
          "--filter",
          "@bomi/web",
          "exec",
          "playwright",
          "test",
          "-c",
          "playwright.forms-slice4.config.ts",
          "--project=desktop",
          "--project=tablet",
          "--project=mobile",
        ],
        { cwd: root, stdio: "inherit", env: pwEnv },
      );
      const pwVendor = spawnSync(
        "pnpm",
        [
          "--filter",
          "@bomi/web",
          "exec",
          "playwright",
          "test",
          "-c",
          "playwright.forms-vendor-promotion.config.ts",
          "--project=desktop",
          "--project=tablet",
          "--project=mobile",
        ],
        { cwd: root, stdio: "inherit", env: pwEnv },
      );
      evidence.playwrightIntegrated = {
        exitCode: (pw.status ?? 1) === 0 && (pwVendor.status ?? 1) === 0 ? 0 : 1,
        executed: pw.status === 0 && pwVendor.status === 0,
        mocked: false,
        screenshotsDir: logDir,
        slice4ExitCode: pw.status ?? 1,
      };
      evidence.playwrightVendorPromotion = {
        exitCode: pwVendor.status ?? 1,
        executed: pwVendor.status === 0,
        mocked: false,
        screenshotsDir: vendorPromotionScreenshotDir,
      };
      web?.kill("SIGTERM");
      server.kill("SIGTERM");
      clearTimeout(timer);
      resolve();
    }
    server.on("error", () => {
      evidence.playwrightIntegrated = {
        executed: false,
        skipped: true,
        reason: "API server could not start",
        mocked: false,
      };
      clearTimeout(timer);
      resolve();
    });
  });
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});