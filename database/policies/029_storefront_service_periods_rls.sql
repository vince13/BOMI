-- Workstream G — SC-CAT service-period RLS. Apply after 0032.
REVOKE ALL ON TABLE commerce_service_periods FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE ON commerce_service_periods TO bomi_app;

ALTER TABLE commerce_service_periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce_service_periods FORCE ROW LEVEL SECURITY;

CREATE POLICY commerce_service_periods_select ON commerce_service_periods
  FOR SELECT TO bomi_app
  USING (
    (
      bomi.is_active_member(tenant_id)
      AND tenant_id = bomi.current_tenant_id()
      AND (
        bomi.commerce_storefront_write_allowed(storefront_id, 'commerce.catalogue.read')
        OR bomi.commerce_storefront_write_allowed(storefront_id, 'commerce.catalogue.write')
        OR bomi.commerce_storefront_write_allowed(storefront_id, 'commerce.order.read')
      )
    )
    OR (
      tenant_id = bomi.current_tenant_id()
      AND storefront_id = bomi.current_storefront_id()
      AND status = 'active'
    )
  );

CREATE POLICY commerce_service_periods_insert ON commerce_service_periods
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_storefront_write_allowed(storefront_id, 'commerce.catalogue.write')
  );

CREATE POLICY commerce_service_periods_update ON commerce_service_periods
  FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id())
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_storefront_write_allowed(storefront_id, 'commerce.catalogue.write')
  );
