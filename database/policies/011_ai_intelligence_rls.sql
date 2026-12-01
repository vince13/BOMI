-- Row-level security for BOMI-IMPL-011.
-- A read requires ai.read at the row's node.
-- Analyses, proposals, reviews, and activations are written only by their functions.
-- AI grants use access.manage_grants at the same node.
-- No DELETE policies.

REVOKE ALL ON TABLE
  ai_model_versions,
  ai_prompt_versions,
  ai_evaluations,
  ai_analyses,
  ai_analysis_sources,
  ai_output_reviews,
  ai_configuration_requests,
  ai_configuration_proposals,
  ai_proposal_reviews,
  ai_proposal_activations,
  ai_permission_grants
FROM PUBLIC;

GRANT SELECT ON ai_model_versions TO bomi_app;
GRANT SELECT ON ai_prompt_versions TO bomi_app;
GRANT SELECT ON ai_evaluations TO bomi_app;
GRANT SELECT ON ai_analyses TO bomi_app;
GRANT SELECT ON ai_analysis_sources TO bomi_app;
GRANT SELECT ON ai_output_reviews TO bomi_app;
GRANT SELECT ON ai_configuration_requests TO bomi_app;
GRANT SELECT ON ai_configuration_proposals TO bomi_app;
GRANT SELECT ON ai_proposal_reviews TO bomi_app;
GRANT SELECT ON ai_proposal_activations TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON ai_permission_grants TO bomi_app;

ALTER TABLE ai_model_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_model_versions FORCE ROW LEVEL SECURITY;
ALTER TABLE ai_prompt_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_prompt_versions FORCE ROW LEVEL SECURITY;
ALTER TABLE ai_evaluations ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_evaluations FORCE ROW LEVEL SECURITY;
ALTER TABLE ai_analyses ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_analyses FORCE ROW LEVEL SECURITY;
ALTER TABLE ai_analysis_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_analysis_sources FORCE ROW LEVEL SECURITY;
ALTER TABLE ai_output_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_output_reviews FORCE ROW LEVEL SECURITY;
ALTER TABLE ai_configuration_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_configuration_requests FORCE ROW LEVEL SECURITY;
ALTER TABLE ai_configuration_proposals ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_configuration_proposals FORCE ROW LEVEL SECURITY;
ALTER TABLE ai_proposal_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_proposal_reviews FORCE ROW LEVEL SECURITY;
ALTER TABLE ai_proposal_activations ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_proposal_activations FORCE ROW LEVEL SECURITY;
ALTER TABLE ai_permission_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_permission_grants FORCE ROW LEVEL SECURITY;

CREATE POLICY ai_model_versions_select ON ai_model_versions FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_ai_permission('ai.read', scope_type, scope_id));
CREATE POLICY ai_prompt_versions_select ON ai_prompt_versions FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_ai_permission('ai.read', scope_type, scope_id));
CREATE POLICY ai_evaluations_select ON ai_evaluations FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_ai_permission('ai.read', scope_type, scope_id));
CREATE POLICY ai_analyses_select ON ai_analyses FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_ai_permission('ai.read', scope_type, scope_id));
CREATE POLICY ai_analysis_sources_select ON ai_analysis_sources FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_ai_permission('ai.read', scope_type, scope_id));
CREATE POLICY ai_output_reviews_select ON ai_output_reviews FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_ai_permission('ai.read', scope_type, scope_id));
CREATE POLICY ai_configuration_requests_select ON ai_configuration_requests FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_ai_permission('ai.read', scope_type, scope_id));
CREATE POLICY ai_configuration_proposals_select ON ai_configuration_proposals FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_ai_permission('ai.read', scope_type, scope_id));
CREATE POLICY ai_proposal_reviews_select ON ai_proposal_reviews FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_ai_permission('ai.read', scope_type, scope_id));
CREATE POLICY ai_proposal_activations_select ON ai_proposal_activations FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_ai_permission('ai.read', scope_type, scope_id));

CREATE POLICY ai_permission_grants_select ON ai_permission_grants FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());
CREATE POLICY ai_permission_grants_insert ON ai_permission_grants FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.grant_write_allowed(scope_type, scope_id, actor_user_account_id, false));
CREATE POLICY ai_permission_grants_update ON ai_permission_grants FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.grant_write_allowed(scope_type, scope_id, actor_user_account_id, true))
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.grant_write_allowed(scope_type, scope_id, actor_user_account_id, true));
