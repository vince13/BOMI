-- SC-PAY INT-01 hosted staging post-apply verification (READ-ONLY).
-- Run after successful transactional apply at repo SHA 5385704… (or documented successor).

-- Schema presence
SELECT to_regclass('public.commerce_business_payment_connection') IS NOT NULL AS connections_ok,
       to_regclass('public.commerce_business_payment_connection_secret') IS NOT NULL AS secrets_ok,
       to_regclass('public.commerce_business_payment_policy') IS NOT NULL AS business_policy_ok,
       to_regclass('public.commerce_storefront_payment_policy') IS NOT NULL AS storefront_policy_ok,
       to_regclass('public.commerce_payment_late_success_review') IS NOT NULL AS late_success_ok;

-- intents.connection_id
SELECT is_nullable
  FROM information_schema.columns
 WHERE table_schema = 'public' AND table_name = 'commerce_payment_intents'
   AND column_name = 'connection_id';

-- Payment intent connection FK (0045)
SELECT EXISTS (
         SELECT 1 FROM pg_constraint
          WHERE conname = 'commerce_payment_intents_connection_id_fkey'
       ) AS intent_connection_fkey_ok;

-- 0049 apply_result includes late_success_review
SELECT pg_get_constraintdef(oid) LIKE '%late_success_review%' AS apply_result_has_late_success
  FROM pg_constraint
 WHERE conname = 'commerce_payment_provider_events_apply_result_check';

-- FORCE RLS on secret table
SELECT c.relname,
       c.relrowsecurity AS rls_enabled,
       c.relforcerowsecurity AS force_rls
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
 WHERE n.nspname = 'public'
   AND c.relname IN (
     'commerce_business_payment_connection_secret',
     'commerce_business_payment_connection',
     'commerce_business_payment_policy',
     'commerce_payment_late_success_review'
   );

-- bomi_app must NOT have SELECT on secret table (expect 0 privilege rows)
SELECT count(*)::int AS bomi_app_secret_select_grants
  FROM information_schema.table_privileges
 WHERE table_schema = 'public'
   AND table_name = 'commerce_business_payment_connection_secret'
   AND grantee = 'bomi_app'
   AND privilege_type = 'SELECT';

-- Function ownership (sample INT-01 DEFINER set)
SELECT p.proname,
       pg_get_userbyid(p.proowner) AS owner,
       p.prosecdef AS security_definer,
       p.proconfig AS config
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
 WHERE n.nspname = 'bomi'
   AND p.proname IN (
     'commerce_apply_payment_provider_event',
     'commerce_public_cod_allowed',
     'commerce_payment_webhook_secret_payloads',
     'commerce_create_payment_connection'
   )
 ORDER BY p.proname;

-- EXECUTE grants: PUBLIC revoked; bomi_app granted on commerce_public_cod_allowed
SELECT has_function_privilege('bomi_app', 'bomi.commerce_public_cod_allowed(uuid)', 'EXECUTE') AS app_can_exec_cod_allowed,
       has_function_privilege('PUBLIC', 'bomi.commerce_payment_webhook_secret_payloads(uuid, text, text, text)', 'EXECUTE') AS public_can_exec_secret_payloads;

-- commerce_public_cod_allowed: boolean return only (not row/credential leakage)
SELECT pg_catalog.format_type(p.prorettype, NULL) = 'boolean' AS cod_allowed_returns_boolean
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
 WHERE n.nspname = 'bomi'
   AND p.proname = 'commerce_public_cod_allowed';

-- commerce_public_cod_allowed returns boolean only (manual spot-check in app layer; SQL smoke: false when no policy)
-- Use a known storefront UUID from staging in authorized session:
-- SELECT bomi.commerce_public_cod_allowed('<storefront-uuid>'::uuid);

-- Legacy intents: null connection_id still valid
SELECT count(*)::int AS legacy_null_connection_intents
  FROM public.commerce_payment_intents
 WHERE connection_id IS NULL;

-- Data unchanged check (counts should match pre-apply snapshot unless concurrent app activity)
SELECT (SELECT count(*)::bigint FROM public.commerce_payment_intents) AS intent_count,
       (SELECT count(*)::bigint FROM public.commerce_orders) AS order_count,
       (SELECT count(*)::bigint FROM public.commerce_payment_provider_events) AS provider_event_count;