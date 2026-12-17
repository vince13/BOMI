-- SC-PAY WP2: allow signed storefront credentials to read payment intents for the active storefront
-- (mirrors commerce_orders_select storefront branch; mutations remain SECURITY DEFINER only).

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