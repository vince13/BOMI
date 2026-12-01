-- BOMI-IMPL-005 grant administration policies.
-- Replaces the membership-only insert and update policies on grant administration tables.
-- SELECT stays with active membership. The write checks access.manage_grants at the exact scope.

REVOKE ALL ON TABLE access_permission_grants FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE ON access_permission_grants TO bomi_app;

ALTER TABLE access_permission_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE access_permission_grants FORCE ROW LEVEL SECURITY;

CREATE POLICY access_permission_grants_select ON access_permission_grants
  FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());
CREATE POLICY access_permission_grants_insert ON access_permission_grants
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.grant_write_allowed(scope_type, scope_id, actor_user_account_id, true)
  );
CREATE POLICY access_permission_grants_update ON access_permission_grants
  FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id())
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.grant_write_allowed(scope_type, scope_id, actor_user_account_id, true)
  );

DROP POLICY evidence_permission_grants_insert ON evidence_permission_grants;
DROP POLICY evidence_permission_grants_update ON evidence_permission_grants;
CREATE POLICY evidence_permission_grants_insert ON evidence_permission_grants
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.grant_write_allowed(scope_type, scope_id, actor_user_account_id, false)
  );
CREATE POLICY evidence_permission_grants_update ON evidence_permission_grants
  FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id())
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.grant_write_allowed(scope_type, scope_id, actor_user_account_id, false)
  );

DROP POLICY workforce_permission_grants_insert ON workforce_permission_grants;
DROP POLICY workforce_permission_grants_update ON workforce_permission_grants;
CREATE POLICY workforce_permission_grants_insert ON workforce_permission_grants
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.grant_write_allowed(scope_type, scope_id, actor_user_account_id, false)
  );
CREATE POLICY workforce_permission_grants_update ON workforce_permission_grants
  FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id())
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.grant_write_allowed(scope_type, scope_id, actor_user_account_id, false)
  );

DROP POLICY workflow_permission_grants_insert ON workflow_permission_grants;
DROP POLICY workflow_permission_grants_update ON workflow_permission_grants;
CREATE POLICY workflow_permission_grants_insert ON workflow_permission_grants
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.grant_write_allowed(scope_type, scope_id, actor_user_account_id, false)
  );
CREATE POLICY workflow_permission_grants_update ON workflow_permission_grants
  FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id())
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.grant_write_allowed(scope_type, scope_id, actor_user_account_id, false)
  );

DROP POLICY module_access_grants_insert ON module_access_grants;
DROP POLICY module_access_grants_update ON module_access_grants;
CREATE POLICY module_access_grants_insert ON module_access_grants
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.grant_write_allowed(scope_type, scope_id, actor_user_account_id, false)
  );
CREATE POLICY module_access_grants_update ON module_access_grants
  FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id())
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.grant_write_allowed(scope_type, scope_id, actor_user_account_id, false)
  );

DROP POLICY roles_insert ON roles;
DROP POLICY roles_update ON roles;
CREATE POLICY roles_insert ON roles
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.grant_write_allowed('tenant', NULL, NULL, false)
  );
CREATE POLICY roles_update ON roles
  FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id())
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.grant_write_allowed('tenant', NULL, NULL, false)
  );

DROP POLICY role_permissions_insert ON role_permissions;
DROP POLICY role_permissions_update ON role_permissions;
CREATE POLICY role_permissions_insert ON role_permissions
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.grant_write_allowed('tenant', NULL, NULL, false)
  );
CREATE POLICY role_permissions_update ON role_permissions
  FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id())
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.grant_write_allowed('tenant', NULL, NULL, false)
  );

DROP POLICY authority_limits_insert ON authority_limits;
DROP POLICY authority_limits_update ON authority_limits;
CREATE POLICY authority_limits_insert ON authority_limits
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.grant_write_allowed(scope_type, scope_id, NULL, false)
  );
CREATE POLICY authority_limits_update ON authority_limits
  FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id())
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.grant_write_allowed(scope_type, scope_id, NULL, false)
  );

DROP POLICY organisational_memberships_insert ON organisational_memberships;
DROP POLICY organisational_memberships_update ON organisational_memberships;
CREATE POLICY organisational_memberships_insert ON organisational_memberships
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.grant_write_allowed(scope_type, scope_id, NULL, false)
  );
CREATE POLICY organisational_memberships_update ON organisational_memberships
  FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id())
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.grant_write_allowed(scope_type, scope_id, NULL, false)
  );
