// Disposable end-to-end check: create → share → public fill → approve, over HTTP.
// Uses a throwaway Postgres container and a locally minted HS256 token. Not hosted.
import { execFileSync, spawn } from "node:child_process";
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { FORMS_SCHEMA_FILES } from "./forms-disposable-schema.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const container = "bomi-forms-internal-test";
const port = 54349;
const db = "bomi_forms_internal";
const url = `postgresql://postgres:postgres@127.0.0.1:${port}/${db}`;
const loginUrl = `postgresql://bomi_login:test@127.0.0.1:${port}/${db}`;
const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const UA = "11111111-1111-4111-8111-111111111111";
const UB = "22222222-2222-4222-8222-222222222222";
const BIZ = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab";
const SUBMIT = "11111111-1111-4111-8111-111111111117";
const APPROVE = "11111111-1111-4111-8111-111111111118";
const ISSUER = "https://local.test/auth/v1";
const SECRET = "local-test-secret";
const apiPort = 4102;
const base = `http://127.0.0.1:${apiPort}`;

const files = FORMS_SCHEMA_FILES;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const docker = (args) => execFileSync("docker", args, { stdio: "ignore" });
const stop = () => {
  try {
    docker(["rm", "-f", container]);
  } catch {
    /* noop */
  }
};
const results = [];
const record = (ok, name, extra = "") =>
  results.push([ok ? "PASS" : "FAIL", name + (extra ? ": " + extra : "")]);

function mint(subject) {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const header = encode({ alg: "HS256", typ: "JWT" });
  const payload = encode({
    sub: subject,
    aud: "authenticated",
    iss: ISSUER,
    role: "authenticated",
    exp: Math.floor(Date.now() / 1000) + 3600,
  });
  const signature = createHmac("sha256", SECRET).update(`${header}.${payload}`).digest("base64url");
  return `${header}.${payload}.${signature}`;
}

async function call(pathname, token, method = "GET", body) {
  const response = await fetch(`${base}${pathname}`, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      "x-tenant-id": A,
      ...(body ? { "content-type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const payload = await response.json().catch(() => null);
  return { status: response.status, body: payload };
}

stop();
docker([
  "run",
  "-d",
  "--name",
  container,
  "-e",
  "POSTGRES_PASSWORD=postgres",
  "-e",
  "POSTGRES_USER=postgres",
  "-e",
  `POSTGRES_DB=${db}`,
  "-p",
  `127.0.0.1:${port}:5432`,
  "postgres:16-alpine",
]);
let admin;
let child;
try {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const candidate = new pg.Client({ connectionString: url });
    try {
      await candidate.connect();
      await candidate.query("SELECT 1");
      admin = candidate;
      break;
    } catch {
      await candidate.end().catch(() => {});
      await sleep(1000);
    }
  }
  if (!admin) throw new Error("database did not become ready");
  for (const file of files) await admin.query(readFileSync(path.join(root, file), "utf8"));
  await admin.query("ALTER ROLE bomi_login LOGIN PASSWORD 'test'");
  await admin.query(
    "INSERT INTO tenants (id, legal_name, status) VALUES ($1,'A','active'),($2,'B','active')",
    [A, B],
  );
  await admin.query(
    "INSERT INTO user_accounts (id, supabase_user_id, status) VALUES ($1,$1,'active'),($2,$2,'active'),($3,$3,'active')",
    [UA, UB, "33333333-3333-4333-8333-333333333333"],
  );
  await admin.query(
    "INSERT INTO tenant_memberships (tenant_id,user_account_id,status) VALUES ($1,$2,'active'),($1,$3,'active')",
    [A, UA, UB],
  );
  await admin.query(
    "INSERT INTO legal_entities (id, tenant_id, name, status, owner_user_account_id) VALUES ($1,$2,'Legal','active',$3)",
    [BIZ, A, UA],
  );
  await admin.query(
    "INSERT INTO businesses (id, tenant_id, legal_entity_id, name, status, owner_user_account_id) VALUES ($1,$2,$1,'Business','active',$3)",
    [BIZ, A, UA],
  );
  // Fixture seeding only: grant writes are normally app-actor checked.
  await admin.query("BEGIN");
  await admin.query("SET LOCAL session_replication_role = replica");
  await admin.query(
    `INSERT INTO workflow_permission_grants (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
     VALUES ($1,$2,$3,'business',$4,'active',$2), ($1,$5,$6,'business',$4,'active',$5)`,
    [A, UA, SUBMIT, BIZ, UB, APPROVE],
  );
  await admin.query("COMMIT");

  child = spawn(process.execPath, ["apps/server/dist/main.js"], {
    cwd: root,
    env: {
      ...process.env,
      DATABASE_URL: loginUrl,
      PORT: String(apiPort),
      SUPABASE_JWT_SECRET: SECRET,
      SUPABASE_JWT_ISSUER: ISSUER,
      SUPABASE_JWT_AUDIENCE: "authenticated",
      SUPABASE_JWKS_URL: "",
    },
    stdio: "ignore",
  });
  let ready = false;
  for (let i = 0; i < 80; i += 1) {
    try {
      const health = await fetch(`${base}/health`);
      if (health.ok) {
        ready = true;
        break;
      }
    } catch {
      /* not listening yet */
    }
    await sleep(250);
  }
  record(ready, "api started", String(ready));

  if (ready) {
    const owner = mint(UA);
    const approver = mint(UB);

    const created = await call("/api/v1/forms", owner, "POST", {
      templateCode: "purchase_order",
      scopeType: "business",
      scopeId: BIZ,
      data: {
        supplier: "Acme",
        items: [{ description: "Flour", qty: "10", unitCost: "2.50", lineTotal: "25.00" }],
      },
      totals: { subtotal: 25, total: 25 },
    });
    record(
      created.status === 201 && created.body?.status === "draft",
      "create draft",
      `${created.status}`,
    );
    const id = created.body?.id;
    record(Boolean(id), "draft id returned", String(id));

    if (id) {
      const saved = await call(`/api/v1/forms/${id}`, owner, "PATCH", {
        expectedRevision: created.body.revision,
        data: {
          supplier: "Acme Ltd",
          items: [{ description: "Flour", qty: "12", unitCost: "2.50", lineTotal: "30.00" }],
          subtotal: "30.00",
          total: "30.00",
        },
        totals: { subtotal: 30, total: 30 },
      });
      record(
        saved.status === 200 && Number(saved.body?.revision) === 2,
        "save draft",
        `${saved.status} rev ${saved.body?.revision}`,
      );

      const shared = await call(`/api/v1/forms/${id}/share`, owner, "POST", { expiresInDays: 7 });
      record(
        shared.status === 201 && typeof shared.body?.path === "string",
        "create share link",
        `${shared.status}`,
      );
      const token =
        String(shared.body?.path ?? "")
          .split("/")
          .pop() ?? "";

      const pub = await fetch(`${base}/api/v1/forms/public/${token}`);
      const pubBody = await pub.json().catch(() => null);
      record(
        pub.status === 200 && pubBody?.title === "Purchase order",
        "public get",
        `${pub.status}`,
      );

      const filled = await fetch(`${base}/api/v1/forms/public/${token}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          data: {
            supplier: "Acme Ltd",
            items: [{ description: "Flour", qty: "12", unitCost: "2.50", lineTotal: "30.00" }],
            subtotal: "30.00",
            total: "30.00",
          },
          submitterName: "Store keeper",
          submitterPhone: "08000000000",
        }),
      });
      record(filled.status === 201, "public submit", `${filled.status}`);

      const seen = await call(`/api/v1/forms/${id}`, approver);
      record(
        seen.status === 200 &&
          seen.body?.status === "submitted" &&
          seen.body?.channel === "public_link",
        "submitted visible to approver",
        `${seen.status} ${seen.body?.status} ${seen.body?.channel}`,
      );

      const approved = await call(`/api/v1/forms/${id}/approve`, approver, "POST", {
        expectedRevision: seen.body?.revision,
      });
      record(
        approved.status === 200 &&
          approved.body?.status === "approved" &&
          approved.body?.approved_by === UB,
        "approve by second actor",
        `${approved.status} ${approved.body?.status}`,
      );

      const selfApprove = await call(`/api/v1/forms/${id}/void`, owner, "POST", {
        expectedRevision: approved.body?.revision,
        reason: "should not be allowed to void without approve permission",
      });
      record(
        selfApprove.status === 403,
        "void needs approve permission",
        String(selfApprove.status),
      );

      const audit = await admin.query(
        "SELECT count(*)::int n FROM audit_events WHERE tenant_id=$1 AND object_type='form_instances' AND object_id=$2",
        [A, id],
      );
      record(audit.rows[0].n >= 3, "audit trail written", String(audit.rows[0].n));
    }
  }
} catch (error) {
  record(false, "suite crashed", error instanceof Error ? error.message : String(error));
} finally {
  child?.kill("SIGTERM");
  try {
    await admin?.end();
  } catch {
    /* noop */
  }
  stop();
  console.log(results.map((row) => row.join(" ")).join("\n"));
  const fails = results.filter((row) => row[0] === "FAIL");
  console.log(
    fails.length ? `FAIL ${fails.length}` : "PASS forms internal HTTP disposable (not hosted)",
  );
  process.exitCode = fails.length ? 1 : 0;
}
