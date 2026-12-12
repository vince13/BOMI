import { createHmac } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const { Client } = pg;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const require = createRequire(path.join(root, "package.json"));
const ts = require("typescript");

const adminUrl = process.env.DATABASE_ADMIN_URL;
const databaseName = process.env.BOMI_ISOLATION_DATABASE ?? "bomi_isolation";
if (!adminUrl) {
  throw new Error("DATABASE_ADMIN_URL is required");
}

const secret = "local-test-secret";
const issuer = "https://project-ref.supabase.co/auth/v1";
const audience = "authenticated";
const jwt = { secret, issuer, audience };
const tenantA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const tenantB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const userA = "11111111-1111-4111-8111-111111111111";
const userB = "33333333-3333-4333-8333-333333333333";
const userSuspended = "22222222-2222-4222-8222-222222222222";
const subjectA = "44444444-4444-4444-8444-444444444444";
const subjectB = "55555555-5555-4555-8555-555555555555";
const subjectSuspended = "22222222-2222-4222-8222-222222222220";
const userMulti = "77777777-7777-4777-8777-777777777777";
const subjectMulti = "77777777-7777-4777-8777-777777777770";
const userLapsed = "88888888-8888-4888-8888-888888888888";
const subjectLapsed = "88888888-8888-4888-8888-888888888880";
const absentTenant = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function log(message) {
  console.log(`  ${message}`);
}

function sign(subject) {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(
    JSON.stringify({ sub: subject, iss: issuer, aud: audience, exp: 4_000_000_000 }),
  ).toString("base64url");
  const signature = createHmac("sha256", secret).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${signature}`;
}

function loadOpenAuthorisedSession() {
  const dir = mkdtempSync(path.join(tmpdir(), "bomi-session-"));
  const sources = [
    ["permissions.cjs", "packages/permissions/src/resolve-authorised-tenant.ts", []],
    ["verify-supabase-jwt.cjs", "apps/server/src/infrastructure/auth/verify-supabase-jwt.ts", []],
    ["api-exception.cjs", "apps/server/src/api/api-exception.ts", []],
    [
      "authorised-session.cjs",
      "apps/server/src/infrastructure/database/authorised-session.ts",
      [
        ['require("@bomi/permissions")', 'require("./permissions.cjs")'],
        ["require('@bomi/permissions')", "require('./permissions.cjs')"],
        ['require("../auth/verify-supabase-jwt")', 'require("./verify-supabase-jwt.cjs")'],
        ["require('../auth/verify-supabase-jwt')", "require('./verify-supabase-jwt.cjs')"],
        ['require("../../api/api-exception")', 'require("./api-exception.cjs")'],
        ["require('../../api/api-exception')", "require('./api-exception.cjs')"],
      ],
    ],
  ];
  for (const [name, relativePath, replacements] of sources) {
    const source = readFileSync(path.join(root, relativePath), "utf8");
    let output = ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
      fileName: relativePath,
    }).outputText;
    for (const [from, to] of replacements) {
      output = output.replaceAll(from, to);
    }
    writeFileSync(path.join(dir, name), output);
  }
  const loaded = require(path.join(dir, "authorised-session.cjs"));
  rmSync(dir, { recursive: true, force: true });
  if (typeof loaded.openAuthorisedSession !== "function") {
    throw new Error("openAuthorisedSession was not loaded from the TypeScript source");
  }
  return loaded.openAuthorisedSession;
}

async function seed(admin) {
  await admin.query("UPDATE user_accounts SET supabase_user_id = $2 WHERE id = $1", [
    userB,
    subjectB,
  ]);
  await admin.query("UPDATE user_accounts SET supabase_user_id = $2 WHERE id = $1", [
    userSuspended,
    subjectSuspended,
  ]);
  await admin.query(
    `INSERT INTO user_accounts (id, status, supabase_user_id) VALUES
      ($1, 'active', $2),
      ($3, 'active', $4)`,
    [userMulti, subjectMulti, userLapsed, subjectLapsed],
  );
  await admin.query(
    `INSERT INTO tenant_memberships (tenant_id, user_account_id, status) VALUES
      ($1, $2, 'active'),
      ($3, $2, 'active'),
      ($1, $4, 'active')`,
    [tenantA, userMulti, tenantB, userLapsed],
  );
}

async function connectionState(client) {
  const result = await client.query(
    "SELECT current_user AS actor_role, current_setting('bomi.user_account_id', true) AS actor",
  );
  return result.rows[0];
}

async function assertClean(client, label) {
  const state = await connectionState(client);
  const tenant = await client.query("SELECT current_setting('bomi.tenant_id', true) AS tenant");
  assert(state.actor_role === "bomi_login", `${label} left the role as ${state.actor_role}`);
  assert(state.actor === "", `${label} left actor ${state.actor}`);
  assert(tenant.rows[0].tenant === "", `${label} left tenant ${tenant.rows[0].tenant}`);
  await client.query("BEGIN");
  await client.query("SET LOCAL ROLE bomi_app");
  const visible = await client.query("SELECT count(*)::int AS count FROM organisations");
  await client.query("ROLLBACK");
  assert(
    visible.rows[0].count === 0,
    `${label} left tenant rows visible (${visible.rows[0].count})`,
  );
  let denied = false;
  try {
    await client.query("SELECT count(*)::int AS count FROM organisations");
  } catch (error) {
    denied =
      typeof error === "object" && error !== null && "code" in error && error.code === "42501";
  }
  assert(denied, `${label} allowed bomi_login to read organisations without SET ROLE`);
}

async function openSession(openAuthorisedSession, client, subject, requestedTenantId, work) {
  return openAuthorisedSession(
    client,
    {
      authorizationHeader: `Bearer ${sign(subject)}`,
      requestedTenantId,
      jwt,
    },
    work,
  );
}

async function main() {
  const openAuthorisedSession = loadOpenAuthorisedSession();
  const url = new URL(adminUrl);
  url.pathname = `/${databaseName}`;
  const connectionString = url.toString();
  const admin = new Client({ connectionString });
  const first = new Client({ connectionString });
  const second = new Client({ connectionString });
  await admin.connect();
  await first.connect();
  await second.connect();
  console.log("session lifecycle: 2 pooled connections plus 1 admin connection");
  await seed(admin);

  const superuserDecision = await openAuthorisedSession(
    admin,
    { authorizationHeader: `Bearer ${sign(subjectA)}`, jwt },
    async () => "ran",
  );
  assert(
    superuserDecision.ok === false && superuserDecision.reason === "request_role_not_permitted",
    "superuser connection was accepted",
  );
  log("passed: a superuser session user cannot open an authorised session");

  await first.query("SET SESSION AUTHORIZATION bomi_login");
  await second.query("SET SESSION AUTHORIZATION bomi_login");

  let mapperDenied = false;
  try {
    await first.query("SELECT bomi.user_account_for_subject($1::uuid)", [subjectA]);
  } catch (error) {
    mapperDenied =
      typeof error === "object" && error !== null && "code" in error && error.code === "42501";
  }
  assert(mapperDenied, "bomi_login could call the subject mapper without SET ROLE");
  log("passed: bomi_login cannot call the subject mapper directly");

  const firstVisit = await openSession(
    openAuthorisedSession,
    first,
    subjectA,
    null,
    async (context) => {
      const names = await context.client.query("SELECT name FROM organisations ORDER BY name");
      let crossTenantDenied = false;
      try {
        await context.client.query(
          "INSERT INTO organisations (tenant_id, name, status) VALUES ($1, 'Smuggled', 'active')",
          [tenantB],
        );
      } catch (error) {
        crossTenantDenied =
          typeof error === "object" && error !== null && "code" in error && error.code === "42501";
      }
      return {
        names: names.rows.map((row) => row.name),
        crossTenantDenied,
        tenantId: context.authority.tenantId,
      };
    },
  );
  assert(firstVisit.ok !== false, "user A session failed");
  assert(firstVisit.tenantId === tenantA, "user A resolved the wrong tenant");
  assert(
    firstVisit.names.length === 2 &&
      firstVisit.names.every((name) => name.startsWith("Organisation A")),
    `user A saw ${JSON.stringify(firstVisit.names)}`,
  );
  assert(firstVisit.crossTenantDenied === true, "user A inserted into Tenant B");
  await assertClean(first, "user A");
  log("passed: user A reads and writes only Tenant A, then the connection is clear");

  await first.query("SELECT set_config('bomi.user_account_id', $1, false)", [userA]);
  const reused = await openSession(
    openAuthorisedSession,
    first,
    subjectB,
    null,
    async (context) => {
      const names = await context.client.query("SELECT name FROM organisations");
      return { names: names.rows.map((row) => row.name), tenantId: context.authority.tenantId };
    },
  );
  assert(reused.tenantId === tenantB, "reused connection resolved the wrong tenant");
  assert(
    reused.names.length === 1 && reused.names[0] === "Organisation B",
    `user B saw ${JSON.stringify(reused.names)}`,
  );
  await assertClean(first, "reused connection");
  log("passed: the same connection reused for user B does not keep user A");

  const invalid = await openAuthorisedSession(
    first,
    { authorizationHeader: "Bearer not-a-token", jwt },
    async () => "ran",
  );
  assert(
    invalid.ok === false && invalid.reason === "unauthenticated",
    "invalid token was accepted",
  );
  await assertClean(first, "invalid token");
  log("passed: an invalid token does not reuse the previous actor");

  const disabled = await openSession(
    openAuthorisedSession,
    first,
    "66666666-6666-4666-8666-666666666666",
    null,
    async () => "ran",
  );
  assert(
    disabled.ok === false &&
      (disabled.reason === "unauthenticated" || disabled.reason === "account_not_provisioned"),
    "disabled account opened a session",
  );
  await assertClean(first, "disabled account");
  log("passed: a disabled account does not establish an actor");

  const suspended = await openSession(
    openAuthorisedSession,
    first,
    subjectSuspended,
    tenantA,
    async () => "ran",
  );
  assert(
    suspended.ok === false && suspended.reason === "no_active_membership",
    "suspended membership was accepted",
  );
  await assertClean(first, "suspended membership");
  log("passed: a suspended membership is rejected");

  const ambiguous = await openSession(
    openAuthorisedSession,
    first,
    subjectMulti,
    null,
    async () => "ran",
  );
  assert(
    ambiguous.ok === false && ambiguous.reason === "tenant_selection_required",
    "ambiguous tenant was guessed",
  );
  const chosen = await openSession(
    openAuthorisedSession,
    first,
    subjectMulti,
    tenantB,
    async (context) => {
      const names = await context.client.query("SELECT name FROM organisations");
      return names.rows.map((row) => row.name);
    },
  );
  assert(
    Array.isArray(chosen) && chosen.length === 1 && chosen[0] === "Organisation B",
    "selected tenant leaked",
  );
  const rejected = await openSession(
    openAuthorisedSession,
    first,
    subjectMulti,
    absentTenant,
    async () => "ran",
  );
  assert(
    rejected.ok === false && rejected.reason === "tenant_not_authorised",
    "absent tenant was accepted",
  );
  await assertClean(first, "multiple memberships");
  log("passed: multiple memberships require an authorised selection");

  const lapsedOpen = await openSession(
    openAuthorisedSession,
    first,
    subjectLapsed,
    null,
    async (context) => context.authority.tenantId,
  );
  assert(lapsedOpen === tenantA, "previously active member could not read before suspension");
  await admin.query(
    "UPDATE tenant_memberships SET status = 'suspended' WHERE user_account_id = $1",
    [userLapsed],
  );
  const lapsedClosed = await openSession(
    openAuthorisedSession,
    first,
    subjectLapsed,
    tenantA,
    async () => "ran",
  );
  assert(
    lapsedClosed.ok === false && lapsedClosed.reason === "no_active_membership",
    "revoked access survived",
  );
  await assertClean(first, "lapsed membership");
  log("passed: suspending a membership removes access on the next session");

  await expectFailure(openAuthorisedSession, first);
  const afterFailure = await openSession(
    openAuthorisedSession,
    first,
    subjectB,
    null,
    async (context) => context.authority.tenantId,
  );
  assert(afterFailure === tenantB, "a failed transaction left the connection unsafe");
  await assertClean(first, "failed transaction");
  log("passed: a midway failure rolls back and the connection can serve another user");

  const [left, right] = await Promise.all([
    openSession(openAuthorisedSession, first, subjectA, null, async (context) => {
      const names = await context.client.query("SELECT name FROM organisations ORDER BY name");
      return names.rows.map((row) => row.name);
    }),
    openSession(openAuthorisedSession, second, subjectB, null, async (context) => {
      const names = await context.client.query("SELECT name FROM organisations ORDER BY name");
      return names.rows.map((row) => row.name);
    }),
  ]);
  assert(
    Array.isArray(left) && left.every((name) => name.startsWith("Organisation A")),
    "concurrent user A saw another tenant",
  );
  assert(
    Array.isArray(right) && right.length === 1 && right[0] === "Organisation B",
    "concurrent user B saw another tenant",
  );
  await assertClean(first, "concurrent first");
  await assertClean(second, "concurrent second");
  log("passed: two concurrent connections keep separate actors");

  await first.end();
  await second.end();
  await admin.end();
  console.log("session lifecycle: passed");
}

async function expectFailure(openAuthorisedSession, client) {
  let failed = false;
  try {
    await openSession(openAuthorisedSession, client, subjectA, null, async (context) => {
      await context.client.query("SELECT name FROM organisations");
      await context.client.query("SELECT this_column_does_not_exist");
      return "ran";
    });
  } catch (error) {
    failed = error instanceof Error && error.message === "Authorised session failed";
  }
  assert(failed, "a bad statement did not fail the session closed");
}

main().catch((error) => {
  console.error("session lifecycle: failed");
  console.error(error instanceof Error ? (error.stack ?? error.message) : error);
  process.exit(1);
});
