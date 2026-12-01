-- Row-level security for BOMI-IMPL-006.
-- Evidence grant insert and update policies are replaced by database/policies/006_grant_administration_rls.sql.
-- Audit history is readable only with audit.read for the selected tenant.
-- An original is readable only with evidence.read for its exact node.
-- Registering the original does not grant that read. Annotations use the same read permission.
-- The request role can insert originals and annotations. Triggers decide whether the session grant allows it.
-- The request role cannot insert, update, or delete audit_events.

REVOKE INSERT ON TABLE audit_events FROM bomi_app;

DROP POLICY IF EXISTS audit_events_member_select ON audit_events;
CREATE POLICY audit_events_select ON audit_events
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_catalogue_permission('audit.read', 'tenant', NULL)
  );

DROP POLICY IF EXISTS evidence_objects_member_select ON evidence_objects;
CREATE POLICY evidence_objects_select ON evidence_objects
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND scope_type IS NOT NULL
    AND bomi.current_actor_holds_catalogue_permission('evidence.read', scope_type, scope_id)
  );

REVOKE ALL ON TABLE evidence_annotations, evidence_permission_grants FROM PUBLIC;

GRANT SELECT, INSERT ON evidence_annotations TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON evidence_permission_grants TO bomi_app;

ALTER TABLE evidence_annotations ENABLE ROW LEVEL SECURITY;
ALTER TABLE evidence_annotations FORCE ROW LEVEL SECURITY;
ALTER TABLE evidence_permission_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE evidence_permission_grants FORCE ROW LEVEL SECURITY;

CREATE POLICY evidence_annotations_select ON evidence_annotations
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND EXISTS (
      SELECT 1
      FROM evidence_objects AS original
      WHERE original.id = evidence_annotations.evidence_object_id
        AND original.tenant_id = evidence_annotations.tenant_id
        AND bomi.current_actor_holds_catalogue_permission(
          'evidence.read',
          original.scope_type,
          original.scope_id
        )
    )
  );

CREATE POLICY evidence_annotations_insert ON evidence_annotations
  FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());

CREATE POLICY evidence_permission_grants_select ON evidence_permission_grants
  FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());

CREATE POLICY evidence_permission_grants_insert ON evidence_permission_grants
  FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());

CREATE POLICY evidence_permission_grants_update ON evidence_permission_grants
  FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id())
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());
