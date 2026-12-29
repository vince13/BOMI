// Disposable verification: slice 4 posting schema, idempotency, and multi-line PO integrity.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { FORMS_SCHEMA_FILES } from "./forms-disposable-schema.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const container = "bomi-forms-posting-test";
const port = 54347;
const db = "bomi_forms_posting";
const url = `postgresql://postgres:postgres@127.0.0.1:${port}/${db}`;
const TENANT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const BIZ = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab";
const UA = "11111111-1111-4111-8111-111111111111";
const SUPPLIER = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const ITEM1 = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const ITEM2 = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const FORM = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const record = (ok, name, extra = "") =>
  results.push([ok ? "PASS" : "FAIL", name + (extra ? ": " + extra : "")]);
const docker = (args) => execFileSync("docker", args, { stdio: "ignore" });

try {
  docker(["rm", "-f", container]);
} catch {
  /* noop */
}
docker([
  "run",
  "-d",
  "--name",
  container,
  "-e",
  "POSTGRES_PASSWORD=postgres",
  "-p",
  `127.0.0.1:${port}:5432`,
  "-e",
  `POSTGRES_DB=${db}`,
  "postgres:16-alpine",
]);

let admin;
let app;
try {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const c = new pg.Client({ connectionString: url });
    try {
      await c.connect();
      await c.query("SELECT 1");
      admin = c;
      break;
    } catch {
      await c.end().catch(() => {});
      await sleep(1000);
    }
  }
  if (!admin) throw new Error("database not ready");
  for (const file of FORMS_SCHEMA_FILES) {
    await admin.query(readFileSync(path.join(root, file), "utf8"));
  }

  await admin.query("INSERT INTO tenants (id, legal_name, status) VALUES ($1,'T','active')", [
    TENANT,
  ]);
  await admin.query("INSERT INTO user_accounts (id,status) VALUES ($1,'active')", [UA]);
  await admin.query(
    "INSERT INTO tenant_memberships (tenant_id,user_account_id,status) VALUES ($1,$2,'active')",
    [TENANT, UA],
  );
  await admin.query(
    `INSERT INTO legal_entities (id, tenant_id, name, status, owner_user_account_id)
     VALUES ($1,$2,'Legal','active',$3)`,
    [BIZ, TENANT, UA],
  );
  await admin.query(
    `INSERT INTO businesses (id, tenant_id, legal_entity_id, name, status, owner_user_account_id)
     VALUES ($1,$2,$3,'Biz','active',$4)`,
    [BIZ, TENANT, BIZ, UA],
  );
  await admin.query("BEGIN");
  await admin.query("SET LOCAL session_replication_role = replica");
  await admin.query(
    `INSERT INTO procurement_suppliers (tenant_id, id, name, scope_type, scope_id, owner_user_account_id)
     VALUES ($1,$2,'Supplier','business',$3,$4)`,
    [TENANT, SUPPLIER, BIZ, UA],
  );
  await admin.query(
    `INSERT INTO inventory_items (tenant_id, id, name, scope_type, scope_id, owner_user_account_id)
     VALUES ($1,$2,'Item A','business',$3,$4), ($1,$5,'Item B','business',$3,$4)`,
    [TENANT, ITEM1, BIZ, UA, ITEM2],
  );
  await admin.query(
    `INSERT INTO procurement_permission_grants
       (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
     SELECT $1,$2,p.id,'business',$3,'active',$2 FROM permissions p WHERE p.code='procurement.order'`,
    [TENANT, UA, BIZ],
  );
  const tpl = await admin.query(
    "SELECT id, code, version FROM form_templates WHERE code='purchase_order' AND status='active'",
  );
  const template = tpl.rows[0];
  await admin.query(
    `INSERT INTO form_instances
       (id, tenant_id, template_id, template_code, template_version, scope_type, scope_id,
        status, data, created_by, revision, approved_by, approved_at)
     VALUES ($1,$2,$3,$4,$5,'business',$6,'approved_pending_posting',
             '{"supplierId":"${SUPPLIER}","items":[{"itemId":"${ITEM1}","description":"A","qty":2},{"itemId":"${ITEM2}","description":"B","qty":3}]}',
             $7, 1, $7, now())`,
    [FORM, TENANT, template.id, template.code, template.version, BIZ, UA],
  );
  await admin.query("COMMIT");

  app = new pg.Client({ connectionString: url });
  await app.connect();
  const asApp = async () => {
    await app.query("BEGIN");
    await app.query("SET LOCAL ROLE bomi_app");
    await app.query("SELECT set_config('bomi.tenant_id',$1,true)", [TENANT]);
    await app.query("SELECT set_config('bomi.user_account_id',$1,true)", [UA]);
  };

  await asApp();
  const po = await app.query(
    `INSERT INTO procurement_purchase_orders
       (tenant_id, supplier_id, scope_type, scope_id, document_number, source_form_instance_id, owner_user_account_id)
     VALUES ($1,$2,'business',$3,'PO-1001',$4,$5) RETURNING id`,
    [TENANT, SUPPLIER, BIZ, FORM, UA],
  );
  const poId = po.rows[0].id;
  await app.query(
    `INSERT INTO procurement_purchase_order_lines
       (tenant_id, purchase_order_id, line_number, item_id, description, quantity)
     VALUES ($1,$2,1,$3,'A',2), ($1,$2,2,$4,'B',3)`,
    [TENANT, poId, ITEM1, ITEM2],
  );
  await app.query("COMMIT");
  record(true, "multi-line PO header and lines insert");

  await asApp();
  let dup;
  try {
    await app.query(
      `INSERT INTO procurement_purchase_orders
         (tenant_id, supplier_id, scope_type, scope_id, document_number, source_form_instance_id, owner_user_account_id)
       VALUES ($1,$2,'business',$3,'PO-DUP',$4,$5)`,
      [TENANT, SUPPLIER, BIZ, FORM, UA],
    );
    dup = false;
  } catch {
    dup = true;
  }
  await app.query("ROLLBACK");
  record(dup, "duplicate header per source form blocked");

  await asApp();
  await app.query(
    `INSERT INTO form_posting_attempts (tenant_id, instance_id, idempotency_key, status, created_by)
     VALUES ($1,$2,'canonical_v1','in_progress',$3)`,
    [TENANT, FORM, UA],
  );
  let attemptDup = false;
  try {
    await app.query(
      `INSERT INTO form_posting_attempts (tenant_id, instance_id, idempotency_key, status, created_by)
       VALUES ($1,$2,'canonical_v1','in_progress',$3)`,
      [TENANT, FORM, UA],
    );
  } catch {
    attemptDup = true;
  }
  await app.query("COMMIT");
  record(attemptDup, "posting attempt idempotency row is unique");

  await asApp();
  const transition = await app.query(
    `UPDATE form_instances SET status='posting_in_progress' WHERE id=$1 AND status='approved_pending_posting' RETURNING status`,
    [FORM],
  );
  await app.query(
    `UPDATE form_instances SET status='posted', posted_at=now() WHERE id=$1 AND status='posting_in_progress' RETURNING status`,
    [FORM],
  );
  await app.query("COMMIT");
  record(transition.rowCount === 1, "posting_in_progress lifecycle transition");

  const lineCount = await admin.query(
    "SELECT COUNT(*)::int AS c FROM procurement_purchase_order_lines WHERE purchase_order_id=$1",
    [poId],
  );
  record(lineCount.rows[0].c === 2, "two PO lines persisted", String(lineCount.rows[0].c));
} finally {
  if (app) await app.end().catch(() => {});
  if (admin) await admin.end().catch(() => {});
  try {
    docker(["rm", "-f", container]);
  } catch {
    /* noop */
  }
}

const failed = results.filter((r) => r[0] === "FAIL");
for (const row of results) console.log(row.join(" "));
console.log(
  JSON.stringify({
    event: failed.length ? "forms_canonical_posting_disposable_fail" : "forms_canonical_posting_disposable_ok",
    failed: failed.length,
  }),
);
process.exit(failed.length ? 1 : 0);