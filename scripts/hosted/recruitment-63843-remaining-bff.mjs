#!/usr/bin/env node
/**
 * Remaining hosted BFF checks for mandate 63843. Never prints secrets, cookies, or signed URLs.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal, poolerPgClientOptions } from "../database/load-env-local.mjs";

loadEnvLocal();

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const dsams = "https://dsamsovenandtable.com";
const api = "https://bomi-gtxf.onrender.com";
const tenantId = "b98b020f-3696-4309-bf8d-30870d0890fa";
const pdf = readFileSync(path.join(root, ".local/dsams-owner-test-cv-63843.pdf"));
const key = readFileSync(path.join(root, ".local/careers-owner-test-key.txt"), "utf8").trim();

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function ownerCookie() {
  const owner = await fetch(
    `${dsams}/api/careers/owner-test?key=${encodeURIComponent(key)}&next=/careers/baker`,
    { redirect: "manual", signal: AbortSignal.timeout(45_000) },
  );
  const setCookie = owner.headers.get("set-cookie") ?? "";
  return /dsams_careers_owner_test=1/.test(setCookie) ? "dsams_careers_owner_test=1" : "";
}

function applicationForm(fields) {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.set(name, value);
  form.set("cv", new Blob([pdf], { type: "application/pdf" }), "dsams-owner-test-cv-63843.pdf");
  return form;
}

const checks = [];
const record = (name, ok, detail) => checks.push({ name, ok, detail });

const cookie = await ownerCookie();
record("owner_cookie_available", Boolean(cookie), { present: Boolean(cookie) });

const testPage = await fetch(`${dsams}/careers/baker`, {
  headers: { cookie },
  signal: AbortSignal.timeout(45_000),
});
const testHtml = await testPage.text();
record("owner_test_cookie_reveals_marked_test_form", testPage.status === 200 && testHtml.includes("controlled owner-test path") && testHtml.includes("Submit application"), {
  status: testPage.status,
});

await sleep(2000);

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
  headers: { "idempotency-key": "63843-bff-genuine-public-02" },
  body: genuine,
  signal: AbortSignal.timeout(45_000),
});
const genuineBody = await genuinePost.json().catch(() => ({}));
record("genuine_public_intake_rejected", genuinePost.status >= 400 && genuinePost.status !== 429, {
  status: genuinePost.status,
  code: genuineBody.code ?? null,
  message: typeof genuineBody.message === "string" ? genuineBody.message.slice(0, 180) : null,
});

await sleep(2000);

const unknownPost = await fetch(`${dsams}/api/careers/applications`, {
  method: "POST",
  headers: { cookie, "idempotency-key": "63843-bff-unknown-vacancy-02" },
  body: applicationForm({
    roleSlug: "not-a-real-vacancy",
    fullName: "Unknown Vacancy Probe 63843",
    email: "unknown-vacancy-63843@example.test",
    phone: "080000063843",
    location: "Okposi",
    experience: "1–2 years",
    availability: "Immediately",
    message: "This probe confirms unknown vacancies reject test applications.",
    consent: "true",
    privacyNoticeVersion: "draft-owner-review-63843-2026-12-21",
    testIntake: "true",
  }),
  signal: AbortSignal.timeout(45_000),
});
const unknownBody = await unknownPost.json().catch(() => ({}));
record("unknown_vacancy_rejected", unknownPost.status >= 400 && unknownPost.status !== 429 && !unknownBody.reference, {
  status: unknownPost.status,
  code: unknownBody.code ?? null,
});

await sleep(2000);

const archivedPost = await fetch(`${dsams}/api/careers/applications`, {
  method: "POST",
  headers: { cookie, "idempotency-key": "63843-bff-archived-vacancy-01" },
  body: applicationForm({
    roleSlug: "disposable-63842-editor",
    fullName: "Archived Vacancy Probe 63843",
    email: "archived-vacancy-63843@example.test",
    phone: "080000063843",
    location: "Okposi",
    experience: "1–2 years",
    availability: "Immediately",
    message: "This probe confirms archived vacancies reject test applications.",
    consent: "true",
    privacyNoticeVersion: "draft-owner-review-63843-2026-12-21",
    testIntake: "true",
  }),
  signal: AbortSignal.timeout(45_000),
});
const archivedBody = await archivedPost.json().catch(() => ({}));
record("archived_vacancy_rejected", archivedPost.status >= 400 && archivedPost.status !== 429 && !archivedBody.reference, {
  status: archivedPost.status,
  code: archivedBody.code ?? null,
});

await sleep(2000);

const duplicate = await fetch(`${dsams}/api/careers/applications`, {
  method: "POST",
  headers: { cookie, "idempotency-key": "63843-bff-duplicate-email-02" },
  body: applicationForm({
    roleSlug: "baker",
    fullName: "Owner Test Applicant 63843",
    email: "owner-test-63843@example.test",
    phone: "080000063843",
    location: "Okposi",
    experience: "1–2 years",
    availability: "Immediately",
    message: "This is a synthetic owner-test application used only to verify the D Sams recruitment intake path.",
    consent: "true",
    privacyNoticeVersion: "draft-owner-review-63843-2026-12-21",
    testIntake: "true",
  }),
  signal: AbortSignal.timeout(45_000),
});
const duplicateBody = await duplicate.json().catch(() => ({}));
record("duplicate_email_opening_rejected", duplicate.status === 409 && !duplicateBody.reference, {
  status: duplicate.status,
  code: duplicateBody.code ?? null,
});

await sleep(2000);

const replayKey = "63843-bff-idempotent-replay-01";
const replayFields = {
  roleSlug: "cashier",
  fullName: "Idempotent Replay Probe 63843",
  email: "idempotent-replay-63843@example.test",
  phone: "080000063843",
  location: "Okposi",
  experience: "1–2 years",
  availability: "Immediately",
  message: "This probe confirms idempotent replay does not create a second application.",
  consent: "true",
  privacyNoticeVersion: "draft-owner-review-63843-2026-12-21",
  testIntake: "true",
};
const first = await fetch(`${dsams}/api/careers/applications`, {
  method: "POST",
  headers: { cookie, "idempotency-key": replayKey },
  body: applicationForm(replayFields),
  signal: AbortSignal.timeout(45_000),
});
const firstBody = await first.json().catch(() => ({}));
await sleep(2000);
const second = await fetch(`${dsams}/api/careers/applications`, {
  method: "POST",
  headers: { cookie, "idempotency-key": replayKey },
  body: applicationForm(replayFields),
  signal: AbortSignal.timeout(45_000),
});
const secondBody = await second.json().catch(() => ({}));
record("idempotent_replay_returns_same_reference", first.status === 201 && Boolean(firstBody.reference) && secondBody.reference === firstBody.reference, {
  firstStatus: first.status,
  secondStatus: second.status,
  firstReference: firstBody.reference ?? null,
  secondReference: secondBody.reference ?? null,
  replayed: secondBody.replayed ?? null,
});

const client = new pg.Client(poolerPgClientOptions(process.env.DATABASE_ADMIN_URL));
await client.connect();
const counts = await client.query(
  `SELECT
      (SELECT count(*)::int FROM recruitment_applications WHERE tenant_id = $1::uuid) AS applications,
      (SELECT count(*)::int FROM recruitment_applications WHERE tenant_id = $1::uuid AND email_normalized = 'idempotent-replay-63843@example.test') AS replay_rows,
      (SELECT count(*)::int FROM recruitment_applications WHERE tenant_id = $1::uuid AND email_normalized IN ('genuine-public-63843@example.test','unknown-vacancy-63843@example.test','archived-vacancy-63843@example.test')) AS rejected_probe_rows,
      (SELECT count(*)::int FROM workforce_members WHERE tenant_id = $1::uuid) AS workforce_members,
      (SELECT count(*)::int FROM employments WHERE tenant_id = $1::uuid) AS employments,
      (SELECT count(*)::int FROM tenant_memberships WHERE tenant_id = $1::uuid) AS tenant_memberships,
      (SELECT count(*)::int FROM user_accounts WHERE created_at >= timestamptz '2026-12-21 20:07:00+00') AS user_accounts_created_after_submit,
      (SELECT count(*)::int FROM assignments WHERE tenant_id = $1::uuid AND created_at >= timestamptz '2026-12-21 20:07:00+00') AS assignments_created_after_submit`,
  [tenantId],
);
const unsigned = await fetch(`${api}/api/v1/recruitment/applications`, { signal: AbortSignal.timeout(45_000) });
await client.end();

record("replay_created_one_application_row", counts.rows[0].replay_rows === 1, counts.rows[0]);
record("rejected_probes_created_no_rows", counts.rows[0].rejected_probe_rows === 0, {
  rejected_probe_rows: counts.rows[0].rejected_probe_rows,
});
  record("workforce_counts_unchanged", counts.rows[0].workforce_members === 4 && counts.rows[0].employments === 3 && counts.rows[0].tenant_memberships === 6 && counts.rows[0].user_accounts_created_after_submit === 0 && counts.rows[0].assignments_created_after_submit === 0, {
  workforce_members: counts.rows[0].workforce_members,
  employments: counts.rows[0].employments,
  tenant_memberships: counts.rows[0].tenant_memberships,
  user_accounts_created_after_submit: counts.rows[0].user_accounts_created_after_submit,
  assignments_created_after_submit: counts.rows[0].assignments_created_after_submit,
});

mkdirSync(path.join(root, ".local"), { recursive: true });
const result = { checks, counts: counts.rows[0], unauthenticatedApplications: unsigned.status };
writeFileSync(path.join(root, ".local/63843-remaining-bff.json"), JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));
if (checks.some((check) => !check.ok)) process.exit(1);
