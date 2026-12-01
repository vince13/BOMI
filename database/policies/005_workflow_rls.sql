-- Row-level security for BOMI-IMPL-005.
-- Workflow grant insert and update policies are replaced by database/policies/006_grant_administration_rls.sql.
-- A read requires workflow.read at the row's node.
-- Submit, decide, escalate, and delegate each require their own permission.
-- The request role cannot update a task. A decision or escalation does that.
-- No DELETE policies.

REVOKE ALL ON TABLE
  workflow_tasks,
  workflow_decisions,
  workflow_escalations,
  workflow_delegations,
  workflow_permission_grants
FROM PUBLIC;

GRANT SELECT, INSERT ON workflow_tasks TO bomi_app;
GRANT SELECT, INSERT ON workflow_decisions TO bomi_app;
GRANT SELECT, INSERT ON workflow_escalations TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON workflow_delegations TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON workflow_permission_grants TO bomi_app;

ALTER TABLE workflow_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE workflow_tasks FORCE ROW LEVEL SECURITY;
ALTER TABLE workflow_decisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE workflow_decisions FORCE ROW LEVEL SECURITY;
ALTER TABLE workflow_escalations ENABLE ROW LEVEL SECURITY;
ALTER TABLE workflow_escalations FORCE ROW LEVEL SECURITY;
ALTER TABLE workflow_delegations ENABLE ROW LEVEL SECURITY;
ALTER TABLE workflow_delegations FORCE ROW LEVEL SECURITY;
ALTER TABLE workflow_permission_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE workflow_permission_grants FORCE ROW LEVEL SECURITY;

CREATE POLICY workflow_tasks_select ON workflow_tasks
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_workflow_permission('workflow.read', scope_type, scope_id)
  );
CREATE POLICY workflow_tasks_insert ON workflow_tasks
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_workflow_permission('workflow.submit', scope_type, scope_id)
  );

CREATE POLICY workflow_decisions_select ON workflow_decisions
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_workflow_permission('workflow.read', scope_type, scope_id)
  );
CREATE POLICY workflow_decisions_insert ON workflow_decisions
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_workflow_permission('workflow.approve', scope_type, scope_id)
  );

CREATE POLICY workflow_escalations_select ON workflow_escalations
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_workflow_permission('workflow.read', scope_type, scope_id)
  );
CREATE POLICY workflow_escalations_insert ON workflow_escalations
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_workflow_permission('workflow.escalate', scope_type, scope_id)
  );

CREATE POLICY workflow_delegations_select ON workflow_delegations
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_workflow_permission('workflow.read', scope_type, scope_id)
  );
CREATE POLICY workflow_delegations_insert ON workflow_delegations
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_workflow_permission('workflow.delegate', scope_type, scope_id)
  );
CREATE POLICY workflow_delegations_update ON workflow_delegations
  FOR UPDATE TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_workflow_permission('workflow.delegate', scope_type, scope_id)
  )
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_workflow_permission('workflow.delegate', scope_type, scope_id)
  );

CREATE POLICY workflow_permission_grants_select ON workflow_permission_grants
  FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());
CREATE POLICY workflow_permission_grants_insert ON workflow_permission_grants
  FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());
CREATE POLICY workflow_permission_grants_update ON workflow_permission_grants
  FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id())
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());
