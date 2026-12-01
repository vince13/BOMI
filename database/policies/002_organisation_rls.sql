-- Row-level security for BOMI-IMPL-003 organisation tables.
-- Grant insert and update policies on roles, role permissions, authority limits,
-- module access, and organisational memberships are replaced by database/policies/006_grant_administration_rls.sql.
-- The permission catalogue is readable and not tenant-writable.
-- Tenant-owned rows require an active membership and the selected tenant.
-- No DELETE policies. Audit rows are inserted by the change trigger, not updated.

REVOKE ALL ON TABLE
  legal_entities,
  businesses,
  brands,
  branches,
  locations,
  permissions,
  permission_conflicts,
  roles,
  role_permissions,
  industry_module_activations,
  authority_limits,
  module_access_grants,
  organisational_memberships,
  cross_module_operations
FROM PUBLIC;

GRANT SELECT, INSERT, UPDATE ON legal_entities TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON businesses TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON brands TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON branches TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON locations TO bomi_app;
GRANT SELECT ON permissions TO bomi_app;
GRANT SELECT ON permission_conflicts TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON roles TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON role_permissions TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON industry_module_activations TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON authority_limits TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON module_access_grants TO bomi_app;
GRANT SELECT, INSERT ON cross_module_operations TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON organisational_memberships TO bomi_app;

ALTER TABLE legal_entities ENABLE ROW LEVEL SECURITY;
ALTER TABLE legal_entities FORCE ROW LEVEL SECURITY;
ALTER TABLE businesses ENABLE ROW LEVEL SECURITY;
ALTER TABLE businesses FORCE ROW LEVEL SECURITY;
ALTER TABLE brands ENABLE ROW LEVEL SECURITY;
ALTER TABLE brands FORCE ROW LEVEL SECURITY;
ALTER TABLE branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE branches FORCE ROW LEVEL SECURITY;
ALTER TABLE locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE locations FORCE ROW LEVEL SECURITY;
ALTER TABLE permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE permissions FORCE ROW LEVEL SECURITY;
ALTER TABLE permission_conflicts ENABLE ROW LEVEL SECURITY;
ALTER TABLE permission_conflicts FORCE ROW LEVEL SECURITY;
ALTER TABLE roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE roles FORCE ROW LEVEL SECURITY;
ALTER TABLE role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE role_permissions FORCE ROW LEVEL SECURITY;
ALTER TABLE industry_module_activations ENABLE ROW LEVEL SECURITY;
ALTER TABLE industry_module_activations FORCE ROW LEVEL SECURITY;
ALTER TABLE authority_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE authority_limits FORCE ROW LEVEL SECURITY;
ALTER TABLE module_access_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE module_access_grants FORCE ROW LEVEL SECURITY;
ALTER TABLE organisational_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE organisational_memberships FORCE ROW LEVEL SECURITY;
ALTER TABLE cross_module_operations ENABLE ROW LEVEL SECURITY;
ALTER TABLE cross_module_operations FORCE ROW LEVEL SECURITY;

CREATE POLICY permissions_read ON permissions
  FOR SELECT TO bomi_app
  USING (true);

CREATE POLICY permission_conflicts_read ON permission_conflicts
  FOR SELECT TO bomi_app
  USING (true);

CREATE POLICY legal_entities_select ON legal_entities
  FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());
CREATE POLICY legal_entities_insert ON legal_entities
  FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());
CREATE POLICY legal_entities_update ON legal_entities
  FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id())
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());

CREATE POLICY businesses_select ON businesses
  FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());
CREATE POLICY businesses_insert ON businesses
  FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());
CREATE POLICY businesses_update ON businesses
  FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id())
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());

CREATE POLICY brands_select ON brands
  FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());
CREATE POLICY brands_insert ON brands
  FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());
CREATE POLICY brands_update ON brands
  FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id())
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());

CREATE POLICY branches_select ON branches
  FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());
CREATE POLICY branches_insert ON branches
  FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());
CREATE POLICY branches_update ON branches
  FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id())
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());

CREATE POLICY locations_select ON locations
  FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());
CREATE POLICY locations_insert ON locations
  FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());
CREATE POLICY locations_update ON locations
  FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id())
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());

CREATE POLICY roles_select ON roles
  FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());
CREATE POLICY roles_insert ON roles
  FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());
CREATE POLICY roles_update ON roles
  FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id())
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());

CREATE POLICY role_permissions_select ON role_permissions
  FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());
CREATE POLICY role_permissions_insert ON role_permissions
  FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());
CREATE POLICY role_permissions_update ON role_permissions
  FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id())
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());

CREATE POLICY industry_module_activations_select ON industry_module_activations
  FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());
CREATE POLICY industry_module_activations_insert ON industry_module_activations
  FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());
CREATE POLICY industry_module_activations_update ON industry_module_activations
  FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id())
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());

CREATE POLICY authority_limits_select ON authority_limits
  FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());
CREATE POLICY authority_limits_insert ON authority_limits
  FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());
CREATE POLICY authority_limits_update ON authority_limits
  FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id())
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());

CREATE POLICY module_access_grants_select ON module_access_grants
  FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());
CREATE POLICY module_access_grants_insert ON module_access_grants
  FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());
CREATE POLICY module_access_grants_update ON module_access_grants
  FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id())
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());

CREATE POLICY cross_module_operations_select ON cross_module_operations
  FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());
CREATE POLICY cross_module_operations_insert ON cross_module_operations
  FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());

CREATE POLICY organisational_memberships_select ON organisational_memberships
  FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());
CREATE POLICY organisational_memberships_insert ON organisational_memberships
  FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());
CREATE POLICY organisational_memberships_update ON organisational_memberships
  FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id())
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());
