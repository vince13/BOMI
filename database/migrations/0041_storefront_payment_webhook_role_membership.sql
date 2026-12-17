-- SC-PAY WP2: allow app pool to SET LOCAL ROLE bomi_payment_webhook for webhook HTTP ingress only.
-- Does not grant table DML; webhook role retains EXECUTE on ingest + is_active helpers only.

DO $prereq$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'bomi_payment_webhook') THEN
    RAISE EXCEPTION 'bomi_payment_webhook is required before webhook role membership'
      USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'bomi_app') THEN
    RAISE EXCEPTION 'bomi_app is required before webhook role membership'
      USING ERRCODE = '42501';
  END IF;
END
$prereq$;

GRANT bomi_payment_webhook TO bomi_app;