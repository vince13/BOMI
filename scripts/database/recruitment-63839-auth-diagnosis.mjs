// Diagnose D Sams-to-BOMI storefront authentication without printing secrets.
import { createHmac, createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const dsamsEnv = path.join(root, "DSams Oven & Table/.env.local");
const bomiEnv = path.join(root, ".env.local");

function readEnv(file) {
  const values = {};
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    if (!line || line.startsWith("#") || !line.includes("=")) continue;
    const index = line.indexOf("=");
    const key = line.slice(0, index).trim();
    if (!/^[A-Z0-9_]+$/.test(key)) continue;
    values[key] = line.slice(index + 1).trim().replace(/^['"]|['"]$/g, "");
  }
  return values;
}

function canonical(value) {
  if (value === null || value === undefined) return "null";
  if (typeof value === "string" || typeof value === "boolean") return JSON.stringify(value);
  if (typeof value === "number") return Number.isFinite(value) ? JSON.stringify(value) : "null";
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (typeof value === "object") {
    const keys = Object.keys(value).sort();
    return `{${keys.map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`).join(",")}}`;
  }
  return "null";
}

function sign({ method, path, body, secret }) {
  const timestamp = String(Math.floor(Date.now() / 1000));
  const nonce = randomBytes(16).toString("hex");
  const bodyHash = createHash("sha256").update(canonical(body ?? null), "utf8").digest("hex");
  const payload = [method, path, timestamp, nonce, bodyHash].join("\n");
  return {
    timestamp,
    headers: {
      "x-storefront-key": "",
      "x-storefront-timestamp": timestamp,
      "x-storefront-nonce": nonce,
      "x-storefront-signature": createHmac("sha256", secret).update(payload, "utf8").digest("hex"),
    },
  };
}

const dsams = readEnv(dsamsEnv);
const bomi = readEnv(bomiEnv);
const prefix = dsams.BOMI_STOREFRONT_KEY_PREFIX ?? "";
const secret = dsams.BOMI_STOREFRONT_SIGNING_SECRET ?? "";
const apiUrl = (dsams.BOMI_API_URL ?? "https://bomi-gtxf.onrender.com").replace(/\/+$/, "");

const report = {
  localPrefixPresent: Boolean(prefix),
  localPrefixLast4: prefix.slice(-4),
  localSecretLength: secret.length,
  issuedSecretTypicalLength: 43,
  apiUrlHost: new URL(apiUrl).host,
  clockUnix: Math.floor(Date.now() / 1000),
};

const health = await fetch(`${apiUrl}/health`);
report.productionHealth = health.status;

const unsigned = await fetch(`${apiUrl}/api/v1/storefront/catalogue`);
report.unsignedCatalogueStatus = unsigned.status;

const signed = sign({
  method: "GET",
  path: "/api/v1/storefront/catalogue",
  body: null,
  secret,
});
signed.headers["x-storefront-key"] = prefix;
const signedCatalogue = await fetch(`${apiUrl}/api/v1/storefront/catalogue`, { headers: signed.headers });
const signedBody = await signedCatalogue.json().catch(() => ({}));
report.localSignedCatalogueStatus = signedCatalogue.status;
report.localSignedCatalogueCode = signedBody.code ?? null;

const recruitment = await fetch(`${apiUrl}/api/v1/storefront/recruitment/openings`, { headers: signed.headers });
const recruitmentBody = await recruitment.json().catch(() => ({}));
report.localSignedRecruitmentStatus = recruitment.status;
report.localSignedRecruitmentCode = recruitmentBody.code ?? recruitmentBody.message ?? null;

const liveStatus = await fetch("https://dsamsovenandtable.com/api/storefront/status");
report.liveDsamsStatus = await liveStatus.json().catch(() => ({ http: liveStatus.status }));

if (bomi.DATABASE_ADMIN_URL) {
  const client = new pg.Client({
    connectionString: bomi.DATABASE_ADMIN_URL,
    ssl: { rejectUnauthorized: false },
  });
  try {
    await client.connect();
    const creds = await client.query(
      `SELECT right(key_prefix, 4) AS prefix_last4,
              key_version,
              revoked_at IS NOT NULL AS revoked,
              expires_at,
              storefront_id::text,
              tenant_id::text
         FROM commerce_storefront_credentials
        WHERE storefront_id = '127c440f-a853-4794-a00b-53dacaed8564'
        ORDER BY created_at`,
    );
    report.hostedCredentials = creds.rows.map((row) => ({
      prefixLast4: row.prefix_last4,
      keyVersion: row.key_version,
      revoked: row.revoked,
      expiresAt: row.expires_at,
      storefrontMatch: row.storefront_id === "127c440f-a853-4794-a00b-53dacaed8564",
      tenantMatch: row.tenant_id === "b98b020f-3696-4309-bf8d-30870d0890fa",
    }));
    const storefront = await client.query(
      `SELECT publication_state, status, slug
         FROM commerce_storefronts
        WHERE id = '127c440f-a853-4794-a00b-53dacaed8564'`,
    );
    report.hostedStorefront = storefront.rows[0] ?? null;
    const tables = await client.query(
      `SELECT to_regclass('public.recruitment_openings') IS NOT NULL AS recruitment_present,
              to_regclass('public.workforce_members') IS NOT NULL AS workforce_present`,
    );
    report.hostedRecruitmentTables = tables.rows[0];
  } catch (error) {
    report.hostedInspectError = error instanceof Error ? error.message : "hosted inspect failed";
  } finally {
    await client.end().catch(() => undefined);
  }
}

report.conclusion =
  secret.length > 0 && secret.length < 32
    ? "Local signing secret length does not match an issued BOMI storefront secret. Do not rotate production credentials."
    : "Inspect signed status codes before any credential change.";

console.log(JSON.stringify(report, null, 2));
