// Disposable verification for 0028: scope visibility, creator-only edits,
// read-only sharing, and daily-expense paid-row locks. Not hosted.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { FORMS_SCHEMA_FILES } from "./forms-disposable-schema.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const container = "bomi-forms-scope-test";
const port = 54346;
const db = "bomi_forms_scope";
const url = `postgresql://postgres:postgres@127.0.0.1:${port}/${db}`;
const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const BIZ1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab";
const BIZ2 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaac";
const UA = "11111111-1111-4111-8111-111111111111";
const UB = "22222222-2222-4222-8222-222222222222";
const UC = "33333333-3333-4333-8333-333333333333";
const today = new Date().toISOString().slice(0, 10);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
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
  "-e",
  "POSTGRES_USER=postgres",
  "-e",
  `POSTGRES_DB=${db}`,
  "-p",
  `127.0.0.1:${port}:5432`,
  "postgres:16-alpine",
]);

let admin;
let app;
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
  for (const file of FORMS_SCHEMA_FILES)
    await admin.query(readFileSync(path.join(root, file), "utf8"));

  await admin.query("INSERT INTO tenants (id, legal_name, status) VALUES ($1,'A','active')", [A]);
  await admin.query(
    "INSERT INTO user_accounts (id,status) VALUES ($1,'active'),($2,'active'),($3,'active')",
    [UA, UB, UC],
  );
  await admin.query(
    "INSERT INTO tenant_memberships (tenant_id,user_account_id,status) VALUES ($1,$2,'active'),($1,$3,'active'),($1,$4,'active')",
    [A, UA, UB, UC],
  );
  await admin.query(
    `INSERT INTO legal_entities (id, tenant_id, name, status, owner_user_account_id)
     VALUES ($1,$2,'Legal','active',$3)`,
    [BIZ1, A, UA],
  );
  await admin.query(
    `INSERT INTO businesses (id, tenant_id, legal_entity_id, name, status, owner_user_account_id)
     VALUES ($1,$2,$3,'Business one','active',$4), ($5,$2,$3,'Business two','active',$4)`,
    [BIZ1, A, BIZ1, UA, BIZ2],
  );
  // Fixture seeding only. UC works in business one; UB works in business two.
  await admin.query("BEGIN");
  await admin.query("SET LOCAL session_replication_role = replica");
  await admin.query(
    `INSERT INTO workflow_permission_grants
       (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
     SELECT $1, actor_id, permission.id, 'business', scope_id, 'active', $1
       FROM (VALUES ($2::uuid, $3::uuid), ($4::uuid, $5::uuid)) AS seed(actor_id, scope_id)
       CROSS JOIN permissions AS permission
      WHERE permission.code = 'workflow.submit'`,
    [A, UC, BIZ1, UB, BIZ2],
  );
  await admin.query("COMMIT");

  app = new pg.Client({ connectionString: url });
  await app.connect();
  const as = async (user) => {
    await app.query("BEGIN");
    await app.query("SET LOCAL ROLE bomi_app");
    await app.query("SELECT set_config('bomi.tenant_id',$1,true)", [A]);
    await app.query("SELECT set_config('bomi.user_account_id',$1,true)", [user]);
  };
  const commit = async () => app.query("COMMIT");
  const rollback = async () => {
    try {
      await app.query("ROLLBACK");
    } catch {
      /* noop */
    }
  };
  const failMessage = async (fn) => {
    try {
      await fn();
      return null;
    } catch (error) {
      return error.message;
    }
  };
  const template = async (code) => {
    const result = await admin.query(
      "SELECT id, code, version FROM form_templates WHERE code=$1 AND status='active'",
      [code],
    );
    return result.rows[0];
  };
  const po = await template("purchase_order");
  const daily = await template("daily_expense");

  // Business-one form by UA.
  await as(UA);
  const first = await app.query(
    `INSERT INTO form_instances (template_id, template_code, template_version, scope_type, scope_id, data)
     VALUES ($1,$2,$3,'business',$4,'{"supplier":"One"}') RETURNING id`,
    [po.id, po.code, po.version, BIZ1],
  );
  const firstId = first.rows[0].id;
  await commit();

  await as(UB);
  let seen = await app.query("SELECT id FROM form_instances WHERE id=$1", [firstId]);
  record(
    seen.rowCount === 0,
    "other-scope user cannot see business-one form",
    String(seen.rowCount),
  );
  await commit();

  await as(UC);
  seen = await app.query("SELECT id FROM form_instances WHERE id=$1", [firstId]);
  record(seen.rowCount === 1, "same-scope grant sees the form", String(seen.rowCount));
  const blocked = await app.query(
    'UPDATE form_instances SET data=\'{"supplier":"Nope"}\' WHERE id=$1',
    [firstId],
  );
  record(blocked.rowCount === 0, "same-scope non-creator cannot edit", String(blocked.rowCount));
  await commit();

  // Business-two form by UB.
  await as(UB);
  const second = await app.query(
    `INSERT INTO form_instances (template_id, template_code, template_version, scope_type, scope_id, data)
     VALUES ($1,$2,$3,'business',$4,'{"supplier":"Two"}') RETURNING id`,
    [po.id, po.code, po.version, BIZ2],
  );
  const secondId = second.rows[0].id;
  await commit();

  await as(UA);
  seen = await app.query("SELECT id FROM form_instances WHERE id=$1", [secondId]);
  record(
    seen.rowCount === 0,
    "business-one user cannot see business-two form",
    String(seen.rowCount),
  );
  await commit();

  // UA shares its form with UB read-only.
  await as(UA);
  await app.query(
    `INSERT INTO form_instance_members (tenant_id, instance_id, user_account_id, access, created_by)
     VALUES ($1,$2,$3,'read',$4)`,
    [A, firstId, UB, UA],
  );
  await commit();

  await as(UB);
  seen = await app.query("SELECT id FROM form_instances WHERE id=$1", [firstId]);
  record(seen.rowCount === 1, "shared viewer can read the form", String(seen.rowCount));
  const sharedEdit = await app.query(
    'UPDATE form_instances SET data=\'{"supplier":"Shared edit"}\' WHERE id=$1',
    [firstId],
  );
  record(sharedEdit.rowCount === 0, "shared viewer cannot edit", String(sharedEdit.rowCount));
  const selfShare = await failMessage(async () => {
    await app.query(
      `INSERT INTO form_instance_members (tenant_id, instance_id, user_account_id, access, created_by)
       VALUES ($1,$2,$3,'read',$4)`,
      [A, firstId, UA, UB],
    );
  });
  record(
    Boolean(selfShare && selfShare.includes("only the form creator")),
    "non-creator cannot share",
    selfShare ?? "no error",
  );
  await rollback();

  // Past-date catch-up and one form per person per day.
  const past = "2020-01-15";
  await as(UA);
  const pastForm = await app.query(
    `INSERT INTO form_instances (template_id, template_code, template_version, scope_type, scope_id, data)
     VALUES ($1,$2,$3,'business',$4,$5::jsonb) RETURNING id`,
    [
      daily.id,
      daily.code,
      daily.version,
      BIZ1,
      JSON.stringify({
        serial: "DE-20200115-PAST01",
        purchaseDate: past,
        vendorMode: "single",
        shopName: "Past shop",
        currency: "NGN",
        items: [
          {
            id: "past-a",
            description: "Past item",
            unitPrice: "10.00",
            quantity: "1",
            lineTotal: "10.00",
            paid: false,
          },
        ],
        total: "10.00",
      }),
    ],
  );
  record(pastForm.rowCount === 1, "past purchase date can be recorded", String(pastForm.rowCount));
  await commit();

  await as(UA);
  const pastDuplicate = await failMessage(() =>
    app.query(
      `INSERT INTO form_instances (template_id, template_code, template_version, scope_type, scope_id, data)
       VALUES ($1,$2,$3,'business',$4,$5::jsonb)`,
      [
        daily.id,
        daily.code,
        daily.version,
        BIZ1,
        JSON.stringify({ serial: "DE-20200115-PAST02", purchaseDate: past, items: [], total: "0" }),
      ],
    ),
  );
  record(
    Boolean(pastDuplicate && pastDuplicate.includes("form_instances_daily_expense_one_per_day")),
    "second form for the same person and day is rejected",
    pastDuplicate ?? "no error",
  );
  await rollback();

  await as(UC);
  const otherUserPast = await app.query(
    `INSERT INTO form_instances (template_id, template_code, template_version, scope_type, scope_id, data)
     VALUES ($1,$2,$3,'business',$4,$5::jsonb) RETURNING id`,
    [
      daily.id,
      daily.code,
      daily.version,
      BIZ1,
      JSON.stringify({ serial: "DE-20200115-PAST03", purchaseDate: past, items: [], total: "0" }),
    ],
  );
  record(
    otherUserPast.rowCount === 1,
    "another person can record the same day",
    String(otherUserPast.rowCount),
  );
  await commit();

  // Reusable vendor directory.
  await as(UA);
  const vendor = await app.query(
    `INSERT INTO expense_vendors (tenant_id, name, address, phone)
     VALUES ($1,'Past Shop','1 Market Road','08010000000')
     ON CONFLICT (tenant_id, name_key) DO UPDATE
       SET phone = EXCLUDED.phone
     RETURNING id, name, phone`,
    [A],
  );
  record(vendor.rowCount === 1 && vendor.rows[0].phone === "08010000000", "vendor saved for reuse");
  const vendorId = vendor.rows[0].id;
  await commit();

  await as(UA);
  const vendorAgain = await app.query(
    `INSERT INTO expense_vendors (tenant_id, name, address, phone)
     VALUES ($1,' past shop ','1 Market Road','08019999999')
     ON CONFLICT (tenant_id, name_key) DO UPDATE
       SET phone = EXCLUDED.phone
     RETURNING id, name, phone`,
    [A],
  );
  record(
    vendorAgain.rows[0].id === vendorId && vendorAgain.rows[0].phone === "08019999999",
    "same vendor name updates one reusable record",
    JSON.stringify(vendorAgain.rows[0]),
  );
  await commit();

  await as(UC);
  const vendorSeen = await app.query("SELECT id FROM expense_vendors WHERE id=$1", [vendorId]);
  record(vendorSeen.rowCount === 1, "vendor is selectable by another active member");
  await commit();

  // Daily expense paid-row locks.
  await as(UA);
  const created = await app.query(
    `INSERT INTO form_instances (template_id, template_code, template_version, scope_type, scope_id, data)
     VALUES ($1,$2,$3,'business',$4,$5::jsonb)
     RETURNING id, revision`,
    [
      daily.id,
      daily.code,
      daily.version,
      BIZ1,
      JSON.stringify({
        serial: `DE-${today.replaceAll("-", "")}-TEST01`,
        purchaseDate: today,
        shopName: "Test shop",
        currency: "NGN",
        items: [
          {
            id: "row-a",
            description: "Rice",
            unitPrice: "10.00",
            quantity: "2",
            lineTotal: "20.00",
            paid: false,
          },
          {
            id: "row-b",
            description: "Beans",
            unitPrice: "5.00",
            quantity: "1",
            lineTotal: "5.00",
            paid: false,
          },
        ],
        total: "25.00",
      }),
    ],
  );
  const dailyId = created.rows[0].id;
  await commit();

  await as(UA);
  const markPaid = await app.query(
    `UPDATE form_instances
        SET data = jsonb_set(data, '{items,0}', '{"id":"row-a","description":"Rice","unitPrice":"10.00","quantity":"2","lineTotal":"20.00","paid":true,"paidAt":"2026-12-13T10:00:00.000Z"}'::jsonb)
      WHERE id=$1 RETURNING revision`,
    [dailyId],
  );
  record(markPaid.rowCount === 1, "unpaid row can be marked paid", String(markPaid.rowCount));
  await commit();

  await as(UA);
  const paidEdit = await failMessage(() =>
    app.query(
      `UPDATE form_instances
          SET data = jsonb_set(data, '{items,0,description}', '"Changed"'::jsonb)
        WHERE id=$1`,
      [dailyId],
    ),
  );
  record(
    Boolean(paidEdit && paidEdit.includes("paid daily expense row is locked")),
    "paid row cannot be changed",
    paidEdit ?? "no error",
  );
  await rollback();

  await as(UA);
  const paidRemove = await failMessage(() =>
    app.query(
      `UPDATE form_instances
          SET data = jsonb_set(data, '{items}', (data->'items') - 0)
        WHERE id=$1`,
      [dailyId],
    ),
  );
  record(
    Boolean(paidRemove && paidRemove.includes("paid daily expense row is locked")),
    "paid row cannot be removed",
    paidRemove ?? "no error",
  );
  await rollback();

  await as(UA);
  const dateChange = await app.query(
    `UPDATE form_instances
        SET data = jsonb_set(
              jsonb_set(data, '{purchaseDate}', '"2020-01-01"'::jsonb),
              '{serial}',
              '"DE-20200101-DRAFT01"'::jsonb
            )
      WHERE id=$1
      RETURNING data->>'purchaseDate' AS day`,
    [dailyId],
  );
  record(
    dateChange.rowCount === 1 && dateChange.rows[0]?.day === "2020-01-01",
    "draft purchase date can change with a new serial",
    JSON.stringify(dateChange.rows[0] ?? null),
  );
  await rollback();

  await as(UA);
  await app.query(`UPDATE form_instances SET status = 'submitted' WHERE id = $1`, [dailyId]);
  const dateLocked = await failMessage(() =>
    app.query(
      `UPDATE form_instances
          SET data = jsonb_set(
                jsonb_set(data, '{purchaseDate}', '"2020-01-02"'::jsonb),
                '{serial}',
                '"DE-20200102-LOCK01"'::jsonb
              )
        WHERE id=$1`,
      [dailyId],
    ),
  );
  record(
    Boolean(dateLocked && dateLocked.includes("purchase date cannot change")),
    "submitted purchase date is fixed",
    dateLocked ?? "no error",
  );
  await rollback();

  await as(UA);
  const addRow = await app.query(
    `UPDATE form_instances
        SET data = jsonb_set(data, '{items}', (data->'items') || '[{"id":"row-c","description":"Oil","unitPrice":"3.00","quantity":"1","lineTotal":"3.00","paid":false}]'::jsonb)
      WHERE id=$1 RETURNING revision`,
    [dailyId],
  );
  record(addRow.rowCount === 1, "unpaid rows can still be added", String(addRow.rowCount));
  await commit();

  const failed = results.filter(([status]) => status === "FAIL");
  for (const [status, name] of results) console.log(`${status} ${name}`);
  if (failed.length > 0) process.exitCode = 1;
  else console.log("forms scope, sharing and daily expense disposable (not hosted)");
} finally {
  await app?.end().catch(() => {});
  await admin?.end().catch(() => {});
  try {
    docker(["rm", "-f", container]);
  } catch {
    /* noop */
  }
}
