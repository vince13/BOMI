-- SC-PAY INT-01: RLS for business payment connections (SELECT for operators; secrets deny-all).

REVOKE ALL ON TABLE
  public.commerce_business_payment_connection,
  public.commerce_business_payment_connection_event,
  public.commerce_business_payment_connection_secret,
  public.commerce_business_payment_policy,
  public.commerce_storefront_payment_policy,
  public.commerce_payment_late_success_review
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
           public.commerce_business_payment_connection,
           public.commerce_business_payment_connection_event,
           public.commerce_business_payment_connection_secret,
           public.commerce_business_payment_policy,
           public.commerce_storefront_payment_policy,
           public.commerce_payment_late_success_review
         FROM %I',
        role_name
      );
    END IF;
  END LOOP;
END
$revoke_other_roles$;

GRANT SELECT ON TABLE
  public.commerce_business_payment_connection,
  public.commerce_business_payment_connection_event,
  public.commerce_business_payment_policy,
  public.commerce_storefront_payment_policy,
  public.commerce_payment_late_success_review
TO bomi_app;

ALTER TABLE public.commerce_business_payment_connection ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commerce_business_payment_connection_event ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commerce_business_payment_connection_secret ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commerce_business_payment_policy ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commerce_storefront_payment_policy ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commerce_payment_late_success_review ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.commerce_business_payment_connection FORCE ROW LEVEL SECURITY;
ALTER TABLE public.commerce_business_payment_connection_event FORCE ROW LEVEL SECURITY;
ALTER TABLE public.commerce_business_payment_connection_secret FORCE ROW LEVEL SECURITY;
ALTER TABLE public.commerce_business_payment_policy FORCE ROW LEVEL SECURITY;
ALTER TABLE public.commerce_storefront_payment_policy FORCE ROW LEVEL SECURITY;
ALTER TABLE public.commerce_payment_late_success_review FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS commerce_business_payment_connection_select
  ON public.commerce_business_payment_connection;
CREATE POLICY commerce_business_payment_connection_select
  ON public.commerce_business_payment_connection
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_business_write_allowed(business_id, 'commerce.payment.read')
  );

DROP POLICY IF EXISTS commerce_business_payment_connection_event_select
  ON public.commerce_business_payment_connection_event;
CREATE POLICY commerce_business_payment_connection_event_select
  ON public.commerce_business_payment_connection_event
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND EXISTS (
      SELECT 1
        FROM public.commerce_business_payment_connection AS connection
       WHERE connection.tenant_id = commerce_business_payment_connection_event.tenant_id
         AND connection.id = commerce_business_payment_connection_event.connection_id
         AND bomi.commerce_business_write_allowed(connection.business_id, 'commerce.payment.read')
    )
  );

-- No policy on commerce_business_payment_connection_secret: deny all via FORCE RLS.

DROP POLICY IF EXISTS commerce_business_payment_policy_select
  ON public.commerce_business_payment_policy;
CREATE POLICY commerce_business_payment_policy_select
  ON public.commerce_business_payment_policy
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_business_write_allowed(business_id, 'commerce.payment.read')
  );

DROP POLICY IF EXISTS commerce_storefront_payment_policy_select
  ON public.commerce_storefront_payment_policy;
CREATE POLICY commerce_storefront_payment_policy_select
  ON public.commerce_storefront_payment_policy
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_storefront_write_allowed(storefront_id, 'commerce.payment.read')
  );

DROP POLICY IF EXISTS commerce_payment_late_success_review_select
  ON public.commerce_payment_late_success_review;
CREATE POLICY commerce_payment_late_success_review_select
  ON public.commerce_payment_late_success_review
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND EXISTS (
      SELECT 1
        FROM public.commerce_orders AS customer_order
       WHERE customer_order.tenant_id = commerce_payment_late_success_review.tenant_id
         AND customer_order.id = commerce_payment_late_success_review.order_id
         AND bomi.commerce_business_write_allowed(customer_order.business_id, 'commerce.payment.operate')
    )
  );