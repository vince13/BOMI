-- SC-PAY WP1 forward remediation: assign 0038/0039 payment helper ownership to bomi_payment_owner.
-- Apply after the WP1 bundle (0037, 0038, 0039, 007, 032). Does not alter function bodies or RLS.
-- Hosted execution: pending separate owner authorization (local/disposable verified only).

DO $prereq$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'bomi_payment_owner') THEN
    RAISE EXCEPTION 'bomi_payment_owner is required before payment ownership remediation'
      USING ERRCODE = '42501';
  END IF;
  IF to_regprocedure('bomi.commerce_list_checkout_payment_providers(uuid, text, text, text)') IS NULL THEN
    RAISE EXCEPTION 'SC-PAY WP1 list function is required before ownership remediation'
      USING ERRCODE = '42501';
  END IF;
  IF to_regprocedure('bomi.commerce_payment_checkout_provider_eligible(uuid, uuid, text, text, text, text)') IS NULL THEN
    RAISE EXCEPTION 'SC-PAY WP1 eligibility function is required before ownership remediation'
      USING ERRCODE = '42501';
  END IF;
  IF to_regprocedure('bomi.commerce_payment_registry_capability_includes(jsonb, text, text)') IS NULL THEN
    RAISE EXCEPTION 'SC-PAY WP1 capability helper is required before ownership remediation'
      USING ERRCODE = '42501';
  END IF;
  IF to_regprocedure('bomi.commerce_payment_provider_is_active(text)') IS NULL THEN
    RAISE EXCEPTION 'SC-PAY WP1 provider active helper is required before ownership remediation'
      USING ERRCODE = '42501';
  END IF;
END
$prereq$;

ALTER FUNCTION bomi.commerce_payment_registry_capability_includes(jsonb, text, text)
  OWNER TO bomi_payment_owner;

ALTER FUNCTION bomi.commerce_payment_checkout_provider_eligible(uuid, uuid, text, text, text, text)
  OWNER TO bomi_payment_owner;

ALTER FUNCTION bomi.commerce_list_checkout_payment_providers(uuid, text, text, text)
  OWNER TO bomi_payment_owner;

ALTER FUNCTION bomi.commerce_payment_provider_is_active(text)
  OWNER TO bomi_payment_owner;

REVOKE ALL ON FUNCTION bomi.commerce_payment_registry_capability_includes(jsonb, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.commerce_payment_registry_capability_includes(jsonb, text, text)
  TO bomi_app, bomi_payment_owner;

REVOKE ALL ON FUNCTION bomi.commerce_payment_checkout_provider_eligible(uuid, uuid, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.commerce_payment_checkout_provider_eligible(uuid, uuid, text, text, text, text)
  TO bomi_app, bomi_payment_owner;

REVOKE ALL ON FUNCTION bomi.commerce_list_checkout_payment_providers(uuid, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.commerce_list_checkout_payment_providers(uuid, text, text, text) TO bomi_app;

REVOKE ALL ON FUNCTION bomi.commerce_payment_provider_is_active(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.commerce_payment_provider_is_active(text)
  TO bomi_app, bomi_payment_owner, bomi_payment_webhook;