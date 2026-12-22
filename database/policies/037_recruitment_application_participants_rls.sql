-- RLS for recruitment_application_participants (migration 0066).

REVOKE ALL ON TABLE recruitment_application_participants FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON recruitment_application_participants TO bomi_app;

ALTER TABLE recruitment_application_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE recruitment_application_participants FORCE ROW LEVEL SECURITY;

CREATE POLICY recruitment_application_participants_select ON recruitment_application_participants
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND EXISTS (
      SELECT 1 FROM recruitment_applications AS application
      WHERE application.tenant_id = recruitment_application_participants.tenant_id
        AND application.id = recruitment_application_participants.application_id
        AND bomi.current_actor_holds_recruitment_permission('recruitment.read', application.scope_type, application.scope_id)
    )
  );

CREATE POLICY recruitment_application_participants_insert ON recruitment_application_participants
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND EXISTS (
      SELECT 1 FROM recruitment_applications AS application
      WHERE application.tenant_id = recruitment_application_participants.tenant_id
        AND application.id = recruitment_application_participants.application_id
        AND bomi.current_actor_holds_recruitment_permission('recruitment.manage', application.scope_type, application.scope_id)
    )
  );

CREATE POLICY recruitment_application_participants_delete ON recruitment_application_participants
  FOR DELETE TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND EXISTS (
      SELECT 1 FROM recruitment_applications AS application
      WHERE application.tenant_id = recruitment_application_participants.tenant_id
        AND application.id = recruitment_application_participants.application_id
        AND bomi.current_actor_holds_recruitment_permission('recruitment.manage', application.scope_type, application.scope_id)
    )
  );