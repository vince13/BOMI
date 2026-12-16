/** Shared SC-PAY WP1 postflight verifier (hosted + disposable). */

export const SC_PAY_WP1_APPLY_FILES = [
  "database/migrations/0037_storefront_payments_foundation.sql",
  "database/migrations/0038_storefront_payment_provider_registry.sql",
  "database/migrations/0039_storefront_payment_multi_provider_config.sql",
  "database/functions/007_storefront_payments.sql",
  "database/policies/032_storefront_payments_rls.sql",
];

const PAYMENT_TABLES = [
  "commerce_storefront_payment_settings",
  "commerce_storefront_payment_provider_enablements",
  "commerce_payment_intents",
  "commerce_payment_provider_events",
  "commerce_payment_provider_registry",
];

const EXPECTED_POLICIES = [
  "commerce_payment_provider_registry_select",
  "commerce_storefront_payment_settings_select",
  "commerce_storefront_payment_provider_enablements_select",
  "commerce_payment_intents_select",
  "commerce_payment_provider_events_select",
];

/** @param {Record<string, boolean | number | object>} checks */
export function recordVerificationCheck(checks, failures, key, ok, detail) {
  checks[key] = ok;
  if (!ok) {
    failures.push(detail ? `${key}: ${detail}` : key);
  }
}

const REQUIRED_FUNCTIONS = [
  {
    name: "commerce_create_payment_intent",
    args: "uuid, text, text, text, text",
    appExecute: true,
    webhookExecute: false,
    owner: "bomi_payment_owner",
  },
  {
    name: "commerce_configure_storefront_payment",
    args: "uuid, boolean, text, jsonb",
    appExecute: true,
    webhookExecute: false,
    owner: "bomi_payment_owner",
  },
  {
    name: "commerce_list_checkout_payment_providers",
    args: "uuid, text, text, text",
    appExecute: true,
    webhookExecute: false,
    owner: "bomi_payment_owner",
  },
  {
    name: "commerce_apply_payment_provider_event",
    args: "text, text, text, text, text, bigint, text, text",
    appExecute: true,
    webhookExecute: true,
    owner: "bomi_payment_owner",
  },
  {
    name: "commerce_payment_checkout_provider_eligible",
    args: "uuid, uuid, text, text, text, text",
    appExecute: true,
    webhookExecute: false,
    owner: "bomi_payment_owner",
  },
  {
    name: "commerce_payment_provider_is_active",
    args: "text",
    appExecute: true,
    webhookExecute: true,
    owner: "bomi_payment_owner",
  },
  {
    name: "commerce_payment_registry_capability_includes",
    args: "jsonb, text, text",
    appExecute: true,
    webhookExecute: false,
    owner: "bomi_payment_owner",
    securityDefiner: false,
  },
];

const FUNCTION_SECURITY_DEFINER_EXPECTED = {
  commerce_list_checkout_payment_providers: true,
  commerce_payment_checkout_provider_eligible: true,
  commerce_payment_provider_is_active: true,
  commerce_payment_registry_capability_includes: false,
};

/**
 * @param {import("pg").Client} client
 * @returns {Promise<{ ok: boolean; checks: Record<string, boolean | number | object>; failures: string[] }>}
 */
export async function verifyScPayWp1(client) {
  const checks = {};
  const failures = [];

  const fail = (key, ok, detail) => recordVerificationCheck(checks, failures, key, ok, detail);

  const tableRows = await client.query(
    `SELECT c.relname,
            c.relrowsecurity AS rls,
            c.relforcerowsecurity AS force_rls
       FROM pg_catalog.pg_class AS c
       JOIN pg_catalog.pg_namespace AS n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public'
        AND c.relname = ANY($1::text[])`,
    [PAYMENT_TABLES],
  );
  const tableMap = new Map(tableRows.rows.map((row) => [row.relname, row]));
  fail("tables_present", tableMap.size === PAYMENT_TABLES.length, `count=${tableMap.size}`);
  if (tableMap.size !== PAYMENT_TABLES.length) {
    return { ok: false, checks, failures };
  }
  const rlsOk = PAYMENT_TABLES.every((name) => {
    const row = tableMap.get(name);
    return row?.rls === true && row?.force_rls === true;
  });
  fail("tables_rls_force", rlsOk);

  const preferredCol = await client.query(
    `SELECT count(*)::int AS n FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'commerce_storefront_payment_settings'
        AND column_name = 'preferred_provider'
        AND is_nullable = 'NO'`,
  );
  fail("settings_preferred_provider_not_null", preferredCol.rows[0].n === 1);

  const perms = await client.query(
    `SELECT code FROM permissions WHERE code LIKE 'commerce.payment.%' ORDER BY 1`,
  );
  const permCodes = perms.rows.map((row) => row.code);
  fail(
    "permissions_seeded",
    permCodes.length === 3 &&
      permCodes.includes("commerce.payment.read") &&
      permCodes.includes("commerce.payment.configure") &&
      permCodes.includes("commerce.payment.operate"),
    permCodes.join(","),
  );

  const roles = await client.query(
    `SELECT rolname, rolcanlogin, rolsuper, rolcreatedb, rolcreaterole, rolinherit, rolbypassrls
       FROM pg_catalog.pg_roles
      WHERE rolname IN ('bomi_payment_owner', 'bomi_payment_webhook')
      ORDER BY rolname`,
  );
  fail("roles_present", roles.rows.length === 2, `count=${roles.rows.length}`);
  const ownerRole = roles.rows.find((row) => row.rolname === "bomi_payment_owner");
  const webhookRole = roles.rows.find((row) => row.rolname === "bomi_payment_webhook");
  fail(
    "role_owner_attributes",
    !!ownerRole &&
      ownerRole.rolcanlogin === false &&
      ownerRole.rolsuper === false &&
      ownerRole.rolcreatedb === false &&
      ownerRole.rolcreaterole === false &&
      ownerRole.rolinherit === false &&
      ownerRole.rolbypassrls === true,
  );
  fail(
    "role_webhook_attributes",
    !!webhookRole &&
      webhookRole.rolcanlogin === false &&
      webhookRole.rolsuper === false &&
      webhookRole.rolcreatedb === false &&
      webhookRole.rolcreaterole === false &&
      webhookRole.rolinherit === false &&
      webhookRole.rolbypassrls === false,
  );

  for (const fn of REQUIRED_FUNCTIONS) {
    const reg = await client.query(
      `SELECT to_regprocedure($1::text) IS NOT NULL AS present`,
      [`bomi.${fn.name}(${fn.args})`],
    );
    const key = `function_${fn.name}`;
    fail(key, reg.rows[0].present === true, fn.args);
    if (fn.owner) {
      const ownerRow = await client.query(
        `SELECT pg_get_userbyid(p.proowner) AS owner
           FROM pg_proc p
          WHERE p.oid = to_regprocedure($1::text)`,
        [`bomi.${fn.name}(${fn.args})`],
      );
      fail(
        `${key}_owner`,
        ownerRow.rows[0]?.owner === fn.owner,
        ownerRow.rows[0]?.owner ? `got=${ownerRow.rows[0].owner}` : "missing",
      );
    }
    if (Object.hasOwn(FUNCTION_SECURITY_DEFINER_EXPECTED, fn.name)) {
      const definerRow = await client.query(
        `SELECT p.prosecdef AS security_definer
           FROM pg_proc p
          WHERE p.oid = to_regprocedure($1::text)`,
        [`bomi.${fn.name}(${fn.args})`],
      );
      fail(
        `${key}_security_definer`,
        definerRow.rows[0]?.security_definer === FUNCTION_SECURITY_DEFINER_EXPECTED[fn.name],
      );
    }
    if (fn.appExecute) {
      const appExec = await client.query(
        `SELECT has_function_privilege(
           'bomi_app',
           to_regprocedure($1::text),
           'EXECUTE'
         ) AS ok`,
        [`bomi.${fn.name}(${fn.args})`],
      );
      fail(`${key}_app_execute`, appExec.rows[0].ok === true);
    }
    if (fn.webhookExecute) {
      const whExec = await client.query(
        `SELECT has_function_privilege(
           'bomi_payment_webhook',
           to_regprocedure($1::text),
           'EXECUTE'
         ) AS ok`,
        [`bomi.${fn.name}(${fn.args})`],
      );
      fail(`${key}_webhook_execute`, whExec.rows[0].ok === true);
    }
  }

  const legacyCreate = await client.query(
    `SELECT to_regprocedure('bomi.commerce_create_payment_intent(uuid, text)') IS NOT NULL AS present`,
  );
  fail("legacy_create_intent_absent", legacyCreate.rows[0].present === false);

  const guard = await client.query(
    `SELECT count(*)::int AS n
       FROM pg_trigger t
       JOIN pg_class c ON c.oid = t.tgrelid
      WHERE c.relname = 'commerce_orders'
        AND t.tgname = 'commerce_orders_payment_status_guard'
        AND NOT t.tgisinternal`,
  );
  fail("order_payment_status_guard_trigger", guard.rows[0].n === 1);

  const policies = await client.query(
    `SELECT policyname FROM pg_policies
      WHERE schemaname = 'public'
        AND tablename = ANY($1::text[])`,
    [PAYMENT_TABLES],
  );
  const policyNames = new Set(policies.rows.map((row) => row.policyname));
  fail(
    "rls_policies",
    EXPECTED_POLICIES.every((name) => policyNames.has(name)),
    [...policyNames].join(","),
  );

  const indexes = await client.query(
    `SELECT indexname FROM pg_indexes
      WHERE schemaname = 'public'
        AND indexname IN (
          'commerce_payment_intents_order_idx',
          'commerce_payment_intents_storefront_status_idx',
          'commerce_payment_provider_events_intent_idx',
          'commerce_storefront_payment_enablements_storefront_idx'
        )`,
  );
  fail("key_indexes", indexes.rows.length === 4, `count=${indexes.rows.length}`);

  const registry = await client.query(
    `SELECT provider_key,
            capabilities->'checkoutModes' AS checkout_modes,
            capabilities->'paymentMethods' AS payment_methods
       FROM commerce_payment_provider_registry
      WHERE provider_key IN ('moniepoint', 'paystack')
      ORDER BY provider_key`,
  );
  const moniepoint = registry.rows.find((row) => row.provider_key === "moniepoint");
  const paystack = registry.rows.find((row) => row.provider_key === "paystack");
  const moniepointModes = moniepoint?.checkout_modes ?? [];
  const moniepointMethods = moniepoint?.payment_methods ?? [];
  const paystackMethods = paystack?.payment_methods ?? [];
  fail(
    "registry_moniepoint_pos_checkout",
    Array.isArray(moniepointModes) &&
      !moniepointModes.includes("redirect") &&
      moniepointModes.includes("pos_push"),
  );
  fail(
    "registry_payment_methods_dimension",
    Array.isArray(moniepointMethods) &&
      moniepointMethods.length > 0 &&
      Array.isArray(paystackMethods) &&
      paystackMethods.includes("ussd"),
  );

  const activeRegistry = await client.query(
    `SELECT count(*)::int AS n FROM commerce_payment_provider_registry WHERE status = 'active'`,
  );
  checks.active_registry_providers = activeRegistry.rows[0].n;
  fail("registry_active_providers", activeRegistry.rows[0].n >= 3);

  const appSelect = await client.query(
    `SELECT
       has_table_privilege('bomi_app', 'public.commerce_payment_intents', 'SELECT') AS intents_select,
       has_table_privilege('bomi_app', 'public.commerce_payment_intents', 'INSERT') AS intents_insert`,
  );
  fail("app_intents_select_only", appSelect.rows[0].intents_select === true);
  fail("app_intents_no_insert", appSelect.rows[0].intents_insert === false);

  const ok = failures.length === 0;
  return { ok, checks, failures };
}

/**
 * @param {import("pg").Client} client
 */
export async function preflightScPayWp1(client) {
  const head = await client.query(
    `SELECT
       to_regclass('public.commerce_orders') IS NOT NULL AS commerce_foundation,
       to_regclass('public.commerce_payment_intents') IS NULL AS sc_pay_absent`,
  );
  const row = head.rows[0];
  const counts = await client.query(
    `SELECT
       (SELECT count(*)::int FROM commerce_orders) AS orders,
       (SELECT count(*)::int FROM commerce_storefronts) AS storefronts`,
  );
  return {
    ok: row.commerce_foundation === true && row.sc_pay_absent === true,
    checks: row,
    counts: counts.rows[0],
  };
}