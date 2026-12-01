-- Row-level security for BOMI-IMPL-010.
-- A read requires reporting.read at the row's node.
-- Reports, exceptions, reviews, investigations, and findings are written only by their functions.
-- Reporting grants use access.manage_grants at the same node.
-- No DELETE policies.

REVOKE ALL ON TABLE
  management_reports,
  management_report_sources,
  operational_exceptions,
  exception_reviews,
  evidence_reviews,
  assurance_investigations,
  assurance_findings,
  reporting_permission_grants
FROM PUBLIC;

GRANT SELECT ON management_reports TO bomi_app;
GRANT SELECT ON management_report_sources TO bomi_app;
GRANT SELECT ON operational_exceptions TO bomi_app;
GRANT SELECT ON exception_reviews TO bomi_app;
GRANT SELECT ON evidence_reviews TO bomi_app;
GRANT SELECT ON assurance_investigations TO bomi_app;
GRANT SELECT ON assurance_findings TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON reporting_permission_grants TO bomi_app;

ALTER TABLE management_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE management_reports FORCE ROW LEVEL SECURITY;
ALTER TABLE management_report_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE management_report_sources FORCE ROW LEVEL SECURITY;
ALTER TABLE operational_exceptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE operational_exceptions FORCE ROW LEVEL SECURITY;
ALTER TABLE exception_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE exception_reviews FORCE ROW LEVEL SECURITY;
ALTER TABLE evidence_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE evidence_reviews FORCE ROW LEVEL SECURITY;
ALTER TABLE assurance_investigations ENABLE ROW LEVEL SECURITY;
ALTER TABLE assurance_investigations FORCE ROW LEVEL SECURITY;
ALTER TABLE assurance_findings ENABLE ROW LEVEL SECURITY;
ALTER TABLE assurance_findings FORCE ROW LEVEL SECURITY;
ALTER TABLE reporting_permission_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE reporting_permission_grants FORCE ROW LEVEL SECURITY;

CREATE POLICY management_reports_select ON management_reports FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_reporting_permission('reporting.read', scope_type, scope_id));
CREATE POLICY management_report_sources_select ON management_report_sources FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_reporting_permission('reporting.read', scope_type, scope_id));
CREATE POLICY operational_exceptions_select ON operational_exceptions FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_reporting_permission('reporting.read', scope_type, scope_id));
CREATE POLICY exception_reviews_select ON exception_reviews FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_reporting_permission('reporting.read', scope_type, scope_id));
CREATE POLICY evidence_reviews_select ON evidence_reviews FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_reporting_permission('reporting.read', scope_type, scope_id));
CREATE POLICY assurance_investigations_select ON assurance_investigations FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_reporting_permission('reporting.read', scope_type, scope_id));
CREATE POLICY assurance_findings_select ON assurance_findings FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_reporting_permission('reporting.read', scope_type, scope_id));

CREATE POLICY reporting_permission_grants_select ON reporting_permission_grants FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());
CREATE POLICY reporting_permission_grants_insert ON reporting_permission_grants FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.grant_write_allowed(scope_type, scope_id, actor_user_account_id, false));
CREATE POLICY reporting_permission_grants_update ON reporting_permission_grants FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.grant_write_allowed(scope_type, scope_id, actor_user_account_id, true))
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.grant_write_allowed(scope_type, scope_id, actor_user_account_id, true));
