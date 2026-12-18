-- SC-PAY INT-01 hosted staging preflight (READ-ONLY).
-- Run as authorized operator with DATABASE_ADMIN_URL or Supabase SQL editor (SELECT-only statements).
-- Expected: WP1 present (0037-0042), INT-01 absent (0043-0049, 008, 033), roles present.
-- Failure: stop activation; record output; do not apply migrations.
-- Human migration register: docs/implementation/BOMI-MIGRATION-REGISTER-001.md (0043-0049 not listed applied).
-- Schema checks below are live evidence; they do not replace register review.

-- 1) Identity and expected Supabase project (BOMI staging register ref)
-- Operator MUST confirm connection host/Dashboard project matches expected ref before apply.
SELECT 'wadhuazwjgyvdcfceunu'::text AS expected_supabase_project_ref,
       current_database() AS database_name,
       current_user AS connected_role,
       version() AS postgres_version;

-- 1b) WP1/WP2 applied-state proxies (register assumes 0037-0042 on staging — verify, do not assume)
SELECT EXISTS (
         SELECT 1 FROM pg_policies
          WHERE schemaname = 'public'
            AND tablename = 'commerce_payment_intents'
            AND policyname = 'commerce_payment_intents_select'
       ) AS wp2_0042_intent_select_policy_present;

-- 2) WP1 prerequisite tables (expect row counts >= 0; tables MUST exist)
SELECT to_regclass('public.commerce_payment_intents') IS NOT NULL AS wp1_intents_table,
       to_regclass('public.commerce_payment_provider_events') IS NOT NULL AS wp1_provider_events,
       to_regclass('public.commerce_storefront_payment_settings') IS NOT NULL AS wp1_settings,
       to_regclass('public.commerce_payment_provider_registry') IS NOT NULL AS wp1_registry;

-- 3) INT-01 tables MUST NOT exist yet (expect all false before apply)
SELECT to_regclass('public.commerce_business_payment_connection') IS NOT NULL AS int01_connections,
       to_regclass('public.commerce_business_payment_connection_secret') IS NOT NULL AS int01_secrets,
       to_regclass('public.commerce_business_payment_policy') IS NOT NULL AS int01_business_cod_policy,
       to_regclass('public.commerce_storefront_payment_policy') IS NOT NULL AS int01_storefront_cod_policy,
       to_regclass('public.commerce_payment_late_success_review') IS NOT NULL AS int01_late_success_review;

-- 4) connection_id on intents (expect column missing OR nullable only — hosted pre-INT-01: column absent)
SELECT EXISTS (
  SELECT 1 FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'commerce_payment_intents'
     AND column_name = 'connection_id'
) AS intent_connection_id_column_present;

-- 5) Required roles (expect true)
SELECT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'bomi_app') AS role_bomi_app,
       EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'bomi_payment_owner') AS role_bomi_payment_owner,
       EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'bomi_payment_webhook') AS role_bomi_payment_webhook;

-- 6) WP2 webhook membership (expect true after 0041)
SELECT pg_has_role('bomi_app', 'bomi_payment_webhook', 'MEMBER') AS bomi_app_has_webhook_role;

-- 7) apply function owner (expect bomi_payment_owner after WP1 0040)
SELECT pg_get_userbyid(p.proowner) AS apply_event_owner
  FROM pg_proc p
 WHERE p.oid = to_regprocedure(
   'bomi.commerce_apply_payment_provider_event(text, text, text, text, text, bigint, text, text)'
 );

-- 8) INT-01 functions MUST NOT exist pre-apply (expect false)
SELECT to_regprocedure('bomi.commerce_public_cod_allowed(uuid)') IS NOT NULL AS cod_allowed_fn_present,
       to_regprocedure('bomi.commerce_create_payment_connection(uuid, text, text, text)') IS NOT NULL AS create_connection_fn_present;

-- 8b) Partial INT-01 / drift summary (any true with P3 false may indicate partial apply)
SELECT to_regclass('public.commerce_business_payment_connection') IS NOT NULL
    OR to_regclass('public.commerce_business_payment_connection_secret') IS NOT NULL
    OR to_regprocedure('bomi.commerce_public_cod_allowed(uuid)') IS NOT NULL
    OR EXISTS (
         SELECT 1 FROM information_schema.columns
          WHERE table_schema = 'public'
            AND table_name = 'commerce_payment_intents'
            AND column_name = 'connection_id'
       ) AS suspected_partial_int01_drift;

-- 9) Provider events apply_result check (pre-0049: late_success_review MUST NOT be allowed)
SELECT pg_get_constraintdef(oid) AS apply_result_check
  FROM pg_constraint
 WHERE conname = 'commerce_payment_provider_events_apply_result_check';

-- 10) Payment intent / order counts (baseline snapshot; schema-only migration should not change counts)
SELECT (SELECT count(*)::bigint FROM public.commerce_payment_intents) AS intent_count,
       (SELECT count(*)::bigint FROM public.commerce_orders) AS order_count;