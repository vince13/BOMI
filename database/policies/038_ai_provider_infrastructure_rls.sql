-- Row-level security for BOMI AI provider-independent infrastructure.
-- Safe metadata tables are SELECT-only for bomi_app under AI authority at the row's node.
-- ai_provider_credentials is deny-all for bomi_app (forced RLS, no policy, no grant).
-- Lease ownership/fencing columns on ai_task_runs are hidden from bomi_app by
-- explicit column-level SELECT grants; only the trusted worker RPCs read them.
-- All writes happen through the SECURITY DEFINER functions in migration 0074.

REVOKE ALL ON TABLE
  public.ai_provider_connections,
  public.ai_provider_credentials,
  public.ai_executable_models,
  public.ai_task_runs,
  public.ai_task_run_attempts,
  public.ai_task_run_citations,
  public.ai_task_run_reviews
FROM PUBLIC;

DO $revoke_other_roles$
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
           public.ai_provider_connections,
           public.ai_provider_credentials,
           public.ai_executable_models,
           public.ai_task_runs,
           public.ai_task_run_attempts,
           public.ai_task_run_citations,
           public.ai_task_run_reviews
         FROM %I',
        role_name
      );
    END IF;
  END LOOP;
END
$revoke_other_roles$;

REVOKE ALL ON TABLE
  public.ai_provider_connections,
  public.ai_provider_credentials,
  public.ai_executable_models,
  public.ai_task_runs,
  public.ai_task_run_attempts,
  public.ai_task_run_citations,
  public.ai_task_run_reviews
FROM bomi_app;

-- Explicit safe columns only. ai_task_runs deliberately omits lease_owner,
-- lease_token and lease_expires_at; ai_provider_credentials is never granted.
GRANT SELECT (
  id, tenant_id, name, provider_key, ownership, endpoint_url, model_allowlist,
  network_settings, status, scope_type, scope_id, owner_user_account_id,
  created_at, updated_at, revoked_at
) ON TABLE public.ai_provider_connections TO bomi_app;

GRANT SELECT (
  id, tenant_id, connection_id, model_key, display_name, capabilities,
  context_window_tokens, max_output_tokens, input_cost_per_million_usd,
  output_cost_per_million_usd, status, scope_type, scope_id,
  owner_user_account_id, created_at, updated_at
) ON TABLE public.ai_executable_models TO bomi_app;

GRANT SELECT (
  id, tenant_id, task_key, task_version, model_id, connection_id,
  idempotency_key, parameters, status, scope_type, scope_id,
  requested_by_user_account_id, owner_user_account_id, attempt, max_attempts,
  available_at, cancel_requested_at, cancel_requested_by, started_at,
  completed_at, error_code, error_retryable, provider_request_id,
  input_tokens, output_tokens, cached_input_tokens, total_tokens,
  estimated_cost_usd, provider_reported_cost_usd, output, context_manifest,
  estimated_cost_status, created_at, updated_at
) ON TABLE public.ai_task_runs TO bomi_app;

GRANT SELECT (
  id, tenant_id, run_id, attempt_number, status, error_code, retryable,
  provider_request_id, input_tokens, output_tokens, cached_input_tokens,
  total_tokens, estimated_cost_usd, provider_reported_cost_usd,
  estimated_cost_status, context_manifest, started_at, finished_at
) ON TABLE public.ai_task_run_attempts TO bomi_app;

GRANT SELECT (
  id, tenant_id, run_id, citation_id, source_module, source_kind,
  source_table, source_id, record, scope_type, scope_id,
  owner_user_account_id, created_at
) ON TABLE public.ai_task_run_citations TO bomi_app;

GRANT SELECT (
  id, tenant_id, run_id, decision, conclusion, provenance, scope_type,
  scope_id, owner_user_account_id, created_at
) ON TABLE public.ai_task_run_reviews TO bomi_app;

ALTER TABLE public.ai_provider_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_provider_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_executable_models ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_task_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_task_run_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_task_run_citations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_task_run_reviews ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.ai_provider_connections FORCE ROW LEVEL SECURITY;
ALTER TABLE public.ai_provider_credentials FORCE ROW LEVEL SECURITY;
ALTER TABLE public.ai_executable_models FORCE ROW LEVEL SECURITY;
ALTER TABLE public.ai_task_runs FORCE ROW LEVEL SECURITY;
ALTER TABLE public.ai_task_run_attempts FORCE ROW LEVEL SECURITY;
ALTER TABLE public.ai_task_run_citations FORCE ROW LEVEL SECURITY;
ALTER TABLE public.ai_task_run_reviews FORCE ROW LEVEL SECURITY;

CREATE POLICY ai_provider_connections_select ON public.ai_provider_connections
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND (
      bomi.current_actor_holds_ai_permission('ai.manage_providers', scope_type, scope_id)
      OR bomi.current_actor_holds_ai_permission('ai.run_task', scope_type, scope_id)
      OR bomi.current_actor_holds_ai_permission('ai.review_output', scope_type, scope_id)
      OR bomi.current_actor_holds_ai_permission('ai.read', scope_type, scope_id)
    )
  );

CREATE POLICY ai_executable_models_select ON public.ai_executable_models
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND (
      bomi.current_actor_holds_ai_permission('ai.manage_providers', scope_type, scope_id)
      OR bomi.current_actor_holds_ai_permission('ai.run_task', scope_type, scope_id)
      OR bomi.current_actor_holds_ai_permission('ai.review_output', scope_type, scope_id)
      OR bomi.current_actor_holds_ai_permission('ai.read', scope_type, scope_id)
    )
  );

CREATE POLICY ai_task_runs_select ON public.ai_task_runs
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND (
      bomi.current_actor_holds_ai_permission('ai.run_task', scope_type, scope_id)
      OR bomi.current_actor_holds_ai_permission('ai.review_output', scope_type, scope_id)
      OR bomi.current_actor_holds_ai_permission('ai.read', scope_type, scope_id)
    )
  );

CREATE POLICY ai_task_run_attempts_select ON public.ai_task_run_attempts
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND EXISTS (
      SELECT 1
      FROM public.ai_task_runs AS runs
      WHERE runs.tenant_id = ai_task_run_attempts.tenant_id
        AND runs.id = ai_task_run_attempts.run_id
        AND (
          bomi.current_actor_holds_ai_permission('ai.run_task', runs.scope_type, runs.scope_id)
          OR bomi.current_actor_holds_ai_permission('ai.review_output', runs.scope_type, runs.scope_id)
          OR bomi.current_actor_holds_ai_permission('ai.read', runs.scope_type, runs.scope_id)
        )
    )
  );

CREATE POLICY ai_task_run_citations_select ON public.ai_task_run_citations
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND (
      bomi.current_actor_holds_ai_permission('ai.run_task', scope_type, scope_id)
      OR bomi.current_actor_holds_ai_permission('ai.review_output', scope_type, scope_id)
      OR bomi.current_actor_holds_ai_permission('ai.read', scope_type, scope_id)
    )
  );

CREATE POLICY ai_task_run_reviews_select ON public.ai_task_run_reviews
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND (
      bomi.current_actor_holds_ai_permission('ai.review_output', scope_type, scope_id)
      OR bomi.current_actor_holds_ai_permission('ai.read', scope_type, scope_id)
      OR bomi.current_actor_holds_ai_permission('ai.run_task', scope_type, scope_id)
    )
  );

-- No policy on public.ai_provider_credentials: deny all for bomi_app and other API roles.
-- The server worker reaches encrypted credential material only through
-- bomi.read_ai_execution_target, executable only by bomi_ai_task_worker.
