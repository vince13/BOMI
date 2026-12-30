#!/usr/bin/env node
/** Disposable PG + vendor promotion HTTP seed + Playwright (9 scenarios) only. */
import { spawn, spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { FORMS_SCHEMA_FILES } from "./forms-disposable-schema.mjs";
import { root, startDisposablePostgres, stopDisposablePostgres } from "./disposable-postgres.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const container = "bomi-forms-vendor-pw-only";
const hostPort = 54361;
const databaseName = "bomi_forms_vendor_pw_only";
const apiPort = 4525;
const webPort = 3126;
const secret = "forms-slice4-disposable-secret";
const issuer = "https://project-ref.supabase.co/auth/v1";
const audience = "authenticated";
const screenshotDir = path.join(root, "docs/implementation/frontend-screenshots/forms-vendor-promotion");

const jestEnv = {
  DATABASE_URL_APP: "",
  DATABASE_ADMIN_URL: "",
  SUPABASE_JWT_SECRET: secret,
  SUPABASE_JWT_ISSUER: issuer,
  SUPABASE_JWT_AUDIENCE: audience,
  FORMS_POSTING_STALE_SECONDS: "0",
};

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

async function main() {
  const started = await startDisposablePostgres({
    container,
    hostPort,
    databaseName,
    sqlFiles: FORMS_SCHEMA_FILES,
  });
  jestEnv.DATABASE_URL_APP = started.appUrl;
  jestEnv.DATABASE_ADMIN_URL = started.databaseAdminUrl;

  const jestBin = path.join(root, "node_modules/.bin/jest");
  const jestEnvFull = { ...process.env, ...jestEnv };
  const canonicalHttp = spawnSync(
    jestBin,
    ["--runInBand", "apps/server/test/forms-canonical-posting-http-database.spec.ts"],
    { cwd: root, stdio: "inherit", env: jestEnvFull },
  );
  if (canonicalHttp.status !== 0) {
    stopDisposablePostgres(container);
    process.exit(canonicalHttp.status ?? 1);
  }
  const vendorHttp = spawnSync(
    jestBin,
    ["--runInBand", "apps/server/test/forms-vendor-procurement-promotion-http-database.spec.ts"],
    { cwd: root, stdio: "inherit", env: jestEnvFull },
  );
  if (vendorHttp.status !== 0) {
    stopDisposablePostgres(container);
    process.exit(vendorHttp.status ?? 1);
  }

  await seedVendorPromotionUiGrants(started.databaseAdminUrl);
  spawnSync("pnpm", ["--filter", "@bomi/validation", "build"], { cwd: root, stdio: "inherit" });
  spawnSync("pnpm", ["--filter", "@bomi/server", "build"], { cwd: root, stdio: "inherit" });

  const exitCode = await new Promise((resolve) => {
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
    const web = spawn(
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
    void (async () => {
      const apiReady = await waitForHttp(`http://127.0.0.1:${apiPort}/health`);
      const webReady = await waitForHttp(`http://127.0.0.1:${webPort}/`);
      if (!apiReady || !webReady) {
        server.kill("SIGTERM");
        web.kill("SIGTERM");
        resolve(1);
        return;
      }
      const pw = spawnSync(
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
        {
          cwd: root,
          stdio: "inherit",
          env: {
            ...process.env,
            PLAYWRIGHT_CHROME: process.env.PLAYWRIGHT_CHROME ?? "chrome",
            FORMS_VENDOR_PROMOTION_SCREENSHOT_DIR: screenshotDir,
            FORMS_VENDOR_PROMOTION_WEB_PORT: String(webPort),
            FORMS_VENDOR_PROMOTION_API_PORT: String(apiPort),
            FORMS_SLICE4_TENANT: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
            SUPABASE_JWT_SECRET: secret,
          },
        },
      );
      server.kill("SIGTERM");
      web.kill("SIGTERM");
      resolve(pw.status ?? 1);
    })();
  });

  stopDisposablePostgres(container);
  console.log(JSON.stringify({ event: exitCode === 0 ? "vendor_promotion_playwright_ok" : "vendor_promotion_playwright_fail", exitCode }));
  process.exit(exitCode);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});