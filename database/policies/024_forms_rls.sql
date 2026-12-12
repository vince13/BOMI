-- BOMI forms foundation RLS. Apply after 0024. No PUBLIC; no DELETE.
REVOKE ALL ON TABLE form_templates, form_instances, form_attachments, document_links FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE ON form_templates TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON form_instances TO bomi_app;
GRANT SELECT, INSERT ON form_attachments TO bomi_app;
GRANT SELECT, INSERT ON document_links TO bomi_app;

ALTER TABLE form_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE form_templates FORCE ROW LEVEL SECURITY;
ALTER TABLE form_instances ENABLE ROW LEVEL SECURITY;
ALTER TABLE form_instances FORCE ROW LEVEL SECURITY;
ALTER TABLE form_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE form_attachments FORCE ROW LEVEL SECURITY;
ALTER TABLE document_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_links FORCE ROW LEVEL SECURITY;

-- Platform templates (tenant_id NULL) are readable by every active member; tenant templates only in that tenant.
CREATE POLICY form_templates_select ON form_templates
  FOR SELECT TO bomi_app
  USING (
    (tenant_id IS NULL AND status = 'active')
    OR (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id())
  );
CREATE POLICY form_templates_insert ON form_templates
  FOR INSERT TO bomi_app
  WITH CHECK (
    tenant_id IS NOT NULL
    AND bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_grant_administration('tenant', NULL)
  );
CREATE POLICY form_templates_update ON form_templates
  FOR UPDATE TO bomi_app
  USING (
    tenant_id IS NOT NULL
    AND bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_grant_administration('tenant', NULL)
  )
  WITH CHECK (
    tenant_id IS NOT NULL
    AND bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_grant_administration('tenant', NULL)
  );

CREATE POLICY form_instances_select ON form_instances
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.organisation_scope_exists(tenant_id, scope_type, scope_id)
  );
CREATE POLICY form_instances_insert ON form_instances
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.organisation_scope_exists(tenant_id, scope_type, scope_id)
  );
CREATE POLICY form_instances_update ON form_instances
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

CREATE POLICY form_attachments_select ON form_attachments
  FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());
CREATE POLICY form_attachments_insert ON form_attachments
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND EXISTS (
      SELECT 1 FROM form_instances i
       WHERE i.id = form_attachments.instance_id
         AND i.tenant_id = form_attachments.tenant_id
         AND bomi.organisation_scope_exists(i.tenant_id, i.scope_type, i.scope_id)
    )
  );

CREATE POLICY document_links_select ON document_links
  FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());
CREATE POLICY document_links_insert ON document_links
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND EXISTS (
      SELECT 1 FROM form_instances i
       WHERE i.id = document_links.instance_id
         AND i.tenant_id = document_links.tenant_id
         AND bomi.organisation_scope_exists(i.tenant_id, i.scope_type, i.scope_id)
    )
  );
