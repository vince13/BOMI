/**
 * G-C4 post-flight: authorisation proof is the 12 expected effective permissions
 * at business aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab — not successful grant INSERT alone.
 */

export const G_C4_TENANT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
export const G_C4_BUSINESS = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab";
export const G_C4_ADMIN_USER_ACCOUNT = "55555555-5555-4555-8555-555555555555";
/** Hosted assurance admin JWT `sub` (maps to G_C4_ADMIN_USER_ACCOUNT). */
export const G_C4_ADMIN_JWT_SUB = "66666666-6666-4666-8666-666666666666";

/** Least-privilege set for C-UX-4 hosted write (12 codes). */
export const G_C4_EXPECTED_PERMISSION_CODES = [
  "finance.read",
  "finance.manage_accounts",
  "finance.post",
  "finance.record_invoice",
  "procurement.read",
  "procurement.manage_suppliers",
  "procurement.request",
  "procurement.order",
  "procurement.receive",
  "inventory.read",
  "inventory.manage",
  "inventory.move",
];

/**
 * @param {unknown} scopeId
 * @returns {string}
 */
export function normalizeScopeId(scopeId) {
  if (scopeId === null || scopeId === undefined) return "";
  return String(scopeId).toLowerCase();
}

/**
 * @param {readonly { code?: string; scope_type?: string; scope_id?: string | null }[]} rows
 * @param {string} businessId
 * @param {readonly string[]} expectedCodes
 */
export function verifyEffectivePermissionsAtBusiness(rows, businessId, expectedCodes = G_C4_EXPECTED_PERMISSION_CODES) {
  const business = normalizeScopeId(businessId);
  const expected = new Set(expectedCodes);
  const matched = new Set();
  for (const row of rows) {
    if (typeof row?.code !== "string") continue;
    if (row.scope_type !== "business") continue;
    if (normalizeScopeId(row.scope_id) !== business) continue;
    if (expected.has(row.code)) matched.add(row.code);
  }
  const missing = [...expected].filter((code) => !matched.has(code)).sort();
  const found = [...matched].sort();
  return {
    ok: missing.length === 0,
    expectedCount: expected.size,
    foundCount: found.length,
    missing,
    found,
    businessId: business,
  };
}

/**
 * @param {readonly string[]} grantCodesFromSql
 * @param {readonly string[]} expectedCodes
 */
export function verifySqlGrantCodes(grantCodesFromSql, expectedCodes = G_C4_EXPECTED_PERMISSION_CODES) {
  const expected = new Set(expectedCodes);
  const fromDb = new Set(grantCodesFromSql.filter((c) => typeof c === "string"));
  const missing = [...expected].filter((code) => !fromDb.has(code)).sort();
  const extra = [...fromDb].filter((code) => !expected.has(code)).sort();
  const found = [...fromDb].filter((code) => expected.has(code)).sort();
  return {
    ok: missing.length === 0 && extra.length === 0 && found.length === expected.size,
    expectedCount: expected.size,
    foundCount: found.length,
    missing,
    extra,
    found,
  };
}

export const G_C4_SQL_GRANT_CODES_QUERY = `
SELECT p.code
FROM finance_permission_grants AS g
JOIN permissions AS p ON p.id = g.permission_id
WHERE g.tenant_id = $1::uuid
  AND g.actor_user_account_id = $2::uuid
  AND g.scope_type = 'business'
  AND g.scope_id = $3::uuid
  AND g.status = 'active'
UNION ALL
SELECT p.code
FROM procurement_permission_grants AS g
JOIN permissions AS p ON p.id = g.permission_id
WHERE g.tenant_id = $1::uuid
  AND g.actor_user_account_id = $2::uuid
  AND g.scope_type = 'business'
  AND g.scope_id = $3::uuid
  AND g.status = 'active'
UNION ALL
SELECT p.code
FROM inventory_permission_grants AS g
JOIN permissions AS p ON p.id = g.permission_id
WHERE g.tenant_id = $1::uuid
  AND g.actor_user_account_id = $2::uuid
  AND g.scope_type = 'business'
  AND g.scope_id = $3::uuid
  AND g.status = 'active'
ORDER BY 1;
`;

/**
 * @param {import('pg').Client} client — postgres / admin (bypasses RLS)
 */
export async function runSqlGrantCodesPostflight(client, tenantId, adminUserAccountId, businessId) {
  const result = await client.query(G_C4_SQL_GRANT_CODES_QUERY, [
    tenantId,
    adminUserAccountId,
    businessId,
  ]);
  const codes = result.rows.map((row) => row.code);
  const verification = verifySqlGrantCodes(codes);
  return { codes, verification };
}

/**
 * @param {{ apiBaseUrl: string; bearerToken: string; tenantId: string; signal?: AbortSignal }} opts
 */
export async function fetchEffectivePermissionsApi(opts) {
  const base = opts.apiBaseUrl.replace(/\/$/, "");
  const token = opts.bearerToken.replace(/^Bearer\s+/i, "").trim();
  const url = `${base}/api/v1/operational/effective-permissions`;
  const response = await fetch(url, {
    method: "GET",
    headers: {
      authorization: `Bearer ${token}`,
      accept: "application/json",
      "x-tenant-id": opts.tenantId,
    },
    signal: opts.signal ?? AbortSignal.timeout(30_000),
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      typeof body === "object" && body !== null && typeof body.message === "string"
        ? body.message
        : `HTTP ${response.status}`;
    throw new Error(`effective-permissions failed: ${message}`);
  }
  if (!Array.isArray(body)) {
    throw new Error("effective-permissions response is not a JSON array");
  }
  return body;
}

/**
 * @param {{ apiBaseUrl: string; bearerToken: string; tenantId: string; businessId: string }} opts
 */
export async function runApiEffectivePermissionsPostflight(opts) {
  const rows = await fetchEffectivePermissionsApi(opts);
  const verification = verifyEffectivePermissionsAtBusiness(rows, opts.businessId);
  return { rows, verification };
}