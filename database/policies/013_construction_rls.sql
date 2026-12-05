-- Row-level security for BOMI-IMPL-013.
-- A read requires construction.read at the row's node.
-- A write requires the permission named by the table.
-- No helper-only row and no write marker exist in this release.
-- Construction grants use access.manage_grants at the same node.
-- Database TEMP privileges are revoked from PUBLIC and request-facing roles so
-- temporary tables and temporary triggers cannot be created in pg_temp.
-- No DELETE policies.

DO $body$
DECLARE
  target_db text := pg_catalog.current_database();
BEGIN
  EXECUTE pg_catalog.format('REVOKE TEMPORARY ON DATABASE %I FROM PUBLIC', target_db);
  EXECUTE pg_catalog.format('REVOKE TEMPORARY ON DATABASE %I FROM bomi_app', target_db);
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'bomi_login') THEN
    EXECUTE pg_catalog.format('REVOKE TEMPORARY ON DATABASE %I FROM bomi_login', target_db);
  END IF;
END
$body$;

REVOKE ALL ON TABLE
  construction_projects,
  construction_project_authorisations,
  construction_scope_versions,
  construction_sites,
  construction_wbs_nodes,
  construction_work_packages,
  construction_activities,
  construction_activity_dependencies,
  construction_schedule_baselines,
  construction_schedule_entries,
  construction_progress_reports,
  construction_progress_verifications,
  construction_delays,
  construction_permission_grants
FROM PUBLIC;

GRANT SELECT, INSERT ON construction_projects TO bomi_app;
GRANT SELECT, INSERT ON construction_project_authorisations TO bomi_app;
GRANT SELECT, INSERT ON construction_scope_versions TO bomi_app;
GRANT SELECT, INSERT ON construction_sites TO bomi_app;
GRANT SELECT, INSERT ON construction_wbs_nodes TO bomi_app;
GRANT SELECT, INSERT ON construction_work_packages TO bomi_app;
GRANT SELECT, INSERT ON construction_activities TO bomi_app;
GRANT SELECT, INSERT ON construction_activity_dependencies TO bomi_app;
GRANT SELECT, INSERT ON construction_schedule_baselines TO bomi_app;
GRANT SELECT, INSERT ON construction_schedule_entries TO bomi_app;
GRANT SELECT, INSERT ON construction_progress_reports TO bomi_app;
GRANT SELECT, INSERT ON construction_progress_verifications TO bomi_app;
GRANT SELECT, INSERT ON construction_delays TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON construction_permission_grants TO bomi_app;

ALTER TABLE construction_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE construction_projects FORCE ROW LEVEL SECURITY;
ALTER TABLE construction_project_authorisations ENABLE ROW LEVEL SECURITY;
ALTER TABLE construction_project_authorisations FORCE ROW LEVEL SECURITY;
ALTER TABLE construction_scope_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE construction_scope_versions FORCE ROW LEVEL SECURITY;
ALTER TABLE construction_sites ENABLE ROW LEVEL SECURITY;
ALTER TABLE construction_sites FORCE ROW LEVEL SECURITY;
ALTER TABLE construction_wbs_nodes ENABLE ROW LEVEL SECURITY;
ALTER TABLE construction_wbs_nodes FORCE ROW LEVEL SECURITY;
ALTER TABLE construction_work_packages ENABLE ROW LEVEL SECURITY;
ALTER TABLE construction_work_packages FORCE ROW LEVEL SECURITY;
ALTER TABLE construction_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE construction_activities FORCE ROW LEVEL SECURITY;
ALTER TABLE construction_activity_dependencies ENABLE ROW LEVEL SECURITY;
ALTER TABLE construction_activity_dependencies FORCE ROW LEVEL SECURITY;
ALTER TABLE construction_schedule_baselines ENABLE ROW LEVEL SECURITY;
ALTER TABLE construction_schedule_baselines FORCE ROW LEVEL SECURITY;
ALTER TABLE construction_schedule_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE construction_schedule_entries FORCE ROW LEVEL SECURITY;
ALTER TABLE construction_progress_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE construction_progress_reports FORCE ROW LEVEL SECURITY;
ALTER TABLE construction_progress_verifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE construction_progress_verifications FORCE ROW LEVEL SECURITY;
ALTER TABLE construction_delays ENABLE ROW LEVEL SECURITY;
ALTER TABLE construction_delays FORCE ROW LEVEL SECURITY;
ALTER TABLE construction_permission_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE construction_permission_grants FORCE ROW LEVEL SECURITY;

CREATE POLICY construction_projects_select ON construction_projects FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_construction_permission('construction.read', scope_type, scope_id));
CREATE POLICY construction_projects_insert ON construction_projects FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_construction_permission('construction.manage_projects', scope_type, scope_id));

CREATE POLICY construction_project_authorisations_select ON construction_project_authorisations FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_construction_permission('construction.read', scope_type, scope_id));
CREATE POLICY construction_project_authorisations_insert ON construction_project_authorisations FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_construction_permission('construction.manage_projects', scope_type, scope_id));

CREATE POLICY construction_scope_versions_select ON construction_scope_versions FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_construction_permission('construction.read', scope_type, scope_id));
CREATE POLICY construction_scope_versions_insert ON construction_scope_versions FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_construction_permission('construction.manage_scope', scope_type, scope_id));

CREATE POLICY construction_sites_select ON construction_sites FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_construction_permission('construction.read', scope_type, scope_id));
CREATE POLICY construction_sites_insert ON construction_sites FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_construction_permission('construction.manage_sites', scope_type, scope_id));

CREATE POLICY construction_wbs_nodes_select ON construction_wbs_nodes FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_construction_permission('construction.read', scope_type, scope_id));
CREATE POLICY construction_wbs_nodes_insert ON construction_wbs_nodes FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_construction_permission('construction.manage_scope', scope_type, scope_id));

CREATE POLICY construction_work_packages_select ON construction_work_packages FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_construction_permission('construction.read', scope_type, scope_id));
CREATE POLICY construction_work_packages_insert ON construction_work_packages FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_construction_permission('construction.manage_scope', scope_type, scope_id));

CREATE POLICY construction_activities_select ON construction_activities FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_construction_permission('construction.read', scope_type, scope_id));
CREATE POLICY construction_activities_insert ON construction_activities FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_construction_permission('construction.manage_scope', scope_type, scope_id));

CREATE POLICY construction_activity_dependencies_select ON construction_activity_dependencies FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_construction_permission('construction.read', scope_type, scope_id));
CREATE POLICY construction_activity_dependencies_insert ON construction_activity_dependencies FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_construction_permission('construction.manage_schedule', scope_type, scope_id));

CREATE POLICY construction_schedule_baselines_select ON construction_schedule_baselines FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_construction_permission('construction.read', scope_type, scope_id));
CREATE POLICY construction_schedule_baselines_insert ON construction_schedule_baselines FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_construction_permission('construction.manage_schedule', scope_type, scope_id));

CREATE POLICY construction_schedule_entries_select ON construction_schedule_entries FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_construction_permission('construction.read', scope_type, scope_id));
CREATE POLICY construction_schedule_entries_insert ON construction_schedule_entries FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_construction_permission('construction.manage_schedule', scope_type, scope_id));

CREATE POLICY construction_progress_reports_select ON construction_progress_reports FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_construction_permission('construction.read', scope_type, scope_id));
CREATE POLICY construction_progress_reports_insert ON construction_progress_reports FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_construction_permission('construction.record_progress', scope_type, scope_id));

CREATE POLICY construction_progress_verifications_select ON construction_progress_verifications FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_construction_permission('construction.read', scope_type, scope_id));
CREATE POLICY construction_progress_verifications_insert ON construction_progress_verifications FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_construction_permission('construction.verify_progress', scope_type, scope_id));

CREATE POLICY construction_delays_select ON construction_delays FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_construction_permission('construction.read', scope_type, scope_id));
CREATE POLICY construction_delays_insert ON construction_delays FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_construction_permission('construction.record_delay', scope_type, scope_id));

CREATE POLICY construction_permission_grants_select ON construction_permission_grants FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());
CREATE POLICY construction_permission_grants_insert ON construction_permission_grants FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.grant_write_allowed(scope_type, scope_id, actor_user_account_id, false));
CREATE POLICY construction_permission_grants_update ON construction_permission_grants FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.grant_write_allowed(scope_type, scope_id, actor_user_account_id, false))
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.grant_write_allowed(scope_type, scope_id, actor_user_account_id, false));
