-- BOMI forms scope and sharing RLS. Apply after 0028. No PUBLIC.
-- Visibility is exact-scope, plus forms the actor created/submitted, plus read-only shares.
-- Editing is the creator while the form is a draft or returned for clarification,
-- or a workflow approver at that exact scope.
REVOKE ALL ON TABLE form_instance_members FROM PUBLIC;
GRANT SELECT, INSERT, DELETE ON form_instance_members TO bomi_app;

ALTER TABLE form_instance_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE form_instance_members FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS form_instances_select ON form_instances;
CREATE POLICY form_instances_select ON form_instances
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.organisation_scope_exists(tenant_id, scope_type, scope_id)
    AND (
      created_by = bomi.current_user_account_id()
      OR submitted_by = bomi.current_user_account_id()
      OR bomi.actor_has_any_grant_at(scope_type, scope_id)
      OR bomi.actor_is_shared_on_form(id)
    )
  );

DROP POLICY IF EXISTS form_instances_update ON form_instances;
CREATE POLICY form_instances_update ON form_instances
  FOR UPDATE TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.organisation_scope_exists(tenant_id, scope_type, scope_id)
    AND (
      (
        created_by = bomi.current_user_account_id()
        AND status IN ('draft', 'clarification_required')
      )
      OR bomi.actor_holds_workflow_permission('workflow.approve', scope_type, scope_id)
    )
  )
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.organisation_scope_exists(tenant_id, scope_type, scope_id)
  );

CREATE POLICY form_instance_members_select ON form_instance_members
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND (
      user_account_id = bomi.current_user_account_id()
      OR created_by = bomi.current_user_account_id()
    )
  );

CREATE POLICY form_instance_members_insert ON form_instance_members
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND created_by = bomi.current_user_account_id()
  );

CREATE POLICY form_instance_members_delete ON form_instance_members
  FOR DELETE TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND created_by = bomi.current_user_account_id()
  );
