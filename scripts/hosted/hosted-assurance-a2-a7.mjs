// WP05 hosted assurance A2–A7 against live BOMI_API_URL (Nest). Secrets from env only.
import { createHmac } from "node:crypto";

const base = process.env.BOMI_API_URL?.replace(/\/$/, "");
if (!base) throw new Error("BOMI_API_URL required");

const secret = process.env.SUPABASE_JWT_SECRET;
const issuer =
  process.env.SUPABASE_JWT_ISSUER ?? "https://wadhuazwjgyvdcfceunu.supabase.co/auth/v1";
const audience = process.env.SUPABASE_JWT_AUDIENCE ?? "authenticated";
if (!secret?.trim()) throw new Error("SUPABASE_JWT_SECRET required");

const tenantA = process.env.HOSTED_SEED_TENANT ?? "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const tenantB = process.env.HOSTED_SEED_TENANT_B ?? "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const subjectA = process.env.HOSTED_SEED_SUBJECT_SUB ?? "33333333-3333-4333-8333-333333333333";
const subjectB = process.env.HOSTED_SEED_SUBJECT_REV ?? "44444444-4444-4444-8444-444444444444";

const results = [];

function jwt(sub) {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(
    JSON.stringify({ sub, iss: issuer, aud: audience, exp: Math.floor(Date.now() / 1000) + 3600 }),
  ).toString("base64url");
  const sig = createHmac("sha256", secret).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${sig}`;
}

async function req(method, path, { token, tenant, body } = {}) {
  const headers = { accept: "application/json" };
  if (token) headers.authorization = `Bearer ${jwt(token)}`;
  if (tenant) headers["x-tenant-id"] = tenant;
  if (body !== undefined) {
    headers["content-type"] = "application/json";
  }
  const res = await fetch(`${base}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(60_000),
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { status: res.status, data };
}

async function run(id, fn) {
  try {
    await fn();
    results.push([id, "PASS"]);
    console.log(`${id}=PASS`);
  } catch (e) {
    results.push([id, `FAIL:${e.message}`]);
    console.log(`${id}=FAIL ${e.message}`);
  }
}

await run("A2-auth-session", async () => {
  const bad = await req("GET", "/api/v1/tenants");
  if (bad.status !== 401) throw new Error(`expected 401 got ${bad.status}`);
  const ok = await req("GET", "/api/v1/tenants", { token: subjectA });
  if (ok.status !== 200) throw new Error(`expected 200 got ${ok.status}`);
});

await run("A3-tenant-isolation", async () => {
  const cross = await req("GET", "/api/v1/organisation/legal-entities", {
    token: subjectA,
    tenant: tenantB,
  });
  if (cross.status !== 403 && cross.status !== 404) {
    throw new Error(`cross-tenant expected 403/404 got ${cross.status}`);
  }
  const own = await req("GET", "/api/v1/organisation/legal-entities", {
    token: subjectA,
    tenant: tenantA,
  });
  if (own.status !== 200) throw new Error(`own tenant expected 200 got ${own.status}`);
});

await run("A4-onboarding-list", async () => {
  const r = await req("GET", "/api/v1/onboarding", { token: subjectA, tenant: tenantA });
  if (r.status !== 200) throw new Error(`onboarding list ${r.status}`);
  if (!Array.isArray(r.data)) throw new Error("onboarding list not array");
});

await run("A5-onboarding-create", async () => {
  const r = await req("POST", "/api/v1/onboarding", {
    token: subjectA,
    tenant: tenantA,
    body: { scopeType: "tenant" },
  });
  if (r.status !== 201 && r.status !== 200) throw new Error(`create ${r.status}`);
});

await run("A6-health", async () => {
  const r = await req("GET", "/health");
  if (r.status !== 200) throw new Error(`health ${r.status}`);
  if (r.data?.service !== "bomi-server") throw new Error("unexpected health body");
});

await run("A7-reject-no-token-onboarding", async () => {
  const r = await req("GET", "/api/v1/onboarding");
  if (r.status !== 401) throw new Error(`expected 401 got ${r.status}`);
});

const fails = results.filter(([, s]) => s.startsWith("FAIL"));
process.exit(fails.length ? 1 : 0);