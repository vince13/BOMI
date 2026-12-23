#!/usr/bin/env node
/**
 * Hosted 63843 recruitment acceptance. Never prints secrets, JWTs, signed URLs,
 * object keys, connection strings, or applicant CV contents.
 */
import { createHmac } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal, poolerPgClientOptions } from "../database/load-env-local.mjs";

loadEnvLocal();

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const evidenceDir = path.join(root, ".local");
const evidencePath = path.join(evidenceDir, "63843-hosted-acceptance.json");
const api = (process.env.BOMI_API_URL ?? "https://bomi-gtxf.onrender.com").replace(/\/+$/, "");
const dsams = (process.env.DSAMS_PUBLIC_URL ?? "https://dsamsovenandtable.com").replace(/\/+$/, "");
const tenantId = "b98b020f-3696-4309-bf8d-30870d0890fa";
const adminAccountId = "652180de-295c-4157-9c27-dcd343494a07";
const reference = process.env.RECRUITMENT_63843_REFERENCE?.trim() || "APP-CE757568B726";
const mode = process.argv[2] ?? "inspect";

function mint(sub) {
  const secret = process.env.SUPABASE_JWT_SECRET?.trim();
  const issuer =
    process.env.SUPABASE_JWT_ISSUER?.trim() ?? "https://wadhuazwjgyvdcfceunu.supabase.co/auth/v1";
  const audience = process.env.SUPABASE_JWT_AUDIENCE?.trim() ?? "authenticated";
  if (!secret) throw new Error("SUPABASE_JWT_SECRET is required.");
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(
    JSON.stringify({ sub, iss: issuer, aud: audience, exp: Math.floor(Date.now() / 1000) + 3600 }),
  ).toString("base64url");
  const sig = createHmac("sha256", secret).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${sig}`;
}

function redact(value) {
  if (typeof value !== "string") return value;
  return value
    .replace(/https?:\/\/[^\s"]+/g, "[redacted-url]")
    .replace(/Bearer\s+[A-Za-z0-9._-]+/g, "Bearer [redacted]");
}

async function jsonFetch(url, init = {}) {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(45_000) });
  const text = await res.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = { rawLength: text.length, startsWithPdf: text.startsWith("%PDF") };
  }
  return { status: res.status, body, headers: res.headers };
}

function adminHeaders(token, extraTenant = tenantId) {
  return {
    authorization: `Bearer ${token}`,
    "x-tenant-id": extraTenant,
    accept: "application/json",
    "content-type": "application/json",
  };
}

function readOwnerTestKey() {
  const file = path.join(root, ".local/careers-owner-test-key.txt");
  if (!existsSync(file)) return "";
  return readFileSync(file, "utf8").trim();
}

function loadDsamsEnv() {
  const file = path.join(root, "DSams Oven & Table/.env.local");
  if (!existsSync(file)) return {};
  const values = {};
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    if (!line || line.trim().startsWith("#") || !line.includes("=")) continue;
    const index = line.indexOf("=");
    const key = line.slice(0, index).trim();
    values[key] = line.slice(index + 1).trim().replace(/^['"]|['"]$/g, "");
  }
  return values;
}

async function connectAdmin() {
  const connectionString = process.env.DATABASE_ADMIN_URL?.trim();
  if (!connectionString) throw new Error("DATABASE_ADMIN_URL is required.");
  const client = new pg.Client(poolerPgClientOptions(connectionString));
  await client.connect();
  return client;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function inspect(client) {
  const columns = await client.query(`
    SELECT column_name
      FROM information_schema.columns
     WHERE table_schema = 'public'
       AND table_name = 'recruitment_applications'
       AND column_name IN ('consent_recorded_at', 'consent_evidence', 'is_test')
     ORDER BY column_name
  `);
  const openings = await client.query(
    `SELECT status, count(*)::int AS n
       FROM recruitment_openings
      WHERE tenant_id = $1::uuid
      GROUP BY status
      ORDER BY status`,
    [tenantId],
  );
  const published = await client.query(
    `SELECT slug, title, status
       FROM recruitment_openings
      WHERE tenant_id = $1::uuid AND status = 'published'
      ORDER BY slug`,
    [tenantId],
  );
  const application = await client.query(
    `SELECT id::text, public_reference, full_name, email, phone, stage, is_test,
            privacy_notice_version, consent_recorded, consent_recorded_at::text,
            consent_evidence, submitted_at::text
       FROM recruitment_applications
      WHERE tenant_id = $1::uuid AND public_reference = $2`,
    [tenantId, reference],
  );
  const app = application.rows[0] ?? null;
  const documents = app
    ? await client.query(
        `SELECT id::text, file_name, content_type, byte_size, storage_provider,
                (bucket <> 'public' AND bucket <> '') AS bucket_private,
                (object_key LIKE $2 || '/recruitment/%') AS recruitment_prefix,
                (object_key LIKE $2 || '/evidence/%' OR object_key LIKE $2 || '/originals/%') AS workforce_prefix
           FROM recruitment_application_documents
          WHERE application_id = $1::uuid`,
        [app.id, tenantId],
      )
    : { rows: [] };
  const events = app
    ? await client.query(
        `SELECT event_type, from_stage, to_stage, occurred_at::text
           FROM recruitment_application_events
          WHERE application_id = $1::uuid
          ORDER BY occurred_at`,
        [app.id],
      )
    : { rows: [] };
  const counts = await client.query(
    `SELECT
        (SELECT count(*)::int FROM recruitment_applications WHERE tenant_id = $1::uuid) AS applications,
        (SELECT count(*)::int FROM recruitment_application_documents WHERE tenant_id = $1::uuid) AS documents,
        (SELECT count(*)::int FROM workforce_members WHERE tenant_id = $1::uuid) AS workforce_members,
        (SELECT count(*)::int FROM employments WHERE tenant_id = $1::uuid) AS employments,
        (SELECT count(*)::int FROM user_accounts ua
           JOIN tenant_memberships tm ON tm.user_account_id = ua.id
          WHERE tm.tenant_id = $1::uuid) AS tenant_memberships`,
    [tenantId],
  );
  const workforceMatch = app
    ? await client.query(
        `SELECT
            (SELECT count(*)::int FROM workforce_members WHERE tenant_id = $1::uuid AND lower(coalesce(legal_name, '')) = lower($2)) AS members_by_name,
            (SELECT count(*)::int FROM employments e
               JOIN workforce_members m ON m.id = e.workforce_member_id
              WHERE e.tenant_id = $1::uuid AND lower(coalesce(m.legal_name, '')) = lower($2)) AS employments_by_name`,
        [tenantId, app.full_name],
      )
    : { rows: [{}] };
  const invitationTables = await client.query(`
    SELECT to_regclass('public.staff_invitations') IS NOT NULL AS staff_invitations,
           to_regclass('public.workforce_invitations') IS NOT NULL AS workforce_invitations
  `);
  const admin = await client.query(
    `SELECT ua.id::text AS user_account_id,
            ua.supabase_user_id IS NOT NULL AS has_subject,
            ua.status
       FROM user_accounts ua
      WHERE ua.id = $1::uuid`,
    [adminAccountId],
  );
  const grants = await client.query(
    `SELECT p.code AS permission_code, g.scope_type, g.scope_id::text, g.status
       FROM recruitment_permission_grants g
       JOIN permissions p ON p.id = g.permission_id
      WHERE g.tenant_id = $1::uuid AND g.actor_user_account_id = $2::uuid
      ORDER BY p.code`,
    [tenantId, adminAccountId],
  );
  return {
    columns0060: columns.rows.map((row) => row.column_name),
    openingsByStatus: openings.rows,
    publishedOpenings: published.rows,
    application: app
      ? {
          id: app.id,
          public_reference: app.public_reference,
          full_name: app.full_name,
          email: app.email,
          stage: app.stage,
          is_test: app.is_test,
          privacy_notice_version: app.privacy_notice_version,
          consent_recorded: app.consent_recorded,
          consent_recorded_at: app.consent_recorded_at,
          consent_evidence: app.consent_evidence,
          submitted_at: app.submitted_at,
        }
      : null,
    documents: documents.rows,
    events: events.rows,
    counts: counts.rows[0],
    workforceMatch: workforceMatch.rows[0],
    invitationTables: invitationTables.rows[0],
    admin: admin.rows[0] ?? null,
    grants: grants.rows,
  };
}

async function resolveSubjects(client) {
  const admin = await client.query(
    `SELECT supabase_user_id::text AS sub FROM user_accounts WHERE id = $1::uuid`,
    [adminAccountId],
  );
  const foreign = await client.query(
    `SELECT ua.supabase_user_id::text AS sub, tm.tenant_id::text AS tenant_id
       FROM user_accounts ua
       JOIN tenant_memberships tm ON tm.user_account_id = ua.id
      WHERE tm.tenant_id <> $1::uuid
        AND ua.supabase_user_id IS NOT NULL
        AND ua.status = 'active'
      ORDER BY tm.created_at NULLS LAST
      LIMIT 1`,
    [tenantId],
  );
  const unprivileged = await client.query(
    `SELECT ua.supabase_user_id::text AS sub, ua.id::text AS user_account_id
       FROM user_accounts ua
       JOIN tenant_memberships tm ON tm.user_account_id = ua.id
      WHERE tm.tenant_id = $1::uuid
        AND ua.id <> $2::uuid
        AND ua.supabase_user_id IS NOT NULL
        AND ua.status = 'active'
        AND NOT EXISTS (
          SELECT 1 FROM recruitment_permission_grants g
           WHERE g.tenant_id = tm.tenant_id
             AND g.actor_user_account_id = ua.id
             AND g.status = 'active'
        )
      LIMIT 1`,
    [tenantId, adminAccountId],
  );
  return {
    adminSub: admin.rows[0]?.sub ?? "",
    foreignSub: foreign.rows[0]?.sub ?? "",
    foreignTenantId: foreign.rows[0]?.tenant_id ?? "",
    unprivilegedSub: unprivileged.rows[0]?.sub ?? "",
    unprivilegedAccountId: unprivileged.rows[0]?.user_account_id ?? "",
  };
}

async function securityChecks(client, inspection) {
  const subjects = await resolveSubjects(client);
  const checks = [];
  const record = (name, ok, detail) => checks.push({ name, ok, detail });

  const unauthList = await jsonFetch(`${api}/api/v1/recruitment/applications`);
  record("unauthenticated_applications_denied", unauthList.status === 401 || unauthList.status === 403, {
    status: unauthList.status,
  });

  if (!inspection.application) {
    record("application_persisted", false, { reason: "missing_application" });
    return { checks, subjectsFound: {
      admin: Boolean(subjects.adminSub),
      foreign: Boolean(subjects.foreignSub),
      unprivileged: Boolean(subjects.unprivilegedSub),
    } };
  }

  const adminToken = mint(subjects.adminSub);
  const appId = inspection.application.id;
  const list = await jsonFetch(`${api}/api/v1/recruitment/applications`, {
    headers: adminHeaders(adminToken),
  });
  const rows = Array.isArray(list.body) ? list.body : [];
  const found = rows.find((row) => row.public_reference === reference || row.id === appId);
  record("admin_can_list_application", list.status === 200 && Boolean(found), {
    status: list.status,
    listed: Boolean(found),
    is_test: found?.is_test ?? null,
    stage: found?.stage ?? null,
  });

  const detail = await jsonFetch(`${api}/api/v1/recruitment/applications/${appId}`, {
    headers: adminHeaders(adminToken),
  });
  const docs = Array.isArray(detail.body?.documents) ? detail.body.documents : [];
  record("admin_can_read_application_detail", detail.status === 200 && detail.body?.application?.public_reference === reference, {
    status: detail.status,
    documents: docs.length,
    privacy: detail.body?.application?.privacy_notice_version ?? null,
    consent: Boolean(detail.body?.application?.consent_recorded_at),
    is_test: detail.body?.application?.is_test ?? null,
  });

  const documentId = docs[0]?.id ?? inspection.documents[0]?.id;
  if (documentId) {
    const unauthDownload = await jsonFetch(
      `${api}/api/v1/recruitment/applications/${appId}/documents/${documentId}/download`,
    );
    record("unauthenticated_cv_download_denied", unauthDownload.status === 401 || unauthDownload.status === 403, {
      status: unauthDownload.status,
    });

    const download = await jsonFetch(
      `${api}/api/v1/recruitment/applications/${appId}/documents/${documentId}/download`,
      { headers: adminHeaders(adminToken) },
    );
    const signedUrl = typeof download.body?.url === "string" ? download.body.url : "";
    record("authorized_download_issues_short_lived_url", download.status === 200 && Boolean(signedUrl) && download.body?.public === false, {
      status: download.status,
      public: download.body?.public ?? null,
      expiresInSeconds: download.body?.expiresInSeconds ?? null,
      urlPresent: Boolean(signedUrl),
    });

    if (signedUrl) {
      const fetched = await fetch(signedUrl, { signal: AbortSignal.timeout(45_000) });
      const bytes = new Uint8Array(await fetched.arrayBuffer());
      const header = String.fromCharCode(...bytes.slice(0, 5));
      record("authorized_cv_bytes_download", fetched.status === 200 && header.startsWith("%PDF"), {
        status: fetched.status,
        bytes: bytes.length,
        pdfHeader: header.startsWith("%PDF"),
      });

      const unsigned = new URL(signedUrl);
      unsigned.search = "";
      const unsignedFetch = await fetch(unsigned.toString(), { signal: AbortSignal.timeout(45_000) });
      record("unsigned_cv_url_rejected", unsignedFetch.status === 401 || unsignedFetch.status === 403 || unsignedFetch.status === 404, {
        status: unsignedFetch.status,
      });

      const short = await jsonFetch(
        `${api}/api/v1/recruitment/applications/${appId}/documents/${documentId}/download?expiresInSeconds=1`,
        { headers: adminHeaders(adminToken) },
      );
      const shortUrl = typeof short.body?.url === "string" ? short.body.url : "";
      await sleep(3000);
      if (shortUrl) {
        const expiredFetch = await fetch(shortUrl, { signal: AbortSignal.timeout(45_000) });
        record("expired_cv_url_rejected", expiredFetch.status === 401 || expiredFetch.status === 403 || expiredFetch.status === 404, {
          status: expiredFetch.status,
        });
      } else {
        record("expired_cv_url_rejected", false, { reason: "short_lived_url_missing", status: short.status });
      }
    }
  } else {
    record("cv_document_associated", false, { reason: "no_document" });
  }

  if (subjects.unprivilegedSub) {
    const token = mint(subjects.unprivilegedSub);
    const denied = await jsonFetch(`${api}/api/v1/recruitment/applications/${appId}`, {
      headers: adminHeaders(token),
    });
    record("unprivileged_tenant_member_denied", denied.status === 403 || denied.status === 404 || denied.status === 401, {
      status: denied.status,
      code: denied.body?.code ?? null,
    });
    if (documentId) {
      const deniedDoc = await jsonFetch(
        `${api}/api/v1/recruitment/applications/${appId}/documents/${documentId}/download`,
        { headers: adminHeaders(token) },
      );
      record("unprivileged_cv_download_denied", deniedDoc.status === 403 || deniedDoc.status === 404 || deniedDoc.status === 401, {
        status: deniedDoc.status,
      });
    }
  } else {
    record("unprivileged_tenant_member_denied", false, { reason: "no_unprivileged_member_found" });
  }

  if (subjects.foreignSub && subjects.foreignTenantId) {
    const token = mint(subjects.foreignSub);
    const wrongTenantHeader = await jsonFetch(`${api}/api/v1/recruitment/applications/${appId}`, {
      headers: adminHeaders(token, tenantId),
    });
    record("foreign_user_cannot_use_dsams_tenant_header", wrongTenantHeader.status === 403 || wrongTenantHeader.status === 401, {
      status: wrongTenantHeader.status,
    });
    const ownTenant = await jsonFetch(`${api}/api/v1/recruitment/applications/${appId}`, {
      headers: adminHeaders(token, subjects.foreignTenantId),
    });
    record("foreign_tenant_cannot_read_application", ownTenant.status === 403 || ownTenant.status === 404 || ownTenant.status === 401, {
      status: ownTenant.status,
    });
    if (documentId) {
      const foreignDoc = await jsonFetch(
        `${api}/api/v1/recruitment/applications/${appId}/documents/${documentId}/download`,
        { headers: adminHeaders(token, subjects.foreignTenantId) },
      );
      record("foreign_tenant_cannot_download_cv", foreignDoc.status === 403 || foreignDoc.status === 404 || foreignDoc.status === 401, {
        status: foreignDoc.status,
      });
    }
  } else {
    record("foreign_tenant_cannot_read_application", false, { reason: "no_foreign_member_found" });
  }

  const stage = await jsonFetch(`${api}/api/v1/recruitment/applications/${appId}/stage`, {
    method: "POST",
    headers: adminHeaders(adminToken),
    body: JSON.stringify({ stage: "under_review" }),
  });
  record("admin_status_change_under_review", stage.status === 200 || stage.status === 201, {
    status: stage.status,
    stage: stage.body?.stage ?? null,
  });

  return {
    checks,
    subjectsFound: {
      admin: Boolean(subjects.adminSub),
      foreign: Boolean(subjects.foreignSub),
      unprivileged: Boolean(subjects.unprivilegedSub),
    },
  };
}

async function bffChecks() {
  const checks = [];
  const record = (name, ok, detail) => checks.push({ name, ok, detail });
  const key = readOwnerTestKey();
  record("owner_test_key_present", Boolean(key), { present: Boolean(key) });

  const careers = await fetch(`${dsams}/careers`, { signal: AbortSignal.timeout(45_000) });
  const careersHtml = await careers.text();
  record("careers_listing_live", careers.status === 200 && /Baker/.test(careersHtml), {
    status: careers.status,
    mentionsClosedIntake: /temporarily unavailable|not accepting|online applications/i.test(careersHtml),
    advertisesTestRoute: /owner-test|CAREERS_OWNER_TEST/i.test(careersHtml),
  });

  const slugs = ["baker", "cashier", "chef", "cleaner", "head-chef", "supervisor-hr-training-operations"];
  const extra = await jsonFetch(`${api}/health`);
  void extra;
  const publishedSlugs = [];
  // vacancy pages are rate-limited; inspect sequentially with a pause
  const listingRoles = ["baker", "cashier", "chef", "cleaner", "head-chef", "supervisor-hr-training-operations"];
  // the remaining two slugs are resolved from the listing HTML
  const hrefs = [...careersHtml.matchAll(/href="\/careers\/([a-z0-9-]+)"/g)].map((m) => m[1]);
  const unique = [...new Set(hrefs.filter((slug) => slug !== "privacy"))];
  for (const slug of unique.length ? unique : listingRoles) {
    publishedSlugs.push(slug);
    const page = await fetch(`${dsams}/careers/${slug}`, { signal: AbortSignal.timeout(45_000) });
    const html = await page.text();
    record(`vacancy_detail_${slug}`, page.status === 200 && !/application-cv|Submit application/i.test(html), {
      status: page.status,
      hidesPublicForm: !/id="application-cv"|Submit application/.test(html),
    });
    await sleep(1500);
  }
  record("eight_published_vacancy_pages_checked", publishedSlugs.length >= 8, {
    count: publishedSlugs.length,
    slugs: publishedSlugs,
  });

  const publicForm = await fetch(`${dsams}/careers/baker`, { signal: AbortSignal.timeout(45_000) });
  const publicHtml = await publicForm.text();
  record("public_baker_hides_application_form", publicForm.status === 200 && !/Submit application/.test(publicHtml), {
    status: publicForm.status,
  });

  const wrongKey = await fetch(`${dsams}/api/careers/owner-test?key=wrong-key&next=/careers/baker`, {
    redirect: "manual",
    signal: AbortSignal.timeout(45_000),
  });
  record("owner_test_wrong_key_rejected", wrongKey.status === 404, { status: wrongKey.status });

  if (!key) return { checks };

  const owner = await fetch(
    `${dsams}/api/careers/owner-test?key=${encodeURIComponent(key)}&next=/careers/baker`,
    { redirect: "manual", signal: AbortSignal.timeout(45_000) },
  );
  const setCookie = owner.headers.get("set-cookie") ?? "";
  const cookie = /dsams_careers_owner_test=1/.test(setCookie) ? "dsams_careers_owner_test=1" : "";
  record("owner_test_key_sets_httponly_cookie", (owner.status === 307 || owner.status === 302) && Boolean(cookie) && /HttpOnly/i.test(setCookie), {
    status: owner.status,
    cookieSet: Boolean(cookie),
    httpOnly: /HttpOnly/i.test(setCookie),
    secure: /Secure/i.test(setCookie),
  });

  const testPage = await fetch(`${dsams}/careers/baker`, {
    headers: cookie ? { cookie } : {},
    signal: AbortSignal.timeout(45_000),
  });
  const testHtml = await testPage.text();
  record("owner_test_cookie_reveals_marked_test_form", testPage.status === 200 && /controlled owner-test path/i.test(testHtml) && /Submit application/.test(testHtml), {
    status: testPage.status,
  });

  const pdf = readFileSync(path.join(root, ".local/dsams-owner-test-cv-63843.pdf"));
  const form = new FormData();
  form.set("roleSlug", "baker");
  form.set("fullName", "Owner Test Applicant 63843");
  form.set("email", "owner-test-63843@example.test");
  form.set("phone", "080000063843");
  form.set("location", "Okposi");
  form.set("experience", "1–2 years");
  form.set("availability", "Immediately");
  form.set("message", "This is a synthetic owner-test application used only to verify the D Sams recruitment intake path.");
  form.set("consent", "true");
  form.set("privacyNoticeVersion", "draft-owner-review-63843-2026-12-21");
  form.set("testIntake", "true");
  form.set("cv", new Blob([pdf], { type: "application/pdf" }), "dsams-owner-test-cv-63843.pdf");

  const noCookie = await fetch(`${dsams}/api/careers/applications`, {
    method: "POST",
    headers: { "idempotency-key": "63843-bff-no-cookie-01" },
    body: form,
    signal: AbortSignal.timeout(45_000),
  });
  const noCookieBody = await noCookie.json().catch(() => ({}));
  record("test_intake_without_cookie_rejected", noCookie.status === 503 || noCookie.status === 403, {
    status: noCookie.status,
    code: noCookieBody.code ?? null,
  });

  const genuine = new FormData();
  genuine.set("roleSlug", "baker");
  genuine.set("fullName", "Genuine Public Probe 63843");
  genuine.set("email", "genuine-public-63843@example.test");
  genuine.set("phone", "080000063843");
  genuine.set("location", "Okposi");
  genuine.set("experience", "1–2 years");
  genuine.set("availability", "Immediately");
  genuine.set("message", "This probe confirms genuine public intake remains disabled.");
  genuine.set("consent", "true");
  genuine.set("privacyNoticeVersion", "draft-owner-review-63843-2026-12-21");
  const genuinePost = await fetch(`${dsams}/api/careers/applications`, {
    method: "POST",
    headers: { "idempotency-key": "63843-bff-genuine-public-01" },
    body: genuine,
    signal: AbortSignal.timeout(45_000),
  });
  const genuineBody = await genuinePost.json().catch(() => ({}));
  record("genuine_public_intake_rejected", genuinePost.status >= 400, {
    status: genuinePost.status,
    code: genuineBody.code ?? null,
    message: typeof genuineBody.message === "string" ? genuineBody.message.slice(0, 180) : null,
  });

  const unknown = new FormData();
  unknown.set("roleSlug", "not-a-real-vacancy");
  unknown.set("fullName", "Unknown Vacancy Probe 63843");
  unknown.set("email", "unknown-vacancy-63843@example.test");
  unknown.set("phone", "080000063843");
  unknown.set("location", "Okposi");
  unknown.set("experience", "1–2 years");
  unknown.set("availability", "Immediately");
  unknown.set("message", "This probe confirms unknown vacancies reject test applications.");
  unknown.set("consent", "true");
  unknown.set("privacyNoticeVersion", "draft-owner-review-63843-2026-12-21");
  unknown.set("testIntake", "true");
  unknown.set("cv", new Blob([pdf], { type: "application/pdf" }), "dsams-owner-test-cv-63843.pdf");
  const unknownPost = await fetch(`${dsams}/api/careers/applications`, {
    method: "POST",
    headers: { cookie, "idempotency-key": "63843-bff-unknown-vacancy-01" },
    body: unknown,
    signal: AbortSignal.timeout(45_000),
  });
  const unknownBody = await unknownPost.json().catch(() => ({}));
  record("unknown_vacancy_rejected", unknownPost.status >= 400, {
    status: unknownPost.status,
    code: unknownBody.code ?? null,
  });

  const replayForm = new FormData();
  replayForm.set("roleSlug", "baker");
  replayForm.set("fullName", "Owner Test Applicant 63843");
  replayForm.set("email", "owner-test-63843@example.test");
  replayForm.set("phone", "080000063843");
  replayForm.set("location", "Okposi");
  replayForm.set("experience", "1–2 years");
  replayForm.set("availability", "Immediately");
  replayForm.set("message", "This is a synthetic owner-test application used only to verify the D Sams recruitment intake path.");
  replayForm.set("consent", "true");
  replayForm.set("privacyNoticeVersion", "draft-owner-review-63843-2026-12-21");
  replayForm.set("testIntake", "true");
  replayForm.set("cv", new Blob([pdf], { type: "application/pdf" }), "dsams-owner-test-cv-63843.pdf");
  // Replay uses a new idempotency key against the already-submitted email/opening pair.
  const duplicate = await fetch(`${dsams}/api/careers/applications`, {
    method: "POST",
    headers: { cookie, "idempotency-key": "63843-bff-duplicate-email-01" },
    body: replayForm,
    signal: AbortSignal.timeout(45_000),
  });
  const duplicateBody = await duplicate.json().catch(() => ({}));
  record("duplicate_email_opening_rejected", duplicate.status === 409, {
    status: duplicate.status,
    code: duplicateBody.code ?? null,
    createdNewReference: Boolean(duplicateBody.reference) && duplicateBody.reference !== reference,
  });

  const noConsent = new FormData();
  noConsent.set("roleSlug", "cashier");
  noConsent.set("fullName", "No Consent Probe 63843");
  noConsent.set("email", "no-consent-63843@example.test");
  noConsent.set("phone", "080000063843");
  noConsent.set("location", "Okposi");
  noConsent.set("experience", "1–2 years");
  noConsent.set("availability", "Immediately");
  noConsent.set("message", "This probe confirms consent is mandatory.");
  noConsent.set("consent", "false");
  noConsent.set("privacyNoticeVersion", "draft-owner-review-63843-2026-12-21");
  noConsent.set("testIntake", "true");
  noConsent.set("cv", new Blob([pdf], { type: "application/pdf" }), "dsams-owner-test-cv-63843.pdf");
  const consentPost = await fetch(`${dsams}/api/careers/applications`, {
    method: "POST",
    headers: { cookie, "idempotency-key": "63843-bff-no-consent-01" },
    body: noConsent,
    signal: AbortSignal.timeout(45_000),
  });
  const consentBody = await consentPost.json().catch(() => ({}));
  record("consent_required_server_side", consentPost.status === 400 && consentBody.code === "consent_required", {
    status: consentPost.status,
    code: consentBody.code ?? null,
  });

  return { checks };
}

async function bundleScan() {
  const pages = [`${dsams}/careers/baker`, `${dsams}/careers`];
  const needles = [
    "BOMI_STOREFRONT_SIGNING_SECRET",
    "STOREFRONT_SIGNING",
    "R2_SECRET_ACCESS_KEY",
    "R2_ACCESS_KEY_ID",
    "CAREERS_OWNER_TEST_KEY",
    "SUPABASE_JWT_SECRET",
    "SUPABASE_SERVICE_ROLE_KEY",
  ];
  const findings = [];
  for (const pageUrl of pages) {
    const page = await fetch(pageUrl, { signal: AbortSignal.timeout(45_000) });
    const html = await page.text();
    const scripts = [...html.matchAll(/src="([^"]+_next\/static\/[^"]+)"/g)].map((m) => m[1]);
    for (const src of scripts) {
      const url = src.startsWith("http") ? src : `${dsams}${src}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(45_000) });
      const text = await res.text();
      const hits = needles.filter((n) => text.includes(n) || html.includes(n));
      if (hits.length) findings.push({ src: src.replace(dsams, ""), hits });
    }
    await sleep(500);
  }
  return { findings, clean: findings.length === 0 };
}

async function cleanup(client) {
  const subjects = await resolveSubjects(client);
  const adminToken = mint(subjects.adminSub);
  const inspection = await inspect(client);
  if (!inspection.application) return { cleaned: false, reason: "missing_application" };
  const appId = inspection.application.id;
  const withdraw = await jsonFetch(`${api}/api/v1/recruitment/applications/${appId}/stage`, {
    method: "POST",
    headers: adminHeaders(adminToken),
    body: JSON.stringify({ stage: "withdrawn", reason: "63843 synthetic owner-test cleanup" }),
  });
  const after = await inspect(client);
  return {
    withdrawStatus: withdraw.status,
    withdrawStage: withdraw.body?.stage ?? null,
    remainingDocuments: after.documents.length,
    remainingStage: after.application?.stage ?? null,
    counts: after.counts,
  };
}

mkdirSync(evidenceDir, { recursive: true });
const client = await connectAdmin();
try {
  const inspection = await inspect(client);
  let result = { mode, inspection };
  if (mode === "inspect") {
    result.security = await securityChecks(client, inspection);
    result.bff = await bffChecks();
    result.bundles = await bundleScan();
  } else if (mode === "cleanup") {
    result.cleanup = await cleanup(client);
    result.inspectionAfter = await inspect(client);
  }
  const serialized = JSON.stringify(result, null, 2);
  writeFileSync(evidencePath, serialized);
  console.log(serialized);
} finally {
  await client.end();
}
