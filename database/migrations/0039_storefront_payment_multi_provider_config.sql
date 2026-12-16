-- SC-PAY WP1 amendment: multi-provider storefront configuration (additive).
-- Apply after 0038. Does not alter accepted SC-ORD/SC-NOT behavior.

CREATE TABLE IF NOT EXISTS commerce_storefront_payment_provider_enablements (
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  business_id uuid NOT NULL,
  storefront_id uuid NOT NULL,
  provider text NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  config jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(config) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, storefront_id, provider),
  FOREIGN KEY (tenant_id, storefront_id) REFERENCES commerce_storefronts (tenant_id, id),
  FOREIGN KEY (tenant_id, business_id) REFERENCES businesses (tenant_id, id),
  FOREIGN KEY (provider) REFERENCES commerce_payment_provider_registry (provider_key)
);

COMMENT ON TABLE commerce_storefront_payment_provider_enablements IS
  'Per-storefront enabled payment providers. Preferred provider on settings must reference an enabled row here.';

CREATE INDEX IF NOT EXISTS commerce_storefront_payment_enablements_storefront_idx
  ON commerce_storefront_payment_provider_enablements (tenant_id, storefront_id, enabled, provider);

ALTER TABLE commerce_storefront_payment_settings
  ADD COLUMN IF NOT EXISTS preferred_provider text;

UPDATE commerce_storefront_payment_settings AS settings
   SET preferred_provider = settings.provider
 WHERE settings.preferred_provider IS NULL;

ALTER TABLE commerce_storefront_payment_settings
  ALTER COLUMN preferred_provider SET NOT NULL;

DO $pref_fk$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'commerce_storefront_payment_settings_preferred_provider_fkey'
  ) THEN
    ALTER TABLE commerce_storefront_payment_settings
      ADD CONSTRAINT commerce_storefront_payment_settings_preferred_provider_fkey
      FOREIGN KEY (preferred_provider) REFERENCES commerce_payment_provider_registry (provider_key);
  END IF;
END
$pref_fk$;

INSERT INTO commerce_storefront_payment_provider_enablements (
  tenant_id, business_id, storefront_id, provider, enabled
)
SELECT settings.tenant_id,
       settings.business_id,
       settings.storefront_id,
       settings.provider,
       settings.enabled
  FROM commerce_storefront_payment_settings AS settings
ON CONFLICT (tenant_id, storefront_id, provider) DO NOTHING;

-- checkoutModes = presentation path (redirect, inline, pos_push). paymentMethods = instrument/channel (card, ussd, pos).
-- Moniepoint remains POS-oriented; public web redirect is not declared here (Monnify online checkout is a separate product question).
UPDATE commerce_payment_provider_registry AS registry
   SET capabilities = v.capabilities
  FROM (VALUES
    (
      'mock',
      '{"integrationTier":"test","checkoutModes":["inline"],"paymentMethods":["mock"],"webhook":{"signature":"none"},"currencies":["NGN"],"refunds":false,"splitSettlement":"none"}'::jsonb
    ),
    (
      'moniepoint',
      '{"integrationTier":"primary","checkoutModes":["pos_push","terminal","transfer_notification"],"paymentMethods":["pos","terminal","bank_transfer_notification"],"webhook":{"signature":"subscription_secret"},"currencies":["NGN"],"refunds":"adapter_gated","splitSettlement":"unverified_pos_platform","onlineRedirectCheckout":"unconfirmed_separate_from_monnify"}'::jsonb
    ),
    (
      'paystack',
      '{"integrationTier":"secondary","checkoutModes":["redirect","inline"],"paymentMethods":["card","bank_transfer","ussd","wallet"],"webhook":{"signature":"hmac_sha512_v1"},"currencies":["NGN"],"refunds":true,"splitSettlement":"subaccount_and_split_code"}'::jsonb
    ),
    (
      'flutterwave',
      '{"integrationTier":"future","checkoutModes":["redirect"],"paymentMethods":["card","bank_transfer"],"webhook":{"signature":"verif_hash"},"currencies":["NGN"],"refunds":true,"splitSettlement":"subaccount"}'::jsonb
    )
  ) AS v(provider_key, capabilities)
 WHERE registry.provider_key = v.provider_key;

CREATE OR REPLACE FUNCTION bomi.commerce_payment_registry_capability_includes(
  registry_capabilities jsonb,
  capability_array_key text,
  candidate_value text
)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = pg_catalog
AS $$
  SELECT CASE
    WHEN registry_capabilities IS NULL
      OR candidate_value IS NULL
      OR btrim(candidate_value) = '' THEN false
    WHEN jsonb_typeof(registry_capabilities -> capability_array_key) <> 'array' THEN false
    ELSE EXISTS (
      SELECT 1
        FROM jsonb_array_elements_text(registry_capabilities -> capability_array_key) AS capability_value
       WHERE capability_value = candidate_value
    )
  END
$$;

DROP FUNCTION IF EXISTS bomi.commerce_payment_checkout_provider_eligible(uuid, uuid, text, text, text);

CREATE OR REPLACE FUNCTION bomi.commerce_payment_checkout_provider_eligible(
  target_tenant uuid,
  target_storefront uuid,
  target_provider text,
  target_currency text,
  target_checkout_mode text,
  target_payment_method text DEFAULT NULL
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT EXISTS (
    SELECT 1
      FROM public.commerce_storefront_payment_settings AS settings
      JOIN public.commerce_storefront_payment_provider_enablements AS enablement
        ON enablement.tenant_id = settings.tenant_id
       AND enablement.storefront_id = settings.storefront_id
       AND enablement.provider = commerce_payment_checkout_provider_eligible.target_provider
      JOIN public.commerce_payment_provider_registry AS registry
        ON registry.provider_key = enablement.provider
     WHERE settings.tenant_id = commerce_payment_checkout_provider_eligible.target_tenant
       AND settings.storefront_id = commerce_payment_checkout_provider_eligible.target_storefront
       AND settings.enabled IS TRUE
       AND enablement.enabled IS TRUE
       AND registry.status = 'active'
       AND bomi.commerce_payment_registry_capability_includes(
         registry.capabilities,
         'currencies',
         upper(commerce_payment_checkout_provider_eligible.target_currency)
       )
       AND bomi.commerce_payment_registry_capability_includes(
         registry.capabilities,
         'checkoutModes',
         commerce_payment_checkout_provider_eligible.target_checkout_mode
       )
       AND (
         commerce_payment_checkout_provider_eligible.target_payment_method IS NULL
         OR btrim(commerce_payment_checkout_provider_eligible.target_payment_method) = ''
         OR bomi.commerce_payment_registry_capability_includes(
           registry.capabilities,
           'paymentMethods',
           commerce_payment_checkout_provider_eligible.target_payment_method
         )
       )
  )
$$;

REVOKE ALL ON FUNCTION bomi.commerce_payment_registry_capability_includes(jsonb, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.commerce_payment_registry_capability_includes(jsonb, text, text)
  TO bomi_app, bomi_payment_owner;

REVOKE ALL ON FUNCTION bomi.commerce_payment_checkout_provider_eligible(uuid, uuid, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.commerce_payment_checkout_provider_eligible(uuid, uuid, text, text, text, text)
  TO bomi_app, bomi_payment_owner;

DROP FUNCTION IF EXISTS bomi.commerce_list_checkout_payment_providers(uuid, text, text);

CREATE OR REPLACE FUNCTION bomi.commerce_list_checkout_payment_providers(
  target_storefront uuid,
  target_currency text,
  target_checkout_mode text DEFAULT 'redirect',
  target_payment_method text DEFAULT NULL
)
RETURNS TABLE (
  provider_key text,
  display_name text,
  is_preferred boolean,
  sort_order integer
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  v_tenant uuid;
BEGIN
  v_tenant := NULLIF(pg_catalog.current_setting('bomi.tenant_id', true), '')::uuid;
  IF v_tenant IS NULL THEN
    RAISE EXCEPTION 'tenant context is required' USING ERRCODE = '42501';
  END IF;
  IF target_storefront IS NULL OR target_currency IS NULL OR target_checkout_mode IS NULL THEN
    RAISE EXCEPTION 'storefront, currency and checkout mode are required' USING ERRCODE = '23514';
  END IF;

  RETURN QUERY
  SELECT registry.provider_key,
         registry.display_name,
         (registry.provider_key = settings.preferred_provider) AS is_preferred,
         registry.sort_order
    FROM public.commerce_storefront_payment_settings AS settings
    JOIN public.commerce_storefront_payment_provider_enablements AS enablement
      ON enablement.tenant_id = settings.tenant_id
     AND enablement.storefront_id = settings.storefront_id
    JOIN public.commerce_payment_provider_registry AS registry
      ON registry.provider_key = enablement.provider
   WHERE settings.tenant_id = v_tenant
     AND settings.storefront_id = target_storefront
     AND settings.enabled IS TRUE
     AND enablement.enabled IS TRUE
     AND registry.status = 'active'
     AND bomi.commerce_payment_registry_capability_includes(
       registry.capabilities, 'currencies', upper(target_currency)
     )
     AND bomi.commerce_payment_registry_capability_includes(
       registry.capabilities, 'checkoutModes', target_checkout_mode
     )
     AND (
       target_payment_method IS NULL
       OR btrim(target_payment_method) = ''
       OR bomi.commerce_payment_registry_capability_includes(
         registry.capabilities, 'paymentMethods', target_payment_method
       )
     )
   ORDER BY registry.sort_order, registry.provider_key;
END;
$$;

REVOKE ALL ON FUNCTION bomi.commerce_list_checkout_payment_providers(uuid, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.commerce_list_checkout_payment_providers(uuid, text, text, text) TO bomi_app;