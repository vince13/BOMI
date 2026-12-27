-- BOMI AI shared intelligence platform governance (prepared, unapplied).
-- Adds granular AI permissions, provider test history, scope defaults, usage
-- budgets with optional new-run blocking, scheduled analyses and the
-- human-approved bridge from reviewed AI findings into ordinary workflow tasks.
--
-- No hosted deployment, worker activation, provider call or scheduling loop is
-- enabled by this file. The production worker remains disabled by default.
-- Apply only after owner approval and after reviewing
-- database/policies/039_ai_platform_governance_rls.sql.

INSERT INTO permissions (id, code, name, duty_scope, description) VALUES
  ('11111111-1111-4111-8111-111111111201', 'ai.test_providers', 'Test AI provider connections', 'shared', 'Send a small synthetic, non-business request through one active business-owned AI provider connection and record the outcome. The test never performs an operational action and never stores provider output.'),
  ('11111111-1111-4111-8111-111111111202', 'ai.manage_budgets', 'Manage AI usage budgets', 'shared', 'Create, update and archive monthly AI usage budgets at one organisational node. Budgets may warn or block new analysis runs; they never approve business actions.'),
  ('11111111-1111-4111-8111-111111111203', 'ai.manage_schedules', 'Manage AI analysis schedules', 'shared', 'Create, pause and trigger recurring AI analysis schedules at one organisational node. Schedules only queue advisory analysis runs; they do not approve or apply anything.'),
  ('11111111-1111-4111-8111-111111111204', 'ai.submit_workflow', 'Send reviewed AI findings to workflow', 'shared', 'Create an ordinary submitted workflow task from a reviewed AI recommendation. The actor must also hold workflow.submit at the same node; workflow approvers decide the task.'),
  ('11111111-1111-4111-8111-111111111205', 'ai.view_usage', 'View AI usage and cost', 'shared', 'Read token, estimated cost and budget progress information for AI runs at one organisational node.');

-- Extend the AI permission grant guard with the new granular permissions.
CREATE OR REPLACE FUNCTION bomi.reject_invalid_ai_permission()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
DECLARE
  permission_code text;
BEGIN
  SELECT permission.code INTO permission_code
  FROM public.permissions AS permission
  WHERE permission.id = NEW.permission_id;
  IF permission_code NOT IN (
    'ai.read',
    'ai.record_analysis',
    'ai.review_output',
    'ai.propose_configuration',
    'ai.review_proposal',
    'ai.record_activation',
    'ai.register_model',
    'ai.manage_providers',
    'ai.run_task',
    'ai.test_providers',
    'ai.manage_budgets',
    'ai.manage_schedules',
    'ai.submit_workflow',
    'ai.view_usage'
  ) THEN
    RAISE EXCEPTION 'permission is outside ai access' USING ERRCODE = '23514';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
       OR NEW.actor_user_account_id IS DISTINCT FROM OLD.actor_user_account_id
       OR NEW.permission_id IS DISTINCT FROM OLD.permission_id
       OR NEW.scope_type IS DISTINCT FROM OLD.scope_type
       OR NEW.scope_id IS DISTINCT FROM OLD.scope_id
       OR NEW.owner_user_account_id IS DISTINCT FROM OLD.owner_user_account_id
       OR (OLD.status = 'revoked' AND NEW.status IS DISTINCT FROM 'revoked')
    THEN
      RAISE EXCEPTION 'an ai permission grant cannot be widened' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END
$$;

CREATE TABLE ai_provider_connection_tests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  connection_id uuid NOT NULL,
  model_id uuid NOT NULL,
  status text NOT NULL CHECK (status IN ('succeeded', 'failed')),
  latency_ms integer NOT NULL CHECK (latency_ms >= 0 AND latency_ms <= 120000),
  error_code text CHECK (error_code IS NULL OR (length(btrim(error_code)) > 0 AND length(error_code) <= 120)),
  tested_by_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, connection_id) REFERENCES ai_provider_connections (tenant_id, id),
  FOREIGN KEY (tenant_id, model_id) REFERENCES ai_executable_models (tenant_id, id)
);

COMMENT ON TABLE ai_provider_connection_tests IS
  'Safe provider connection test outcomes. No provider output, prompt, credential or business record is stored here.';

CREATE INDEX ai_provider_connection_tests_connection_idx
  ON ai_provider_connection_tests (tenant_id, connection_id, created_at DESC);

CREATE TABLE ai_default_models (
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  model_id uuid NOT NULL,
  updated_by_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, scope_type, scope_id),
  FOREIGN KEY (tenant_id, model_id) REFERENCES ai_executable_models (tenant_id, id)
);

COMMENT ON TABLE ai_default_models IS
  'Optional preferred executable model at one exact organisational node. A default is only a form preselection and never bypasses permissions, budgets or review.';

CREATE TABLE ai_usage_budgets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  name text NOT NULL CHECK (length(btrim(name)) > 0 AND length(name) <= 120),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  monthly_limit_usd numeric(14, 6) NOT NULL CHECK (monthly_limit_usd >= 0 AND monthly_limit_usd <= 1000000),
  warning_threshold_percent integer NOT NULL DEFAULT 80 CHECK (warning_threshold_percent >= 1 AND warning_threshold_percent <= 100),
  enforcement_mode text NOT NULL DEFAULT 'monitor' CHECK (enforcement_mode IN ('monitor', 'block_new_runs')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  CHECK (pg_catalog.length(btrim(name)) > 0)
);

COMMENT ON TABLE ai_usage_budgets IS
  'Monthly estimated AI usage budget at one exact node. monitor warns in the workspace; block_new_runs refuses new analysis runs at that node until the month changes or the budget is raised/archived. It never alters operational data.';

CREATE UNIQUE INDEX ai_usage_budgets_one_active_scope_uidx
  ON ai_usage_budgets (tenant_id, scope_type, scope_id)
  WHERE status = 'active';

CREATE INDEX ai_usage_budgets_scope_idx ON ai_usage_budgets (tenant_id, scope_type, scope_id);

CREATE TABLE ai_analysis_schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  name text NOT NULL CHECK (length(btrim(name)) > 0 AND length(name) <= 120),
  task_key text NOT NULL CHECK (task_key IN ('inventory', 'product_performance', 'procurement', 'operations', 'finance')),
  task_version integer NOT NULL DEFAULT 1 CHECK (task_version = 1),
  model_id uuid NOT NULL,
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  parameters jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (pg_catalog.jsonb_typeof(parameters) = 'object'),
  cadence text NOT NULL CHECK (cadence IN ('daily', 'weekly', 'monthly')),
  next_run_at timestamptz NOT NULL,
  last_run_at timestamptz,
  last_task_run_id uuid,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused')),
  created_by_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, model_id) REFERENCES ai_executable_models (tenant_id, id),
  FOREIGN KEY (tenant_id, last_task_run_id) REFERENCES ai_task_runs (tenant_id, id)
);

COMMENT ON TABLE ai_analysis_schedules IS
  'Recurring advisory analysis schedule. It only materialises queued task runs; it never approves, sends notifications or changes operational records. Production background processing stays disabled until a separate activation gate.';

CREATE INDEX ai_analysis_schedules_due_idx
  ON ai_analysis_schedules (tenant_id, status, next_run_at);

CREATE TABLE ai_analysis_schedule_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  schedule_id uuid NOT NULL,
  task_run_id uuid NOT NULL,
  scheduled_for timestamptz NOT NULL,
  triggered_by_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, schedule_id, scheduled_for),
  UNIQUE (tenant_id, task_run_id),
  FOREIGN KEY (tenant_id, schedule_id) REFERENCES ai_analysis_schedules (tenant_id, id),
  FOREIGN KEY (tenant_id, task_run_id) REFERENCES ai_task_runs (tenant_id, id)
);

COMMENT ON TABLE ai_analysis_schedule_runs IS
  'Idempotency link between a scheduled slot and the queued AI analysis task run created for it.';

CREATE TABLE ai_finding_workflow_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  run_id uuid NOT NULL,
  review_id uuid NOT NULL,
  workflow_task_id uuid NOT NULL,
  finding_index integer NOT NULL CHECK (finding_index >= 0),
  finding_text text NOT NULL CHECK (length(btrim(finding_text)) > 0 AND length(finding_text) <= 4000),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  submitted_by_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, run_id, finding_index),
  UNIQUE (tenant_id, workflow_task_id),
  FOREIGN KEY (tenant_id, run_id) REFERENCES ai_task_runs (tenant_id, id),
  FOREIGN KEY (tenant_id, review_id) REFERENCES ai_task_run_reviews (tenant_id, id),
  FOREIGN KEY (tenant_id, workflow_task_id) REFERENCES workflow_tasks (tenant_id, id)
);

COMMENT ON TABLE ai_finding_workflow_links IS
  'A reviewed AI recommendation sent as an ordinary submitted workflow task. The link records provenance only; workflow.decisions and normal workflow.approve remain the only approval path.';

CREATE INDEX ai_finding_workflow_links_run_idx ON ai_finding_workflow_links (tenant_id, run_id);
CREATE INDEX ai_finding_workflow_links_scope_idx ON ai_finding_workflow_links (tenant_id, scope_type, scope_id);

-- Only the AI infrastructure owner may mutate the new tables.
CREATE TRIGGER ai_provider_connection_tests_function_write
  BEFORE INSERT OR UPDATE OR DELETE ON ai_provider_connection_tests
  FOR EACH ROW EXECUTE FUNCTION bomi.require_ai_infrastructure_function();
CREATE TRIGGER ai_default_models_function_write
  BEFORE INSERT OR UPDATE OR DELETE ON ai_default_models
  FOR EACH ROW EXECUTE FUNCTION bomi.require_ai_infrastructure_function();
CREATE TRIGGER ai_usage_budgets_function_write
  BEFORE INSERT OR UPDATE OR DELETE ON ai_usage_budgets
  FOR EACH ROW EXECUTE FUNCTION bomi.require_ai_infrastructure_function();
CREATE TRIGGER ai_analysis_schedules_function_write
  BEFORE INSERT OR UPDATE OR DELETE ON ai_analysis_schedules
  FOR EACH ROW EXECUTE FUNCTION bomi.require_ai_infrastructure_function();
CREATE TRIGGER ai_analysis_schedule_runs_function_write
  BEFORE INSERT OR UPDATE OR DELETE ON ai_analysis_schedule_runs
  FOR EACH ROW EXECUTE FUNCTION bomi.require_ai_infrastructure_function();
CREATE TRIGGER ai_finding_workflow_links_function_write
  BEFORE INSERT OR UPDATE OR DELETE ON ai_finding_workflow_links
  FOR EACH ROW EXECUTE FUNCTION bomi.require_ai_infrastructure_function();

-- Internal budget guard shared by direct runs and scheduled runs. It evaluates
-- only the exact node budget and the current calendar month's completed attempt
-- estimates. No historical row is modified.
CREATE OR REPLACE FUNCTION bomi.assert_ai_usage_budget_available(
  expected_scope_type text,
  expected_scope_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  budget_row record;
  spent_usd numeric;
BEGIN
  IF expected_scope_type IS NULL OR expected_scope_id IS NULL THEN
    RAISE EXCEPTION 'ai budget scope is required' USING ERRCODE = '23514';
  END IF;
  SELECT budget.* INTO budget_row
  FROM public.ai_usage_budgets AS budget
  WHERE budget.tenant_id = bomi.current_tenant_id()
    AND budget.scope_type = expected_scope_type
    AND budget.scope_id = expected_scope_id
    AND budget.status = 'active'
    AND budget.enforcement_mode = 'block_new_runs'
  FOR SHARE;
  IF budget_row.id IS NULL THEN
    RETURN;
  END IF;
  SELECT COALESCE(SUM(attempts.estimated_cost_usd), 0)::numeric
  INTO spent_usd
  FROM public.ai_task_run_attempts AS attempts
  JOIN public.ai_task_runs AS runs
    ON runs.tenant_id = attempts.tenant_id AND runs.id = attempts.run_id
  WHERE attempts.tenant_id = bomi.current_tenant_id()
    AND runs.scope_type = expected_scope_type
    AND runs.scope_id = expected_scope_id
    AND attempts.started_at >= pg_catalog.date_trunc('month', pg_catalog.now());
  IF spent_usd >= budget_row.monthly_limit_usd THEN
    RAISE EXCEPTION 'monthly ai usage budget limit has been reached' USING ERRCODE = 'P0B01';
  END IF;
END
$$;

CREATE OR REPLACE FUNCTION bomi.set_ai_default_model(target_model_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  model_row record;
BEGIN
  IF bomi.current_user_account_id() IS NULL OR bomi.current_tenant_id() IS NULL
     OR NOT bomi.account_is_active_member(bomi.current_tenant_id(), bomi.current_user_account_id())
  THEN
    RAISE EXCEPTION 'ai default model access is not granted' USING ERRCODE = '42501';
  END IF;
  SELECT model.id, model.scope_type, model.scope_id, model.status,
         connection.status AS connection_status
  INTO model_row
  FROM public.ai_executable_models AS model
  JOIN public.ai_provider_connections AS connection
    ON connection.tenant_id = model.tenant_id AND connection.id = model.connection_id
  WHERE model.tenant_id = bomi.current_tenant_id()
    AND model.id = target_model_id
    AND model.scope_type = connection.scope_type
    AND model.scope_id = connection.scope_id;
  IF model_row.id IS NULL THEN
    RAISE EXCEPTION 'executable model is not available at this node' USING ERRCODE = '23514';
  END IF;
  IF NOT bomi.current_actor_holds_ai_permission('ai.manage_providers', model_row.scope_type, model_row.scope_id) THEN
    RAISE EXCEPTION 'ai provider management is not granted' USING ERRCODE = '42501';
  END IF;
  IF model_row.status <> 'active' OR model_row.connection_status <> 'active' THEN
    RAISE EXCEPTION 'only an active model on an active connection can be the default' USING ERRCODE = '23514';
  END IF;
  INSERT INTO public.ai_default_models (
    tenant_id, scope_type, scope_id, model_id, updated_by_user_account_id, updated_at
  ) VALUES (
    bomi.current_tenant_id(), model_row.scope_type, model_row.scope_id,
    target_model_id, bomi.current_user_account_id(), now()
  )
  ON CONFLICT (tenant_id, scope_type, scope_id) DO UPDATE
  SET model_id = EXCLUDED.model_id,
      updated_by_user_account_id = EXCLUDED.updated_by_user_account_id,
      updated_at = now();
  PERFORM bomi.append_audit_event(
    bomi.current_tenant_id(), 'ai_default_model.set', 'ai_default_model', target_model_id,
    jsonb_build_object('scope_type', model_row.scope_type, 'scope_id', model_row.scope_id)
  );
END
$$;

CREATE OR REPLACE FUNCTION bomi.record_ai_provider_connection_test(
  target_connection_id uuid,
  target_model_id uuid,
  test_status text,
  test_latency_ms integer,
  test_error_code text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  connection_row record;
  clean_error text;
  new_id uuid;
BEGIN
  IF bomi.current_user_account_id() IS NULL OR bomi.current_tenant_id() IS NULL
     OR NOT bomi.account_is_active_member(bomi.current_tenant_id(), bomi.current_user_account_id())
  THEN
    RAISE EXCEPTION 'ai provider test access is not granted' USING ERRCODE = '42501';
  END IF;
  SELECT connection.* INTO connection_row
  FROM public.ai_provider_connections AS connection
  WHERE connection.tenant_id = bomi.current_tenant_id()
    AND connection.id = target_connection_id;
  IF connection_row.id IS NULL
     OR NOT bomi.current_actor_holds_ai_permission('ai.test_providers', connection_row.scope_type, connection_row.scope_id)
  THEN
    RAISE EXCEPTION 'ai provider test access is not granted' USING ERRCODE = '42501';
  END IF;
  IF connection_row.status <> 'active' THEN
    RAISE EXCEPTION 'provider connection is not active' USING ERRCODE = '23514';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.ai_executable_models AS model
    WHERE model.tenant_id = bomi.current_tenant_id()
      AND model.id = target_model_id
      AND model.connection_id = target_connection_id
      AND model.status = 'active'
  ) THEN
    RAISE EXCEPTION 'active executable model was not found for this connection' USING ERRCODE = '23514';
  END IF;
  IF test_status IS NULL OR test_status NOT IN ('succeeded', 'failed') THEN
    RAISE EXCEPTION 'provider test status is invalid' USING ERRCODE = '23514';
  END IF;
  IF test_latency_ms IS NULL OR test_latency_ms < 0 OR test_latency_ms > 120000 THEN
    RAISE EXCEPTION 'provider test latency is invalid' USING ERRCODE = '23514';
  END IF;
  clean_error := NULLIF(left(btrim(COALESCE(test_error_code, '')), 120), '');
  new_id := pg_catalog.gen_random_uuid();
  INSERT INTO public.ai_provider_connection_tests (
    id, tenant_id, connection_id, model_id, status, latency_ms, error_code,
    tested_by_user_account_id
  ) VALUES (
    new_id, bomi.current_tenant_id(), target_connection_id, target_model_id,
    test_status, test_latency_ms, clean_error, bomi.current_user_account_id()
  );
  PERFORM bomi.append_audit_event(
    bomi.current_tenant_id(), 'ai_provider_connection.tested', 'ai_provider_connection',
    target_connection_id,
    jsonb_build_object('test_id', new_id, 'model_id', target_model_id,
                       'status', test_status, 'latency_ms', test_latency_ms,
                       'error_code', clean_error)
  );
  RETURN new_id;
END
$$;

CREATE OR REPLACE FUNCTION bomi.read_ai_connection_test_target(
  target_connection_id uuid,
  target_model_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  connection_row record;
  model_row record;
  credential_row record;
BEGIN
  PERFORM bomi.require_ai_task_worker_caller();
  IF bomi.current_user_account_id() IS NULL OR bomi.current_tenant_id() IS NULL
     OR NOT bomi.account_is_active_member(bomi.current_tenant_id(), bomi.current_user_account_id())
  THEN
    RAISE EXCEPTION 'ai provider test context is not granted' USING ERRCODE = '42501';
  END IF;
  SELECT connection.* INTO connection_row
  FROM public.ai_provider_connections AS connection
  WHERE connection.tenant_id = bomi.current_tenant_id()
    AND connection.id = target_connection_id
    AND connection.status = 'active';
  IF connection_row.id IS NULL
     OR NOT bomi.current_actor_holds_ai_permission('ai.test_providers', connection_row.scope_type, connection_row.scope_id)
  THEN
    RAISE EXCEPTION 'ai provider test access is not granted' USING ERRCODE = '42501';
  END IF;
  SELECT model.* INTO model_row
  FROM public.ai_executable_models AS model
  WHERE model.tenant_id = bomi.current_tenant_id()
    AND model.id = target_model_id
    AND model.connection_id = target_connection_id
    AND model.status = 'active';
  IF model_row.id IS NULL THEN
    RAISE EXCEPTION 'active executable model was not found for this connection' USING ERRCODE = '23514';
  END IF;
  SELECT credential.* INTO credential_row
  FROM public.ai_provider_credentials AS credential
  WHERE credential.tenant_id = bomi.current_tenant_id()
    AND credential.connection_id = target_connection_id
    AND credential.status = 'active';
  IF credential_row.id IS NULL THEN
    RAISE EXCEPTION 'provider credential is unavailable' USING ERRCODE = '42501';
  END IF;
  RETURN pg_catalog.jsonb_build_object(
    'tenant_id', bomi.current_tenant_id(),
    'connection_id', connection_row.id,
    'provider_key', connection_row.provider_key,
    'ownership', connection_row.ownership,
    'endpoint_url', connection_row.endpoint_url,
    'model_allowlist', connection_row.model_allowlist,
    'network_settings', connection_row.network_settings,
    'model_id', model_row.id,
    'model_key', model_row.model_key,
    'max_output_tokens', model_row.max_output_tokens,
    'credential', pg_catalog.jsonb_build_object(
      'ciphertext', credential_row.ciphertext,
      'iv', credential_row.iv,
      'tag', credential_row.tag,
      'key_version', credential_row.key_version,
      'fingerprint', credential_row.fingerprint
    )
  );
END
$$;

CREATE OR REPLACE FUNCTION bomi.create_ai_usage_budget(
  target_budget_id uuid,
  budget_name text,
  budget_scope_type text,
  budget_scope_id uuid,
  budget_limit_usd numeric,
  warning_percent integer,
  budget_enforcement_mode text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  new_id uuid;
BEGIN
  IF bomi.current_user_account_id() IS NULL OR bomi.current_tenant_id() IS NULL
     OR NOT bomi.account_is_active_member(bomi.current_tenant_id(), bomi.current_user_account_id())
     OR NOT bomi.organisation_scope_exists(bomi.current_tenant_id(), budget_scope_type, budget_scope_id)
     OR NOT bomi.current_actor_holds_ai_permission('ai.manage_budgets', budget_scope_type, budget_scope_id)
  THEN
    RAISE EXCEPTION 'ai budget management is not granted' USING ERRCODE = '42501';
  END IF;
  IF target_budget_id IS NULL THEN
    RAISE EXCEPTION 'budget identifier is required' USING ERRCODE = '23514';
  END IF;
  IF budget_name IS NULL OR length(btrim(budget_name)) = 0 OR length(budget_name) > 120 THEN
    RAISE EXCEPTION 'budget name is invalid' USING ERRCODE = '23514';
  END IF;
  IF budget_limit_usd IS NULL OR budget_limit_usd < 0 OR budget_limit_usd > 1000000 THEN
    RAISE EXCEPTION 'budget limit is invalid' USING ERRCODE = '23514';
  END IF;
  IF warning_percent IS NULL OR warning_percent < 1 OR warning_percent > 100 THEN
    RAISE EXCEPTION 'budget warning threshold is invalid' USING ERRCODE = '23514';
  END IF;
  IF budget_enforcement_mode IS NULL OR budget_enforcement_mode NOT IN ('monitor', 'block_new_runs') THEN
    RAISE EXCEPTION 'budget enforcement mode is invalid' USING ERRCODE = '23514';
  END IF;
  new_id := target_budget_id;
  INSERT INTO public.ai_usage_budgets (
    id, tenant_id, name, scope_type, scope_id, monthly_limit_usd,
    warning_threshold_percent, enforcement_mode, status, owner_user_account_id
  ) VALUES (
    new_id, bomi.current_tenant_id(), btrim(budget_name), budget_scope_type, budget_scope_id,
    budget_limit_usd, warning_percent, budget_enforcement_mode, 'active',
    bomi.current_user_account_id()
  );
  PERFORM bomi.append_audit_event(
    bomi.current_tenant_id(), 'ai_usage_budget.created', 'ai_usage_budget', new_id,
    jsonb_build_object('scope_type', budget_scope_type, 'scope_id', budget_scope_id,
                       'monthly_limit_usd', budget_limit_usd,
                       'warning_threshold_percent', warning_percent,
                       'enforcement_mode', budget_enforcement_mode)
  );
  RETURN new_id;
END
$$;

CREATE OR REPLACE FUNCTION bomi.update_ai_usage_budget(
  target_budget_id uuid,
  budget_status text,
  budget_limit_usd numeric,
  warning_percent integer,
  budget_enforcement_mode text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  budget_row record;
BEGIN
  IF bomi.current_user_account_id() IS NULL OR bomi.current_tenant_id() IS NULL
     OR NOT bomi.account_is_active_member(bomi.current_tenant_id(), bomi.current_user_account_id())
  THEN
    RAISE EXCEPTION 'ai budget management is not granted' USING ERRCODE = '42501';
  END IF;
  SELECT budget.* INTO budget_row
  FROM public.ai_usage_budgets AS budget
  WHERE budget.tenant_id = bomi.current_tenant_id()
    AND budget.id = target_budget_id
  FOR UPDATE;
  IF budget_row.id IS NULL
     OR NOT bomi.current_actor_holds_ai_permission('ai.manage_budgets', budget_row.scope_type, budget_row.scope_id)
  THEN
    RAISE EXCEPTION 'ai budget management is not granted' USING ERRCODE = '42501';
  END IF;
  IF budget_row.status = 'archived' AND budget_status IS DISTINCT FROM 'archived' THEN
    RAISE EXCEPTION 'an archived budget cannot be reopened' USING ERRCODE = '42501';
  END IF;
  IF budget_status IS NULL OR budget_status NOT IN ('active', 'archived') THEN
    RAISE EXCEPTION 'budget status is invalid' USING ERRCODE = '23514';
  END IF;
  IF budget_limit_usd IS NULL OR budget_limit_usd < 0 OR budget_limit_usd > 1000000 THEN
    RAISE EXCEPTION 'budget limit is invalid' USING ERRCODE = '23514';
  END IF;
  IF warning_percent IS NULL OR warning_percent < 1 OR warning_percent > 100 THEN
    RAISE EXCEPTION 'budget warning threshold is invalid' USING ERRCODE = '23514';
  END IF;
  IF budget_enforcement_mode IS NULL OR budget_enforcement_mode NOT IN ('monitor', 'block_new_runs') THEN
    RAISE EXCEPTION 'budget enforcement mode is invalid' USING ERRCODE = '23514';
  END IF;
  UPDATE public.ai_usage_budgets AS budget
  SET status = budget_status,
      monthly_limit_usd = budget_limit_usd,
      warning_threshold_percent = warning_percent,
      enforcement_mode = budget_enforcement_mode,
      updated_at = now()
  WHERE budget.tenant_id = bomi.current_tenant_id() AND budget.id = target_budget_id;
  PERFORM bomi.append_audit_event(
    bomi.current_tenant_id(), 'ai_usage_budget.updated', 'ai_usage_budget', target_budget_id,
    jsonb_build_object('status', budget_status, 'monthly_limit_usd', budget_limit_usd,
                       'warning_threshold_percent', warning_percent,
                       'enforcement_mode', budget_enforcement_mode)
  );
END
$$;

CREATE OR REPLACE FUNCTION bomi.create_ai_analysis_schedule(
  target_schedule_id uuid,
  schedule_name text,
  target_task_key text,
  target_model_id uuid,
  schedule_scope_type text,
  schedule_scope_id uuid,
  schedule_parameters jsonb,
  schedule_cadence text,
  first_run_at timestamptz
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  model_row record;
  clean_parameters jsonb;
  new_id uuid;
  clean_first_run timestamptz;
BEGIN
  IF bomi.current_user_account_id() IS NULL OR bomi.current_tenant_id() IS NULL
     OR NOT bomi.account_is_active_member(bomi.current_tenant_id(), bomi.current_user_account_id())
     OR NOT bomi.organisation_scope_exists(bomi.current_tenant_id(), schedule_scope_type, schedule_scope_id)
     OR NOT bomi.current_actor_holds_ai_permission('ai.manage_schedules', schedule_scope_type, schedule_scope_id)
     OR NOT bomi.current_actor_holds_ai_permission('ai.run_task', schedule_scope_type, schedule_scope_id)
  THEN
    RAISE EXCEPTION 'ai schedule management is not granted' USING ERRCODE = '42501';
  END IF;
  IF target_schedule_id IS NULL THEN
    RAISE EXCEPTION 'schedule identifier is required' USING ERRCODE = '23514';
  END IF;
  IF schedule_name IS NULL OR length(btrim(schedule_name)) = 0 OR length(schedule_name) > 120 THEN
    RAISE EXCEPTION 'schedule name is invalid' USING ERRCODE = '23514';
  END IF;
  IF target_task_key IS NULL
     OR target_task_key NOT IN ('inventory', 'product_performance', 'procurement', 'operations', 'finance')
  THEN
    RAISE EXCEPTION 'task key is not recognised' USING ERRCODE = '23514';
  END IF;
  IF target_task_key = 'product_performance' AND schedule_scope_type <> 'business' THEN
    RAISE EXCEPTION 'task is not available at this node' USING ERRCODE = '23514';
  END IF;
  IF NOT bomi.ai_task_actor_has_module_permission(target_task_key, schedule_scope_type, schedule_scope_id) THEN
    RAISE EXCEPTION 'task module permission is not granted' USING ERRCODE = '42501';
  END IF;
  IF schedule_cadence IS NULL OR schedule_cadence NOT IN ('daily', 'weekly', 'monthly') THEN
    RAISE EXCEPTION 'schedule cadence is invalid' USING ERRCODE = '23514';
  END IF;
  IF schedule_parameters IS NULL OR pg_catalog.jsonb_typeof(schedule_parameters) <> 'object'
     OR schedule_parameters - ARRAY['periodDays', 'maxRecords', 'focus'] <> '{}'::jsonb
  THEN
    RAISE EXCEPTION 'task parameters are invalid' USING ERRCODE = '23514';
  END IF;
  IF schedule_parameters ? 'periodDays'
     AND (pg_catalog.jsonb_typeof(schedule_parameters->'periodDays') <> 'number'
          OR COALESCE(schedule_parameters->>'periodDays', '') !~ '^[0-9]{1,4}$')
  THEN
    RAISE EXCEPTION 'task period is invalid' USING ERRCODE = '23514';
  END IF;
  IF schedule_parameters ? 'maxRecords'
     AND (pg_catalog.jsonb_typeof(schedule_parameters->'maxRecords') <> 'number'
          OR COALESCE(schedule_parameters->>'maxRecords', '') !~ '^[0-9]{1,3}$')
  THEN
    RAISE EXCEPTION 'task record limit is invalid' USING ERRCODE = '23514';
  END IF;
  clean_parameters := pg_catalog.jsonb_build_object(
    'periodDays', COALESCE((schedule_parameters->>'periodDays')::int, 30),
    'maxRecords', COALESCE((schedule_parameters->>'maxRecords')::int, 25)
  );
  IF schedule_parameters ? 'focus' THEN
    IF pg_catalog.jsonb_typeof(schedule_parameters->'focus') <> 'string'
       OR length(btrim(COALESCE(schedule_parameters->>'focus', ''))) < 1
       OR length(btrim(schedule_parameters->>'focus')) > 1000
    THEN
      RAISE EXCEPTION 'task focus is invalid' USING ERRCODE = '23514';
    END IF;
    clean_parameters := clean_parameters
      || pg_catalog.jsonb_build_object('focus', btrim(schedule_parameters->>'focus'));
  END IF;
  IF (clean_parameters->>'periodDays')::int < 1 OR (clean_parameters->>'periodDays')::int > 365
     OR (clean_parameters->>'maxRecords')::int < 1 OR (clean_parameters->>'maxRecords')::int > 50
  THEN
    RAISE EXCEPTION 'task parameters are out of range' USING ERRCODE = '23514';
  END IF;
  SELECT model.id, model.connection_id, model.status, model.scope_type, model.scope_id,
         connection.status AS connection_status
  INTO model_row
  FROM public.ai_executable_models AS model
  JOIN public.ai_provider_connections AS connection
    ON connection.tenant_id = model.tenant_id AND connection.id = model.connection_id
  WHERE model.tenant_id = bomi.current_tenant_id()
    AND model.id = target_model_id
    AND model.scope_type = schedule_scope_type
    AND model.scope_id = schedule_scope_id;
  IF model_row.id IS NULL OR model_row.status <> 'active' OR model_row.connection_status <> 'active' THEN
    RAISE EXCEPTION 'executable model is not available at this node' USING ERRCODE = '23514';
  END IF;
  clean_first_run := COALESCE(first_run_at, now() + interval '1 day');
  new_id := target_schedule_id;
  INSERT INTO public.ai_analysis_schedules (
    id, tenant_id, name, task_key, task_version, model_id, scope_type, scope_id,
    parameters, cadence, next_run_at, status, created_by_user_account_id,
    owner_user_account_id
  ) VALUES (
    new_id, bomi.current_tenant_id(), btrim(schedule_name), target_task_key, 1,
    target_model_id, schedule_scope_type, schedule_scope_id, clean_parameters,
    schedule_cadence, clean_first_run, 'active', bomi.current_user_account_id(),
    bomi.current_user_account_id()
  );
  PERFORM bomi.append_audit_event(
    bomi.current_tenant_id(), 'ai_analysis_schedule.created', 'ai_analysis_schedule', new_id,
    jsonb_build_object('task_key', target_task_key, 'scope_type', schedule_scope_type,
                       'scope_id', schedule_scope_id, 'cadence', schedule_cadence,
                       'next_run_at', clean_first_run)
  );
  RETURN new_id;
END
$$;

CREATE OR REPLACE FUNCTION bomi.update_ai_analysis_schedule_status(
  target_schedule_id uuid,
  next_status text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  schedule_row record;
BEGIN
  IF bomi.current_user_account_id() IS NULL OR bomi.current_tenant_id() IS NULL
     OR NOT bomi.account_is_active_member(bomi.current_tenant_id(), bomi.current_user_account_id())
  THEN
    RAISE EXCEPTION 'ai schedule management is not granted' USING ERRCODE = '42501';
  END IF;
  SELECT schedule.* INTO schedule_row
  FROM public.ai_analysis_schedules AS schedule
  WHERE schedule.tenant_id = bomi.current_tenant_id()
    AND schedule.id = target_schedule_id
  FOR UPDATE;
  IF schedule_row.id IS NULL
     OR NOT bomi.current_actor_holds_ai_permission('ai.manage_schedules', schedule_row.scope_type, schedule_row.scope_id)
  THEN
    RAISE EXCEPTION 'ai schedule management is not granted' USING ERRCODE = '42501';
  END IF;
  IF next_status IS NULL OR next_status NOT IN ('active', 'paused') THEN
    RAISE EXCEPTION 'schedule status is invalid' USING ERRCODE = '23514';
  END IF;
  UPDATE public.ai_analysis_schedules AS schedule
  SET status = next_status,
      updated_at = now()
  WHERE schedule.tenant_id = bomi.current_tenant_id() AND schedule.id = target_schedule_id;
  PERFORM bomi.append_audit_event(
    bomi.current_tenant_id(), 'ai_analysis_schedule.status_updated', 'ai_analysis_schedule',
    target_schedule_id, jsonb_build_object('status', next_status)
  );
END
$$;

CREATE OR REPLACE FUNCTION bomi.run_ai_analysis_schedule(
  target_schedule_id uuid,
  scheduled_for timestamptz
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  schedule_row record;
  model_row record;
  slot timestamptz;
  run_id uuid;
  link_id uuid;
  schedule_run_id uuid;
  next_run timestamptz;
  idempotency_key text;
BEGIN
  IF bomi.current_user_account_id() IS NULL OR bomi.current_tenant_id() IS NULL
     OR NOT bomi.account_is_active_member(bomi.current_tenant_id(), bomi.current_user_account_id())
  THEN
    RAISE EXCEPTION 'ai schedule execution is not granted' USING ERRCODE = '42501';
  END IF;
  SELECT schedule.* INTO schedule_row
  FROM public.ai_analysis_schedules AS schedule
  WHERE schedule.tenant_id = bomi.current_tenant_id()
    AND schedule.id = target_schedule_id
  FOR UPDATE;
  IF schedule_row.id IS NULL
     OR NOT bomi.current_actor_holds_ai_permission('ai.manage_schedules', schedule_row.scope_type, schedule_row.scope_id)
     OR NOT bomi.current_actor_holds_ai_permission('ai.run_task', schedule_row.scope_type, schedule_row.scope_id)
  THEN
    RAISE EXCEPTION 'ai schedule execution is not granted' USING ERRCODE = '42501';
  END IF;
  IF schedule_row.status <> 'active' THEN
    RAISE EXCEPTION 'schedule is paused' USING ERRCODE = '23514';
  END IF;
  IF NOT bomi.ai_task_actor_has_module_permission(schedule_row.task_key, schedule_row.scope_type, schedule_row.scope_id) THEN
    RAISE EXCEPTION 'task module permission is not granted' USING ERRCODE = '42501';
  END IF;
  SELECT model.id, model.connection_id, model.status, model.scope_type, model.scope_id,
         connection.status AS connection_status
  INTO model_row
  FROM public.ai_executable_models AS model
  JOIN public.ai_provider_connections AS connection
    ON connection.tenant_id = model.tenant_id AND connection.id = model.connection_id
  WHERE model.tenant_id = bomi.current_tenant_id()
    AND model.id = schedule_row.model_id
    AND model.scope_type = schedule_row.scope_type
    AND model.scope_id = schedule_row.scope_id;
  IF model_row.id IS NULL OR model_row.status <> 'active' OR model_row.connection_status <> 'active' THEN
    RAISE EXCEPTION 'executable model is not available at this node' USING ERRCODE = '23514';
  END IF;
  PERFORM bomi.assert_ai_usage_budget_available(schedule_row.scope_type, schedule_row.scope_id);

  slot := pg_catalog.date_trunc('milliseconds', COALESCE(scheduled_for, now()));
  IF EXISTS (
    SELECT 1 FROM public.ai_analysis_schedule_runs AS prior
    WHERE prior.tenant_id = bomi.current_tenant_id()
      AND prior.schedule_id = target_schedule_id
      AND prior.scheduled_for = slot
  ) THEN
    RAISE EXCEPTION 'this schedule slot was already queued' USING ERRCODE = '23505';
  END IF;
  idempotency_key := 'schedule:' || target_schedule_id::text || ':' ||
    pg_catalog.floor(pg_catalog.date_part('epoch', slot) * 1000)::bigint::text;
  run_id := pg_catalog.gen_random_uuid();
  schedule_run_id := pg_catalog.gen_random_uuid();
  INSERT INTO public.ai_task_runs (
    id, tenant_id, task_key, task_version, model_id, connection_id, idempotency_key,
    parameters, scope_type, scope_id, requested_by_user_account_id, owner_user_account_id
  ) VALUES (
    run_id, bomi.current_tenant_id(), schedule_row.task_key, schedule_row.task_version,
    schedule_row.model_id, model_row.connection_id, idempotency_key,
    schedule_row.parameters, schedule_row.scope_type, schedule_row.scope_id,
    bomi.current_user_account_id(), bomi.current_user_account_id()
  );

  next_run := CASE schedule_row.cadence
    WHEN 'daily' THEN schedule_row.next_run_at + interval '1 day'
    WHEN 'weekly' THEN schedule_row.next_run_at + interval '7 days'
    ELSE schedule_row.next_run_at + interval '1 month'
  END;
  IF slot >= schedule_row.next_run_at THEN
    next_run := CASE schedule_row.cadence
      WHEN 'daily' THEN slot + interval '1 day'
      WHEN 'weekly' THEN slot + interval '7 days'
      ELSE slot + interval '1 month'
    END;
  END IF;

  INSERT INTO public.ai_analysis_schedule_runs (
    id, tenant_id, schedule_id, task_run_id, scheduled_for, triggered_by_user_account_id
  ) VALUES (
    schedule_run_id, bomi.current_tenant_id(), target_schedule_id, run_id, slot,
    bomi.current_user_account_id()
  );
  UPDATE public.ai_analysis_schedules AS schedule
  SET last_run_at = now(),
      last_task_run_id = run_id,
      next_run_at = next_run,
      updated_at = now()
  WHERE schedule.tenant_id = bomi.current_tenant_id() AND schedule.id = target_schedule_id;
  PERFORM bomi.append_audit_event(
    bomi.current_tenant_id(), 'ai_analysis_schedule.run_queued', 'ai_analysis_schedule',
    target_schedule_id,
    jsonb_build_object('task_run_id', run_id, 'scheduled_for', slot, 'next_run_at', next_run)
  );
  RETURN run_id;
END
$$;

-- Worker-only operator scheduler boundary. When an operator explicitly enables
-- the schedule runner, it enqueues due active schedules as the schedule owner
-- inside bounded transactions. Per-schedule failures are returned as outcomes
-- so one blocked schedule cannot stop the batch. No network I/O occurs here.
CREATE OR REPLACE FUNCTION bomi.enqueue_due_ai_analysis_schedules(limit_count integer DEFAULT 10)
RETURNS TABLE (
  schedule_id uuid,
  task_run_id uuid,
  scheduled_for timestamptz,
  outcome text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  schedule_row record;
  run_uuid uuid;
BEGIN
  PERFORM bomi.require_ai_task_worker_caller();
  IF limit_count IS NULL OR limit_count < 1 OR limit_count > 50 THEN
    RAISE EXCEPTION 'scheduler batch limit is invalid' USING ERRCODE = '23514';
  END IF;
  FOR schedule_row IN
    SELECT s.id, s.tenant_id, s.owner_user_account_id, s.next_run_at
    FROM public.ai_analysis_schedules AS s
    WHERE s.status = 'active'
      AND s.next_run_at <= now()
    ORDER BY s.next_run_at, s.id
    LIMIT limit_count
    FOR UPDATE SKIP LOCKED
  LOOP
    BEGIN
      PERFORM pg_catalog.set_config('bomi.tenant_id', schedule_row.tenant_id::text, true);
      PERFORM pg_catalog.set_config('bomi.user_account_id', schedule_row.owner_user_account_id::text, true);
      run_uuid := bomi.run_ai_analysis_schedule(schedule_row.id, schedule_row.next_run_at);
      schedule_id := schedule_row.id;
      task_run_id := run_uuid;
      scheduled_for := schedule_row.next_run_at;
      outcome := 'queued';
      RETURN NEXT;
    EXCEPTION WHEN OTHERS THEN
      schedule_id := schedule_row.id;
      task_run_id := NULL;
      scheduled_for := schedule_row.next_run_at;
      outcome := CASE pg_catalog.sqlstate
        WHEN '42501' THEN 'denied'
        WHEN 'P0B01' THEN 'budget_blocked'
        WHEN '23505' THEN 'duplicate_slot'
        WHEN '23514' THEN 'invalid_state'
        ELSE 'failed'
      END;
      RETURN NEXT;
    END;
  END LOOP;
  RETURN;
END
$$;

CREATE OR REPLACE FUNCTION bomi.create_ai_finding_workflow_task(
  target_run_id uuid,
  target_finding_index integer,
  task_title text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  run_row record;
  review_row record;
  recommendation jsonb;
  cleaned_title text;
  new_task_id uuid;
  link_id uuid;
BEGIN
  IF bomi.current_user_account_id() IS NULL OR bomi.current_tenant_id() IS NULL
     OR NOT bomi.account_is_active_member(bomi.current_tenant_id(), bomi.current_user_account_id())
  THEN
    RAISE EXCEPTION 'ai workflow submission is not granted' USING ERRCODE = '42501';
  END IF;
  SELECT runs.* INTO run_row
  FROM public.ai_task_runs AS runs
  WHERE runs.tenant_id = bomi.current_tenant_id()
    AND runs.id = target_run_id;
  IF run_row.id IS NULL
     OR NOT bomi.current_actor_holds_ai_permission('ai.submit_workflow', run_row.scope_type, run_row.scope_id)
     OR NOT bomi.current_actor_holds_workflow_permission('workflow.submit', run_row.scope_type, run_row.scope_id)
  THEN
    RAISE EXCEPTION 'ai workflow submission is not granted' USING ERRCODE = '42501';
  END IF;
  IF run_row.status <> 'succeeded' OR run_row.output IS NULL THEN
    RAISE EXCEPTION 'only a successful AI analysis can be sent to workflow' USING ERRCODE = '23514';
  END IF;
  SELECT review.* INTO review_row
  FROM public.ai_task_run_reviews AS review
  WHERE review.tenant_id = bomi.current_tenant_id()
    AND review.run_id = target_run_id;
  IF review_row.id IS NULL OR review_row.decision NOT IN ('accepted', 'accepted_with_changes') THEN
    RAISE EXCEPTION 'an accepted human review is required before workflow submission' USING ERRCODE = '23514';
  END IF;
  IF target_finding_index IS NULL OR target_finding_index < 0
     OR target_finding_index >= pg_catalog.jsonb_array_length(COALESCE(run_row.output->'recommendations', '[]'::jsonb))
  THEN
    RAISE EXCEPTION 'finding index is out of range' USING ERRCODE = '23514';
  END IF;
  recommendation := run_row.output->'recommendations'->target_finding_index;
  IF recommendation IS NULL OR pg_catalog.jsonb_typeof(recommendation->'text') IS DISTINCT FROM 'string' THEN
    RAISE EXCEPTION 'finding recommendation text is unavailable' USING ERRCODE = '23514';
  END IF;
  cleaned_title := NULLIF(left(btrim(COALESCE(task_title, '')), 500), '');
  IF cleaned_title IS NULL THEN
    cleaned_title := left('Follow up AI finding: ' || (recommendation->>'text'), 500);
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.ai_finding_workflow_links AS existing
    WHERE existing.tenant_id = bomi.current_tenant_id()
      AND existing.run_id = target_run_id
      AND existing.finding_index = target_finding_index
  ) THEN
    RAISE EXCEPTION 'this finding was already sent to workflow' USING ERRCODE = '23505';
  END IF;
  INSERT INTO public.workflow_tasks (
    tenant_id, title, status, scope_type, scope_id, submitted_by, owner_user_account_id
  ) VALUES (
    bomi.current_tenant_id(), cleaned_title, 'submitted', run_row.scope_type,
    run_row.scope_id, bomi.current_user_account_id(), bomi.current_user_account_id()
  )
  RETURNING id INTO new_task_id;
  link_id := pg_catalog.gen_random_uuid();
  INSERT INTO public.ai_finding_workflow_links (
    id, tenant_id, run_id, review_id, workflow_task_id, finding_index, finding_text,
    scope_type, scope_id, submitted_by_user_account_id
  ) VALUES (
    link_id, bomi.current_tenant_id(), target_run_id, review_row.id, new_task_id,
    target_finding_index, recommendation->>'text', run_row.scope_type, run_row.scope_id,
    bomi.current_user_account_id()
  );
  PERFORM bomi.append_audit_event(
    bomi.current_tenant_id(), 'ai_finding_workflow.submitted', 'ai_task_run', target_run_id,
    jsonb_build_object('workflow_task_id', new_task_id, 'link_id', link_id,
                       'finding_index', target_finding_index)
  );
  RETURN pg_catalog.jsonb_build_object(
    'workflow_task_id', new_task_id,
    'link_id', link_id
  );
END
$$;

-- Extend create_ai_task_run with exact-node budget enforcement before queueing.
CREATE OR REPLACE FUNCTION bomi.create_ai_task_run(
  requested_task_key text,
  requested_task_version integer,
  target_model_id uuid,
  requested_idempotency_key text,
  requested_parameters jsonb,
  expected_scope_type text,
  expected_scope_id uuid
)
RETURNS TABLE (run_id uuid, was_created boolean, run_status text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  model_row record;
  new_id uuid;
  existing_row record;
  clean_parameters jsonb;
BEGIN
  IF bomi.current_user_account_id() IS NULL
     OR bomi.current_tenant_id() IS NULL
     OR NOT bomi.account_is_active_member(bomi.current_tenant_id(), bomi.current_user_account_id())
     OR NOT bomi.organisation_scope_exists(bomi.current_tenant_id(), expected_scope_type, expected_scope_id)
     OR NOT bomi.current_actor_holds_ai_permission('ai.run_task', expected_scope_type, expected_scope_id)
  THEN
    RAISE EXCEPTION 'ai task execution is not granted' USING ERRCODE = '42501';
  END IF;
  IF requested_task_key IS NULL
     OR requested_task_key NOT IN ('inventory', 'product_performance', 'procurement', 'operations', 'finance')
  THEN
    RAISE EXCEPTION 'task key is not recognised' USING ERRCODE = '23514';
  END IF;
  IF requested_task_version IS NULL OR requested_task_version <> 1 THEN
    RAISE EXCEPTION 'task version is not available' USING ERRCODE = '23514';
  END IF;
  IF (requested_task_key = 'product_performance' AND expected_scope_type <> 'business')
     OR expected_scope_type NOT IN ('legal_entity', 'business', 'brand', 'branch', 'location')
  THEN
    RAISE EXCEPTION 'task is not available at this node' USING ERRCODE = '23514';
  END IF;
  IF NOT bomi.ai_task_actor_has_module_permission(requested_task_key, expected_scope_type, expected_scope_id) THEN
    RAISE EXCEPTION 'task module permission is not granted' USING ERRCODE = '42501';
  END IF;
  IF requested_idempotency_key IS NULL
     OR requested_idempotency_key !~ '^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$'
  THEN
    RAISE EXCEPTION 'idempotency key is invalid' USING ERRCODE = '23514';
  END IF;
  IF requested_parameters IS NULL OR pg_catalog.jsonb_typeof(requested_parameters) <> 'object' THEN
    RAISE EXCEPTION 'task parameters are invalid' USING ERRCODE = '23514';
  END IF;
  IF requested_parameters - ARRAY['periodDays', 'maxRecords', 'focus'] <> '{}'::jsonb THEN
    RAISE EXCEPTION 'task parameters contain unsupported fields' USING ERRCODE = '23514';
  END IF;
  IF requested_parameters ? 'periodDays'
     AND (pg_catalog.jsonb_typeof(requested_parameters->'periodDays') <> 'number'
          OR COALESCE(requested_parameters->>'periodDays', '') !~ '^[0-9]{1,4}$')
  THEN
    RAISE EXCEPTION 'task period is invalid' USING ERRCODE = '23514';
  END IF;
  IF requested_parameters ? 'maxRecords'
     AND (pg_catalog.jsonb_typeof(requested_parameters->'maxRecords') <> 'number'
          OR COALESCE(requested_parameters->>'maxRecords', '') !~ '^[0-9]{1,3}$')
  THEN
    RAISE EXCEPTION 'task record limit is invalid' USING ERRCODE = '23514';
  END IF;
  clean_parameters := pg_catalog.jsonb_build_object(
    'periodDays', COALESCE((requested_parameters->>'periodDays')::int, 30),
    'maxRecords', COALESCE((requested_parameters->>'maxRecords')::int, 25)
  );
  IF requested_parameters ? 'focus' THEN
    IF pg_catalog.jsonb_typeof(requested_parameters->'focus') <> 'string'
       OR length(btrim(COALESCE(requested_parameters->>'focus', ''))) < 1
       OR length(btrim(requested_parameters->>'focus')) > 1000
    THEN
      RAISE EXCEPTION 'task focus is invalid' USING ERRCODE = '23514';
    END IF;
    clean_parameters := clean_parameters
      || pg_catalog.jsonb_build_object('focus', btrim(requested_parameters->>'focus'));
  END IF;
  IF (clean_parameters->>'periodDays')::int < 1 OR (clean_parameters->>'periodDays')::int > 365
     OR (clean_parameters->>'maxRecords')::int < 1 OR (clean_parameters->>'maxRecords')::int > 50
  THEN
    RAISE EXCEPTION 'task parameters are out of range' USING ERRCODE = '23514';
  END IF;

  SELECT model.id, model.connection_id, model.status, model.scope_type, model.scope_id,
         model.capabilities, connection.status AS connection_status
  INTO model_row
  FROM public.ai_executable_models AS model
  JOIN public.ai_provider_connections AS connection
    ON connection.tenant_id = model.tenant_id AND connection.id = model.connection_id
  WHERE model.tenant_id = bomi.current_tenant_id()
    AND model.id = target_model_id
    AND model.scope_type = expected_scope_type
    AND model.scope_id = expected_scope_id;
  IF model_row.id IS NULL OR model_row.status <> 'active' OR model_row.connection_status <> 'active'
     OR NOT ('structured_output' = ANY(model_row.capabilities))
     OR NOT ('analysis' = ANY(model_row.capabilities))
     OR NOT ('citations' = ANY(model_row.capabilities))
  THEN
    RAISE EXCEPTION 'executable model is not available at this node' USING ERRCODE = '23514';
  END IF;

  PERFORM bomi.assert_ai_usage_budget_available(expected_scope_type, expected_scope_id);

  new_id := pg_catalog.gen_random_uuid();
  INSERT INTO public.ai_task_runs (
    id, tenant_id, task_key, task_version, model_id, connection_id, idempotency_key,
    parameters, scope_type, scope_id, requested_by_user_account_id, owner_user_account_id
  ) VALUES (
    new_id, bomi.current_tenant_id(), requested_task_key, requested_task_version,
    target_model_id, model_row.connection_id, requested_idempotency_key, clean_parameters,
    expected_scope_type, expected_scope_id, bomi.current_user_account_id(),
    bomi.current_user_account_id()
  )
  ON CONFLICT (tenant_id, requested_by_user_account_id, scope_type, scope_id, idempotency_key)
  DO NOTHING
  RETURNING public.ai_task_runs.id INTO new_id;

  IF new_id IS NOT NULL THEN
    PERFORM bomi.append_audit_event(
      bomi.current_tenant_id(), 'ai_task_run.queued', 'ai_task_run', new_id,
      jsonb_build_object('task_key', requested_task_key, 'model_id', target_model_id,
                         'scope_type', expected_scope_type, 'scope_id', expected_scope_id)
    );
    run_id := new_id;
    was_created := true;
    run_status := 'queued';
    RETURN NEXT;
    RETURN;
  END IF;

  SELECT runs.* INTO existing_row
  FROM public.ai_task_runs AS runs
  WHERE runs.tenant_id = bomi.current_tenant_id()
    AND runs.requested_by_user_account_id = bomi.current_user_account_id()
    AND runs.scope_type = expected_scope_type
    AND runs.scope_id = expected_scope_id
    AND runs.idempotency_key = requested_idempotency_key;
  IF existing_row.id IS NULL THEN
    RAISE EXCEPTION 'idempotent task run was not found' USING ERRCODE = '42501';
  END IF;
  IF existing_row.task_key IS DISTINCT FROM requested_task_key
     OR existing_row.task_version IS DISTINCT FROM requested_task_version
     OR existing_row.model_id IS DISTINCT FROM target_model_id
     OR existing_row.parameters IS DISTINCT FROM clean_parameters
  THEN
    RAISE EXCEPTION 'idempotency key was already used for a different task request' USING ERRCODE = '23505';
  END IF;
  run_id := existing_row.id;
  was_created := false;
  run_status := existing_row.status;
  RETURN NEXT;
END
$$;

-- Safe, permission-filtered usage and budget progress readers. These return
-- aggregates only (no run output or prompts) and are the API boundary for
-- ai.view_usage, which deliberately does not grant raw task-run read access.
CREATE OR REPLACE FUNCTION bomi.read_ai_usage_summary(
  target_scope_type text,
  target_scope_id uuid
)
RETURNS TABLE (
  task_key text,
  scope_type text,
  scope_id uuid,
  model_id uuid,
  model_display_name text,
  model_key text,
  provider_key text,
  connection_name text,
  provider_attempts integer,
  input_tokens bigint,
  output_tokens bigint,
  cached_input_tokens bigint,
  total_tokens bigint,
  estimated_cost_usd numeric,
  provider_reported_cost_usd numeric
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
BEGIN
  IF bomi.current_user_account_id() IS NULL OR bomi.current_tenant_id() IS NULL
     OR NOT bomi.account_is_active_member(bomi.current_tenant_id(), bomi.current_user_account_id())
  THEN
    RAISE EXCEPTION 'ai usage access is not granted' USING ERRCODE = '42501';
  END IF;
  IF target_scope_type IS NOT NULL OR target_scope_id IS NOT NULL THEN
    IF target_scope_type IS NULL OR target_scope_id IS NULL
       OR NOT (
         bomi.current_actor_holds_ai_permission('ai.view_usage', target_scope_type, target_scope_id)
         OR bomi.current_actor_holds_ai_permission('ai.manage_budgets', target_scope_type, target_scope_id)
         OR bomi.current_actor_holds_ai_permission('ai.run_task', target_scope_type, target_scope_id)
         OR bomi.current_actor_holds_ai_permission('ai.review_output', target_scope_type, target_scope_id)
         OR bomi.current_actor_holds_ai_permission('ai.read', target_scope_type, target_scope_id)
       )
    THEN
      RAISE EXCEPTION 'ai usage access is not granted' USING ERRCODE = '42501';
    END IF;
  ELSE
    IF NOT EXISTS (
      SELECT 1 FROM public.ai_permission_grants AS g
      JOIN public.permissions AS p ON p.id = g.permission_id
      WHERE g.tenant_id = bomi.current_tenant_id()
        AND g.actor_user_account_id = bomi.current_user_account_id()
        AND g.status = 'active'
        AND p.code IN ('ai.view_usage', 'ai.manage_budgets', 'ai.run_task', 'ai.review_output', 'ai.read')
    ) THEN
      RAISE EXCEPTION 'ai usage access is not granted' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN QUERY
  SELECT attempts_run.task_key,
         attempts_run.scope_type,
         attempts_run.scope_id,
         attempts_run.model_id,
         attempts_run.model_display_name,
         attempts_run.model_key,
         attempts_run.provider_key,
         attempts_run.connection_name,
         attempts_run.provider_attempts::int,
         attempts_run.input_tokens,
         attempts_run.output_tokens,
         attempts_run.cached_input_tokens,
         attempts_run.total_tokens,
         attempts_run.estimated_cost_usd,
         attempts_run.provider_reported_cost_usd
  FROM (
    SELECT runs.task_key, runs.scope_type, runs.scope_id, runs.model_id,
           model.display_name AS model_display_name, model.model_key,
           connection.provider_key, connection.name AS connection_name,
           count(*) AS provider_attempts,
           COALESCE(SUM(attempts.input_tokens), 0)::bigint AS input_tokens,
           COALESCE(SUM(attempts.output_tokens), 0)::bigint AS output_tokens,
           COALESCE(SUM(attempts.cached_input_tokens), 0)::bigint AS cached_input_tokens,
           COALESCE(SUM(attempts.total_tokens), 0)::bigint AS total_tokens,
           COALESCE(SUM(attempts.estimated_cost_usd), 0)::numeric(18, 8) AS estimated_cost_usd,
           COALESCE(SUM(attempts.provider_reported_cost_usd), 0)::numeric(18, 8) AS provider_reported_cost_usd
    FROM public.ai_task_run_attempts AS attempts
    JOIN public.ai_task_runs AS runs
      ON runs.tenant_id = attempts.tenant_id AND runs.id = attempts.run_id
    LEFT JOIN public.ai_executable_models AS model
      ON model.tenant_id = runs.tenant_id AND model.id = runs.model_id
    LEFT JOIN public.ai_provider_connections AS connection
      ON connection.tenant_id = runs.tenant_id AND connection.id = runs.connection_id
    WHERE attempts.tenant_id = bomi.current_tenant_id()
      AND (target_scope_type IS NULL OR (runs.scope_type = target_scope_type AND runs.scope_id = target_scope_id))
    GROUP BY runs.task_key, runs.scope_type, runs.scope_id, runs.model_id,
             model.display_name, model.model_key, connection.provider_key, connection.name
  ) AS attempts_run
  ORDER BY attempts_run.estimated_cost_usd DESC, attempts_run.task_key;
END
$$;

CREATE OR REPLACE FUNCTION bomi.list_ai_usage_budget_progress(
  target_scope_type text,
  target_scope_id uuid
)
RETURNS TABLE (
  id uuid,
  name text,
  scope_type text,
  scope_id uuid,
  monthly_limit_usd numeric,
  warning_threshold_percent integer,
  enforcement_mode text,
  status text,
  owner_user_account_id uuid,
  created_at timestamptz,
  updated_at timestamptz,
  month_spent_usd numeric,
  month_run_count bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
BEGIN
  IF bomi.current_user_account_id() IS NULL OR bomi.current_tenant_id() IS NULL
     OR NOT bomi.account_is_active_member(bomi.current_tenant_id(), bomi.current_user_account_id())
  THEN
    RAISE EXCEPTION 'ai budget access is not granted' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  SELECT budget.id, budget.name, budget.scope_type, budget.scope_id,
         budget.monthly_limit_usd, budget.warning_threshold_percent,
         budget.enforcement_mode, budget.status, budget.owner_user_account_id,
         budget.created_at, budget.updated_at,
         COALESCE(spend.month_spent_usd, 0)::numeric(18, 8) AS month_spent_usd,
         COALESCE(spend.month_run_count, 0)::bigint AS month_run_count
  FROM public.ai_usage_budgets AS budget
  LEFT JOIN LATERAL (
    SELECT COALESCE(SUM(attempts.estimated_cost_usd), 0)::numeric(18, 8) AS month_spent_usd,
           count(DISTINCT attempts.run_id)::bigint AS month_run_count
    FROM public.ai_task_run_attempts AS attempts
    JOIN public.ai_task_runs AS runs
      ON runs.tenant_id = attempts.tenant_id AND runs.id = attempts.run_id
    WHERE attempts.tenant_id = budget.tenant_id
      AND runs.scope_type = budget.scope_type
      AND runs.scope_id = budget.scope_id
      AND attempts.started_at >= pg_catalog.date_trunc('month', pg_catalog.now())
  ) AS spend ON true
  WHERE budget.tenant_id = bomi.current_tenant_id()
    AND (target_scope_type IS NULL OR (budget.scope_type = target_scope_type AND budget.scope_id = target_scope_id))
    AND (
      bomi.current_actor_holds_ai_permission('ai.manage_budgets', budget.scope_type, budget.scope_id)
      OR bomi.current_actor_holds_ai_permission('ai.view_usage', budget.scope_type, budget.scope_id)
      OR bomi.current_actor_holds_ai_permission('ai.read', budget.scope_type, budget.scope_id)
    )
  ORDER BY budget.scope_type, budget.scope_id, budget.created_at;
END
$$;

-- Ownership: all new tables and functions belong to the dedicated NOLOGIN
-- BYPASSRLS AI infrastructure owner, matching migration 0074.
ALTER TABLE public.ai_provider_connection_tests OWNER TO bomi_ai_task_worker_owner;
ALTER TABLE public.ai_default_models OWNER TO bomi_ai_task_worker_owner;
ALTER TABLE public.ai_usage_budgets OWNER TO bomi_ai_task_worker_owner;
ALTER TABLE public.ai_analysis_schedules OWNER TO bomi_ai_task_worker_owner;
ALTER TABLE public.ai_analysis_schedule_runs OWNER TO bomi_ai_task_worker_owner;
ALTER TABLE public.ai_finding_workflow_links OWNER TO bomi_ai_task_worker_owner;

ALTER FUNCTION bomi.reject_invalid_ai_permission() OWNER TO bomi_ai_task_worker_owner;
ALTER FUNCTION bomi.assert_ai_usage_budget_available(text, uuid) OWNER TO bomi_ai_task_worker_owner;
ALTER FUNCTION bomi.set_ai_default_model(uuid) OWNER TO bomi_ai_task_worker_owner;
ALTER FUNCTION bomi.record_ai_provider_connection_test(uuid, uuid, text, integer, text) OWNER TO bomi_ai_task_worker_owner;
ALTER FUNCTION bomi.read_ai_connection_test_target(uuid, uuid) OWNER TO bomi_ai_task_worker_owner;
ALTER FUNCTION bomi.create_ai_usage_budget(uuid, text, text, uuid, numeric, integer, text) OWNER TO bomi_ai_task_worker_owner;
ALTER FUNCTION bomi.update_ai_usage_budget(uuid, text, numeric, integer, text) OWNER TO bomi_ai_task_worker_owner;
ALTER FUNCTION bomi.create_ai_analysis_schedule(uuid, text, text, uuid, text, uuid, jsonb, text, timestamptz) OWNER TO bomi_ai_task_worker_owner;
ALTER FUNCTION bomi.update_ai_analysis_schedule_status(uuid, text) OWNER TO bomi_ai_task_worker_owner;
ALTER FUNCTION bomi.run_ai_analysis_schedule(uuid, timestamptz) OWNER TO bomi_ai_task_worker_owner;
ALTER FUNCTION bomi.enqueue_due_ai_analysis_schedules(integer) OWNER TO bomi_ai_task_worker_owner;
ALTER FUNCTION bomi.create_ai_finding_workflow_task(uuid, integer, text) OWNER TO bomi_ai_task_worker_owner;
ALTER FUNCTION bomi.create_ai_task_run(text, integer, uuid, text, jsonb, text, uuid) OWNER TO bomi_ai_task_worker_owner;
ALTER FUNCTION bomi.read_ai_usage_summary(text, uuid) OWNER TO bomi_ai_task_worker_owner;
ALTER FUNCTION bomi.list_ai_usage_budget_progress(text, uuid) OWNER TO bomi_ai_task_worker_owner;

-- The owner needs narrow access to the existing workflow tables to create an
-- ordinary submitted task and to check workflow.submit. It receives no UPDATE or
-- DELETE privilege on workflow tasks; approval remains a separate decision row.
GRANT SELECT, INSERT ON TABLE public.workflow_tasks TO bomi_ai_task_worker_owner;
GRANT SELECT ON TABLE public.workflow_permission_grants TO bomi_ai_task_worker_owner;
GRANT EXECUTE ON FUNCTION bomi.current_actor_holds_workflow_permission(text, text, uuid) TO bomi_ai_task_worker_owner;

-- Revoke new tables from API/worker roles; API gets explicit safe columns only.
REVOKE ALL ON TABLE
  public.ai_provider_connection_tests,
  public.ai_default_models,
  public.ai_usage_budgets,
  public.ai_analysis_schedules,
  public.ai_analysis_schedule_runs,
  public.ai_finding_workflow_links
FROM PUBLIC, bomi_app, bomi_ai_task_worker;

DO $revoke_new_governance_tables$
DECLARE
  role_name text;
BEGIN
  FOREACH role_name IN ARRAY ARRAY[
    'bomi_login', 'bomi_payment_webhook', 'bomi_notification_worker',
    'bomi_ai_task_worker_login', 'anon', 'authenticated', 'service_role', 'authenticator'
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
$revoke_new_governance_tables$;

REVOKE ALL ON FUNCTION bomi.reject_invalid_ai_permission() FROM PUBLIC, bomi_app, bomi_ai_task_worker;
REVOKE ALL ON FUNCTION bomi.assert_ai_usage_budget_available(text, uuid) FROM PUBLIC, bomi_app, bomi_ai_task_worker;
REVOKE ALL ON FUNCTION bomi.set_ai_default_model(uuid) FROM PUBLIC, bomi_ai_task_worker;
REVOKE ALL ON FUNCTION bomi.record_ai_provider_connection_test(uuid, uuid, text, integer, text) FROM PUBLIC, bomi_ai_task_worker;
REVOKE ALL ON FUNCTION bomi.read_ai_connection_test_target(uuid, uuid) FROM PUBLIC, bomi_app;
REVOKE ALL ON FUNCTION bomi.create_ai_usage_budget(uuid, text, text, uuid, numeric, integer, text) FROM PUBLIC, bomi_ai_task_worker;
REVOKE ALL ON FUNCTION bomi.update_ai_usage_budget(uuid, text, numeric, integer, text) FROM PUBLIC, bomi_ai_task_worker;
REVOKE ALL ON FUNCTION bomi.create_ai_analysis_schedule(uuid, text, text, uuid, text, uuid, jsonb, text, timestamptz) FROM PUBLIC, bomi_ai_task_worker;
REVOKE ALL ON FUNCTION bomi.update_ai_analysis_schedule_status(uuid, text) FROM PUBLIC, bomi_ai_task_worker;
REVOKE ALL ON FUNCTION bomi.run_ai_analysis_schedule(uuid, timestamptz) FROM PUBLIC, bomi_ai_task_worker;
REVOKE ALL ON FUNCTION bomi.enqueue_due_ai_analysis_schedules(integer) FROM PUBLIC, bomi_app;
REVOKE ALL ON FUNCTION bomi.create_ai_finding_workflow_task(uuid, integer, text) FROM PUBLIC, bomi_ai_task_worker;
REVOKE ALL ON FUNCTION bomi.read_ai_usage_summary(text, uuid) FROM PUBLIC, bomi_ai_task_worker;
REVOKE ALL ON FUNCTION bomi.list_ai_usage_budget_progress(text, uuid) FROM PUBLIC, bomi_ai_task_worker;

GRANT EXECUTE ON FUNCTION bomi.set_ai_default_model(uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.record_ai_provider_connection_test(uuid, uuid, text, integer, text) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.read_ai_connection_test_target(uuid, uuid) TO bomi_ai_task_worker;
GRANT EXECUTE ON FUNCTION bomi.create_ai_usage_budget(uuid, text, text, uuid, numeric, integer, text) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.update_ai_usage_budget(uuid, text, numeric, integer, text) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.create_ai_analysis_schedule(uuid, text, text, uuid, text, uuid, jsonb, text, timestamptz) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.update_ai_analysis_schedule_status(uuid, text) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.run_ai_analysis_schedule(uuid, timestamptz) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.enqueue_due_ai_analysis_schedules(integer) TO bomi_ai_task_worker;
GRANT EXECUTE ON FUNCTION bomi.create_ai_finding_workflow_task(uuid, integer, text) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.read_ai_usage_summary(text, uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.list_ai_usage_budget_progress(text, uuid) TO bomi_app;
