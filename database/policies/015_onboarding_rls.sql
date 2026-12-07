-- BOMI-IMPL-017 WP01 row-level security for proposed onboarding migration 0015_onboarding_foundation.sql.
-- PROPOSED for separate independent review; not executed against shared/live. Apply after 0015.
-- bomi_app only; no PUBLIC; no BYPASSRLS; FORCE ROW LEVEL SECURITY; no DELETE; append-only tables no UPDATE.
-- tenant_id = bomi.current_tenant_id(); active membership; exact-node bomi.organisation_scope_exists; no client injection.
-- Conservative no-self + workflow.approve reuse in trigger. NO parallel onboarding permission; no permission change; no onboarding.* created.
-- R9 OPEN; RES-1..RES-8 OPEN; authority_limits.enforcement=not_enforced. Final onboarding permission mapping + tenant-scope reviewer rule = owner + independent review.

REVOKE ALL ON TABLE
  onboarding_sessions,
  onboarding_revisions,
  onboarding_references,
  onboarding_sources,
  onboarding_reviews
FROM PUBLIC;

GRANT SELECT, INSERT, UPDATE ON onboarding_sessions TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON onboarding_revisions TO bomi_app;
GRANT SELECT, INSERT ON onboarding_references TO bomi_app;
GRANT SELECT, INSERT ON onboarding_sources TO bomi_app;
GRANT SELECT, INSERT ON onboarding_reviews TO bomi_app;

ALTER TABLE onboarding_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE onboarding_sessions FORCE ROW LEVEL SECURITY;
ALTER TABLE onboarding_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE onboarding_revisions FORCE ROW LEVEL SECURITY;
ALTER TABLE onboarding_references ENABLE ROW LEVEL SECURITY;
ALTER TABLE onboarding_references FORCE ROW LEVEL SECURITY;
ALTER TABLE onboarding_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE onboarding_sources FORCE ROW LEVEL SECURITY;
ALTER TABLE onboarding_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE onboarding_reviews FORCE ROW LEVEL SECURITY;

-- onboarding_sessions
CREATE POLICY onboarding_sessions_select ON onboarding_sessions
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.organisation_scope_exists(tenant_id, scope_type, scope_id)
  );

CREATE POLICY onboarding_sessions_insert ON onboarding_sessions
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.organisation_scope_exists(tenant_id, scope_type, scope_id)
  );

CREATE POLICY onboarding_sessions_update ON onboarding_sessions
  FOR UPDATE TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.organisation_scope_exists(tenant_id, scope_type, scope_id)
  )
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.organisation_scope_exists(tenant_id, scope_type, scope_id)
  );

-- onboarding_revisions (kind=submitted immutability enforced by trigger)
CREATE POLICY onboarding_revisions_select ON onboarding_revisions
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND EXISTS (
      SELECT 1 FROM onboarding_sessions AS session
      WHERE session.id = onboarding_revisions.session_id
        AND session.tenant_id = onboarding_revisions.tenant_id
        AND bomi.organisation_scope_exists(session.tenant_id, session.scope_type, session.scope_id)
    )
  );

CREATE POLICY onboarding_revisions_insert ON onboarding_revisions
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND EXISTS (
      SELECT 1 FROM onboarding_sessions AS session
      WHERE session.id = onboarding_revisions.session_id
        AND session.tenant_id = onboarding_revisions.tenant_id
        AND bomi.organisation_scope_exists(session.tenant_id, session.scope_type, session.scope_id)
    )
  );

CREATE POLICY onboarding_revisions_update ON onboarding_revisions
  FOR UPDATE TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
  )
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
  );

-- onboarding_references (append-only; read-only canonical references)
CREATE POLICY onboarding_references_select ON onboarding_references
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND EXISTS (
      SELECT 1 FROM onboarding_sessions AS session
      WHERE session.id = onboarding_references.session_id
        AND session.tenant_id = onboarding_references.tenant_id
        AND bomi.organisation_scope_exists(session.tenant_id, session.scope_type, session.scope_id)
    )
  );

CREATE POLICY onboarding_references_insert ON onboarding_references
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND EXISTS (
      SELECT 1 FROM onboarding_sessions AS session
      WHERE session.id = onboarding_references.session_id
        AND session.tenant_id = onboarding_references.tenant_id
        AND bomi.organisation_scope_exists(session.tenant_id, session.scope_type, session.scope_id)
    )
  );

-- onboarding_sources (append-only provenance)
CREATE POLICY onboarding_sources_select ON onboarding_sources
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND EXISTS (
      SELECT 1 FROM onboarding_sessions AS session
      WHERE session.id = onboarding_sources.session_id
        AND session.tenant_id = onboarding_sources.tenant_id
        AND bomi.organisation_scope_exists(session.tenant_id, session.scope_type, session.scope_id)
    )
  );

CREATE POLICY onboarding_sources_insert ON onboarding_sources
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND EXISTS (
      SELECT 1 FROM onboarding_sessions AS session
      WHERE session.id = onboarding_sources.session_id
        AND session.tenant_id = onboarding_sources.tenant_id
        AND bomi.organisation_scope_exists(session.tenant_id, session.scope_type, session.scope_id)
    )
  );

-- onboarding_reviews (append-only; no-self + authority in trigger; no parallel permission)
CREATE POLICY onboarding_reviews_select ON onboarding_reviews
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND EXISTS (
      SELECT 1 FROM onboarding_sessions AS session
      WHERE session.id = onboarding_reviews.session_id
        AND session.tenant_id = onboarding_reviews.tenant_id
        AND bomi.organisation_scope_exists(session.tenant_id, session.scope_type, session.scope_id)
    )
  );

CREATE POLICY onboarding_reviews_insert ON onboarding_reviews
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND EXISTS (
      SELECT 1 FROM onboarding_sessions AS session
      WHERE session.id = onboarding_reviews.session_id
        AND session.tenant_id = onboarding_reviews.tenant_id
        AND bomi.organisation_scope_exists(session.tenant_id, session.scope_type, session.scope_id)
    )
  );
