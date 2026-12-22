-- RLS for recruitment_business_settings (migration 0064).

REVOKE ALL ON TABLE recruitment_business_settings FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE ON recruitment_business_settings TO bomi_app;

ALTER TABLE recruitment_business_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE recruitment_business_settings FORCE ROW LEVEL SECURITY;

CREATE POLICY recruitment_business_settings_select ON recruitment_business_settings
  FOR SELECT TO bomi_app
  USING (
  (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_recruitment_permission('recruitment.read', 'business', business_id)
  )
  OR (
    tenant_id = bomi.current_tenant_id()
    AND business_id = bomi.storefront_business_id(bomi.current_storefront_id())
  )
);

CREATE POLICY recruitment_business_settings_insert ON recruitment_business_settings
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_recruitment_permission('recruitment.manage', 'business', business_id)
  );

CREATE POLICY recruitment_business_settings_update ON recruitment_business_settings
  FOR UPDATE TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_recruitment_permission('recruitment.manage', 'business', business_id)
  )
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_recruitment_permission('recruitment.manage', 'business', business_id)
  );