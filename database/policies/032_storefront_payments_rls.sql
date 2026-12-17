-- SC-PAY WP1: RLS for payment tables (SELECT-only for bomi_app; mutations via SECURITY DEFINER functions).

REVOKE ALL ON TABLE
  public.commerce_storefront_payment_settings,
  public.commerce_storefront_payment_provider_enablements,
  public.commerce_payment_intents,
  public.commerce_payment_provider_events,
  public.commerce_payment_provider_registry
FROM PUBLIC;

DO $revoke_other_roles$
DECLARE
  role_name text;
BEGIN
  FOREACH role_name IN ARRAY ARRAY[
    'bomi_login', 'bomi_payment_webhook', 'anon', 'authenticated',
    'service_role', 'authenticator'
  ] LOOP
    IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = role_name) THEN
      EXECUTE pg_catalog.format(
        'REVOKE ALL ON TABLE
           public.commerce_storefront_payment_settings,
           public.commerce_storefront_payment_provider_enablements,
           public.commerce_payment_intents,
           public.commerce_payment_provider_events,
           public.commerce_payment_provider_registry
         FROM %I',
        role_name
      );
    END IF;
  END LOOP;
END
$revoke_other_roles$;

GRANT SELECT ON TABLE
  public.commerce_storefront_payment_settings,
  public.commerce_storefront_payment_provider_enablements,
  public.commerce_payment_intents,
  public.commerce_payment_provider_events,
  public.commerce_payment_provider_registry
TO bomi_app;

ALTER TABLE public.commerce_storefront_payment_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commerce_storefront_payment_provider_enablements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commerce_payment_intents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commerce_payment_provider_events ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.commerce_storefront_payment_settings FORCE ROW LEVEL SECURITY;
ALTER TABLE public.commerce_storefront_payment_provider_enablements FORCE ROW LEVEL SECURITY;
ALTER TABLE public.commerce_payment_intents FORCE ROW LEVEL SECURITY;
ALTER TABLE public.commerce_payment_provider_events FORCE ROW LEVEL SECURITY;

ALTER TABLE public.commerce_payment_provider_registry ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commerce_payment_provider_registry FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS commerce_payment_provider_registry_select ON public.commerce_payment_provider_registry;
CREATE POLICY commerce_payment_provider_registry_select ON public.commerce_payment_provider_registry
  FOR SELECT TO bomi_app
  USING (bomi.is_active_member(bomi.current_tenant_id()));

DROP POLICY IF EXISTS commerce_storefront_payment_settings_select ON public.commerce_storefront_payment_settings;
CREATE POLICY commerce_storefront_payment_settings_select ON public.commerce_storefront_payment_settings
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_storefront_write_allowed(storefront_id, 'commerce.payment.read')
  );

DROP POLICY IF EXISTS commerce_storefront_payment_provider_enablements_select
  ON public.commerce_storefront_payment_provider_enablements;
CREATE POLICY commerce_storefront_payment_provider_enablements_select
  ON public.commerce_storefront_payment_provider_enablements
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_storefront_write_allowed(storefront_id, 'commerce.payment.read')
  );

DROP POLICY IF EXISTS commerce_payment_intents_select ON public.commerce_payment_intents;
CREATE POLICY commerce_payment_intents_select ON public.commerce_payment_intents
  FOR SELECT TO bomi_app
  USING (
    (
      bomi.is_active_member(tenant_id)
      AND tenant_id = bomi.current_tenant_id()
      AND bomi.commerce_storefront_write_allowed(storefront_id, 'commerce.payment.read')
    )
    OR (
      tenant_id = bomi.current_tenant_id()
      AND storefront_id = bomi.current_storefront_id()
    )
  );

DROP POLICY IF EXISTS commerce_payment_provider_events_select ON public.commerce_payment_provider_events;
CREATE POLICY commerce_payment_provider_events_select ON public.commerce_payment_provider_events
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND EXISTS (
      SELECT 1
        FROM public.commerce_payment_intents AS intent
       WHERE intent.id = payment_intent_id
         AND intent.tenant_id = commerce_payment_provider_events.tenant_id
         AND bomi.commerce_storefront_write_allowed(intent.storefront_id, 'commerce.payment.read')
    )
  );