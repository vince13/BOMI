-- SC-PAY WP1 amendment: extensible provider registry (replaces fixed CHECK enums).
-- Apply after 0037 + 007; before or with 032 rerun (FK does not affect RLS).

CREATE TABLE IF NOT EXISTS commerce_payment_provider_registry (
  provider_key text PRIMARY KEY,
  display_name text NOT NULL CHECK (length(btrim(display_name)) > 0),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'deprecated', 'inactive')),
  capabilities jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(capabilities) = 'object'),
  sort_order integer NOT NULL DEFAULT 100,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (provider_key ~ '^[a-z][a-z0-9_]{1,31}$')
);

COMMENT ON TABLE commerce_payment_provider_registry IS
  'Canonical provider keys for SC-PAY. New providers are registered here; adapters are wired in application code without changing the payment state machine.';

INSERT INTO commerce_payment_provider_registry (provider_key, display_name, status, capabilities, sort_order)
VALUES
  (
    'mock',
    'Mock (local / disposable)',
    'active',
    '{"integrationTier":"test","checkoutModes":["inline"],"webhook":{"signature":"none"},"currencies":["NGN"],"refunds":false,"splitSettlement":"none"}'::jsonb,
    0
  ),
  (
    'moniepoint',
    'Moniepoint',
    'active',
    '{"integrationTier":"primary","checkoutModes":["pos_push","terminal","transfer_notification"],"webhook":{"signature":"subscription_secret"},"currencies":["NGN"],"refunds":"adapter_gated","splitSettlement":"unverified_pos_platform"}'::jsonb,
    10
  ),
  (
    'paystack',
    'Paystack',
    'active',
    '{"integrationTier":"secondary","checkoutModes":["redirect","inline","bank","ussd"],"webhook":{"signature":"hmac_sha512_v1"},"currencies":["NGN"],"refunds":true,"splitSettlement":"subaccount_and_split_code"}'::jsonb,
    20
  ),
  (
    'flutterwave',
    'Flutterwave',
    'inactive',
    '{"integrationTier":"future","checkoutModes":["redirect"],"webhook":{"signature":"verif_hash"},"currencies":["NGN"],"refunds":true,"splitSettlement":"subaccount"}'::jsonb,
    90
  )
ON CONFLICT (provider_key) DO UPDATE SET
  display_name = EXCLUDED.display_name,
  capabilities = EXCLUDED.capabilities,
  sort_order = EXCLUDED.sort_order;

ALTER TABLE commerce_storefront_payment_settings
  DROP CONSTRAINT IF EXISTS commerce_storefront_payment_settings_provider_check;

ALTER TABLE commerce_payment_intents
  DROP CONSTRAINT IF EXISTS commerce_payment_intents_provider_check;

ALTER TABLE commerce_payment_provider_events
  DROP CONSTRAINT IF EXISTS commerce_payment_provider_events_provider_check;

DO $fk$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'commerce_storefront_payment_settings_provider_fkey'
  ) THEN
    ALTER TABLE commerce_storefront_payment_settings
      ADD CONSTRAINT commerce_storefront_payment_settings_provider_fkey
      FOREIGN KEY (provider) REFERENCES commerce_payment_provider_registry (provider_key);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'commerce_payment_intents_provider_fkey'
  ) THEN
    ALTER TABLE commerce_payment_intents
      ADD CONSTRAINT commerce_payment_intents_provider_fkey
      FOREIGN KEY (provider) REFERENCES commerce_payment_provider_registry (provider_key);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'commerce_payment_provider_events_provider_fkey'
  ) THEN
    ALTER TABLE commerce_payment_provider_events
      ADD CONSTRAINT commerce_payment_provider_events_provider_fkey
      FOREIGN KEY (provider) REFERENCES commerce_payment_provider_registry (provider_key);
  END IF;
END
$fk$;

CREATE OR REPLACE FUNCTION bomi.commerce_payment_provider_is_active(target_provider text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT EXISTS (
    SELECT 1
      FROM public.commerce_payment_provider_registry AS registry
     WHERE registry.provider_key = commerce_payment_provider_is_active.target_provider
       AND registry.status = 'active'
  )
$$;

REVOKE ALL ON FUNCTION bomi.commerce_payment_provider_is_active(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.commerce_payment_provider_is_active(text) TO bomi_app, bomi_payment_owner, bomi_payment_webhook;

GRANT SELECT ON TABLE commerce_payment_provider_registry TO bomi_app;
GRANT SELECT ON TABLE commerce_payment_provider_registry TO bomi_payment_owner;