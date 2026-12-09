-- RLS for P10-C4 construction commercial tables.

REVOKE ALL ON TABLE
  construction_boq_versions,
  construction_boq_lines,
  construction_rate_buildups,
  construction_rate_line_items,
  construction_estimates,
  construction_estimate_lines,
  construction_project_budgets,
  construction_project_budget_lines
FROM PUBLIC, bomi_app, bomi_login;

GRANT SELECT, INSERT ON
  construction_boq_versions,
  construction_boq_lines,
  construction_rate_buildups,
  construction_rate_line_items,
  construction_estimates,
  construction_estimate_lines,
  construction_project_budgets,
  construction_project_budget_lines
TO bomi_app;

ALTER TABLE construction_boq_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE construction_boq_versions FORCE ROW LEVEL SECURITY;
ALTER TABLE construction_boq_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE construction_boq_lines FORCE ROW LEVEL SECURITY;
ALTER TABLE construction_rate_buildups ENABLE ROW LEVEL SECURITY;
ALTER TABLE construction_rate_buildups FORCE ROW LEVEL SECURITY;
ALTER TABLE construction_rate_line_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE construction_rate_line_items FORCE ROW LEVEL SECURITY;
ALTER TABLE construction_estimates ENABLE ROW LEVEL SECURITY;
ALTER TABLE construction_estimates FORCE ROW LEVEL SECURITY;
ALTER TABLE construction_estimate_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE construction_estimate_lines FORCE ROW LEVEL SECURITY;
ALTER TABLE construction_project_budgets ENABLE ROW LEVEL SECURITY;
ALTER TABLE construction_project_budgets FORCE ROW LEVEL SECURITY;
ALTER TABLE construction_project_budget_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE construction_project_budget_lines FORCE ROW LEVEL SECURITY;

CREATE POLICY construction_boq_versions_select ON construction_boq_versions FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_construction_permission('construction.read', scope_type, scope_id));
CREATE POLICY construction_boq_versions_insert ON construction_boq_versions FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_construction_permission('construction.manage_boq', scope_type, scope_id));

CREATE POLICY construction_boq_lines_select ON construction_boq_lines FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_construction_permission('construction.read', scope_type, scope_id));
CREATE POLICY construction_boq_lines_insert ON construction_boq_lines FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_construction_permission('construction.manage_boq', scope_type, scope_id));

CREATE POLICY construction_rate_buildups_select ON construction_rate_buildups FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_construction_permission('construction.read', scope_type, scope_id));
CREATE POLICY construction_rate_buildups_insert ON construction_rate_buildups FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_construction_permission('construction.manage_boq', scope_type, scope_id));

CREATE POLICY construction_rate_line_items_select ON construction_rate_line_items FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_construction_permission('construction.read', scope_type, scope_id));
CREATE POLICY construction_rate_line_items_insert ON construction_rate_line_items FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_construction_permission('construction.manage_boq', scope_type, scope_id));

CREATE POLICY construction_estimates_select ON construction_estimates FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_construction_permission('construction.read', scope_type, scope_id));
CREATE POLICY construction_estimates_insert ON construction_estimates FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_construction_permission('construction.manage_boq', scope_type, scope_id));

CREATE POLICY construction_estimate_lines_select ON construction_estimate_lines FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_construction_permission('construction.read', scope_type, scope_id));
CREATE POLICY construction_estimate_lines_insert ON construction_estimate_lines FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_construction_permission('construction.manage_boq', scope_type, scope_id));

CREATE POLICY construction_project_budgets_select ON construction_project_budgets FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_construction_permission('construction.read', scope_type, scope_id));
CREATE POLICY construction_project_budgets_insert ON construction_project_budgets FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_construction_permission('construction.manage_budget', scope_type, scope_id));

CREATE POLICY construction_project_budget_lines_select ON construction_project_budget_lines FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_construction_permission('construction.read', scope_type, scope_id));
CREATE POLICY construction_project_budget_lines_insert ON construction_project_budget_lines FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_construction_permission('construction.manage_budget', scope_type, scope_id));