CREATE TRIGGER construction_boq_versions_enforce BEFORE INSERT OR UPDATE OR DELETE ON construction_boq_versions
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_write();
CREATE TRIGGER construction_boq_versions_owner BEFORE INSERT ON construction_boq_versions
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER construction_boq_versions_references BEFORE INSERT ON construction_boq_versions
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_references();
CREATE TRIGGER construction_boq_versions_scope BEFORE INSERT ON construction_boq_versions
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER construction_boq_versions_audit AFTER INSERT OR UPDATE ON construction_boq_versions
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER construction_boq_lines_enforce BEFORE INSERT OR UPDATE OR DELETE ON construction_boq_lines
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_write();
CREATE TRIGGER construction_boq_lines_owner BEFORE INSERT ON construction_boq_lines
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER construction_boq_lines_references BEFORE INSERT ON construction_boq_lines
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_references();
CREATE TRIGGER construction_boq_lines_scope BEFORE INSERT ON construction_boq_lines
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER construction_boq_lines_audit AFTER INSERT OR UPDATE ON construction_boq_lines
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER construction_rate_buildups_enforce BEFORE INSERT OR UPDATE OR DELETE ON construction_rate_buildups
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_write();
CREATE TRIGGER construction_rate_buildups_owner BEFORE INSERT ON construction_rate_buildups
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER construction_rate_buildups_references BEFORE INSERT ON construction_rate_buildups
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_references();
CREATE TRIGGER construction_rate_buildups_scope BEFORE INSERT ON construction_rate_buildups
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER construction_rate_buildups_audit AFTER INSERT OR UPDATE ON construction_rate_buildups
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER construction_rate_line_items_enforce BEFORE INSERT OR UPDATE OR DELETE ON construction_rate_line_items
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_write();
CREATE TRIGGER construction_rate_line_items_owner BEFORE INSERT ON construction_rate_line_items
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER construction_rate_line_items_references BEFORE INSERT ON construction_rate_line_items
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_references();
CREATE TRIGGER construction_rate_line_items_scope BEFORE INSERT ON construction_rate_line_items
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER construction_rate_line_items_audit AFTER INSERT OR UPDATE ON construction_rate_line_items
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER construction_estimates_enforce BEFORE INSERT OR UPDATE OR DELETE ON construction_estimates
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_write();
CREATE TRIGGER construction_estimates_owner BEFORE INSERT ON construction_estimates
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER construction_estimates_references BEFORE INSERT ON construction_estimates
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_references();
CREATE TRIGGER construction_estimates_scope BEFORE INSERT ON construction_estimates
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER construction_estimates_audit AFTER INSERT OR UPDATE ON construction_estimates
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER construction_estimate_lines_enforce BEFORE INSERT OR UPDATE OR DELETE ON construction_estimate_lines
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_write();
CREATE TRIGGER construction_estimate_lines_owner BEFORE INSERT ON construction_estimate_lines
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER construction_estimate_lines_references BEFORE INSERT ON construction_estimate_lines
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_references();
CREATE TRIGGER construction_estimate_lines_scope BEFORE INSERT ON construction_estimate_lines
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER construction_estimate_lines_audit AFTER INSERT OR UPDATE ON construction_estimate_lines
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER construction_project_budgets_enforce BEFORE INSERT OR UPDATE OR DELETE ON construction_project_budgets
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_write();
CREATE TRIGGER construction_project_budgets_owner BEFORE INSERT ON construction_project_budgets
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER construction_project_budgets_references BEFORE INSERT ON construction_project_budgets
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_references();
CREATE TRIGGER construction_project_budgets_scope BEFORE INSERT ON construction_project_budgets
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER construction_project_budgets_audit AFTER INSERT OR UPDATE ON construction_project_budgets
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER construction_project_budget_lines_enforce BEFORE INSERT OR UPDATE OR DELETE ON construction_project_budget_lines
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_write();
CREATE TRIGGER construction_project_budget_lines_owner BEFORE INSERT ON construction_project_budget_lines
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER construction_project_budget_lines_references BEFORE INSERT ON construction_project_budget_lines
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_references();
CREATE TRIGGER construction_project_budget_lines_scope BEFORE INSERT ON construction_project_budget_lines
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER construction_project_budget_lines_audit AFTER INSERT OR UPDATE ON construction_project_budget_lines
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();