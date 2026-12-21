// Disposable D Sams BFF to BOMI recruitment e2e for mandate 63839.
// Uses only local Postgres, local BOMI and local D Sams. Never production.
import { spawn } from "node:child_process";
import { createHmac, randomBytes } from "node:crypto";
import { mkdirSync, rmSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const dsamsRoot = path.join(root, "DSams Oven & Table");
const adminUrl = "postgresql://postgres:postgres@127.0.0.1:54329/bomi";
const appUrl = "postgresql://bomi_recruitment_login:test@127.0.0.1:54329/bomi";
const credentialKey = Buffer.alloc(32, 9).toString("base64");
const jwtSecret = "recruitment-http-pg-secret";
const issuer = "https://project-ref.supabase.co/auth/v1";
const audience = "authenticated";
const tenantA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const tenantB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const storefrontA = "a5000000-0000-4000-8000-000000000001";
const userA = "11111111-1111-4111-8111-111111111111";
const subjectA = "44444444-4444-4444-8444-444444444444";
const subjectB = "55555555-5555-4555-8555-555555555555";
const businessA = "a2000000-0000-4000-8000-000000000001";
const bomiPort = 4010;
const dsamsPort = 3010;
const objectDir = path.join(root, ".tmp/recruitment-63839-objects");
const evidence = {
  startedAt: new Date().toISOString(),
  checks: [],
};

if (!adminUrl.includes("127.0.0.1:54329")) {
  throw new Error("Refusing to run recruitment e2e outside local Postgres.");
}

function record(name, ok, detail) {
  evidence.checks.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
  if (!ok) throw new Error(`${name}: ${detail ?? "failed"}`);
}

function token(subject) {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(
    JSON.stringify({ sub: subject, iss: issuer, aud: audience, exp: 4_000_000_000 }),
  ).toString("base64url");
  const signature = createHmac("sha256", jwtSecret).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${signature}`;
}

async function waitFor(url, timeoutMs = 60_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const response = await fetch(url);
      if (response.ok || response.status === 404 || response.status === 503) return;
    } catch {
      // still starting
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

function start(command, args, options) {
  const child = spawn(command, args, {
    ...options,
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", (chunk) => process.stdout.write(chunk));
  child.stderr.on("data", (chunk) => process.stderr.write(chunk));
  return child;
}

const children = [];
function shutdown() {
  for (const child of children) {
    if (!child.killed) child.kill("SIGTERM");
  }
}

process.on("exit", shutdown);
process.on("SIGINT", () => {
  shutdown();
  process.exit(1);
});

rmSync(objectDir, { recursive: true, force: true });
mkdirSync(objectDir, { recursive: true });

const admin = new pg.Client({ connectionString: adminUrl });
await admin.connect();

process.env.STOREFRONT_CREDENTIAL_KEY = credentialKey;
process.env.STOREFRONT_CREDENTIAL_KEY_VERSION = "1";
const { encryptSigningSecret, generateCredentialKeyPrefix, hashSecret } = await import(
  path.join(root, "apps/server/dist/infrastructure/storefront/credential-crypto.js")
);

try {
  await admin.query(`
    DROP POLICY IF EXISTS recruitment_application_documents_delete ON recruitment_application_documents;
    DROP POLICY IF EXISTS recruitment_application_documents_insert ON recruitment_application_documents;
    DROP POLICY IF EXISTS recruitment_application_documents_select ON recruitment_application_documents;
    DROP POLICY IF EXISTS recruitment_application_events_insert ON recruitment_application_events;
    DROP POLICY IF EXISTS recruitment_application_events_select ON recruitment_application_events;
    DROP POLICY IF EXISTS recruitment_application_notes_insert ON recruitment_application_notes;
    DROP POLICY IF EXISTS recruitment_application_notes_select ON recruitment_application_notes;
    DROP POLICY IF EXISTS recruitment_applications_update ON recruitment_applications;
    DROP POLICY IF EXISTS recruitment_applications_insert ON recruitment_applications;
    DROP POLICY IF EXISTS recruitment_applications_select ON recruitment_applications;
    DROP POLICY IF EXISTS recruitment_openings_update ON recruitment_openings;
    DROP POLICY IF EXISTS recruitment_openings_insert ON recruitment_openings;
    DROP POLICY IF EXISTS recruitment_openings_select ON recruitment_openings;
    DROP POLICY IF EXISTS recruitment_permission_grants_update ON recruitment_permission_grants;
    DROP POLICY IF EXISTS recruitment_permission_grants_insert ON recruitment_permission_grants;
    DROP POLICY IF EXISTS recruitment_permission_grants_select ON recruitment_permission_grants;
  `);
  const { readFileSync } = await import("node:fs");
  await admin.query(readFileSync(path.join(root, "database/functions/009_recruitment.sql"), "utf8"));
  await admin.query(readFileSync(path.join(root, "database/policies/034_recruitment_rls.sql"), "utf8"));
  await admin.query(readFileSync(path.join(root, "database/migrations/0060_recruitment_consent_and_test_intake.sql"), "utf8"));

  const keyPrefix = generateCredentialKeyPrefix();
  const signingSecret = randomBytes(32).toString("base64url");
  const encrypted = encryptSigningSecret(signingSecret);
  await admin.query(
    `INSERT INTO commerce_storefront_credentials
       (tenant_id, storefront_id, name, key_prefix, secret_hash, signing_ciphertext,
        signing_iv, signing_tag, key_version, created_by)
     VALUES ($1,$2,'recruitment-63839',$3,$4,$5,$6,$7,$8,$9)`,
    [
      tenantA,
      storefrontA,
      keyPrefix,
      hashSecret(signingSecret),
      encrypted.ciphertext,
      encrypted.iv,
      encrypted.tag,
      encrypted.keyVersion,
      userA,
    ],
  );

  const bomiEnv = {
    ...process.env,
    NODE_ENV: "development",
    PORT: String(bomiPort),
    DATABASE_URL: appUrl,
    DATABASE_URL_APP: appUrl,
    DATABASE_ADMIN_URL: adminUrl,
    STOREFRONT_CREDENTIAL_KEY: credentialKey,
    STOREFRONT_CREDENTIAL_KEY_VERSION: "1",
    SUPABASE_JWT_SECRET: jwtSecret,
    SUPABASE_JWT_ISSUER: issuer,
    SUPABASE_JWT_AUDIENCE: audience,
    BOMI_RECRUITMENT_PUBLIC_INGRESS: "1",
    BOMI_RECRUITMENT_LOCAL_OBJECT_DIR: objectDir,
    BOMI_RECRUITMENT_LOCAL_OBJECT_SIGNING_KEY: credentialKey,
    BOMI_API_PUBLIC_URL: `http://127.0.0.1:${bomiPort}`,
    SUPABASE_URL: "",
    SUPABASE_SERVICE_ROLE_KEY: "",
    R2_ACCOUNT_ID: "",
    R2_ACCESS_KEY_ID: "",
    R2_SECRET_ACCESS_KEY: "",
    R2_BUCKET: "",
  };
  const bomi = start("node", ["dist/main.js"], {
    cwd: path.join(root, "apps/server"),
    env: bomiEnv,
  });
  children.push(bomi);
  await waitFor(`http://127.0.0.1:${bomiPort}/health`);

  const dsams = start("pnpm", ["exec", "next", "start", "--port", String(dsamsPort)], {
    cwd: dsamsRoot,
    env: {
      ...process.env,
      BOMI_API_URL: `http://127.0.0.1:${bomiPort}`,
      BOMI_STOREFRONT_KEY_PREFIX: keyPrefix,
      BOMI_STOREFRONT_SIGNING_SECRET: signingSecret,
      NEXT_PUBLIC_SITE_URL: `http://127.0.0.1:${dsamsPort}`,
    },
  });
  children.push(dsams);
  await waitFor(`http://127.0.0.1:${dsamsPort}/careers`);

  const openings = await fetch(`http://127.0.0.1:${dsamsPort}/api/careers/openings`);
  const openingsBody = await openings.json();
  record(
    "bff openings lists published fixture only",
    openings.status === 200 &&
      Array.isArray(openingsBody.roles) &&
      openingsBody.roles.some((role) => role.slug === "fixture-published") &&
      !openingsBody.roles.some((role) => role.slug === "fixture-draft"),
    `status=${openings.status} count=${openingsBody.roles?.length ?? 0}`,
  );

  const pdf = Buffer.from("%PDF-1.4\n% disposable 63839 cv\n");
  const form = new FormData();
  form.set("roleSlug", "fixture-published");
  form.set("fullName", "Disposable BFF Candidate");
  form.set("email", "bff-63839@example.test");
  form.set("phone", "08000000001");
  form.set("location", "Okposi");
  form.set("experience", "1-2 years");
  form.set("availability", "Immediately");
  form.set("message", "Disposable BFF application used only for recruitment deployment closure.");
  form.set("consent", "true");
  form.set("privacyNoticeVersion", "draft-owner-review-63843-2026-12-21");
  form.set("cv", new File([pdf], "disposable-cv.pdf", { type: "application/pdf" }));

  const idempotencyKey = `bff-63839-${randomBytes(6).toString("hex")}`;
  const submitted = await fetch(`http://127.0.0.1:${dsamsPort}/api/careers/applications`, {
    method: "POST",
    headers: { "idempotency-key": idempotencyKey },
    body: form,
  });
  const submittedBody = await submitted.json();
  record(
    "bff persist returns APP reference",
    submitted.status === 201 && /^APP-[A-F0-9]{10,16}$/.test(submittedBody.reference ?? "") && submittedBody.cvStored === true,
    `status=${submitted.status} reference=${submittedBody.reference ?? "none"} cvStored=${submittedBody.cvStored}`,
  );

  const replayForm = new FormData();
  for (const [key, value] of form.entries()) replayForm.set(key, value);
  const replay = await fetch(`http://127.0.0.1:${dsamsPort}/api/careers/applications`, {
    method: "POST",
    headers: { "idempotency-key": idempotencyKey },
    body: replayForm,
  });
  const replayBody = await replay.json();
  record(
    "bff idempotent replay returns same reference",
    replay.status === 201 && replayBody.reference === submittedBody.reference,
    `status=${replay.status} replayed=${replayBody.replayed}`,
  );

  const stored = await admin.query(
    `SELECT id::text, public_reference, stage, hired_workforce_member_id
       FROM recruitment_applications
      WHERE email_normalized = 'bff-63839@example.test'`,
  );
  record(
    "application persisted in BOMI",
    stored.rows.length === 1 && stored.rows[0].public_reference === submittedBody.reference,
    `rows=${stored.rows.length}`,
  );
  const applicationId = stored.rows[0].id;

  const invalid = new FormData();
  invalid.set("roleSlug", "fixture-published");
  invalid.set("fullName", "Disposable Invalid CV");
  invalid.set("email", "bff-63839-invalid@example.test");
  invalid.set("phone", "08000000002");
  invalid.set("location", "Okposi");
  invalid.set("experience", "1 year");
  invalid.set("availability", "Immediately");
  invalid.set("message", "Disposable invalid CV check.");
  invalid.set("consent", "true");
  invalid.set("privacyNoticeVersion", "draft-owner-review-63843-2026-12-21");
  invalid.set("cv", new File([Buffer.from("MZ not a cv")], "cv.pdf", { type: "application/pdf" }));
  const invalidResponse = await fetch(`http://127.0.0.1:${dsamsPort}/api/careers/applications`, {
    method: "POST",
    headers: { "idempotency-key": `bff-63839-invalid-${randomBytes(4).toString("hex")}` },
    body: invalid,
  });
  record("bff rejects CV magic-byte mismatch", invalidResponse.status === 400, `status=${invalidResponse.status}`);

  const register = await fetch(`http://127.0.0.1:${bomiPort}/api/v1/recruitment/applications`, {
    headers: { authorization: `Bearer ${token(subjectA)}`, "x-tenant-id": tenantA },
  });
  const registerBody = await register.json();
  record(
    "management register shows persisted application",
    register.status === 200 && registerBody.some((row) => row.public_reference === submittedBody.reference),
    `status=${register.status}`,
  );

  const overview = await fetch(`http://127.0.0.1:${bomiPort}/api/v1/recruitment/overview`, {
    headers: { authorization: `Bearer ${token(subjectA)}`, "x-tenant-id": tenantA },
  });
  const overviewBody = await overview.json();
  record("management overview returns stage counts", overview.status === 200 && overviewBody.total >= 1, `total=${overviewBody.total}`);

  const detail = await fetch(`http://127.0.0.1:${bomiPort}/api/v1/recruitment/applications/${applicationId}`, {
    headers: { authorization: `Bearer ${token(subjectA)}`, "x-tenant-id": tenantA },
  });
  const detailBody = await detail.json();
  const documentId = detailBody.documents?.[0]?.id;
  record(
    "application detail includes private CV metadata and history",
    detail.status === 200 && Boolean(documentId) && Array.isArray(detailBody.events) && detailBody.events.length > 0,
    `documents=${detailBody.documents?.length ?? 0} events=${detailBody.events?.length ?? 0}`,
  );

  const tenantBDetail = await fetch(`http://127.0.0.1:${bomiPort}/api/v1/recruitment/applications/${applicationId}`, {
    headers: { authorization: `Bearer ${token(subjectB)}`, "x-tenant-id": tenantB },
  });
  record("tenant B cannot read tenant A application", tenantBDetail.status === 404 || tenantBDetail.status === 403, `status=${tenantBDetail.status}`);

  const download = await fetch(
    `http://127.0.0.1:${bomiPort}/api/v1/recruitment/applications/${applicationId}/documents/${documentId}/download`,
    { headers: { authorization: `Bearer ${token(subjectA)}`, "x-tenant-id": tenantA } },
  );
  const downloadBody = await download.json();
  record(
    "authorised reviewer receives private signed download",
    download.status === 200 && downloadBody.public === false && typeof downloadBody.url === "string" && !String(downloadBody.url).includes("r2.cloudflarestorage.com"),
    `status=${download.status} public=${downloadBody.public} expires=${downloadBody.expiresInSeconds}`,
  );

  const objectResponse = await fetch(downloadBody.url);
  const objectBytes = Buffer.from(await objectResponse.arrayBuffer());
  record(
    "signed download returns disposable CV bytes",
    objectResponse.status === 200 && objectBytes.subarray(0, 4).toString() === "%PDF",
    `status=${objectResponse.status} bytes=${objectBytes.length}`,
  );

  const unsignedObject = await fetch(`http://127.0.0.1:${bomiPort}/api/v1/recruitment/local-objects/not-a-token`);
  record("unsigned local object path is denied", unsignedObject.status === 403 || unsignedObject.status === 404, `status=${unsignedObject.status}`);

  const tenantBDownload = await fetch(
    `http://127.0.0.1:${bomiPort}/api/v1/recruitment/applications/${applicationId}/documents/${documentId}/download`,
    { headers: { authorization: `Bearer ${token(subjectB)}`, "x-tenant-id": tenantB } },
  );
  record("tenant B cannot download tenant A CV", tenantBDownload.status === 404 || tenantBDownload.status === 403, `status=${tenantBDownload.status}`);

  const shortDownload = await fetch(
    `http://127.0.0.1:${bomiPort}/api/v1/recruitment/applications/${applicationId}/documents/${documentId}/download?expiresInSeconds=1`,
    { headers: { authorization: `Bearer ${token(subjectA)}`, "x-tenant-id": tenantA } },
  );
  const shortBody = await shortDownload.json();
  await new Promise((resolve) => setTimeout(resolve, 1500));
  const expired = await fetch(shortBody.url);
  record("signed CV access expires", expired.status === 403, `status=${expired.status}`);

  const storedObjects = existsSync(objectDir)
    ? readdirSync(objectDir, { recursive: true }).filter((entry) => String(entry).includes("recruitment"))
    : [];
  record("CV stored privately on local disposable disk", storedObjects.length > 0, `objects=${storedObjects.length}`);

  async function stage(next, reason) {
    const response = await fetch(`http://127.0.0.1:${bomiPort}/api/v1/recruitment/applications/${applicationId}/stage`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${token(subjectA)}`,
        "x-tenant-id": tenantA,
        "content-type": "application/json",
      },
      body: JSON.stringify({ stage: next, reason }),
    });
    return response;
  }

  for (const next of ["under_review", "shortlisted", "interview", "offer"]) {
    const response = await stage(next);
    record(`stage ${next}`, response.status === 200 || response.status === 201, `status=${response.status}`);
  }
  const note = await fetch(`http://127.0.0.1:${bomiPort}/api/v1/recruitment/applications/${applicationId}/notes`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${token(subjectA)}`,
      "x-tenant-id": tenantA,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      note: "Disposable reviewer note.",
      interviewOutcome: "Proceed",
      offerDecision: "Prepare offer",
    }),
  });
  record("reviewer note recorded", note.status === 201, `status=${note.status}`);

  const assign = await fetch(`http://127.0.0.1:${bomiPort}/api/v1/recruitment/applications/${applicationId}/assign`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${token(subjectA)}`,
      "x-tenant-id": tenantA,
      "content-type": "application/json",
    },
    body: JSON.stringify({ reviewerUserAccountId: userA }),
  });
  record("reviewer assigned", assign.status === 200 || assign.status === 201, `status=${assign.status}`);

  const beforeHire = await admin.query(`SELECT count(*)::int AS count FROM workforce_members`);
  const hired = await stage("hired");
  const afterHire = await admin.query(
    `SELECT hired_workforce_member_id, (SELECT count(*)::int FROM workforce_members) AS count
       FROM recruitment_applications WHERE id = $1::uuid`,
    [applicationId],
  );
  record(
    "hired does not create workforce records",
    hired.status < 300 && afterHire.rows[0].hired_workforce_member_id == null && afterHire.rows[0].count === beforeHire.rows[0].count,
    `status=${hired.status} members=${afterHire.rows[0].count}`,
  );

  const prepared = await fetch(`http://127.0.0.1:${bomiPort}/api/v1/recruitment/applications/${applicationId}/prepare-onboarding`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${token(subjectA)}`,
      "x-tenant-id": tenantA,
      "content-type": "application/json",
    },
    body: JSON.stringify({ confirmReviewed: true }),
  });
  const preparedBody = await prepared.json();
  record(
    "prepare onboarding does not create staff",
    prepared.status < 300 && preparedBody.createsWorkforceRecords === false,
    `status=${prepared.status}`,
  );

  const confirm = await fetch(`http://127.0.0.1:${bomiPort}/api/v1/recruitment/applications/${applicationId}/confirm-onboarding`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${token(subjectA)}`,
      "x-tenant-id": tenantA,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      confirmReviewed: true,
      legalName: "Disposable BFF Candidate",
      email: "bff-63839@example.test",
      scopeType: "business",
      scopeId: businessA,
      positionTitle: "Fixture published",
    }),
  });
  const confirmBody = await confirm.json().catch(() => ({}));
  const afterConfirm = await admin.query(
    `SELECT hired_workforce_member_id, (SELECT count(*)::int FROM workforce_members) AS count
       FROM recruitment_applications WHERE id = $1::uuid`,
    [applicationId],
  );
  record(
    "confirm onboarding fails closed without workforce employment authority",
    confirm.status === 403 && afterConfirm.rows[0].hired_workforce_member_id == null && afterConfirm.rows[0].count === beforeHire.rows[0].count,
    `status=${confirm.status} code=${confirmBody.code ?? "none"}`,
  );

  await admin.query("SET session_replication_role = replica");
  await admin.query(
    `INSERT INTO workforce_permission_grants
       (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
     SELECT $1::uuid, $2::uuid, permission.id, 'business', $3::uuid, 'active', $2::uuid
       FROM permissions AS permission
      WHERE permission.code = 'workforce.manage_employment'
        AND NOT EXISTS (
          SELECT 1 FROM workforce_permission_grants AS existing
           WHERE existing.tenant_id = $1::uuid
             AND existing.actor_user_account_id = $2::uuid
             AND existing.permission_id = permission.id
             AND existing.scope_id = $3::uuid
             AND existing.status = 'active'
        )`,
    [tenantA, userA, businessA],
  );
  await admin.query(
    `INSERT INTO access_permission_grants
       (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
     SELECT $1::uuid, $2::uuid, permission.id, 'tenant', NULL, 'active', $2::uuid
       FROM permissions AS permission
      WHERE permission.code = 'access.manage_grants'
        AND NOT EXISTS (
          SELECT 1 FROM access_permission_grants AS existing
           WHERE existing.tenant_id = $1::uuid
             AND existing.actor_user_account_id = $2::uuid
             AND existing.permission_id = permission.id
             AND existing.scope_type = 'tenant'
             AND existing.scope_id IS NULL
             AND existing.status = 'active'
        )`,
    [tenantA, userA],
  );
  await admin.query("SET session_replication_role = DEFAULT");
  const confirmWithEmployment = await fetch(
    `http://127.0.0.1:${bomiPort}/api/v1/recruitment/applications/${applicationId}/confirm-onboarding`,
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${token(subjectA)}`,
        "x-tenant-id": tenantA,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        confirmReviewed: true,
        legalName: "Disposable BFF Candidate",
        email: "bff-63839@example.test",
        scopeType: "business",
        scopeId: businessA,
      }),
    },
  );
  const confirmWithEmploymentBody = await confirmWithEmployment.json().catch(() => ({}));
  const afterEmploymentConfirm = await admin.query(
    `SELECT hired_workforce_member_id, (SELECT count(*)::int FROM workforce_members) AS count
       FROM recruitment_applications WHERE id = $1::uuid`,
    [applicationId],
  );
  record(
    "confirm onboarding invokes existing path and fails closed without invitation credentials",
    confirmWithEmployment.status === 503 &&
      confirmWithEmploymentBody.code === "provisioning_not_configured" &&
      afterEmploymentConfirm.rows[0].hired_workforce_member_id == null &&
      afterEmploymentConfirm.rows[0].count === beforeHire.rows[0].count,
    `status=${confirmWithEmployment.status} code=${confirmWithEmploymentBody.code ?? "none"}`,
  );
  await admin.query("SET session_replication_role = replica");
  await admin.query(
    `UPDATE workforce_permission_grants
        SET status = 'revoked', updated_at = now()
      WHERE tenant_id = $1::uuid
        AND actor_user_account_id = $2::uuid
        AND permission_id = (SELECT id FROM permissions WHERE code = 'workforce.manage_employment')`,
    [tenantA, userA],
  );
  await admin.query(
    `UPDATE access_permission_grants
        SET status = 'revoked', updated_at = now()
      WHERE tenant_id = $1::uuid
        AND actor_user_account_id = $2::uuid
        AND permission_id = (SELECT id FROM permissions WHERE code = 'access.manage_grants')`,
    [tenantA, userA],
  );
  await admin.query("SET session_replication_role = DEFAULT");

  const openingsManage = await fetch(`http://127.0.0.1:${bomiPort}/api/v1/recruitment/openings`, {
    headers: { authorization: `Bearer ${token(subjectA)}`, "x-tenant-id": tenantA },
  });
  const openingsManageBody = await openingsManage.json();
  record(
    "management can list draft and published openings",
    openingsManage.status === 200 && openingsManageBody.some((row) => row.slug === "fixture-draft"),
    `count=${openingsManageBody.length ?? 0}`,
  );

  const withdrawForm = new FormData();
  withdrawForm.set("roleSlug", "fixture-published");
  withdrawForm.set("fullName", "Disposable Withdraw Candidate");
  withdrawForm.set("email", "bff-63839-withdraw@example.test");
  withdrawForm.set("phone", "08000000003");
  withdrawForm.set("location", "Okposi");
  withdrawForm.set("experience", "1 year");
  withdrawForm.set("availability", "Immediately");
  withdrawForm.set("message", "Disposable withdrawal and CV purge check.");
  withdrawForm.set("consent", "true");
  withdrawForm.set("privacyNoticeVersion", "draft-owner-review-63843-2026-12-21");
  withdrawForm.set("cv", new File([pdf], "withdraw-cv.pdf", { type: "application/pdf" }));
  const withdrawSubmit = await fetch(`http://127.0.0.1:${dsamsPort}/api/careers/applications`, {
    method: "POST",
    headers: { "idempotency-key": `bff-63839-withdraw-${randomBytes(4).toString("hex")}` },
    body: withdrawForm,
  });
  const withdrawBody = await withdrawSubmit.json();
  const withdrawRow = await admin.query(
    `SELECT id::text FROM recruitment_applications WHERE email_normalized = 'bff-63839-withdraw@example.test'`,
  );
  const withdrawId = withdrawRow.rows[0]?.id;
  const withdrawStage = await fetch(`http://127.0.0.1:${bomiPort}/api/v1/recruitment/applications/${withdrawId}/stage`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${token(subjectA)}`,
      "x-tenant-id": tenantA,
      "content-type": "application/json",
    },
    body: JSON.stringify({ stage: "withdrawn", reason: "Disposable withdrawal" }),
  });
  const remainingDocs = await admin.query(
    `SELECT count(*)::int AS count FROM recruitment_application_documents WHERE application_id = $1::uuid`,
    [withdrawId],
  );
  record(
    "withdrawal purges private CV metadata",
    withdrawSubmit.status === 201 && withdrawStage.status < 300 && remainingDocs.rows[0].count === 0,
    `submit=${withdrawSubmit.status} withdraw=${withdrawStage.status} docs=${remainingDocs.rows[0].count} ref=${withdrawBody.reference ?? "none"}`,
  );

  await admin.query(`DELETE FROM recruitment_application_events WHERE application_id IN (
    SELECT id FROM recruitment_applications WHERE email_normalized LIKE 'bff-63839%'
  )`);
  await admin.query(`DELETE FROM recruitment_application_notes WHERE application_id IN (
    SELECT id FROM recruitment_applications WHERE email_normalized LIKE 'bff-63839%'
  )`);
  await admin.query(`DELETE FROM recruitment_application_documents WHERE application_id IN (
    SELECT id FROM recruitment_applications WHERE email_normalized LIKE 'bff-63839%'
  )`);
  await admin.query(`DELETE FROM recruitment_applications WHERE email_normalized LIKE 'bff-63839%'`);
  await admin.query(`DELETE FROM commerce_storefront_request_nonces WHERE credential_id IN (
    SELECT id FROM commerce_storefront_credentials WHERE name = 'recruitment-63839'
  )`);
  await admin.query(`DELETE FROM commerce_storefront_auth_events WHERE credential_id IN (
    SELECT id FROM commerce_storefront_credentials WHERE name = 'recruitment-63839'
  )`);
  await admin.query(`DELETE FROM commerce_storefront_credentials WHERE name = 'recruitment-63839'`);
  rmSync(objectDir, { recursive: true, force: true });
  record("disposable test records and local CV files removed", true, "cleaned");

  evidence.finishedAt = new Date().toISOString();
  evidence.passed = evidence.checks.filter((check) => check.ok).length;
  evidence.failed = evidence.checks.filter((check) => !check.ok).length;
  mkdirSync(path.join(root, "docs/implementation"), { recursive: true });
  writeFileSync(
    path.join(root, "docs/implementation/BOMI-DSAMS-CAREERS-63839-E2E-EVIDENCE.json"),
    JSON.stringify(evidence, null, 2),
  );
  console.log(JSON.stringify({ passed: evidence.passed, failed: evidence.failed }));
} catch (error) {
  evidence.error = error instanceof Error ? error.message : String(error);
  writeFileSync(
    path.join(root, "docs/implementation/BOMI-DSAMS-CAREERS-63839-E2E-EVIDENCE.json"),
    JSON.stringify(evidence, null, 2),
  );
  console.error(evidence.error);
  process.exitCode = 1;
} finally {
  shutdown();
  await admin.end().catch(() => undefined);
}
