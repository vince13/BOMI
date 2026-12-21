// Read-only hosted recruitment preflight. Never prints connection strings or secrets.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function readEnv(file) {
  const values = {};
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    if (!line || line.trim().startsWith("#") || !line.includes("=")) continue;
    const index = line.indexOf("=");
    const key = line.slice(0, index).trim();
    if (!/^[A-Z0-9_]+$/.test(key)) continue;
    values[key] = line.slice(index + 1).trim().replace(/^['"]|['"]$/g, "");
  }
  return values;
}

const env = { ...readEnv(path.join(root, ".env.local")), ...process.env };
const connectionString = env.DATABASE_ADMIN_URL?.trim();
if (!connectionString) {
  throw new Error("DATABASE_ADMIN_URL is required for hosted preflight.");
}

const client = new pg.Client({
  connectionString,
  ssl: { rejectUnauthorized: false },
});
await client.connect();
try {
  const tables = await client.query(`
    SELECT
      to_regclass('public.recruitment_openings') IS NOT NULL AS recruitment_openings_present,
      to_regclass('public.recruitment_applications') IS NOT NULL AS recruitment_applications_present,
      to_regclass('public.recruitment_permission_grants') IS NOT NULL AS recruitment_grants_present,
      to_regclass('public.workforce_members') IS NOT NULL AS workforce_members_present,
      (SELECT count(*) FROM permissions WHERE code LIKE 'recruitment.%') AS recruitment_permission_count
  `);
  const storefront = await client.query(`
    SELECT publication_state, status, slug
      FROM commerce_storefronts
     WHERE id = '127c440f-a853-4794-a00b-53dacaed8564'
  `);
  const credentials = await client.query(`
    SELECT right(key_prefix, 4) AS prefix_last4, key_version,
           revoked_at IS NOT NULL AS revoked
      FROM commerce_storefront_credentials
     WHERE storefront_id = '127c440f-a853-4794-a00b-53dacaed8564'
     ORDER BY created_at
  `);
  const candidate = await client.query(`
    SELECT tm.status AS membership_status, ua.status AS account_status, wm.legal_name
      FROM tenant_memberships tm
      JOIN user_accounts ua ON ua.id = tm.user_account_id
      LEFT JOIN workforce_members wm
        ON wm.tenant_id = tm.tenant_id AND wm.user_account_id = tm.user_account_id
     WHERE tm.tenant_id = 'b98b020f-3696-4309-bf8d-30870d0890fa'
       AND tm.user_account_id = '652180de-295c-4157-9c27-dcd343494a07'
  `);
  const report = {
    tables: tables.rows[0],
    storefront: storefront.rows[0] ?? null,
    credentials: credentials.rows,
    candidateAdministrator: candidate.rows[0] ?? null,
  };
  console.log(JSON.stringify(report, null, 2));
} finally {
  await client.end();
}
