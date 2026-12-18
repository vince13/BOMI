-- R3 pre-cleanup read-only inventory (hosted). Abort cleanup if output differs from approved package.
SELECT now() AT TIME ZONE 'utc' AS collected_utc, 'wadhuazwjgyvdcfceunu'::text AS expected_ref;

SELECT to_regclass('public.commerce_business_payment_connection') IS NOT NULL AS conn_table,
       to_regclass('public.commerce_business_payment_connection_event') IS NOT NULL AS event_table,
       to_regclass('public.commerce_business_payment_connection_secret') IS NOT NULL AS secret_table,
       to_regclass('public._sc_pay_gate_c_probe') IS NOT NULL AS probe_table;

SELECT (SELECT count(*)::bigint FROM public.commerce_business_payment_connection) AS conn_rows,
       (SELECT count(*)::bigint FROM public.commerce_business_payment_connection_event) AS event_rows;

SELECT c.relname, c.relrowsecurity AS rls_on, c.relforcerowsecurity AS force_rls,
       pg_get_userbyid(c.relowner) AS owner
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
 WHERE n.nspname = 'public' AND c.relkind = 'r'
   AND c.relname IN ('commerce_business_payment_connection','commerce_business_payment_connection_event','_sc_pay_gate_c_probe');

SELECT count(*)::int AS policy_count FROM pg_policies
 WHERE schemaname = 'public' AND tablename LIKE 'commerce_business_payment%';

SELECT to_regprocedure('bomi.commerce_public_cod_allowed(uuid)') IS NOT NULL AS int01_fn_present;

SELECT EXISTS (
  SELECT 1 FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'commerce_payment_intents'
     AND column_name = 'connection_id'
) AS connection_id_column_present;