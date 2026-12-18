-- SC-PAY INT-01 R3 — hosted partial-object cleanup (NOT EXECUTED by default).
-- Target: wadhuazwjgyvdcfceunu staging after failed Gate C + debugging artifacts.
-- Authorize explicitly (R3). Run in a SINGLE transaction after read-only inventory matches expectations.
-- FAIL CLOSED: raises exception if row counts > 0 or unexpected objects present.

BEGIN;

-- Preconditions (abort if state drifted)
DO $r3_pre$
DECLARE
  conn_rows bigint;
  evt_rows bigint;
  secret_reg regclass;
  cod_fn regprocedure;
  conn_id_col boolean;
  probe_reg regclass;
BEGIN
  IF to_regclass('public.commerce_business_payment_connection') IS NULL
     AND to_regclass('public.commerce_business_payment_connection_event') IS NULL
     AND to_regclass('public._sc_pay_gate_c_probe') IS NULL THEN
    RAISE EXCEPTION 'R3 cleanup: no partial objects present; stop (already clean or wrong target)';
  END IF;

  IF to_regclass('public.commerce_business_payment_connection') IS NOT NULL THEN
    SELECT count(*) INTO conn_rows FROM public.commerce_business_payment_connection;
    IF conn_rows > 0 THEN
      RAISE EXCEPTION 'R3 cleanup: commerce_business_payment_connection has % rows; abort', conn_rows;
    END IF;
  END IF;

  IF to_regclass('public.commerce_business_payment_connection_event') IS NOT NULL THEN
    SELECT count(*) INTO evt_rows FROM public.commerce_business_payment_connection_event;
    IF evt_rows > 0 THEN
      RAISE EXCEPTION 'R3 cleanup: commerce_business_payment_connection_event has % rows; abort', evt_rows;
    END IF;
  END IF;

  secret_reg := to_regclass('public.commerce_business_payment_connection_secret');
  IF secret_reg IS NOT NULL THEN
    RAISE EXCEPTION 'R3 cleanup: secret table exists; partial apply beyond 0043 — owner review required';
  END IF;

  cod_fn := to_regprocedure('bomi.commerce_public_cod_allowed(uuid)');
  IF cod_fn IS NOT NULL THEN
    RAISE EXCEPTION 'R3 cleanup: INT-01 functions present; not a simple 0043 partial — owner review';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'commerce_payment_intents'
       AND column_name = 'connection_id'
  ) INTO conn_id_col;
  IF conn_id_col THEN
    RAISE EXCEPTION 'R3 cleanup: commerce_payment_intents.connection_id exists; partial beyond 0043';
  END IF;

  probe_reg := to_regclass('public._sc_pay_gate_c_probe');
  -- probe may or may not exist; no row-count risk
END
$r3_pre$;

-- Dependency order: event before connection
DROP TABLE IF EXISTS public.commerce_business_payment_connection_event;
DROP TABLE IF EXISTS public.commerce_business_payment_connection;
DROP TABLE IF EXISTS public._sc_pay_gate_c_probe;

-- Post-drop verification inside transaction
DO $r3_post$
BEGIN
  IF to_regclass('public.commerce_business_payment_connection') IS NOT NULL
     OR to_regclass('public.commerce_business_payment_connection_event') IS NOT NULL
     OR to_regclass('public._sc_pay_gate_c_probe') IS NOT NULL THEN
    RAISE EXCEPTION 'R3 cleanup: partial objects still present after DROP';
  END IF;
  IF to_regclass('public.commerce_payment_intents') IS NULL THEN
    RAISE EXCEPTION 'R3 cleanup: WP1 commerce_payment_intents missing — wrong database';
  END IF;
END
$r3_post$;

-- Operator: COMMIT after manual review of output; or ROLLBACK to discard.
-- COMMIT;