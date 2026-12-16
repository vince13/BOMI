-- Rollback for 0039_storefront_payment_multi_provider_config.sql (local rehearsal only).
-- Drops multi-provider objects and preferred_provider column. Does not remove 0037/0038 payment core.

DROP FUNCTION IF EXISTS bomi.commerce_list_checkout_payment_providers(uuid, text, text, text);
DROP FUNCTION IF EXISTS bomi.commerce_list_checkout_payment_providers(uuid, text, text);
DROP FUNCTION IF EXISTS bomi.commerce_payment_checkout_provider_eligible(uuid, uuid, text, text, text, text);
DROP FUNCTION IF EXISTS bomi.commerce_payment_checkout_provider_eligible(uuid, uuid, text, text, text);
DROP FUNCTION IF EXISTS bomi.commerce_payment_registry_capability_includes(jsonb, text, text);

DROP FUNCTION IF EXISTS bomi.commerce_configure_storefront_payment(uuid, boolean, text, jsonb);
DROP FUNCTION IF EXISTS bomi.commerce_create_payment_intent(uuid, text, text, text, text);
DROP FUNCTION IF EXISTS bomi.commerce_create_payment_intent(uuid, text, text, text);

ALTER TABLE commerce_storefront_payment_settings
  DROP CONSTRAINT IF EXISTS commerce_storefront_payment_settings_preferred_provider_fkey;

ALTER TABLE commerce_storefront_payment_settings
  DROP COLUMN IF EXISTS preferred_provider;

DROP TABLE IF EXISTS commerce_storefront_payment_provider_enablements;