// Disposable verification for 0024 forms foundation + 024 RLS. No shared/hosted DB.
import { execFileSync, spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { FORMS_SCHEMA_FILES } from "./forms-disposable-schema.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const container = "bomi-forms-test";
const port = 54345;
const url = `postgresql://postgres:postgres@127.0.0.1:${port}/bomi_forms`;
const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const UA = "11111111-1111-4111-8111-111111111111";
const UB = "22222222-2222-4222-8222-222222222222";
const UC = "33333333-3333-4333-8333-333333333333";
const BIZ = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab";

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
  "POSTGRES_DB=bomi_forms",
  "-p",
  `127.0.0.1:${port}:5432`,
  "postgres:16-alpine",
]);
let admin;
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
  for (const f of files) await admin.query(readFileSync(path.join(root, f), "utf8"));
  await admin.query(
    "INSERT INTO tenants (id, legal_name, status) VALUES ($1,'A','active'),($2,'B','active')",
    [A, B],
  );
  await admin.query(
    "INSERT INTO user_accounts (id,status) VALUES ($1,'active'),($2,'active'),($3,'active')",
    [UA, UB, UC],
  );
  await admin.query(
    "INSERT INTO tenant_memberships (tenant_id,user_account_id,status) VALUES ($1,$2,'active'),($1,$3,'active'),($4,$5,'active')",
    [A, UA, UB, B, UC],
  );
  await admin
    .query(
      "INSERT INTO businesses (id, tenant_id, legal_entity_id, name, status, owner_user_account_id) VALUES ($1,$2,$1,'Business','active',$3)",
      [BIZ, A, UA],
    )
    .catch(async () => {
      // businesses requires a legal entity; create one first
      await admin.query(
        "INSERT INTO legal_entities (id, tenant_id, name, status, owner_user_account_id) VALUES ($1,$2,'Legal','active',$3)",
        [BIZ, A, UA],
      );
      await admin.query(
        "INSERT INTO businesses (id, tenant_id, legal_entity_id, name, status, owner_user_account_id) VALUES ($1,$2,$1,'Business','active',$3)",
        [BIZ, A, UA],
      );
    });

  // Reviewers need the catalogue permission at the exact scope. The policy
  // no longer lets any tenant member update a submitted form.
  await admin.query("BEGIN");
  await admin.query("SET LOCAL session_replication_role = replica");
  await admin.query(
    `INSERT INTO workflow_permission_grants
       (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
     SELECT $1, $2, permission.id, 'business', $3, 'active', $1
       FROM permissions AS permission
      WHERE permission.code = 'workflow.approve'`,
    [A, UB, BIZ],
  );
  await admin.query(
    `INSERT INTO workflow_permission_grants
       (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
     SELECT $1, $2, permission.id, 'business', $3, 'active', $1
       FROM permissions AS permission
      WHERE permission.code = 'workflow.approve'`,
    [A, UA, BIZ],
  );
  await admin.query("COMMIT");

  const app = new pg.Client({ connectionString: url });
  await app.connect();
  const as = async (tenant, user) => {
    await app.query("BEGIN");
    await app.query("SET LOCAL ROLE bomi_app");
    await app.query("SELECT set_config('bomi.tenant_id',$1,true)", [tenant]);
    await app.query("SELECT set_config('bomi.user_account_id',$1,true)", [user]);
  };
  const commit = async () => {
    await app.query("COMMIT");
  };
  const rollback = async () => {
    try {
      await app.query("ROLLBACK");
    } catch {
      /* noop */
    }
  };
  const expectFail = async (fn) => {
    try {
      await fn();
      return null;
    } catch (e) {
      return e.message;
    }
  };

  await as(A, UA);
  const tpl = await app.query(
    "SELECT id, code, version FROM form_templates WHERE code='purchase_order'",
  );
  record(tpl.rowCount === 1, "platform template visible", String(tpl.rowCount));
  const tplId = tpl.rows[0].id;

  const ins = await app.query(
    `INSERT INTO form_instances (template_id, template_code, template_version, scope_type, scope_id, data)
     VALUES ($1,$2,$3,'business',$4,'{"supplier":"Test"}') RETURNING id,status,revision,tenant_id,created_by`,
    [tplId, "purchase_order", 1, BIZ],
  );
  const inst = ins.rows[0];
  record(
    inst.status === "draft" &&
      Number(inst.revision) === 1 &&
      inst.tenant_id === A &&
      inst.created_by === UA,
    "create draft with server identity",
    JSON.stringify(inst),
  );
  await commit();

  await as(A, UA);
  const upd = await app.query(
    'UPDATE form_instances SET data=\'{"supplier":"Test 2"}\' WHERE id=$1 RETURNING revision',
    [inst.id],
  );
  record(
    Number(upd.rows[0].revision) === 2,
    "draft edit increments revision",
    String(upd.rows[0].revision),
  );
  await commit();

  await as(A, UA);
  const sub = await app.query(
    "UPDATE form_instances SET status='submitted', submitted_by=$2, submitted_at=now() WHERE id=$1 RETURNING revision,status",
    [inst.id, UA],
  );
  record(
    sub.rows[0].status === "submitted" && Number(sub.rows[0].revision) === 3,
    "submit transition",
    JSON.stringify(sub.rows[0]),
  );
  await commit();

  await as(A, UA);
  const mut = await expectFail(() =>
    app.query("UPDATE form_instances SET data='{}' WHERE id=$1", [inst.id]),
  );
  record(Boolean(mut && mut.includes("immutable")), "submitted data immutable", mut ?? "no error");
  await rollback();

  await as(A, UB);
  const appr = await app.query(
    "UPDATE form_instances SET status='approved', reviewed_by=$2, reviewed_at=now(), approved_by=$2, approved_at=now() WHERE id=$1 RETURNING revision,status",
    [inst.id, UB],
  );
  record(
    appr.rows[0].status === "approved" && Number(appr.rows[0].revision) === 4,
    "approve by different actor",
    JSON.stringify(appr.rows[0]),
  );
  await commit();

  await as(A, UB);
  const bad = await expectFail(() =>
    app.query("UPDATE form_instances SET status='draft' WHERE id=$1", [inst.id]),
  );
  record(
    Boolean(bad && bad.includes("invalid form transition")),
    "invalid transition rejected",
    bad ?? "no error",
  );
  await rollback();

  // no-self approval
  await as(A, UA);
  const ins2 = await app.query(
    `INSERT INTO form_instances (template_id, template_code, template_version, scope_type, scope_id, data)
     VALUES ($1,'purchase_order',1,'business',$2,'{}') RETURNING id`,
    [tplId, BIZ],
  );
  const id2 = ins2.rows[0].id;
  await app.query(
    "UPDATE form_instances SET status='submitted', submitted_by=$2, submitted_at=now() WHERE id=$1",
    [id2, UA],
  );
  await commit();
  await as(A, UA);
  const self = await expectFail(() =>
    app.query(
      "UPDATE form_instances SET status='approved', reviewed_by=$2, reviewed_at=now(), approved_by=$2, approved_at=now() WHERE id=$1",
      [id2, UA],
    ),
  );
  record(
    Boolean(self && self.includes("submitter cannot review")),
    "no-self approval",
    self ?? "no error",
  );
  await rollback();

  // review reason is required for reject/clarification
  await as(A, UB);
  const noReason = await expectFail(() =>
    app.query(
      "UPDATE form_instances SET status='rejected', reviewed_by=$2, reviewed_at=now() WHERE id=$1",
      [id2, UB],
    ),
  );
  record(
    Boolean(noReason && noReason.includes("review reason is required")),
    "reject requires reason",
    noReason ?? "no error",
  );
  await rollback();
  await as(A, UB);
  const rejected = await app.query(
    "UPDATE form_instances SET status='rejected', reviewed_by=$2, reviewed_at=now(), review_reason='Short delivered' WHERE id=$1 RETURNING status,revision",
    [id2, UB],
  );
  record(
    rejected.rows[0].status === "rejected",
    "reject with reason",
    JSON.stringify(rejected.rows[0]),
  );
  await commit();

  // public link: token get + submit without session actor
  await as(A, UA);
  const ins3 = await app.query(
    `INSERT INTO form_instances (template_id, template_code, template_version, scope_type, scope_id, data, public_token_hash, token_expires_at)
     VALUES ($1,'purchase_order',1,'business',$2,'{"supplier":"Draft"}','hash-public-1', now() + interval '7 days') RETURNING id`,
    [tplId, BIZ],
  );
  const id3 = ins3.rows[0].id;
  await commit();

  const publicSession = async () => {
    await app.query("BEGIN");
    await app.query("SET LOCAL ROLE bomi_app");
  };
  await publicSession();
  const pub = await app.query("SELECT * FROM bomi.form_public_get('hash-public-1')");
  record(
    pub.rowCount === 1 && pub.rows[0].template_code === "purchase_order",
    "public link returns form",
    String(pub.rowCount),
  );
  await commit();

  await publicSession();
  const pubSubmit = await app.query(
    "SELECT bomi.form_public_submit('hash-public-1','{\"supplier\":\"Filled\"}'::jsonb,'Cashier','08012345678') AS id",
  );
  record(
    pubSubmit.rows[0].id === id3,
    "public submit returns instance",
    String(pubSubmit.rows[0].id),
  );
  await commit();

  await as(A, UA);
  const afterPublic = await app.query(
    "SELECT status, channel, submitter_name, submitter_phone, submitted_by, public_token_hash FROM form_instances WHERE id=$1",
    [id3],
  );
  const row3 = afterPublic.rows[0];
  record(
    row3.status === "submitted" &&
      row3.channel === "public_link" &&
      row3.submitter_name === "Cashier" &&
      row3.submitted_by === null &&
      row3.public_token_hash === null,
    "public submit locks form and clears token",
    JSON.stringify(row3),
  );
  await commit();

  await publicSession();
  const reuse = await expectFail(() =>
    app.query("SELECT bomi.form_public_submit('hash-public-1','{}'::jsonb,'Again',NULL)"),
  );
  record(
    Boolean(reuse && reuse.includes("invalid or expired")),
    "used token rejected",
    reuse ?? "no error",
  );
  await rollback();

  // expired token
  await as(A, UA);
  await app.query(
    `INSERT INTO form_instances (template_id, template_code, template_version, scope_type, scope_id, data, public_token_hash, token_expires_at)
     VALUES ($1,'purchase_order',1,'business',$2,'{}','hash-expired', now() - interval '1 day')`,
    [tplId, BIZ],
  );
  await commit();
  await publicSession();
  const expired = await app.query("SELECT * FROM bomi.form_public_get('hash-expired')");
  record(expired.rowCount === 0, "expired token hidden", String(expired.rowCount));
  await commit();
  await publicSession();
  const expiredSubmit = await expectFail(() =>
    app.query("SELECT bomi.form_public_submit('hash-expired','{}'::jsonb,'Late',NULL)"),
  );
  record(
    Boolean(expiredSubmit && expiredSubmit.includes("invalid or expired")),
    "expired token cannot submit",
    expiredSubmit ?? "no error",
  );
  await rollback();

  // cross-tenant
  await as(B, UC);
  const cross = await app.query("SELECT count(*)::int n FROM form_instances");
  record(cross.rows[0].n === 0, "tenant isolation", String(cross.rows[0].n));
  await commit();

  // delete denied
  await as(A, UA);
  const del = await expectFail(() =>
    app.query("DELETE FROM form_instances WHERE id=$1", [inst.id]),
  );
  record(Boolean(del), "no delete policy", del ?? "delete allowed");
  await rollback();

  if (process.env.FORMS_HTTP === "1") {
    // Real controller + PublicRequestRunner + SQL functions over HTTP.
    const raw = `http-test-${randomBytes(12).toString("hex")}`;
    const hash = createHash("sha256").update(raw).digest("hex");
    await admin.query(
      `INSERT INTO form_instances (tenant_id, template_id, template_code, template_version, scope_type, scope_id, data, public_token_hash, token_expires_at, created_by)
       VALUES ($1,$2,'purchase_order',1,'business',$3,'{"supplier":"HTTP draft"}',$4, now() + interval '7 days',$5)`,
      [A, tplId, BIZ, hash, UA],
    );
    const port = 4101;
    const child = spawn(process.execPath, ["apps/server/dist/main.js"], {
      cwd: root,
      env: { ...process.env, DATABASE_URL: url, PORT: String(port) },
      stdio: "ignore",
    });
    const base = `http://127.0.0.1:${port}`;
    let ready = false;
    for (let i = 0; i < 60; i += 1) {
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
    record(ready, "api started for public link", String(ready));
    if (ready) {
      const get1 = await fetch(`${base}/api/v1/forms/public/${raw}`);
      const get1Body = await get1.json().catch(() => null);
      record(
        get1.status === 200 && get1Body?.title === "Purchase order",
        "HTTP public get",
        `${get1.status} ${JSON.stringify(get1Body?.title ?? null)}`,
      );
      const post = await fetch(`${base}/api/v1/forms/public/${raw}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          data: { supplier: "HTTP filled" },
          submitterName: "Phone User",
          submitterPhone: "08000000000",
        }),
      });
      const postBody = await post.json().catch(() => null);
      record(
        post.status === 201 && Boolean(postBody?.id),
        "HTTP public submit",
        String(post.status),
      );
      const get2 = await fetch(`${base}/api/v1/forms/public/${raw}`);
      const get2Body = await get2.json().catch(() => null);
      record(
        get2.status === 403 && get2Body?.code === "form_link_invalid",
        "HTTP used link rejected",
        `${get2.status} ${get2Body?.code ?? ""}`,
      );
    }
    child.kill("SIGTERM");
  }

  await app.end();
  await admin.end();
  console.log(results.map((r) => r.join(" ")).join("\n"));
  const fails = results.filter((r) => r[0] === "FAIL");
  console.log(
    fails.length ? `FAIL ${fails.length}` : "PASS forms foundation disposable (not hosted)",
  );
  process.exitCode = fails.length ? 1 : 0;
} finally {
  stop();
}
