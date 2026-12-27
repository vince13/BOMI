-- Row-level security for BOMI AI shared platform governance tables (0075).
-- All six new tables are SELECT-only for bomi_app under explicit AI authority at
-- the row's node. Writes occur only through the owner-bound SECURITY DEFINER
-- functions in migration 0075. Provider credential material remains in the
-- deny-all credential table and is never exposed to bomi_app.

REVOKE ALL ON TABLE
  public.ai_provider_connection_tests,
  public.ai_default_models,
  public.ai_usage_budgets,
  public.ai_analysis_schedules,
  public.ai_analysis_schedule_runs,
  public.ai_finding_workflow_links
FROM PUBLIC;

DO $revoke_other_roles_governance$
DECLARE
  role_name text;
BEGIN
  FOREACH role_name IN ARRAY ARRAY[
    'bomi_login', 'bomi_payment_webhook', 'bomi_notification_worker',
    'bomi_ai_task_worker', 'bomi_ai_task_worker_login',
    'anon', 'authenticated', 'service_role', 'authenticator'
  ] LOOP
    IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = role_name) THEN
      EXECUTE pg_catalog.format(
        'REVOKE ALL ON TABLE
           public.ai_provider_connection_tests,
           public.ai_default_models,
           public.ai_usage_budgets,
           public.ai_analysis_schedules,
           public.ai_analysis_schedule_runs,
           public.ai_finding_workflow_links
         FROM %I',
        role_name
      );
    END IF;
  END LOOP;
END
$revoke_other_roles_governance$;

REVOKE ALL ON TABLE
  public.ai_provider_connection_tests,
  public.ai_default_models,
  public.ai_usage_budgets,
  public.ai_analysis_schedules,
  public.ai_analysis_schedule_runs,
  public.ai_finding_workflow_links
FROM bomi_app;

GRANT SELECT (
  id, tenant_id, connection_id, model_id, status, latency_ms, error_code,
  tested_by_user_account_id, created_at
) ON TABLE public.ai_provider_connection_tests TO bomi_app;

GRANT SELECT (
  tenant_id, scope_type, scope_id, model_id, updated_by_user_account_id, updated_at
) ON TABLE public.ai_default_models TO bomi_app;

GRANT SELECT (
  id, tenant_id, name, scope_type, scope_id, monthly_limit_usd,
  warning_threshold_percent, enforcement_mode, status, owner_user_account_id,
  created_at, updated_at
) ON TABLE public.ai_usage_budgets TO bomi_app;

GRANT SELECT (
  id, tenant_id, name, task_key, task_version, model_id, scope_type, scope_id,
  parameters, cadence, next_run_at, last_run_at, last_task_run_id, status,
  created_by_user_account_id, owner_user_account_id, created_at, updated_at
) ON TABLE public.ai_analysis_schedules TO bomi_app;

GRANT SELECT (
  id, tenant_id, schedule_id, task_run_id, scheduled_for,
  triggered_by_user_account_id, created_at
) ON TABLE public.ai_analysis_schedule_runs TO bomi_app;

GRANT SELECT (
  id, tenant_id, run_id, review_id, workflow_task_id, finding_index, finding_text,
  scope_type, scope_id, submitted_by_user_account_id, created_at
) ON TABLE public.ai_finding_workflow_links TO bomi_app;

ALTER TABLE public.ai_provider_connection_tests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_default_models ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_usage_budgets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_analysis_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_analysis_schedule_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_finding_workflow_links ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.ai_provider_connection_tests FORCE ROW LEVEL SECURITY;
ALTER TABLE public.ai_default_models FORCE ROW LEVEL SECURITY;
ALTER TABLE public.ai_usage_budgets FORCE ROW LEVEL SECURITY;
ALTER TABLE public.ai_analysis_schedules FORCE ROW LEVEL SECURITY;
ALTER TABLE public.ai_analysis_schedule_runs FORCE ROW LEVEL SECURITY;
ALTER TABLE public.ai_finding_workflow_links FORCE ROW LEVEL SECURITY;

CREATE POLICY ai_provider_connection_tests_select ON public.ai_provider_connection_tests
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND EXISTS (
      SELECT 1 FROM public.ai_provider_connections AS connection
      WHERE connection.tenant_id = ai_provider_connection_tests.tenant_id
        AND connection.id = ai_provider_connection_tests.connection_id
        AND (
          bomi.current_actor_holds_ai_permission('ai.manage_providers', connection.scope_type, connection.scope_id)
          OR bomi.current_actor_holds_ai_permission('ai.test_providers', connection.scope_type, connection.scope_id)
          OR bomi.current_actor_holds_ai_permission('ai.read', connection.scope_type, connection.scope_id)
        )
    )
  );

CREATE POLICY ai_default_models_select ON public.ai_default_models
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND EXISTS (
      SELECT 1 FROM public.ai_executable_models AS model
      WHERE model.tenant_id = ai_default_models.tenant_id
        AND model.id = ai_default_models.model_id
        AND model.scope_type = ai_default_models.scope_type
        AND model.scope_id = ai_default_models.scope_id
        AND (
          bomi.current_actor_holds_ai_permission('ai.manage_providers', model.scope_type, model.scope_id)
          OR bomi.current_actor_holds_ai_permission('ai.run_task', model.scope_type, model.scope_id)
          OR bomi.current_actor_holds_ai_permission('ai.review_output', model.scope_type, model.scope_id)
          OR bomi.current_actor_holds_ai_permission('ai.read', model.scope_type, model.scope_id)
        )
    )
  );

CREATE POLICY ai_usage_budgets_select ON public.ai_usage_budgets
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND (
      bomi.current_actor_holds_ai_permission('ai.manage_budgets', scope_type, scope_id)
      OR bomi.current_actor_holds_ai_permission('ai.view_usage', scope_type, scope_id)
      OR bomi.current_actor_holds_ai_permission('ai.read', scope_type, scope_id)
    )
  );

CREATE POLICY ai_analysis_schedules_select ON public.ai_analysis_schedules
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND (
      bomi.current_actor_holds_ai_permission('ai.manage_schedules', scope_type, scope_id)
      OR bomi.current_actor_holds_ai_permission('ai.run_task', scope_type, scope_id)
      OR bomi.current_actor_holds_ai_permission('ai.review_output', scope_type, scope_id)
      OR bomi.current_actor_holds_ai_permission('ai.read', scope_type, scope_id)
    )
  );

CREATE POLICY ai_analysis_schedule_runs_select ON public.ai_analysis_schedule_runs
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND EXISTS (
      SELECT 1 FROM public.ai_analysis_schedules AS schedule
      WHERE schedule.tenant_id = ai_analysis_schedule_runs.tenant_id
        AND schedule.id = ai_analysis_schedule_runs.schedule_id
        AND (
          bomi.current_actor_holds_ai_permission('ai.manage_schedules', schedule.scope_type, schedule.scope_id)
          OR bomi.current_actor_holds_ai_permission('ai.run_task', schedule.scope_type, schedule.scope_id)
          OR bomi.current_actor_holds_ai_permission('ai.review_output', schedule.scope_type, schedule.scope_id)
          OR bomi.current_actor_holds_ai_permission('ai.read', schedule.scope_type, schedule.scope_id)
        )
    )
  );

CREATE POLICY ai_finding_workflow_links_select ON public.ai_finding_workflow_links
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND (
      bomi.current_actor_holds_ai_permission('ai.review_output', scope_type, scope_id)
      OR bomi.current_actor_holds_ai_permission('ai.submit_workflow', scope_type, scope_id)
      OR bomi.current_actor_holds_ai_permission('ai.run_task', scope_type, scope_id)
      OR bomi.current_actor_holds_ai_permission('ai.read', scope_type, scope_id)
    )
  );

-- A provider-testing actor (ai.test_providers) may read the active connection
-- and model records needed to choose a synthetic connectivity check, without
-- receiving broader provider-management, task-run or output-read authority.
CREATE POLICY ai_provider_connections_test_select ON public.ai_provider_connections
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_ai_permission('ai.test_providers', scope_type, scope_id)
  );

CREATE POLICY ai_executable_models_test_select ON public.ai_executable_models
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_ai_permission('ai.test_providers', scope_type, scope_id)
  );
