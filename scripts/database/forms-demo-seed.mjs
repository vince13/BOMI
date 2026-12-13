// Local-only demo fixture for reviewing the forms UI. Leaves the container running.
// Usage: node scripts/database/forms-demo-seed.mjs
// Stop: docker rm -f bomi-forms-demo
import { execFileSync } from "node:child_process";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { FORMS_SCHEMA_FILES } from "./forms-disposable-schema.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const container = "bomi-forms-demo";
const port = 54350;
const db = "bomi_forms_demo";
const adminUrl = `postgresql://postgres:postgres@127.0.0.1:${port}/${db}`;
const appUrl = `postgresql://bomi_login:test@127.0.0.1:${port}/${db}`;
const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const UA = "11111111-1111-4111-8111-111111111111";
const UB = "22222222-2222-4222-8222-222222222222";
const BIZ = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab";
const SUBMIT = "11111111-1111-4111-8111-111111111117";
const APPROVE = "11111111-1111-4111-8111-111111111118";
const WORKFORCE_READ = "11111111-1111-4111-8111-111111111113";
const MANAGE_GRANTS = "11111111-1111-4111-8111-111111111121";
const SYSTEM_USER = "00000000-0000-4000-8000-000000000001";
const MANAGE_STRUCTURE = "11111111-1111-4111-8111-111111111114";
const MANAGE_EMPLOYMENT = "11111111-1111-4111-8111-111111111115";
const DEPT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaac";
const TEAM = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaad";
const POSITION = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaae";
const MEMBER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaf";
const EMPLOYMENT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaab0";
const ASSIGNMENT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaab1";
const ISSUER = "https://local.test/auth/v1";
const SECRET = "local-test-secret";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function mint(subject) {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const header = encode({ alg: "HS256", typ: "JWT" });
  const payload = encode({
    sub: subject,
    aud: "authenticated",
    iss: ISSUER,
    role: "authenticated",
    exp: Math.floor(Date.now() / 1000) + 12 * 3600,
  });
  const signature = createHmac("sha256", SECRET).update(`${header}.${payload}`).digest("base64url");
  return `${header}.${payload}.${signature}`;
}

try {
  execFileSync("docker", ["rm", "-f", container], { stdio: "ignore" });
} catch {
  /* noop */
}
execFileSync(
  "docker",
  [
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
  ],
  { stdio: "ignore" },
);
await sleep(3000);

let admin = null;
for (let attempt = 0; attempt < 30; attempt += 1) {
  const client = new pg.Client({ connectionString: adminUrl });
  try {
    await client.connect();
    await client.query("SELECT 1");
    admin = client;
    break;
  } catch {
    await client.end().catch(() => {});
    await sleep(1000);
  }
}
if (!admin) throw new Error("demo database did not become ready");
for (const file of FORMS_SCHEMA_FILES)
  await admin.query(readFileSync(path.join(root, file), "utf8"));
await admin.query("ALTER ROLE bomi_login LOGIN PASSWORD 'test'");
// Local fixture only: the hosted 0021 helper is not part of this disposable schema.
await admin.query(`CREATE OR REPLACE FUNCTION bomi.actor_may_provision_tenant_membership()
  RETURNS boolean LANGUAGE sql STABLE SET search_path = pg_catalog
  AS $$ SELECT bomi.is_active_member(bomi.current_tenant_id()) $$`);
await admin.query(
  "INSERT INTO tenants (id, legal_name, status) VALUES ($1,'D Sams Demo','active')",
  [A],
);
await admin.query(
  "INSERT INTO user_accounts (id, supabase_user_id, status) VALUES ($1,$1,'active'),($2,$2,'active')",
  [UA, UB],
);
await admin.query(
  "INSERT INTO tenant_memberships (tenant_id,user_account_id,status) VALUES ($1,$2,'active'),($1,$3,'active')",
  [A, UA, UB],
);
await admin.query(
  "INSERT INTO legal_entities (id, tenant_id, name, status, owner_user_account_id) VALUES ($1,$2,'D Sams Legal','active',$3)",
  [BIZ, A, UA],
);
await admin.query(
  "INSERT INTO businesses (id, tenant_id, legal_entity_id, name, status, owner_user_account_id) VALUES ($1,$2,$1,'D Sams Oven & Table','active',$3)",
  [BIZ, A, UA],
);
await admin.query("BEGIN");
await admin.query("SET LOCAL session_replication_role = replica");
await admin.query(
  `INSERT INTO workflow_permission_grants (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
   VALUES ($1,$2,$3,'business',$4,'active',$2), ($1,$5,$6,'business',$4,'active',$5)`,
  [A, UA, SUBMIT, BIZ, UB, APPROVE],
);
await admin.query(
  `INSERT INTO workforce_permission_grants (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
   VALUES ($1,$2,$3,'business',$4,'active',$2), ($1,$2,$5,'business',$4,'active',$2),
          ($1,$2,$6,'business',$4,'active',$2)`,
  [A, UA, WORKFORCE_READ, BIZ, MANAGE_STRUCTURE, MANAGE_EMPLOYMENT],
);
await admin.query(
  `INSERT INTO access_permission_grants (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
   VALUES ($1,$2,$3,'tenant',NULL,'active',$2),
          ($1,$2,$3,'business',$4,'active',$2),
          ($1,$2,$5,'tenant',NULL,'revoked',$2),
          ($1,$6,$3,'tenant',NULL,'active',$6),
          ($1,$6,$5,'business',$4,'active',$6),
          ($1,$7,$3,'business',$4,'revoked',$7)`,
  [A, UA, MANAGE_GRANTS, BIZ, WORKFORCE_READ, UB, SYSTEM_USER],
);
await admin.query(
  `INSERT INTO departments (id, tenant_id, name, status, scope_type, scope_id, owner_user_account_id)
   VALUES ($1,$2,'Bakery','active','business',$3,$4)`,
  [DEPT, A, BIZ, UA],
);
await admin.query(
  `INSERT INTO teams (id, tenant_id, department_id, name, status, scope_type, scope_id, owner_user_account_id)
   VALUES ($1,$2,$3,'Morning shift','active','business',$4,$5)`,
  [TEAM, A, DEPT, BIZ, UA],
);
await admin.query(
  `INSERT INTO positions (id, tenant_id, department_id, name, responsibility, status, scope_type, scope_id, owner_user_account_id)
   VALUES ($1,$2,$3,'Head baker','Runs the bakery shift.','active','business',$4,$5)`,
  [POSITION, A, DEPT, BIZ, UA],
);
await admin.query(
  `INSERT INTO workforce_members (id, tenant_id, legal_name, user_account_id, status, scope_type, scope_id, owner_user_account_id)
   VALUES ($1,$2,'Demo Baker',$3,'active','business',$4,$5)`,
  [MEMBER, A, UA, BIZ, UA],
);
await admin.query(
  `INSERT INTO employments (id, tenant_id, workforce_member_id, status, scope_type, scope_id, owner_user_account_id)
   VALUES ($1,$2,$3,'active','business',$4,$5)`,
  [EMPLOYMENT, A, MEMBER, BIZ, UA],
);
await admin.query(
  `INSERT INTO assignments (id, tenant_id, employment_id, scope_type, scope_id, department_id, team_id, position_id, status, owner_user_account_id)
   VALUES ($1,$2,$3,'business',$4,$5,$6,$7,'active',$8)`,
  [ASSIGNMENT, A, EMPLOYMENT, BIZ, DEPT, TEAM, POSITION, UA],
);
await admin.query("COMMIT");

const tpl = await admin.query("SELECT id, version FROM form_templates WHERE code='purchase_order'");
const tplId = tpl.rows[0].id;
const rawToken = `demo-${randomBytes(16).toString("base64url")}`;
const tokenHash = createHash("sha256").update(rawToken).digest("hex");

const items = [
  { description: "Bread flour", qty: "10", unit: "bag", unitCost: "42.50", lineTotal: "425.00" },
  { description: "Butter", qty: "4", unit: "carton", unitCost: "58.00", lineTotal: "232.00" },
];
const data = {
  supplier: "Lagos Bakery Supplies",
  supplierContact: "0803 000 0000",
  orderDate: "2026-12-12",
  requiredDate: "2026-12-15",
  deliveryLocation: "Main kitchen",
  paymentTerms: "14 days",
  items,
  subtotal: "657.00",
  delivery: "0",
  tax: "0",
  total: "657.00",
  instructions: "Deliver before 10am.",
  requestedBy: "Store keeper",
};

async function insertForm({ status, token, submitted, approved }) {
  const result = await admin.query(
    `INSERT INTO form_instances
       (tenant_id, template_id, template_code, template_version, scope_type, scope_id, status, revision,
        data, subtotal, tax, total, currency, submitter_name, submitted_by, submitted_at,
        reviewed_by, reviewed_at, review_reason, approved_by, approved_at, channel, created_by)
     VALUES ($1,$2,'purchase_order',$3,'business',$4,$5,$6,$7::jsonb,657,0,657,'NGN',$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
     RETURNING id`,
    [
      A,
      tplId,
      tpl.rows[0].version,
      BIZ,
      status,
      approved ? 4 : submitted ? 3 : 1,
      JSON.stringify(data),
      submitted ? "Store keeper" : null,
      submitted ? UA : null,
      submitted ? new Date().toISOString() : null,
      approved ? UB : null,
      approved ? new Date().toISOString() : null,
      approved ? "Checked against delivery." : null,
      approved ? UB : null,
      approved ? new Date().toISOString() : null,
      token ? "public_link" : "internal",
      UA,
    ],
  );
  if (token) {
    await admin.query(
      "UPDATE form_instances SET public_token_hash=$2, token_expires_at=now() + interval '7 days' WHERE id=$1",
      [result.rows[0].id, tokenHash],
    );
  }
  return result.rows[0].id;
}

const draftId = await insertForm({
  status: "draft",
  token: true,
  submitted: false,
  approved: false,
});
const submittedId = await insertForm({ status: "submitted", submitted: true, approved: false });
const approvedId = await insertForm({ status: "approved", submitted: true, approved: true });
await admin.end();

console.log(
  JSON.stringify(
    {
      event: "forms_demo_ready",
      container,
      adminUrl,
      appUrl,
      tenantId: A,
      users: { submitter: UA, approver: UB },
      tokens: { submitter: mint(UA), approver: mint(UB) },
      forms: { draftId, submittedId, approvedId },
      publicLink: `/f/${rawToken}`,
      stop: `docker rm -f ${container}`,
    },
    null,
    2,
  ),
);
