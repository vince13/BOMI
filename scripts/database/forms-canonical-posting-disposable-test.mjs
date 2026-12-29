// SQL-level disposable checks for slice 4 posting (uses shared Postgres when FORMS_SLICE4_SKIP_DOCKER=1).
import pg from "pg";
import { FORMS_SCHEMA_FILES } from "./forms-disposable-schema.mjs";
import { startDisposablePostgres, stopDisposablePostgres } from "./disposable-postgres.mjs";
const container = "bomi-forms-posting-test";
const hostPort = 54347;
const databaseName = "bomi_forms_posting";
const TENANT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const BIZ = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab";
const UA = "11111111-1111-4111-8111-111111111111";
const SUPPLIER = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const ITEM1 = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const ITEM2 = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const FORM = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";

const results = [];
const record = (ok, name, extra = "") =>
  results.push([ok ? "PASS" : "FAIL", name + (extra ? ": " + extra : "")]);

async function main() {
  let databaseAdminUrl = process.env.FORMS_SLICE4_DATABASE_ADMIN_URL?.trim();
  let startedContainer = false;
  if (!databaseAdminUrl) {
    const started = await startDisposablePostgres({
      container,
      hostPort,
      databaseName,
      sqlFiles: FORMS_SCHEMA_FILES,
    });
    databaseAdminUrl = started.databaseAdminUrl;
    startedContainer = true;
  }

  const admin = new pg.Client({ connectionString: databaseAdminUrl });
  await admin.connect();

  const needsTenant = (
    await admin.query("SELECT id FROM tenants WHERE id = $1", [TENANT])
  ).rowCount === 0;
  if (needsTenant) {
    await admin.query("INSERT INTO tenants (id, legal_name, status) VALUES ($1,'T','active')", [TENANT]);
  }
  await admin.query("BEGIN");
  await admin.query("SET LOCAL session_replication_role = replica");
  await admin.query(
    `INSERT INTO user_accounts (id,status) VALUES ($1,'active') ON CONFLICT (id) DO NOTHING`,
    [UA],
  );
  await admin.query(
    `INSERT INTO tenant_memberships (tenant_id,user_account_id,status) VALUES ($1,$2,'active')
     ON CONFLICT DO NOTHING`,
    [TENANT, UA],
  );
  await admin.query(
    `INSERT INTO legal_entities (id, tenant_id, name, status, owner_user_account_id)
     VALUES ($1,$2,'Legal','active',$3) ON CONFLICT DO NOTHING`,
    [BIZ, TENANT, UA],
  );
  await admin.query(
    `INSERT INTO businesses (id, tenant_id, legal_entity_id, name, status, owner_user_account_id)
     VALUES ($1,$2,$3,'Biz','active',$4) ON CONFLICT DO NOTHING`,
    [BIZ, TENANT, BIZ, UA],
  );
  await admin.query(
    `INSERT INTO procurement_suppliers (tenant_id, id, name, scope_type, scope_id, owner_user_account_id)
     VALUES ($1,$2,'Supplier','business',$3,$4) ON CONFLICT DO NOTHING`,
    [TENANT, SUPPLIER, BIZ, UA],
  );
  await admin.query(
    `INSERT INTO inventory_items (tenant_id, id, name, scope_type, scope_id, owner_user_account_id)
     VALUES ($1,$2,'Item A','business',$3,$4), ($1,$5,'Item B','business',$3,$4) ON CONFLICT DO NOTHING`,
    [TENANT, ITEM1, BIZ, UA, ITEM2],
  );
  for (const code of ["procurement.read", "procurement.order"]) {
    await admin.query(
      `INSERT INTO procurement_permission_grants
         (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       SELECT $1, $2, perm.id, 'business', $3, 'active', $2
         FROM permissions AS perm
        WHERE perm.code = $4
          AND NOT EXISTS (
            SELECT 1 FROM procurement_permission_grants AS g
             WHERE g.tenant_id = $1 AND g.actor_user_account_id = $2 AND g.permission_id = perm.id
               AND g.scope_type = 'business' AND g.scope_id = $3 AND g.status = 'active'
          )`,
      [TENANT, UA, BIZ, code],
    );
  }
  await admin.query("COMMIT");

  const statusCheck = await admin.query(
    `SELECT 1 FROM pg_constraint WHERE conname = 'form_instances_status_check'`,
  );
  record(statusCheck.rowCount > 0, "0085/0086 status constraint present");

  const app = new pg.Client({ connectionString: databaseAdminUrl });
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
  let dup = true;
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
  await app.query("SAVEPOINT po_posting");
  try {
    await app.query(
      `INSERT INTO procurement_purchase_order_lines
         (tenant_id, purchase_order_id, line_number, item_id, description, quantity)
       VALUES ($1,$2,99,$3,'bad',1)`,
      [TENANT, poId, ITEM1],
    );
    await app.query(`INSERT INTO procurement_purchase_order_lines
         (tenant_id, purchase_order_id, line_number, item_id, description, quantity)
       VALUES ($1,$2,100,'ffffffff-ffff-4fff-8fff-ffffffffffff','fk fail',1)`, [TENANT, poId]);
    await app.query("RELEASE SAVEPOINT po_posting");
    record(false, "savepoint failure injection");
  } catch {
    await app.query("ROLLBACK TO SAVEPOINT po_posting");
    const orphan = await app.query(
      "SELECT COUNT(*)::int AS c FROM procurement_purchase_order_lines WHERE line_number >= 99",
    );
    record(orphan.rows[0].c === 0, "savepoint rollback leaves no orphan lines", String(orphan.rows[0].c));
  }
  await app.query("COMMIT");

  await admin.end();
  await app.end();
  if (startedContainer) stopDisposablePostgres(container);

  const failed = results.filter((r) => r[0] === "FAIL");
  for (const row of results) console.log(row.join(" "));
  console.log(
    JSON.stringify({
      event: failed.length ? "forms_canonical_posting_disposable_fail" : "forms_canonical_posting_disposable_ok",
      migrationsApplied: FORMS_SCHEMA_FILES.length,
      failed: failed.length,
    }),
  );
  if (failed.length) process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});