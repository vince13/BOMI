-- Recruitment RLS. Apply after 0058 and functions/009.
-- Public storefront sessions may insert applications and read published openings only.
-- Candidates cannot read another application. Notes and documents stay operator-only.

REVOKE ALL ON TABLE
  recruitment_permission_grants,
  recruitment_openings,
  recruitment_applications,
  recruitment_application_notes,
  recruitment_application_documents,
  recruitment_application_events
FROM PUBLIC;

GRANT SELECT, INSERT, UPDATE ON recruitment_permission_grants TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON recruitment_openings TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON recruitment_applications TO bomi_app;
GRANT SELECT, INSERT ON recruitment_application_notes TO bomi_app;
GRANT SELECT, INSERT, DELETE ON recruitment_application_documents TO bomi_app;
GRANT SELECT, INSERT ON recruitment_application_events TO bomi_app;

ALTER TABLE recruitment_permission_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE recruitment_permission_grants FORCE ROW LEVEL SECURITY;
ALTER TABLE recruitment_openings ENABLE ROW LEVEL SECURITY;
ALTER TABLE recruitment_openings FORCE ROW LEVEL SECURITY;
ALTER TABLE recruitment_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE recruitment_applications FORCE ROW LEVEL SECURITY;
ALTER TABLE recruitment_application_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE recruitment_application_notes FORCE ROW LEVEL SECURITY;
ALTER TABLE recruitment_application_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE recruitment_application_documents FORCE ROW LEVEL SECURITY;
ALTER TABLE recruitment_application_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE recruitment_application_events FORCE ROW LEVEL SECURITY;

CREATE POLICY recruitment_permission_grants_select ON recruitment_permission_grants
  FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());
CREATE POLICY recruitment_permission_grants_insert ON recruitment_permission_grants
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.grant_write_allowed(scope_type, scope_id, actor_user_account_id, false)
  );
CREATE POLICY recruitment_permission_grants_update ON recruitment_permission_grants
  FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id())
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.grant_write_allowed(scope_type, scope_id, actor_user_account_id, false)
  );

CREATE POLICY recruitment_openings_select ON recruitment_openings
  FOR SELECT TO bomi_app
  USING (
    (
      bomi.is_active_member(tenant_id)
      AND tenant_id = bomi.current_tenant_id()
      AND bomi.current_actor_holds_recruitment_permission('recruitment.read', scope_type, scope_id)
    )
    OR (
      tenant_id = bomi.current_tenant_id()
      AND status = 'published'
      AND business_id = bomi.storefront_business_id(bomi.current_storefront_id())
      AND (storefront_id IS NULL OR storefront_id = bomi.current_storefront_id())
    )
  );
CREATE POLICY recruitment_openings_insert ON recruitment_openings
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_recruitment_permission('recruitment.manage', scope_type, scope_id)
  );
CREATE POLICY recruitment_openings_update ON recruitment_openings
  FOR UPDATE TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_recruitment_permission('recruitment.manage', scope_type, scope_id)
  )
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_recruitment_permission('recruitment.manage', scope_type, scope_id)
  );

CREATE POLICY recruitment_applications_select ON recruitment_applications
  FOR SELECT TO bomi_app
  USING (
    (
      bomi.is_active_member(tenant_id)
      AND tenant_id = bomi.current_tenant_id()
      AND bomi.current_actor_holds_recruitment_permission('recruitment.read', scope_type, scope_id)
    )
    OR (
      tenant_id = bomi.current_tenant_id()
      AND storefront_id = bomi.current_storefront_id()
    )
  );
CREATE POLICY recruitment_applications_insert ON recruitment_applications
  FOR INSERT TO bomi_app
  WITH CHECK (
    tenant_id = bomi.current_tenant_id()
    AND storefront_id = bomi.current_storefront_id()
    AND business_id = bomi.storefront_business_id(bomi.current_storefront_id())
    AND stage = 'new'
    AND hired_workforce_member_id IS NULL
    AND hired_employment_id IS NULL
  );
CREATE POLICY recruitment_applications_update ON recruitment_applications
  FOR UPDATE TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND (
      bomi.current_actor_holds_recruitment_permission('recruitment.manage', scope_type, scope_id)
      OR bomi.current_actor_holds_recruitment_permission('recruitment.hire', scope_type, scope_id)
    )
  )
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
  );

CREATE POLICY recruitment_application_notes_select ON recruitment_application_notes
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND EXISTS (
      SELECT 1 FROM recruitment_applications AS application
      WHERE application.tenant_id = recruitment_application_notes.tenant_id
        AND application.id = recruitment_application_notes.application_id
        AND bomi.current_actor_holds_recruitment_permission('recruitment.read', application.scope_type, application.scope_id)
    )
  );
CREATE POLICY recruitment_application_notes_insert ON recruitment_application_notes
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND EXISTS (
      SELECT 1 FROM recruitment_applications AS application
      WHERE application.tenant_id = recruitment_application_notes.tenant_id
        AND application.id = recruitment_application_notes.application_id
        AND bomi.current_actor_holds_recruitment_permission('recruitment.manage', application.scope_type, application.scope_id)
    )
  );

CREATE POLICY recruitment_application_documents_select ON recruitment_application_documents
  FOR SELECT TO bomi_app
  USING (
    (
      bomi.is_active_member(tenant_id)
      AND tenant_id = bomi.current_tenant_id()
      AND EXISTS (
        SELECT 1 FROM recruitment_applications AS application
        WHERE application.tenant_id = recruitment_application_documents.tenant_id
          AND application.id = recruitment_application_documents.application_id
          AND bomi.current_actor_holds_recruitment_permission('recruitment.read', application.scope_type, application.scope_id)
      )
    )
    OR (
      tenant_id = bomi.current_tenant_id()
      AND bomi.current_storefront_id() IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM recruitment_applications AS application
        WHERE application.tenant_id = recruitment_application_documents.tenant_id
          AND application.id = recruitment_application_documents.application_id
          AND application.storefront_id = bomi.current_storefront_id()
      )
    )
  );
CREATE POLICY recruitment_application_documents_delete ON recruitment_application_documents
  FOR DELETE TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND EXISTS (
      SELECT 1 FROM recruitment_applications AS application
      WHERE application.tenant_id = recruitment_application_documents.tenant_id
        AND application.id = recruitment_application_documents.application_id
        AND bomi.current_actor_holds_recruitment_permission('recruitment.manage', application.scope_type, application.scope_id)
    )
  );
CREATE POLICY recruitment_application_documents_insert ON recruitment_application_documents
  FOR INSERT TO bomi_app
  WITH CHECK (
    tenant_id = bomi.current_tenant_id()
    AND object_key ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/recruitment/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[A-Za-z0-9._-]+$'
    AND (
      (
        bomi.current_storefront_id() IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM recruitment_applications AS application
          WHERE application.tenant_id = recruitment_application_documents.tenant_id
            AND application.id = recruitment_application_documents.application_id
            AND application.storefront_id = bomi.current_storefront_id()
        )
      )
      OR (
        bomi.is_active_member(tenant_id)
        AND EXISTS (
          SELECT 1 FROM recruitment_applications AS application
          WHERE application.tenant_id = recruitment_application_documents.tenant_id
            AND application.id = recruitment_application_documents.application_id
            AND bomi.current_actor_holds_recruitment_permission('recruitment.manage', application.scope_type, application.scope_id)
        )
      )
    )
  );

CREATE POLICY recruitment_application_events_select ON recruitment_application_events
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND EXISTS (
      SELECT 1 FROM recruitment_applications AS application
      WHERE application.tenant_id = recruitment_application_events.tenant_id
        AND application.id = recruitment_application_events.application_id
        AND bomi.current_actor_holds_recruitment_permission('recruitment.read', application.scope_type, application.scope_id)
    )
  );
CREATE POLICY recruitment_application_events_insert ON recruitment_application_events
  FOR INSERT TO bomi_app
  WITH CHECK (
    tenant_id = bomi.current_tenant_id()
    AND (
      bomi.current_storefront_id() IS NOT NULL
      OR bomi.is_active_member(tenant_id)
    )
  );
