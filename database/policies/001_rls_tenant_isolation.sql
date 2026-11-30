-- Row-level security for tenant-owned foundation tables.
-- Tenant-owned rows also require bomi.tenant_id, so one request acts in the selected tenant.
-- Membership rows stay visible to the actor without that setting, so the session can choose the tenant.
-- bomi_app has no DELETE on these tables and no UPDATE on audit or evidence rows.
-- Superusers still bypass row-level security. The request path must not connect as a superuser or as the Supabase service role.

REVOKE ALL ON TABLE tenants, user_accounts, tenant_memberships, organisations, audit_events, evidence_objects FROM PUBLIC;

GRANT USAGE ON SCHEMA public TO bomi_app;

GRANT SELECT ON tenants TO bomi_app;
GRANT SELECT ON user_accounts TO bomi_app;
GRANT SELECT ON tenant_memberships TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON organisations TO bomi_app;
GRANT SELECT, INSERT ON audit_events TO bomi_app;
GRANT SELECT, INSERT ON evidence_objects TO bomi_app;

ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenants FORCE ROW LEVEL SECURITY;
ALTER TABLE user_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_accounts FORCE ROW LEVEL SECURITY;
ALTER TABLE tenant_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_memberships FORCE ROW LEVEL SECURITY;
ALTER TABLE organisations ENABLE ROW LEVEL SECURITY;
ALTER TABLE organisations FORCE ROW LEVEL SECURITY;
ALTER TABLE audit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_events FORCE ROW LEVEL SECURITY;
ALTER TABLE evidence_objects ENABLE ROW LEVEL SECURITY;
ALTER TABLE evidence_objects FORCE ROW LEVEL SECURITY;

CREATE POLICY tenants_member_select ON tenants
  FOR SELECT TO bomi_app
  USING (bomi.is_active_member(id) AND id = bomi.current_tenant_id());

CREATE POLICY user_accounts_self_select ON user_accounts
  FOR SELECT TO bomi_app
  USING (id = bomi.current_user_account_id());

CREATE POLICY tenant_memberships_self_select ON tenant_memberships
  FOR SELECT TO bomi_app
  USING (user_account_id = bomi.current_user_account_id());

CREATE POLICY organisations_member_select ON organisations
  FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());

CREATE POLICY organisations_member_insert ON organisations
  FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());

CREATE POLICY organisations_member_update ON organisations
  FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id())
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());

CREATE POLICY audit_events_member_select ON audit_events
  FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());

CREATE POLICY audit_events_member_insert ON audit_events
  FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());

CREATE POLICY evidence_objects_member_select ON evidence_objects
  FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());

CREATE POLICY evidence_objects_member_insert ON evidence_objects
  FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());
