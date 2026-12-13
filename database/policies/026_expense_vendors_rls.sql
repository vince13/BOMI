-- BOMI expense vendor RLS. Apply after 0029. No PUBLIC; no DELETE.
REVOKE ALL ON TABLE expense_vendors FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE ON expense_vendors TO bomi_app;

ALTER TABLE expense_vendors ENABLE ROW LEVEL SECURITY;
ALTER TABLE expense_vendors FORCE ROW LEVEL SECURITY;

CREATE POLICY expense_vendors_select ON expense_vendors
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
  );

CREATE POLICY expense_vendors_insert ON expense_vendors
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND created_by = bomi.current_user_account_id()
  );

CREATE POLICY expense_vendors_update ON expense_vendors
  FOR UPDATE TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
  )
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
  );
