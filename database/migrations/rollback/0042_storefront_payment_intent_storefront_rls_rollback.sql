-- Rollback 0042: restore operator-only payment intent SELECT policy.

DROP POLICY IF EXISTS commerce_payment_intents_select ON public.commerce_payment_intents;
CREATE POLICY commerce_payment_intents_select ON public.commerce_payment_intents
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_storefront_write_allowed(storefront_id, 'commerce.payment.read')
  );