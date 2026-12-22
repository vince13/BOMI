-- RLS for storefront_customer_enquiries (migration 0063).

GRANT SELECT, INSERT, UPDATE ON storefront_customer_enquiries TO bomi_app;

ALTER TABLE storefront_customer_enquiries ENABLE ROW LEVEL SECURITY;
ALTER TABLE storefront_customer_enquiries FORCE ROW LEVEL SECURITY;

CREATE POLICY storefront_customer_enquiries_select ON storefront_customer_enquiries
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_business_write_allowed(business_id, 'commerce.order.read')
  );

CREATE POLICY storefront_customer_enquiries_insert ON storefront_customer_enquiries
  FOR INSERT TO bomi_app
  WITH CHECK (
    tenant_id = bomi.current_tenant_id()
    AND storefront_id = bomi.current_storefront_id()
    AND business_id = bomi.storefront_business_id(bomi.current_storefront_id())
    AND stage = 'new'
    AND consent_recorded = true
  );

CREATE POLICY storefront_customer_enquiries_update ON storefront_customer_enquiries
  FOR UPDATE TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_business_write_allowed(business_id, 'commerce.order.manage')
  )
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
  );