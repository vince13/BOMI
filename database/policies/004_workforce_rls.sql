-- Row-level security for BOMI-IMPL-004.
-- Workforce grant insert and update policies are replaced by database/policies/006_grant_administration_rls.sql.
-- A read requires workforce.read at the row's node.
-- A structure change requires workforce.manage_structure at that node.
-- An employment change requires workforce.manage_employment at that node.
-- No DELETE policies.

REVOKE ALL ON TABLE
  departments,
  teams,
  positions,
  workforce_members,
  employments,
  assignments,
  workforce_permission_grants
FROM PUBLIC;

GRANT SELECT, INSERT, UPDATE ON departments TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON teams TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON positions TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON workforce_members TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON employments TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON assignments TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON workforce_permission_grants TO bomi_app;

ALTER TABLE departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE departments FORCE ROW LEVEL SECURITY;
ALTER TABLE teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE teams FORCE ROW LEVEL SECURITY;
ALTER TABLE positions ENABLE ROW LEVEL SECURITY;
ALTER TABLE positions FORCE ROW LEVEL SECURITY;
ALTER TABLE workforce_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE workforce_members FORCE ROW LEVEL SECURITY;
ALTER TABLE employments ENABLE ROW LEVEL SECURITY;
ALTER TABLE employments FORCE ROW LEVEL SECURITY;
ALTER TABLE assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE assignments FORCE ROW LEVEL SECURITY;
ALTER TABLE workforce_permission_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE workforce_permission_grants FORCE ROW LEVEL SECURITY;

CREATE POLICY departments_select ON departments
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_workforce_permission('workforce.read', scope_type, scope_id)
  );
CREATE POLICY departments_insert ON departments
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_workforce_permission('workforce.manage_structure', scope_type, scope_id)
  );
CREATE POLICY departments_update ON departments
  FOR UPDATE TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_workforce_permission('workforce.manage_structure', scope_type, scope_id)
  )
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_workforce_permission('workforce.manage_structure', scope_type, scope_id)
  );

CREATE POLICY teams_select ON teams
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_workforce_permission('workforce.read', scope_type, scope_id)
  );
CREATE POLICY teams_insert ON teams
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_workforce_permission('workforce.manage_structure', scope_type, scope_id)
  );
CREATE POLICY teams_update ON teams
  FOR UPDATE TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_workforce_permission('workforce.manage_structure', scope_type, scope_id)
  )
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_workforce_permission('workforce.manage_structure', scope_type, scope_id)
  );

CREATE POLICY positions_select ON positions
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_workforce_permission('workforce.read', scope_type, scope_id)
  );
CREATE POLICY positions_insert ON positions
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_workforce_permission('workforce.manage_structure', scope_type, scope_id)
  );
CREATE POLICY positions_update ON positions
  FOR UPDATE TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_workforce_permission('workforce.manage_structure', scope_type, scope_id)
  )
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_workforce_permission('workforce.manage_structure', scope_type, scope_id)
  );

CREATE POLICY workforce_members_select ON workforce_members
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_workforce_permission('workforce.read', scope_type, scope_id)
  );
CREATE POLICY workforce_members_insert ON workforce_members
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_workforce_permission('workforce.manage_employment', scope_type, scope_id)
  );
CREATE POLICY workforce_members_update ON workforce_members
  FOR UPDATE TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_workforce_permission('workforce.manage_employment', scope_type, scope_id)
  )
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_workforce_permission('workforce.manage_employment', scope_type, scope_id)
  );

CREATE POLICY employments_select ON employments
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_workforce_permission('workforce.read', scope_type, scope_id)
  );
CREATE POLICY employments_insert ON employments
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_workforce_permission('workforce.manage_employment', scope_type, scope_id)
  );
CREATE POLICY employments_update ON employments
  FOR UPDATE TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_workforce_permission('workforce.manage_employment', scope_type, scope_id)
  )
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_workforce_permission('workforce.manage_employment', scope_type, scope_id)
  );

CREATE POLICY assignments_select ON assignments
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_workforce_permission('workforce.read', scope_type, scope_id)
  );
CREATE POLICY assignments_insert ON assignments
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_workforce_permission('workforce.manage_employment', scope_type, scope_id)
  );
CREATE POLICY assignments_update ON assignments
  FOR UPDATE TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_workforce_permission('workforce.manage_employment', scope_type, scope_id)
  )
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_workforce_permission('workforce.manage_employment', scope_type, scope_id)
  );

CREATE POLICY workforce_permission_grants_select ON workforce_permission_grants
  FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());
CREATE POLICY workforce_permission_grants_insert ON workforce_permission_grants
  FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());
CREATE POLICY workforce_permission_grants_update ON workforce_permission_grants
  FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id())
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());
