-- BOMI AI provider-independent infrastructure (prepared, unapplied).
-- Adds executable provider connections/models separate from label-only ai_model_versions,
-- encrypted credentials held in a deny-all table, reusable task runs with durable leases,
-- idempotency, cancellation, citations, usage/cost capture and human review.
--
-- This migration does not configure a provider, grant production permissions, or contact
-- any provider. Apply only after separate owner approval and after the matching
-- database/policies/038_ai_provider_infrastructure_rls.sql file is reviewed.
--
-- Roles:
--   bomi_ai_task_worker_owner - NOLOGIN BYPASSRLS owner of the SECURITY DEFINER API and
--                               worker functions and of the write-guard trigger.
--   bomi_ai_task_worker       - NOLOGIN function-only caller group for worker RPCs.
--   bomi_ai_task_worker_login - optional operator-provisioned LOGIN role; must be a member
--                               of bomi_ai_task_worker only. Never created here.
--
-- All app RPCs are executable only by bomi_app. All worker/lease RPCs are executable only
-- by bomi_ai_task_worker. Direct table DML is refused by an owner-role trigger with no
-- caller-settable GUC bypass.

DO $roles$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'bomi_ai_task_worker_owner') THEN
    CREATE ROLE bomi_ai_task_worker_owner
      NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT BYPASSRLS;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'bomi_ai_task_worker') THEN
    CREATE ROLE bomi_ai_task_worker
      NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
  END IF;
END
$roles$;

DO $validate_role_attributes$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_roles
     WHERE rolname = 'bomi_ai_task_worker_owner'
       AND NOT (
         rolcanlogin = false AND rolsuper = false AND rolcreatedb = false
         AND rolcreaterole = false AND rolinherit = false AND rolbypassrls = true
       )
  ) THEN
    RAISE EXCEPTION 'bomi_ai_task_worker_owner must be NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT BYPASSRLS'
      USING ERRCODE = '42501';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_roles
     WHERE rolname = 'bomi_ai_task_worker'
       AND NOT (
         rolcanlogin = false AND rolsuper = false AND rolcreatedb = false
         AND rolcreaterole = false AND rolinherit = false AND rolbypassrls = false
       )
  ) THEN
    RAISE EXCEPTION 'bomi_ai_task_worker must be NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS'
      USING ERRCODE = '42501';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_roles
     WHERE rolname = 'bomi_ai_task_worker_login'
       AND NOT (
         rolcanlogin = true AND rolsuper = false AND rolcreatedb = false
         AND rolcreaterole = false AND rolinherit = false AND rolbypassrls = false
         AND rolreplication = false
       )
  ) THEN
    RAISE EXCEPTION 'bomi_ai_task_worker_login must be LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS NOREPLICATION'
      USING ERRCODE = '42501';
  END IF;
  IF EXISTS (
    SELECT 1
      FROM pg_catalog.pg_auth_members AS membership
      JOIN pg_catalog.pg_roles AS member_role ON member_role.oid = membership.member
      JOIN pg_catalog.pg_roles AS granted_role ON granted_role.oid = membership.roleid
     WHERE member_role.rolname = 'bomi_ai_task_worker_login'
       AND granted_role.rolname <> 'bomi_ai_task_worker'
  ) THEN
    RAISE EXCEPTION 'bomi_ai_task_worker_login must be a member of bomi_ai_task_worker only'
      USING ERRCODE = '42501';
  END IF;
END
$validate_role_attributes$;

DO $revoke_memberships$
DECLARE
  role_name text;
BEGIN
  FOREACH role_name IN ARRAY ARRAY[
    'bomi_app', 'bomi_login', 'bomi_payment_webhook', 'bomi_notification_worker',
    'anon', 'authenticated', 'service_role', 'authenticator'
  ] LOOP
    IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = role_name) THEN
      EXECUTE pg_catalog.format('REVOKE bomi_ai_task_worker FROM %I', role_name);
      EXECUTE pg_catalog.format('REVOKE bomi_ai_task_worker_owner FROM %I', role_name);
    END IF;
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'bomi_ai_task_worker_login') THEN
    EXECUTE 'REVOKE bomi_ai_task_worker_owner FROM bomi_ai_task_worker_login';
    EXECUTE 'GRANT bomi_ai_task_worker TO bomi_ai_task_worker_login';
  END IF;
END
$revoke_memberships$;
REVOKE bomi_ai_task_worker_owner FROM bomi_ai_task_worker;

REVOKE ALL ON SCHEMA bomi FROM bomi_ai_task_worker_owner, bomi_ai_task_worker;
REVOKE ALL ON SCHEMA public FROM bomi_ai_task_worker_owner, bomi_ai_task_worker;
GRANT USAGE ON SCHEMA bomi TO bomi_ai_task_worker_owner, bomi_ai_task_worker;
GRANT USAGE ON SCHEMA public TO bomi_ai_task_worker_owner;
GRANT USAGE ON SCHEMA public TO bomi_ai_task_worker;

INSERT INTO permissions (id, code, name, duty_scope, description) VALUES
  ('11111111-1111-4111-8111-111111111199', 'ai.manage_providers', 'Manage AI provider connections', 'shared', 'Create, rotate credentials for and revoke business-owned AI provider connections at one organisational node. Platform-managed connections are refused; credentials are never readable through the API.'),
  ('11111111-1111-4111-8111-111111111200', 'ai.run_task', 'Run reusable AI analysis tasks', 'shared', 'Request, view and cancel reusable AI analysis task runs at one organisational node. Running a task does not perform operational actions.');

-- Extend the existing AI permission guard so the two new AI permissions can be granted.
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
    'ai.run_task'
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

CREATE TABLE ai_provider_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  provider_key text NOT NULL CHECK (provider_key IN ('openrouter', 'groq', 'openai_compatible')),
  ownership text NOT NULL CHECK (ownership IN ('business_owned', 'platform_managed')),
  endpoint_url text NOT NULL CHECK (endpoint_url LIKE 'https://%' AND position('@' IN endpoint_url) = 0),
  model_allowlist text[] NOT NULL CHECK (cardinality(model_allowlist) >= 1),
  network_settings jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (pg_catalog.jsonb_typeof(network_settings) = 'object'),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  UNIQUE (tenant_id, id)
);

COMMENT ON TABLE ai_provider_connections IS
  'An executable AI provider connection at one organisational node. It is separate from label-only ai_model_versions. Credentials are stored only in ai_provider_credentials and are never read by bomi_app.';

CREATE TABLE ai_provider_credentials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  connection_id uuid NOT NULL,
  ciphertext text NOT NULL CHECK (length(ciphertext) > 0),
  iv text NOT NULL CHECK (length(iv) > 0),
  tag text NOT NULL CHECK (length(tag) > 0),
  key_version integer NOT NULL CHECK (key_version > 0),
  fingerprint text NOT NULL CHECK (length(fingerprint) = 16),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'retired', 'revoked')),
  created_at timestamptz NOT NULL DEFAULT now(),
  rotated_at timestamptz,
  revoked_at timestamptz,
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, connection_id) REFERENCES ai_provider_connections (tenant_id, id)
);

CREATE UNIQUE INDEX ai_provider_credentials_one_active_uidx
  ON ai_provider_credentials (tenant_id, connection_id)
  WHERE status = 'active';

COMMENT ON TABLE ai_provider_credentials IS
  'AES-256-GCM encrypted AI provider credentials. Deny-all RLS; no bomi_app grant. Only SECURITY DEFINER functions read metadata/ciphertext and only the server decrypts with dedicated AI_CREDENTIAL_* keys.';

CREATE TABLE ai_executable_models (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  connection_id uuid NOT NULL,
  model_key text NOT NULL CHECK (length(btrim(model_key)) > 0),
  display_name text NOT NULL CHECK (length(btrim(display_name)) > 0),
  capabilities text[] NOT NULL CHECK (
    cardinality(capabilities) >= 1
    AND capabilities <@ ARRAY['structured_output', 'analysis', 'citations', 'long_context']::text[]
  ),
  context_window_tokens integer NOT NULL CHECK (context_window_tokens >= 1024),
  max_output_tokens integer NOT NULL CHECK (max_output_tokens > 0 AND max_output_tokens <= context_window_tokens),
  input_cost_per_million_usd numeric(14, 6) NOT NULL CHECK (input_cost_per_million_usd >= 0),
  output_cost_per_million_usd numeric(14, 6) NOT NULL CHECK (output_cost_per_million_usd >= 0),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, connection_id, model_key),
  FOREIGN KEY (tenant_id, connection_id) REFERENCES ai_provider_connections (tenant_id, id)
);

COMMENT ON TABLE ai_executable_models IS
  'An executable model key on one provider connection, with allowlisted capabilities and unit prices. Not a credential. Only models whose key is on the connection allowlist can be routed.';

CREATE TABLE ai_task_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  task_key text NOT NULL CHECK (task_key IN ('inventory', 'product_performance', 'procurement', 'operations', 'finance')),
  task_version integer NOT NULL DEFAULT 1 CHECK (task_version > 0),
  model_id uuid NOT NULL,
  connection_id uuid NOT NULL,
  idempotency_key text NOT NULL CHECK (length(idempotency_key) >= 8 AND length(idempotency_key) <= 128),
  parameters jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (pg_catalog.jsonb_typeof(parameters) = 'object'),
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'running', 'succeeded', 'failed', 'cancelled')),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  requested_by_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  attempt integer NOT NULL DEFAULT 0 CHECK (attempt >= 0),
  max_attempts integer NOT NULL DEFAULT 3 CHECK (max_attempts >= 1 AND max_attempts <= 10),
  available_at timestamptz NOT NULL DEFAULT now(),
  lease_owner text,
  lease_token uuid,
  lease_expires_at timestamptz,
  cancel_requested_at timestamptz,
  cancel_requested_by uuid REFERENCES user_accounts (id),
  started_at timestamptz,
  completed_at timestamptz,
  error_code text,
  error_retryable boolean,
  provider_request_id text,
  input_tokens integer CHECK (input_tokens IS NULL OR input_tokens >= 0),
  output_tokens integer CHECK (output_tokens IS NULL OR output_tokens >= 0),
  cached_input_tokens integer CHECK (cached_input_tokens IS NULL OR cached_input_tokens >= 0),
  total_tokens integer CHECK (total_tokens IS NULL OR total_tokens >= 0),
  estimated_cost_usd numeric(18, 8) CHECK (estimated_cost_usd IS NULL OR estimated_cost_usd >= 0),
  provider_reported_cost_usd numeric(18, 8) CHECK (provider_reported_cost_usd IS NULL OR provider_reported_cost_usd >= 0),
  output jsonb CHECK (output IS NULL OR pg_catalog.jsonb_typeof(output) = 'object'),
  context_manifest jsonb CHECK (context_manifest IS NULL OR pg_catalog.jsonb_typeof(context_manifest) = 'object'),
  estimated_cost_status text CHECK (estimated_cost_status IS NULL OR estimated_cost_status IN ('complete', 'incomplete', 'unavailable')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, model_id) REFERENCES ai_executable_models (tenant_id, id),
  FOREIGN KEY (tenant_id, connection_id) REFERENCES ai_provider_connections (tenant_id, id)
);

CREATE UNIQUE INDEX ai_task_runs_idempotency_uidx
  ON ai_task_runs (tenant_id, requested_by_user_account_id, scope_type, scope_id, idempotency_key);

CREATE INDEX ai_task_runs_claim_idx
  ON ai_task_runs (status, available_at, lease_expires_at);

CREATE INDEX ai_task_runs_scope_idx
  ON ai_task_runs (tenant_id, scope_type, scope_id, created_at DESC);

COMMENT ON TABLE ai_task_runs IS
  'Durable reusable analysis task run. Queued/running runs are leased with a fencing token. AI output is labelled AI-generated and never applied to operational records.';

CREATE TABLE ai_task_run_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  run_id uuid NOT NULL,
  attempt_number integer NOT NULL CHECK (attempt_number > 0),
  status text NOT NULL CHECK (status IN ('succeeded', 'failed', 'cancelled')),
  error_code text,
  retryable boolean,
  provider_request_id text,
  input_tokens integer CHECK (input_tokens IS NULL OR input_tokens >= 0),
  output_tokens integer CHECK (output_tokens IS NULL OR output_tokens >= 0),
  cached_input_tokens integer CHECK (cached_input_tokens IS NULL OR cached_input_tokens >= 0),
  total_tokens integer CHECK (total_tokens IS NULL OR total_tokens >= 0),
  estimated_cost_usd numeric(18, 8) CHECK (estimated_cost_usd IS NULL OR estimated_cost_usd >= 0),
  provider_reported_cost_usd numeric(18, 8) CHECK (provider_reported_cost_usd IS NULL OR provider_reported_cost_usd >= 0),
  estimated_cost_status text CHECK (estimated_cost_status IS NULL OR estimated_cost_status IN ('complete', 'incomplete', 'unavailable')),
  context_manifest jsonb CHECK (context_manifest IS NULL OR pg_catalog.jsonb_typeof(context_manifest) = 'object'),
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  UNIQUE (tenant_id, run_id, attempt_number),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, run_id) REFERENCES ai_task_runs (tenant_id, id)
);

COMMENT ON TABLE ai_task_run_attempts IS
  'Per-attempt lifecycle, error classification and token/cost capture. Provider error bodies and credentials are never stored.';

CREATE TABLE ai_task_run_citations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  run_id uuid NOT NULL,
  citation_id uuid NOT NULL,
  source_module text NOT NULL CHECK (length(btrim(source_module)) > 0),
  source_kind text NOT NULL CHECK (length(btrim(source_kind)) > 0),
  source_table text NOT NULL CHECK (length(btrim(source_table)) > 0),
  source_id uuid NOT NULL,
  record jsonb NOT NULL CHECK (pg_catalog.jsonb_typeof(record) = 'object'),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, run_id, citation_id),
  FOREIGN KEY (tenant_id, run_id) REFERENCES ai_task_runs (tenant_id, id)
);

COMMENT ON TABLE ai_task_run_citations IS
  'The minimised, authorised records actually supplied for a successful task run. Every AI statement must cite one of these supplied citation ids.';

CREATE TABLE ai_task_run_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  run_id uuid NOT NULL,
  decision text NOT NULL CHECK (decision IN ('accepted', 'accepted_with_changes', 'rejected')),
  conclusion text NOT NULL CHECK (length(btrim(conclusion)) > 0),
  provenance text NOT NULL DEFAULT 'human_reviewed_ai' CHECK (provenance = 'human_reviewed_ai'),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, run_id),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, run_id) REFERENCES ai_task_runs (tenant_id, id)
);

COMMENT ON TABLE ai_task_run_reviews IS
  'A separate human reviewer decision on an AI-generated run. Human-reviewed AI is distinct from raw AI output and from human-entered records.';

CREATE INDEX ai_provider_connections_scope_idx ON ai_provider_connections (tenant_id, scope_type, scope_id);
CREATE INDEX ai_executable_models_scope_idx ON ai_executable_models (tenant_id, scope_type, scope_id);
CREATE INDEX ai_task_run_attempts_run_idx ON ai_task_run_attempts (tenant_id, run_id);
CREATE INDEX ai_task_run_citations_run_idx ON ai_task_run_citations (tenant_id, run_id);
CREATE INDEX ai_task_run_reviews_scope_idx ON ai_task_run_reviews (tenant_id, scope_type, scope_id);

-- Only SECURITY DEFINER functions owned by bomi_ai_task_worker_owner may mutate the
-- new tables. Direct DML by bomi_app, worker callers or any other role is refused.
-- No caller-settable GUC participates in this authorization decision.
CREATE OR REPLACE FUNCTION bomi.require_ai_infrastructure_function()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  IF current_user IS DISTINCT FROM 'bomi_ai_task_worker_owner' THEN
    RAISE EXCEPTION 'ai infrastructure records are written through their owner functions'
      USING ERRCODE = '42501';
  END IF;
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'an ai infrastructure record cannot be removed' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER ai_provider_connections_function_write
  BEFORE INSERT OR UPDATE OR DELETE ON ai_provider_connections
  FOR EACH ROW EXECUTE FUNCTION bomi.require_ai_infrastructure_function();
CREATE TRIGGER ai_provider_credentials_function_write
  BEFORE INSERT OR UPDATE OR DELETE ON ai_provider_credentials
  FOR EACH ROW EXECUTE FUNCTION bomi.require_ai_infrastructure_function();
CREATE TRIGGER ai_executable_models_function_write
  BEFORE INSERT OR UPDATE OR DELETE ON ai_executable_models
  FOR EACH ROW EXECUTE FUNCTION bomi.require_ai_infrastructure_function();
CREATE TRIGGER ai_task_runs_function_write
  BEFORE INSERT OR UPDATE OR DELETE ON ai_task_runs
  FOR EACH ROW EXECUTE FUNCTION bomi.require_ai_infrastructure_function();
CREATE TRIGGER ai_task_run_attempts_function_write
  BEFORE INSERT OR UPDATE OR DELETE ON ai_task_run_attempts
  FOR EACH ROW EXECUTE FUNCTION bomi.require_ai_infrastructure_function();
CREATE TRIGGER ai_task_run_citations_function_write
  BEFORE INSERT OR UPDATE OR DELETE ON ai_task_run_citations
  FOR EACH ROW EXECUTE FUNCTION bomi.require_ai_infrastructure_function();
CREATE TRIGGER ai_task_run_reviews_function_write
  BEFORE INSERT OR UPDATE OR DELETE ON ai_task_run_reviews
  FOR EACH ROW EXECUTE FUNCTION bomi.require_ai_infrastructure_function();

-- Worker-only caller guard. The dedicated worker login must be a member of the
-- function-only worker role; application and owner roles cannot call worker RPCs.
CREATE OR REPLACE FUNCTION bomi.require_ai_task_worker_caller()
RETURNS void
LANGUAGE plpgsql
STABLE
SET search_path = pg_catalog
AS $$
BEGIN
  IF session_user IS NULL
     OR NOT pg_catalog.pg_has_role(session_user, 'bomi_ai_task_worker', 'MEMBER')
  THEN
    RAISE EXCEPTION 'ai task worker role is required' USING ERRCODE = '42501';
  END IF;
END
$$;

-- Exact-node module permission check used at queue time and worker context load.
-- Mirrors the catalogue in apps/server/src/modules/ai/application/task-catalogue.ts.
CREATE OR REPLACE FUNCTION bomi.ai_task_actor_has_module_permission(
  target_task_key text,
  expected_scope_type text,
  expected_scope_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT CASE target_task_key
    WHEN 'inventory' THEN EXISTS (
      SELECT 1 FROM public.inventory_permission_grants AS g
      JOIN public.permissions AS p ON p.id = g.permission_id
      WHERE g.tenant_id = bomi.current_tenant_id()
        AND g.actor_user_account_id = bomi.current_user_account_id()
        AND p.code = 'inventory.read' AND g.scope_type = expected_scope_type
        AND g.scope_id = expected_scope_id AND g.status = 'active'
    )
    WHEN 'product_performance' THEN
      EXISTS (
        SELECT 1 FROM public.commerce_permission_grants AS g
        JOIN public.permissions AS p ON p.id = g.permission_id
        WHERE g.tenant_id = bomi.current_tenant_id()
          AND g.actor_user_account_id = bomi.current_user_account_id()
          AND p.code = 'commerce.catalogue.read' AND g.scope_type = expected_scope_type
          AND g.scope_id = expected_scope_id AND g.status = 'active'
      ) AND EXISTS (
        SELECT 1 FROM public.commerce_permission_grants AS g
        JOIN public.permissions AS p ON p.id = g.permission_id
        WHERE g.tenant_id = bomi.current_tenant_id()
          AND g.actor_user_account_id = bomi.current_user_account_id()
          AND p.code = 'commerce.order.read' AND g.scope_type = expected_scope_type
          AND g.scope_id = expected_scope_id AND g.status = 'active'
      )
    WHEN 'procurement' THEN EXISTS (
      SELECT 1 FROM public.procurement_permission_grants AS g
      JOIN public.permissions AS p ON p.id = g.permission_id
      WHERE g.tenant_id = bomi.current_tenant_id()
        AND g.actor_user_account_id = bomi.current_user_account_id()
        AND p.code = 'procurement.read' AND g.scope_type = expected_scope_type
        AND g.scope_id = expected_scope_id AND g.status = 'active'
    )
    WHEN 'operations' THEN EXISTS (
      SELECT 1 FROM public.reporting_permission_grants AS g
      JOIN public.permissions AS p ON p.id = g.permission_id
      WHERE g.tenant_id = bomi.current_tenant_id()
        AND g.actor_user_account_id = bomi.current_user_account_id()
        AND p.code = 'reporting.read' AND g.scope_type = expected_scope_type
        AND g.scope_id = expected_scope_id AND g.status = 'active'
    )
    WHEN 'finance' THEN EXISTS (
      SELECT 1 FROM public.finance_permission_grants AS g
      JOIN public.permissions AS p ON p.id = g.permission_id
      WHERE g.tenant_id = bomi.current_tenant_id()
        AND g.actor_user_account_id = bomi.current_user_account_id()
        AND p.code = 'finance.read' AND g.scope_type = expected_scope_type
        AND g.scope_id = expected_scope_id AND g.status = 'active'
    )
    ELSE false
  END
$$;

-- Strict usage/cost validation shared by failure and completion RPCs. No clamping
-- and no silent zero: invalid or inconsistent values fail deterministically.
CREATE OR REPLACE FUNCTION bomi.ai_task_validate_usage(
  input_tokens integer,
  output_tokens integer,
  cached_input_tokens integer,
  total_tokens integer,
  estimated_cost_usd numeric,
  reported_cost_usd numeric
)
RETURNS jsonb
LANGUAGE plpgsql
IMMUTABLE
SET search_path = pg_catalog
AS $$
DECLARE
  v_cost_status text;
  max_tokens constant integer := 1000000000;
  max_cost constant numeric := 1000000;
BEGIN
  IF input_tokens IS NOT NULL AND (input_tokens < 0 OR input_tokens > max_tokens) THEN
    RAISE EXCEPTION 'input token usage is invalid' USING ERRCODE = '23514';
  END IF;
  IF output_tokens IS NOT NULL AND (output_tokens < 0 OR output_tokens > max_tokens) THEN
    RAISE EXCEPTION 'output token usage is invalid' USING ERRCODE = '23514';
  END IF;
  IF cached_input_tokens IS NOT NULL AND (cached_input_tokens < 0 OR cached_input_tokens > max_tokens) THEN
    RAISE EXCEPTION 'cached token usage is invalid' USING ERRCODE = '23514';
  END IF;
  IF total_tokens IS NOT NULL AND (total_tokens < 0 OR total_tokens > max_tokens) THEN
    RAISE EXCEPTION 'total token usage is invalid' USING ERRCODE = '23514';
  END IF;
  IF cached_input_tokens IS NOT NULL AND input_tokens IS NOT NULL
     AND cached_input_tokens > input_tokens THEN
    RAISE EXCEPTION 'cached tokens exceed input tokens' USING ERRCODE = '23514';
  END IF;
  IF total_tokens IS NOT NULL AND input_tokens IS NOT NULL AND output_tokens IS NOT NULL
     AND total_tokens <> input_tokens + output_tokens THEN
    RAISE EXCEPTION 'total tokens do not equal input plus output tokens' USING ERRCODE = '23514';
  END IF;
  IF estimated_cost_usd IS NOT NULL THEN
    IF estimated_cost_usd::text IN ('NaN', 'Infinity', '-Infinity')
       OR estimated_cost_usd < 0 OR estimated_cost_usd > max_cost THEN
      RAISE EXCEPTION 'estimated cost is invalid' USING ERRCODE = '23514';
    END IF;
  END IF;
  IF reported_cost_usd IS NOT NULL THEN
    IF reported_cost_usd::text IN ('NaN', 'Infinity', '-Infinity')
       OR reported_cost_usd < 0 OR reported_cost_usd > max_cost THEN
      RAISE EXCEPTION 'reported cost is invalid' USING ERRCODE = '23514';
    END IF;
  END IF;
  IF cached_input_tokens IS NOT NULL AND input_tokens IS NULL THEN
    RAISE EXCEPTION 'cached tokens require input token usage' USING ERRCODE = '23514';
  END IF;
  IF total_tokens IS NOT NULL AND (input_tokens IS NULL OR output_tokens IS NULL)
     AND NOT (input_tokens IS NULL AND output_tokens IS NULL) THEN
    RAISE EXCEPTION 'total tokens require complete input and output token usage' USING ERRCODE = '23514';
  END IF;
  IF input_tokens IS NOT NULL AND output_tokens IS NOT NULL
     AND estimated_cost_usd IS NOT NULL THEN
    v_cost_status := 'complete';
  ELSIF input_tokens IS NOT NULL OR output_tokens IS NOT NULL
        OR cached_input_tokens IS NOT NULL OR total_tokens IS NOT NULL
        OR estimated_cost_usd IS NOT NULL OR reported_cost_usd IS NOT NULL THEN
    v_cost_status := 'incomplete';
  ELSE
    v_cost_status := 'unavailable';
  END IF;
  RETURN jsonb_build_object(
    'input_tokens', input_tokens,
    'output_tokens', output_tokens,
    'cached_input_tokens', cached_input_tokens,
    'total_tokens', total_tokens,
    'estimated_cost_usd', estimated_cost_usd,
    'provider_reported_cost_usd', reported_cost_usd,
    'estimated_cost_status', v_cost_status
  );
END
$$;

CREATE OR REPLACE FUNCTION bomi.ai_task_validate_context_manifest(manifest jsonb)
RETURNS void
LANGUAGE plpgsql
IMMUTABLE
SET search_path = pg_catalog
AS $$
DECLARE
  item jsonb;
BEGIN
  IF manifest IS NULL OR pg_catalog.jsonb_typeof(manifest) <> 'object' THEN
    RAISE EXCEPTION 'context manifest must be an object' USING ERRCODE = '23514';
  END IF;
  IF manifest - ARRAY[
       'taskKey','taskVersion','scopeType','scopeId','periodDays','generatedAt',
       'totalSupplied','truncated','queries'
     ] <> '{}'::jsonb THEN
    RAISE EXCEPTION 'context manifest contains unsupported fields' USING ERRCODE = '23514';
  END IF;
  IF pg_catalog.jsonb_typeof(manifest->'taskKey') IS DISTINCT FROM 'string'
     OR COALESCE(manifest->>'taskKey','') NOT IN ('inventory','product_performance','procurement','operations','finance')
     OR pg_catalog.jsonb_typeof(manifest->'taskVersion') IS DISTINCT FROM 'number'
     OR COALESCE(manifest->>'taskVersion','') !~ '^[0-9]{1,3}$'
     OR pg_catalog.jsonb_typeof(manifest->'scopeType') IS DISTINCT FROM 'string'
     OR COALESCE(manifest->>'scopeType','') NOT IN ('legal_entity','business','brand','branch','location')
     OR COALESCE(manifest->>'scopeId','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     OR pg_catalog.jsonb_typeof(manifest->'periodDays') IS DISTINCT FROM 'number'
     OR COALESCE(manifest->>'periodDays','') !~ '^[0-9]{1,3}$'
     OR pg_catalog.jsonb_typeof(manifest->'generatedAt') IS DISTINCT FROM 'string'
     OR length(COALESCE(manifest->>'generatedAt','')) > 64
     OR pg_catalog.jsonb_typeof(manifest->'totalSupplied') IS DISTINCT FROM 'number'
     OR COALESCE(manifest->>'totalSupplied','') !~ '^[0-9]{1,4}$'
     OR pg_catalog.jsonb_typeof(manifest->'truncated') IS DISTINCT FROM 'boolean'
     OR pg_catalog.jsonb_typeof(manifest->'queries') IS DISTINCT FROM 'array'
  THEN
    RAISE EXCEPTION 'context manifest is invalid' USING ERRCODE = '23514';
  END IF;
  FOR item IN SELECT value FROM pg_catalog.jsonb_array_elements(manifest->'queries') LOOP
    IF pg_catalog.jsonb_typeof(item) <> 'object'
       OR item - ARRAY['key','count'] <> '{}'::jsonb
       OR pg_catalog.jsonb_typeof(item->'key') IS DISTINCT FROM 'string'
       OR length(COALESCE(item->>'key','')) = 0
       OR length(item->>'key') > 160
       OR pg_catalog.jsonb_typeof(item->'count') IS DISTINCT FROM 'number'
       OR COALESCE(item->>'count','') !~ '^[0-9]{1,5}$'
    THEN
      RAISE EXCEPTION 'context manifest query metadata is invalid' USING ERRCODE = '23514';
    END IF;
  END LOOP;
END
$$;

CREATE OR REPLACE FUNCTION bomi.create_ai_provider_connection(
  target_connection_id uuid,
  connection_name text,
  provider_key text,
  ownership text,
  endpoint_url text,
  model_allowlist text[],
  network_settings jsonb,
  scope_type text,
  scope_id uuid,
  credential_ciphertext text,
  credential_iv text,
  credential_tag text,
  credential_key_version integer,
  credential_fingerprint text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  new_id uuid;
  clean_network jsonb := COALESCE(network_settings, '{}'::jsonb);
  endpoint_host text;
  allowed_hosts jsonb;
  host_entry jsonb;
  model_entry text;
BEGIN
  IF bomi.current_user_account_id() IS NULL
     OR bomi.current_tenant_id() IS NULL
     OR NOT bomi.account_is_active_member(bomi.current_tenant_id(), bomi.current_user_account_id())
     OR NOT bomi.organisation_scope_exists(bomi.current_tenant_id(), scope_type, scope_id)
     OR NOT bomi.current_actor_holds_ai_permission('ai.manage_providers', scope_type, scope_id)
  THEN
    RAISE EXCEPTION 'ai provider management is not granted' USING ERRCODE = '42501';
  END IF;
  IF provider_key IS NULL OR provider_key NOT IN ('openrouter', 'groq', 'openai_compatible') THEN
    RAISE EXCEPTION 'provider is not implemented' USING ERRCODE = '23514';
  END IF;
  IF ownership IS NULL OR ownership NOT IN ('business_owned', 'platform_managed') THEN
    RAISE EXCEPTION 'provider ownership is not recognised' USING ERRCODE = '23514';
  END IF;
  IF ownership = 'platform_managed' THEN
    RAISE EXCEPTION 'platform-managed provider connections are not available' USING ERRCODE = '23514';
  END IF;
  IF connection_name IS NULL OR length(btrim(connection_name)) = 0 OR length(connection_name) > 120 THEN
    RAISE EXCEPTION 'provider connection name is invalid' USING ERRCODE = '23514';
  END IF;
  IF endpoint_url IS NULL OR length(endpoint_url) > 2048
     OR endpoint_url !~ '^https://[^[:space:]/@#]+(:[0-9]{1,5})?(/[^[:space:]#]*)?$'
     OR position('@' IN endpoint_url) > 0 OR position('#' IN endpoint_url) > 0
  THEN
    RAISE EXCEPTION 'provider endpoint must be HTTPS without embedded credentials or fragment' USING ERRCODE = '23514';
  END IF;
  endpoint_host := lower(substring(endpoint_url FROM '^https://([^/:?#]+)'));
  IF endpoint_host IS NULL OR endpoint_host = '' OR endpoint_host !~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*$'
     OR endpoint_host IN ('localhost','metadata','metadata.google.internal','instance-data')
     OR endpoint_host LIKE '%.localhost' OR endpoint_host LIKE '%.local'
     OR endpoint_host ~ '^(0\.|10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.|::1$|fc|fd|fe80)'
  THEN
    RAISE EXCEPTION 'provider endpoint host is not permitted' USING ERRCODE = '23514';
  END IF;
  IF provider_key = 'openrouter' AND endpoint_host <> 'openrouter.ai' THEN
    RAISE EXCEPTION 'provider endpoint does not match the approved provider host' USING ERRCODE = '23514';
  END IF;
  IF provider_key = 'groq' AND endpoint_host <> 'api.groq.com' THEN
    RAISE EXCEPTION 'provider endpoint does not match the approved provider host' USING ERRCODE = '23514';
  END IF;
  IF pg_catalog.jsonb_typeof(clean_network) <> 'object'
     OR clean_network - ARRAY['allowedHosts','allowPrivateNetwork','timeoutMs','maxResponseBytes'] <> '{}'::jsonb
  THEN
    RAISE EXCEPTION 'provider network settings are invalid' USING ERRCODE = '23514';
  END IF;
  IF clean_network ? 'allowedHosts' THEN
    IF pg_catalog.jsonb_typeof(clean_network->'allowedHosts') <> 'array'
       OR pg_catalog.jsonb_array_length(clean_network->'allowedHosts') < 1
       OR pg_catalog.jsonb_array_length(clean_network->'allowedHosts') > 20
    THEN
      RAISE EXCEPTION 'provider allowed hosts are invalid' USING ERRCODE = '23514';
    END IF;
    allowed_hosts := clean_network->'allowedHosts';
    FOR host_entry IN SELECT value FROM pg_catalog.jsonb_array_elements(allowed_hosts) LOOP
      IF pg_catalog.jsonb_typeof(host_entry) <> 'string'
         OR lower(host_entry #>> '{}') !~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*$'
      THEN
        RAISE EXCEPTION 'provider allowed host is invalid' USING ERRCODE = '23514';
      END IF;
    END LOOP;
  END IF;
  IF clean_network ? 'allowPrivateNetwork'
     AND pg_catalog.jsonb_typeof(clean_network->'allowPrivateNetwork') <> 'boolean'
  THEN
    RAISE EXCEPTION 'provider private network setting is invalid' USING ERRCODE = '23514';
  END IF;
  IF clean_network ? 'timeoutMs'
     AND (pg_catalog.jsonb_typeof(clean_network->'timeoutMs') <> 'number'
          OR COALESCE(clean_network->>'timeoutMs','') !~ '^[0-9]{1,5}$'
          OR (clean_network->>'timeoutMs')::int < 1000
          OR (clean_network->>'timeoutMs')::int > 60000)
  THEN
    RAISE EXCEPTION 'provider timeout is invalid' USING ERRCODE = '23514';
  END IF;
  IF clean_network ? 'maxResponseBytes'
     AND (pg_catalog.jsonb_typeof(clean_network->'maxResponseBytes') <> 'number'
          OR COALESCE(clean_network->>'maxResponseBytes','') !~ '^[0-9]{1,7}$'
          OR (clean_network->>'maxResponseBytes')::int < 1024
          OR (clean_network->>'maxResponseBytes')::int > 2000000)
  THEN
    RAISE EXCEPTION 'provider response size limit is invalid' USING ERRCODE = '23514';
  END IF;
  IF provider_key = 'openai_compatible' THEN
    IF clean_network->'allowedHosts' IS NULL
       OR NOT EXISTS (
         SELECT 1 FROM pg_catalog.jsonb_array_elements_text(clean_network->'allowedHosts') AS host(value)
         WHERE lower(host.value) = endpoint_host
       )
    THEN
      RAISE EXCEPTION 'private provider endpoint host must be explicitly allowlisted' USING ERRCODE = '23514';
    END IF;
  ELSIF clean_network->'allowedHosts' IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM pg_catalog.jsonb_array_elements_text(clean_network->'allowedHosts') AS host(value)
      WHERE lower(host.value) <> endpoint_host
    ) THEN
      RAISE EXCEPTION 'provider allowed hosts must match the approved provider host' USING ERRCODE = '23514';
    END IF;
  END IF;
  IF COALESCE((clean_network->>'allowPrivateNetwork')::boolean, false)
     AND provider_key <> 'openai_compatible'
  THEN
    RAISE EXCEPTION 'private network access is not permitted for this provider' USING ERRCODE = '23514';
  END IF;
  IF model_allowlist IS NULL OR cardinality(model_allowlist) = 0 OR cardinality(model_allowlist) > 50 THEN
    RAISE EXCEPTION 'provider model allowlist is required' USING ERRCODE = '23514';
  END IF;
  FOREACH model_entry IN ARRAY model_allowlist LOOP
    IF model_entry IS NULL OR model_entry !~ '^[A-Za-z0-9][A-Za-z0-9._:/-]{0,159}$' THEN
      RAISE EXCEPTION 'provider model allowlist entry is invalid' USING ERRCODE = '23514';
    END IF;
  END LOOP;
  IF credential_ciphertext IS NULL OR credential_iv IS NULL OR credential_tag IS NULL
     OR length(credential_ciphertext) = 0 OR length(credential_ciphertext) > 8192
     OR length(credential_iv) = 0 OR length(credential_iv) > 64
     OR length(credential_tag) = 0 OR length(credential_tag) > 64
     OR credential_key_version IS NULL OR credential_key_version < 1 OR credential_key_version > 1000
     OR credential_fingerprint IS NULL OR credential_fingerprint !~ '^[a-f0-9]{16}$'
  THEN
    RAISE EXCEPTION 'provider credential is invalid' USING ERRCODE = '23514';
  END IF;

  IF target_connection_id IS NULL THEN
    RAISE EXCEPTION 'provider connection identifier is required' USING ERRCODE = '23514';
  END IF;
  new_id := target_connection_id;
  INSERT INTO public.ai_provider_connections (
    id, tenant_id, name, provider_key, ownership, endpoint_url, model_allowlist,
    network_settings, scope_type, scope_id, owner_user_account_id
  ) VALUES (
    new_id, bomi.current_tenant_id(), btrim(connection_name), provider_key, ownership, endpoint_url,
    model_allowlist, clean_network, scope_type, scope_id,
    bomi.current_user_account_id()
  );
  INSERT INTO public.ai_provider_credentials (
    tenant_id, connection_id, ciphertext, iv, tag, key_version, fingerprint, status
  ) VALUES (
    bomi.current_tenant_id(), new_id, credential_ciphertext, credential_iv, credential_tag,
    credential_key_version, credential_fingerprint, 'active'
  );

  PERFORM bomi.append_audit_event(
    bomi.current_tenant_id(), 'ai_provider_connection.created', 'ai_provider_connection', new_id,
    jsonb_build_object('provider_key', provider_key, 'ownership', ownership, 'scope_type', scope_type, 'scope_id', scope_id)
  );
  RETURN new_id;
END
$$;

CREATE OR REPLACE FUNCTION bomi.rotate_ai_provider_credential(
  target_connection_id uuid,
  credential_ciphertext text,
  credential_iv text,
  credential_tag text,
  credential_key_version integer,
  credential_fingerprint text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  target_connection record;
  new_id uuid;
BEGIN
  SELECT connection.* INTO target_connection
  FROM public.ai_provider_connections AS connection
  WHERE connection.tenant_id = bomi.current_tenant_id()
    AND connection.id = target_connection_id
  FOR UPDATE;
  IF target_connection.id IS NULL
     OR bomi.current_user_account_id() IS NULL
     OR NOT bomi.account_is_active_member(bomi.current_tenant_id(), bomi.current_user_account_id())
     OR NOT bomi.current_actor_holds_ai_permission('ai.manage_providers', target_connection.scope_type, target_connection.scope_id)
  THEN
    RAISE EXCEPTION 'ai provider management is not granted' USING ERRCODE = '42501';
  END IF;
  IF target_connection.status <> 'active' THEN
    RAISE EXCEPTION 'provider connection is not active' USING ERRCODE = '23514';
  END IF;
  IF credential_ciphertext IS NULL OR credential_iv IS NULL OR credential_tag IS NULL
     OR length(credential_ciphertext) = 0 OR length(credential_ciphertext) > 8192
     OR length(credential_iv) = 0 OR length(credential_iv) > 64
     OR length(credential_tag) = 0 OR length(credential_tag) > 64
     OR credential_key_version IS NULL OR credential_key_version < 1 OR credential_key_version > 1000
     OR credential_fingerprint IS NULL OR credential_fingerprint !~ '^[a-f0-9]{16}$'
  THEN
    RAISE EXCEPTION 'provider credential is invalid' USING ERRCODE = '23514';
  END IF;

  UPDATE public.ai_provider_credentials
  SET status = 'retired', rotated_at = now()
  WHERE tenant_id = bomi.current_tenant_id()
    AND connection_id = target_connection_id
    AND status = 'active';
  new_id := pg_catalog.gen_random_uuid();
  INSERT INTO public.ai_provider_credentials (
    id, tenant_id, connection_id, ciphertext, iv, tag, key_version, fingerprint, status
  ) VALUES (
    new_id, bomi.current_tenant_id(), target_connection_id, credential_ciphertext, credential_iv,
    credential_tag, credential_key_version, credential_fingerprint, 'active'
  );
  UPDATE public.ai_provider_connections
  SET updated_at = now()
  WHERE tenant_id = bomi.current_tenant_id() AND id = target_connection_id;

  PERFORM bomi.append_audit_event(
    bomi.current_tenant_id(), 'ai_provider_credential.rotated', 'ai_provider_connection', target_connection_id,
    jsonb_build_object('key_version', credential_key_version)
  );
  RETURN new_id;
END
$$;

CREATE OR REPLACE FUNCTION bomi.revoke_ai_provider_connection(target_connection_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  target_connection record;
BEGIN
  SELECT connection.* INTO target_connection
  FROM public.ai_provider_connections AS connection
  WHERE connection.tenant_id = bomi.current_tenant_id()
    AND connection.id = target_connection_id
  FOR UPDATE;
  IF target_connection.id IS NULL
     OR bomi.current_user_account_id() IS NULL
     OR NOT bomi.account_is_active_member(bomi.current_tenant_id(), bomi.current_user_account_id())
     OR NOT bomi.current_actor_holds_ai_permission('ai.manage_providers', target_connection.scope_type, target_connection.scope_id)
  THEN
    RAISE EXCEPTION 'ai provider management is not granted' USING ERRCODE = '42501';
  END IF;
  IF target_connection.status = 'revoked' THEN
    RETURN;
  END IF;

  UPDATE public.ai_provider_connections
  SET status = 'revoked', revoked_at = now(), updated_at = now()
  WHERE tenant_id = bomi.current_tenant_id() AND id = target_connection_id;
  UPDATE public.ai_provider_credentials
  SET status = 'revoked', revoked_at = now()
  WHERE tenant_id = bomi.current_tenant_id() AND connection_id = target_connection_id AND status IN ('active', 'retired');
  UPDATE public.ai_executable_models
  SET status = 'archived', updated_at = now()
  WHERE tenant_id = bomi.current_tenant_id() AND connection_id = target_connection_id AND status = 'active';

  PERFORM bomi.append_audit_event(
    bomi.current_tenant_id(), 'ai_provider_connection.revoked', 'ai_provider_connection', target_connection_id,
    jsonb_build_object('provider_key', target_connection.provider_key)
  );
END
$$;

CREATE OR REPLACE FUNCTION bomi.create_ai_executable_model(
  target_connection_id uuid,
  executable_model_key text,
  model_display_name text,
  model_capabilities text[],
  model_context_window_tokens integer,
  model_max_output_tokens integer,
  model_input_cost_per_million_usd numeric,
  model_output_cost_per_million_usd numeric
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  target_connection record;
  new_id uuid;
BEGIN
  SELECT connection.* INTO target_connection
  FROM public.ai_provider_connections AS connection
  WHERE connection.tenant_id = bomi.current_tenant_id()
    AND connection.id = target_connection_id
  FOR SHARE;
  IF target_connection.id IS NULL
     OR bomi.current_user_account_id() IS NULL
     OR NOT bomi.account_is_active_member(bomi.current_tenant_id(), bomi.current_user_account_id())
     OR NOT bomi.current_actor_holds_ai_permission('ai.manage_providers', target_connection.scope_type, target_connection.scope_id)
  THEN
    RAISE EXCEPTION 'ai provider management is not granted' USING ERRCODE = '42501';
  END IF;
  IF target_connection.status <> 'active' THEN
    RAISE EXCEPTION 'provider connection is not active' USING ERRCODE = '23514';
  END IF;
  IF executable_model_key IS NULL OR NOT (executable_model_key = ANY(target_connection.model_allowlist)) THEN
    RAISE EXCEPTION 'model is not on the provider connection allowlist' USING ERRCODE = '23514';
  END IF;
  IF model_display_name IS NULL OR length(btrim(model_display_name)) = 0 OR length(model_display_name) > 200 THEN
    RAISE EXCEPTION 'model display name is invalid' USING ERRCODE = '23514';
  END IF;
  IF model_capabilities IS NULL OR cardinality(model_capabilities) = 0 OR cardinality(model_capabilities) > 10
     OR NOT (model_capabilities <@ ARRAY['structured_output', 'analysis', 'citations', 'long_context']::text[])
  THEN
    RAISE EXCEPTION 'model capabilities are invalid' USING ERRCODE = '23514';
  END IF;
  IF model_context_window_tokens IS NULL OR model_context_window_tokens < 1024 OR model_context_window_tokens > 2000000
     OR model_max_output_tokens IS NULL OR model_max_output_tokens < 256 OR model_max_output_tokens > 128000
     OR model_max_output_tokens > model_context_window_tokens
     OR model_input_cost_per_million_usd IS NULL OR model_input_cost_per_million_usd < 0
     OR model_input_cost_per_million_usd > 10000
     OR model_output_cost_per_million_usd IS NULL OR model_output_cost_per_million_usd < 0
     OR model_output_cost_per_million_usd > 10000
  THEN
    RAISE EXCEPTION 'model pricing or limits are invalid' USING ERRCODE = '23514';
  END IF;

  new_id := pg_catalog.gen_random_uuid();
  INSERT INTO public.ai_executable_models (
    id, tenant_id, connection_id, model_key, display_name, capabilities,
    context_window_tokens, max_output_tokens, input_cost_per_million_usd,
    output_cost_per_million_usd, scope_type, scope_id, owner_user_account_id
  ) VALUES (
    new_id, bomi.current_tenant_id(), target_connection_id, executable_model_key,
    btrim(model_display_name), model_capabilities, model_context_window_tokens,
    model_max_output_tokens, model_input_cost_per_million_usd,
    model_output_cost_per_million_usd, target_connection.scope_type,
    target_connection.scope_id, bomi.current_user_account_id()
  );

  PERFORM bomi.append_audit_event(
    bomi.current_tenant_id(), 'ai_executable_model.created', 'ai_executable_model', new_id,
    jsonb_build_object('connection_id', target_connection_id, 'model_key', executable_model_key)
  );
  RETURN new_id;
END
$$;

CREATE OR REPLACE FUNCTION bomi.read_ai_execution_target(
  target_model_id uuid,
  expected_scope_type text,
  expected_scope_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  result jsonb;
BEGIN
  PERFORM bomi.require_ai_task_worker_caller();
  IF bomi.current_user_account_id() IS NULL OR bomi.current_tenant_id() IS NULL
     OR NOT bomi.account_is_active_member(bomi.current_tenant_id(), bomi.current_user_account_id())
     OR NOT bomi.organisation_scope_exists(bomi.current_tenant_id(), expected_scope_type, expected_scope_id)
     OR NOT bomi.current_actor_holds_ai_permission('ai.run_task', expected_scope_type, expected_scope_id)
  THEN
    RAISE EXCEPTION 'ai task execution is not granted' USING ERRCODE = '42501';
  END IF;
  SELECT pg_catalog.jsonb_build_object(
    'model_id', model.id,
    'connection_id', connection.id,
    'provider_key', connection.provider_key,
    'ownership', connection.ownership,
    'endpoint_url', connection.endpoint_url,
    'model_allowlist', connection.model_allowlist,
    'network_settings', connection.network_settings,
    'model_key', model.model_key,
    'capabilities', model.capabilities,
    'max_output_tokens', model.max_output_tokens,
    'input_cost_per_million_usd', model.input_cost_per_million_usd,
    'output_cost_per_million_usd', model.output_cost_per_million_usd,
    'credential', pg_catalog.jsonb_build_object(
      'ciphertext', credential.ciphertext,
      'iv', credential.iv,
      'tag', credential.tag,
      'key_version', credential.key_version,
      'fingerprint', credential.fingerprint
    )
  ) INTO result
  FROM public.ai_executable_models AS model
  JOIN public.ai_provider_connections AS connection
    ON connection.tenant_id = model.tenant_id AND connection.id = model.connection_id
  JOIN public.ai_provider_credentials AS credential
    ON credential.tenant_id = connection.tenant_id AND credential.connection_id = connection.id
   AND credential.status = 'active'
  WHERE model.tenant_id = bomi.current_tenant_id()
    AND model.id = target_model_id
    AND model.status = 'active'
    AND model.scope_type = expected_scope_type
    AND model.scope_id = expected_scope_id
    AND connection.status = 'active'
    AND connection.scope_type = expected_scope_type
    AND connection.scope_id = expected_scope_id;
  RETURN result;
END
$$;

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

CREATE OR REPLACE FUNCTION bomi.cancel_ai_task_run(target_run_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  target_run record;
  resulting_status text;
BEGIN
  SELECT runs.* INTO target_run
  FROM public.ai_task_runs AS runs
  WHERE runs.tenant_id = bomi.current_tenant_id() AND runs.id = target_run_id
  FOR UPDATE;
  IF target_run.id IS NULL
     OR bomi.current_user_account_id() IS NULL
     OR bomi.current_tenant_id() IS NULL
     OR NOT bomi.account_is_active_member(bomi.current_tenant_id(), bomi.current_user_account_id())
     OR NOT bomi.current_actor_holds_ai_permission('ai.run_task', target_run.scope_type, target_run.scope_id)
     OR (target_run.requested_by_user_account_id <> bomi.current_user_account_id()
         AND NOT bomi.current_actor_holds_ai_permission('ai.manage_providers', target_run.scope_type, target_run.scope_id))
  THEN
    RAISE EXCEPTION 'ai task cancellation is not granted' USING ERRCODE = '42501';
  END IF;

  IF target_run.status IN ('succeeded', 'failed', 'cancelled') THEN
    RETURN target_run.status;
  END IF;
  IF target_run.cancel_requested_at IS NOT NULL THEN
    RETURN CASE WHEN target_run.status = 'queued' THEN 'cancelled' ELSE 'cancel_requested' END;
  END IF;

  IF target_run.status = 'queued' THEN
    UPDATE public.ai_task_runs
    SET status = 'cancelled', cancel_requested_at = now(),
        cancel_requested_by = bomi.current_user_account_id(),
        completed_at = now(), error_code = 'cancelled', updated_at = now()
    WHERE tenant_id = bomi.current_tenant_id() AND id = target_run_id;
    resulting_status := 'cancelled';
  ELSE
    UPDATE public.ai_task_runs
    SET cancel_requested_at = now(),
        cancel_requested_by = bomi.current_user_account_id(), updated_at = now()
    WHERE tenant_id = bomi.current_tenant_id() AND id = target_run_id;
    resulting_status := 'cancel_requested';
  END IF;

  PERFORM bomi.append_audit_event(
    bomi.current_tenant_id(), 'ai_task_run.cancellation_requested', 'ai_task_run', target_run_id,
    jsonb_build_object('resulting_status', resulting_status)
  );
  RETURN resulting_status;
END
$$;

CREATE OR REPLACE FUNCTION bomi.claim_ai_task_run(worker_identifier text, requested_lease_seconds integer)
RETURNS TABLE (
  claimed_run_id uuid,
  claimed_tenant_id uuid,
  claimed_owner_user_account_id uuid,
  claimed_task_key text,
  claimed_task_version integer,
  claimed_model_id uuid,
  claimed_scope_type text,
  claimed_scope_id uuid,
  claimed_parameters jsonb,
  claimed_attempt integer,
  claimed_max_attempts integer,
  claimed_lease_token uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  lease_seconds integer;
  selected_run record;
BEGIN
  PERFORM bomi.require_ai_task_worker_caller();
  IF worker_identifier IS NULL OR length(btrim(worker_identifier)) < 1 OR length(worker_identifier) > 120 THEN
    RAISE EXCEPTION 'worker identifier is invalid' USING ERRCODE = '22023';
  END IF;
  IF requested_lease_seconds IS NULL OR requested_lease_seconds < 5 OR requested_lease_seconds > 900 THEN
    RAISE EXCEPTION 'worker lease seconds are out of range' USING ERRCODE = '22023';
  END IF;
  lease_seconds := requested_lease_seconds;

  -- A cancelled run whose worker stopped must end as cancelled, never be reclaimed.
  UPDATE public.ai_task_runs AS runs
  SET status = 'cancelled', completed_at = now(), error_code = 'cancelled',
      lease_owner = NULL, lease_token = NULL, lease_expires_at = NULL, updated_at = now()
  WHERE runs.status = 'running' AND runs.lease_expires_at < now()
    AND runs.cancel_requested_at IS NOT NULL;
  -- Expired leases that have no attempts left end as failed instead of looping forever.
  UPDATE public.ai_task_runs AS runs
  SET status = 'failed', completed_at = now(), error_code = 'lease_exhausted',
      error_retryable = true, lease_owner = NULL, lease_token = NULL,
      lease_expires_at = NULL, updated_at = now()
  WHERE runs.status = 'running' AND runs.lease_expires_at < now()
    AND runs.cancel_requested_at IS NULL AND runs.attempt >= runs.max_attempts;

  SELECT runs.id, runs.tenant_id, runs.requested_by_user_account_id, runs.task_key, runs.task_version,
         runs.model_id, runs.scope_type, runs.scope_id, runs.parameters, runs.attempt, runs.max_attempts
  INTO selected_run
  FROM public.ai_task_runs AS runs
  WHERE runs.cancel_requested_at IS NULL
    AND (
      (runs.status = 'queued' AND runs.available_at <= now())
      OR (runs.status = 'running' AND runs.lease_expires_at < now() AND runs.attempt < runs.max_attempts)
    )
  ORDER BY runs.created_at, runs.id
  FOR UPDATE SKIP LOCKED
  LIMIT 1;

  IF selected_run.id IS NULL THEN
    RETURN;
  END IF;

  UPDATE public.ai_task_runs AS runs
  SET status = 'running',
      attempt = selected_run.attempt + 1,
      lease_owner = btrim(worker_identifier),
      lease_token = pg_catalog.gen_random_uuid(),
      lease_expires_at = now() + pg_catalog.make_interval(secs => lease_seconds),
      started_at = COALESCE(runs.started_at, now()),
      available_at = now(),
      error_code = NULL,
      error_retryable = NULL,
      updated_at = now()
  WHERE runs.tenant_id = selected_run.tenant_id AND runs.id = selected_run.id
  RETURNING runs.id, runs.tenant_id, runs.requested_by_user_account_id, runs.task_key,
            runs.task_version, runs.model_id, runs.scope_type, runs.scope_id,
            runs.parameters, runs.attempt, runs.max_attempts, runs.lease_token
  INTO claimed_run_id, claimed_tenant_id, claimed_owner_user_account_id, claimed_task_key,
       claimed_task_version, claimed_model_id, claimed_scope_type, claimed_scope_id,
       claimed_parameters, claimed_attempt, claimed_max_attempts, claimed_lease_token;
  RETURN NEXT;
END
$$;


-- Full structured output and supplied-citation validation mirroring
-- packages/validation/src/ai-provider-infrastructure.ts. Every statement must cite
-- at least one supplied citation id and no unsupported properties are accepted.
CREATE OR REPLACE FUNCTION bomi.ai_task_validate_output(run_output jsonb, supplied_citations jsonb)
RETURNS void
LANGUAGE plpgsql
IMMUTABLE
SET search_path = pg_catalog
AS $$
DECLARE
  item jsonb;
  statement jsonb;
  cited text;
  supplied_id text;
  supplied_ids text[] := ARRAY[]::text[];
  uuid_pattern constant text := '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$';
BEGIN
  IF run_output IS NULL OR pg_catalog.jsonb_typeof(run_output) <> 'object' THEN
    RAISE EXCEPTION 'task output must be an object' USING ERRCODE = '23514';
  END IF;
  IF run_output - ARRAY['summary','observations','inferences','recommendations','assumptions','uncertainty','limitations'] <> '{}'::jsonb THEN
    RAISE EXCEPTION 'task output does not match the accepted shape' USING ERRCODE = '23514';
  END IF;
  IF pg_catalog.jsonb_typeof(run_output->'summary') IS DISTINCT FROM 'string'
     OR length(btrim(run_output->>'summary')) < 1 OR length(run_output->>'summary') > 4000
     OR pg_catalog.jsonb_typeof(run_output->'uncertainty') IS DISTINCT FROM 'string'
     OR length(btrim(run_output->>'uncertainty')) < 1 OR length(run_output->>'uncertainty') > 4000
     OR pg_catalog.jsonb_typeof(run_output->'observations') IS DISTINCT FROM 'array'
     OR pg_catalog.jsonb_array_length(run_output->'observations') < 1
     OR pg_catalog.jsonb_array_length(run_output->'observations') > 20
     OR pg_catalog.jsonb_typeof(run_output->'inferences') IS DISTINCT FROM 'array'
     OR pg_catalog.jsonb_array_length(run_output->'inferences') > 20
     OR pg_catalog.jsonb_typeof(run_output->'recommendations') IS DISTINCT FROM 'array'
     OR pg_catalog.jsonb_array_length(run_output->'recommendations') > 20
     OR pg_catalog.jsonb_typeof(run_output->'assumptions') IS DISTINCT FROM 'array'
     OR pg_catalog.jsonb_array_length(run_output->'assumptions') > 20
     OR pg_catalog.jsonb_typeof(run_output->'limitations') IS DISTINCT FROM 'array'
     OR pg_catalog.jsonb_array_length(run_output->'limitations') < 1
     OR pg_catalog.jsonb_array_length(run_output->'limitations') > 20
  THEN
    RAISE EXCEPTION 'task output does not match the accepted shape' USING ERRCODE = '23514';
  END IF;

  IF supplied_citations IS NULL OR pg_catalog.jsonb_typeof(supplied_citations) <> 'array'
     OR pg_catalog.jsonb_array_length(supplied_citations) < 1
     OR pg_catalog.jsonb_array_length(supplied_citations) > 50
  THEN
    RAISE EXCEPTION 'supplied citations are required' USING ERRCODE = '23514';
  END IF;
  FOR item IN SELECT value FROM pg_catalog.jsonb_array_elements(supplied_citations) LOOP
    IF pg_catalog.jsonb_typeof(item) <> 'object'
       OR item - ARRAY['citationId','sourceModule','sourceKind','sourceTable','sourceId','record'] <> '{}'::jsonb
       OR pg_catalog.jsonb_typeof(item->'citationId') IS DISTINCT FROM 'string'
       OR COALESCE(item->>'citationId','') !~* uuid_pattern
       OR pg_catalog.jsonb_typeof(item->'sourceModule') IS DISTINCT FROM 'string'
       OR length(btrim(COALESCE(item->>'sourceModule',''))) < 1 OR length(item->>'sourceModule') > 160
       OR pg_catalog.jsonb_typeof(item->'sourceKind') IS DISTINCT FROM 'string'
       OR length(btrim(COALESCE(item->>'sourceKind',''))) < 1 OR length(item->>'sourceKind') > 160
       OR pg_catalog.jsonb_typeof(item->'sourceTable') IS DISTINCT FROM 'string'
       OR length(btrim(COALESCE(item->>'sourceTable',''))) < 1 OR length(item->>'sourceTable') > 160
       OR pg_catalog.jsonb_typeof(item->'sourceId') IS DISTINCT FROM 'string'
       OR COALESCE(item->>'sourceId','') !~* uuid_pattern
       OR pg_catalog.jsonb_typeof(item->'record') IS DISTINCT FROM 'object'
    THEN
      RAISE EXCEPTION 'supplied citation metadata is invalid' USING ERRCODE = '23514';
    END IF;
    supplied_id := lower(item->>'citationId');
    IF supplied_id = ANY(supplied_ids) THEN
      RAISE EXCEPTION 'supplied citation metadata is duplicated' USING ERRCODE = '23514';
    END IF;
    supplied_ids := array_append(supplied_ids, supplied_id);
  END LOOP;

  FOR item IN SELECT value FROM pg_catalog.jsonb_array_elements(run_output->'assumptions') LOOP
    IF pg_catalog.jsonb_typeof(item) IS DISTINCT FROM 'string'
       OR length(btrim(item #>> '{}')) < 1 OR length(item #>> '{}') > 1000
    THEN
      RAISE EXCEPTION 'task output assumptions are invalid' USING ERRCODE = '23514';
    END IF;
  END LOOP;
  FOR item IN SELECT value FROM pg_catalog.jsonb_array_elements(run_output->'limitations') LOOP
    IF pg_catalog.jsonb_typeof(item) IS DISTINCT FROM 'string'
       OR length(btrim(item #>> '{}')) < 1 OR length(item #>> '{}') > 1000
    THEN
      RAISE EXCEPTION 'task output limitations are invalid' USING ERRCODE = '23514';
    END IF;
  END LOOP;

  FOR item IN SELECT value FROM pg_catalog.jsonb_array_elements(run_output->'observations') LOOP
    IF pg_catalog.jsonb_typeof(item) <> 'object'
       OR item - ARRAY['text','citationIds'] <> '{}'::jsonb
       OR pg_catalog.jsonb_typeof(item->'text') IS DISTINCT FROM 'string'
       OR length(btrim(COALESCE(item->>'text',''))) < 1 OR length(item->>'text') > 4000
       OR pg_catalog.jsonb_typeof(item->'citationIds') IS DISTINCT FROM 'array'
       OR pg_catalog.jsonb_array_length(item->'citationIds') < 1
       OR pg_catalog.jsonb_array_length(item->'citationIds') > 10
    THEN
      RAISE EXCEPTION 'task output observations are invalid' USING ERRCODE = '23514';
    END IF;
    FOR statement IN SELECT value FROM pg_catalog.jsonb_array_elements(item->'citationIds') LOOP
      IF pg_catalog.jsonb_typeof(statement) IS DISTINCT FROM 'string'
         OR (statement #>> '{}') !~* uuid_pattern
         OR NOT (lower(statement #>> '{}') = ANY(supplied_ids))
      THEN
        RAISE EXCEPTION 'task output cites a record that was not supplied' USING ERRCODE = '23514';
      END IF;
    END LOOP;
  END LOOP;

  FOR item IN SELECT value FROM pg_catalog.jsonb_array_elements(run_output->'inferences') LOOP
    IF pg_catalog.jsonb_typeof(item) <> 'object'
       OR item - ARRAY['text','citationIds','confidence'] <> '{}'::jsonb
       OR pg_catalog.jsonb_typeof(item->'text') IS DISTINCT FROM 'string'
       OR length(btrim(COALESCE(item->>'text',''))) < 1 OR length(item->>'text') > 4000
       OR pg_catalog.jsonb_typeof(item->'confidence') IS DISTINCT FROM 'string'
       OR COALESCE(item->>'confidence','') NOT IN ('low','medium','high')
       OR pg_catalog.jsonb_typeof(item->'citationIds') IS DISTINCT FROM 'array'
       OR pg_catalog.jsonb_array_length(item->'citationIds') < 1
       OR pg_catalog.jsonb_array_length(item->'citationIds') > 10
    THEN
      RAISE EXCEPTION 'task output inferences are invalid' USING ERRCODE = '23514';
    END IF;
    FOR statement IN SELECT value FROM pg_catalog.jsonb_array_elements(item->'citationIds') LOOP
      IF pg_catalog.jsonb_typeof(statement) IS DISTINCT FROM 'string'
         OR (statement #>> '{}') !~* uuid_pattern
         OR NOT (lower(statement #>> '{}') = ANY(supplied_ids))
      THEN
        RAISE EXCEPTION 'task output cites a record that was not supplied' USING ERRCODE = '23514';
      END IF;
    END LOOP;
  END LOOP;

  FOR item IN SELECT value FROM pg_catalog.jsonb_array_elements(run_output->'recommendations') LOOP
    IF pg_catalog.jsonb_typeof(item) <> 'object'
       OR item - ARRAY['text','citationIds','requiresHumanApproval'] <> '{}'::jsonb
       OR pg_catalog.jsonb_typeof(item->'text') IS DISTINCT FROM 'string'
       OR length(btrim(COALESCE(item->>'text',''))) < 1 OR length(item->>'text') > 4000
       OR pg_catalog.jsonb_typeof(item->'requiresHumanApproval') IS DISTINCT FROM 'boolean'
       OR (item->>'requiresHumanApproval')::boolean IS DISTINCT FROM true
       OR pg_catalog.jsonb_typeof(item->'citationIds') IS DISTINCT FROM 'array'
       OR pg_catalog.jsonb_array_length(item->'citationIds') < 1
       OR pg_catalog.jsonb_array_length(item->'citationIds') > 10
    THEN
      RAISE EXCEPTION 'task output recommendations are invalid' USING ERRCODE = '23514';
    END IF;
    FOR statement IN SELECT value FROM pg_catalog.jsonb_array_elements(item->'citationIds') LOOP
      IF pg_catalog.jsonb_typeof(statement) IS DISTINCT FROM 'string'
         OR (statement #>> '{}') !~* uuid_pattern
         OR NOT (lower(statement #>> '{}') = ANY(supplied_ids))
      THEN
        RAISE EXCEPTION 'task output cites a record that was not supplied' USING ERRCODE = '23514';
      END IF;
    END LOOP;
  END LOOP;
END
$$;

CREATE OR REPLACE FUNCTION bomi.renew_ai_task_run_lease(
  target_run_id uuid,
  expected_lease_token uuid,
  requested_lease_seconds integer
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  updated_count integer;
BEGIN
  PERFORM bomi.require_ai_task_worker_caller();
  IF bomi.current_user_account_id() IS NULL OR bomi.current_tenant_id() IS NULL THEN
    RAISE EXCEPTION 'worker context is missing' USING ERRCODE = '42501';
  END IF;
  IF requested_lease_seconds IS NULL OR requested_lease_seconds < 5 OR requested_lease_seconds > 900 THEN
    RAISE EXCEPTION 'worker lease seconds are out of range' USING ERRCODE = '22023';
  END IF;
  UPDATE public.ai_task_runs AS runs
  SET lease_expires_at = now() + pg_catalog.make_interval(secs => requested_lease_seconds), updated_at = now()
  WHERE runs.tenant_id = bomi.current_tenant_id()
    AND runs.requested_by_user_account_id = bomi.current_user_account_id()
    AND runs.id = target_run_id
    AND runs.status = 'running'
    AND runs.lease_token = expected_lease_token
    AND runs.lease_expires_at >= now();
  GET DIAGNOSTICS updated_count = ROW_COUNT;
  RETURN updated_count = 1;
END
$$;

CREATE OR REPLACE FUNCTION bomi.record_ai_task_run_failure(
  target_run_id uuid,
  expected_lease_token uuid,
  failure_code text,
  failure_retryable boolean,
  retry_after_seconds integer,
  usage_input_tokens integer,
  usage_output_tokens integer,
  usage_cached_input_tokens integer,
  usage_total_tokens integer,
  computed_estimated_cost_usd numeric,
  upstream_reported_cost_usd numeric
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  target_run record;
  clean_code text;
  next_status text;
  delay_seconds integer;
  usage_result jsonb;
BEGIN
  PERFORM bomi.require_ai_task_worker_caller();
  IF bomi.current_user_account_id() IS NULL OR bomi.current_tenant_id() IS NULL THEN
    RAISE EXCEPTION 'worker context is missing' USING ERRCODE = '42501';
  END IF;
  IF failure_retryable IS NULL THEN
    RAISE EXCEPTION 'failure retryable flag is required' USING ERRCODE = '22023';
  END IF;
  IF retry_after_seconds IS NULL OR retry_after_seconds < 0 OR retry_after_seconds > 86400 THEN
    RAISE EXCEPTION 'retry delay is invalid' USING ERRCODE = '22023';
  END IF;
  clean_code := COALESCE(NULLIF(left(btrim(failure_code), 80), ''), 'provider_failure');
  IF clean_code !~ '^[a-z0-9_]{1,80}$' THEN
    RAISE EXCEPTION 'failure code is invalid' USING ERRCODE = '22023';
  END IF;
  usage_result := bomi.ai_task_validate_usage(
    usage_input_tokens, usage_output_tokens, usage_cached_input_tokens, usage_total_tokens,
    computed_estimated_cost_usd, upstream_reported_cost_usd
  );
  SELECT runs.* INTO target_run
  FROM public.ai_task_runs AS runs
  WHERE runs.tenant_id = bomi.current_tenant_id()
    AND runs.requested_by_user_account_id = bomi.current_user_account_id()
    AND runs.id = target_run_id
    AND runs.status = 'running'
    AND runs.lease_token = expected_lease_token
    AND runs.lease_expires_at >= now()
  FOR UPDATE;
  IF target_run.id IS NULL THEN
    RAISE EXCEPTION 'ai task run lease was lost' USING ERRCODE = '42501';
  END IF;

  IF target_run.cancel_requested_at IS NOT NULL THEN
    next_status := 'cancelled';
    clean_code := 'cancelled';
  ELSIF failure_retryable = true AND target_run.attempt < target_run.max_attempts THEN
    next_status := 'queued';
  ELSE
    next_status := 'failed';
  END IF;
  delay_seconds := LEAST(300, retry_after_seconds);

  INSERT INTO public.ai_task_run_attempts (
    tenant_id, run_id, attempt_number, status, error_code, retryable,
    input_tokens, output_tokens, cached_input_tokens, total_tokens,
    estimated_cost_usd, provider_reported_cost_usd, estimated_cost_status,
    context_manifest, finished_at
  ) VALUES (
    bomi.current_tenant_id(), target_run_id, target_run.attempt,
    CASE WHEN next_status = 'cancelled' THEN 'cancelled' ELSE 'failed' END,
    clean_code, failure_retryable,
    (usage_result->>'input_tokens')::int, (usage_result->>'output_tokens')::int,
    (usage_result->>'cached_input_tokens')::int, (usage_result->>'total_tokens')::int,
    (usage_result->>'estimated_cost_usd')::numeric,
    (usage_result->>'provider_reported_cost_usd')::numeric,
    usage_result->>'estimated_cost_status', target_run.context_manifest, now()
  )
  ON CONFLICT (tenant_id, run_id, attempt_number) DO UPDATE
  SET status = EXCLUDED.status, error_code = EXCLUDED.error_code,
      retryable = EXCLUDED.retryable, input_tokens = EXCLUDED.input_tokens,
      output_tokens = EXCLUDED.output_tokens, cached_input_tokens = EXCLUDED.cached_input_tokens,
      total_tokens = EXCLUDED.total_tokens, estimated_cost_usd = EXCLUDED.estimated_cost_usd,
      provider_reported_cost_usd = EXCLUDED.provider_reported_cost_usd,
      estimated_cost_status = EXCLUDED.estimated_cost_status,
      context_manifest = EXCLUDED.context_manifest, finished_at = now();

  IF next_status = 'queued' THEN
    UPDATE public.ai_task_runs
    SET status = 'queued', available_at = now() + pg_catalog.make_interval(secs => delay_seconds),
        lease_owner = NULL, lease_token = NULL, lease_expires_at = NULL,
        error_code = clean_code, error_retryable = true,
        input_tokens = (usage_result->>'input_tokens')::int,
        output_tokens = (usage_result->>'output_tokens')::int,
        cached_input_tokens = (usage_result->>'cached_input_tokens')::int,
        total_tokens = (usage_result->>'total_tokens')::int,
        estimated_cost_usd = (usage_result->>'estimated_cost_usd')::numeric,
        provider_reported_cost_usd = (usage_result->>'provider_reported_cost_usd')::numeric,
        estimated_cost_status = usage_result->>'estimated_cost_status',
        updated_at = now()
    WHERE tenant_id = bomi.current_tenant_id() AND id = target_run_id;
  ELSIF next_status = 'cancelled' THEN
    UPDATE public.ai_task_runs
    SET status = 'cancelled', completed_at = now(), error_code = 'cancelled',
        lease_owner = NULL, lease_token = NULL, lease_expires_at = NULL,
        input_tokens = (usage_result->>'input_tokens')::int,
        output_tokens = (usage_result->>'output_tokens')::int,
        cached_input_tokens = (usage_result->>'cached_input_tokens')::int,
        total_tokens = (usage_result->>'total_tokens')::int,
        estimated_cost_usd = (usage_result->>'estimated_cost_usd')::numeric,
        provider_reported_cost_usd = (usage_result->>'provider_reported_cost_usd')::numeric,
        estimated_cost_status = usage_result->>'estimated_cost_status',
        updated_at = now()
    WHERE tenant_id = bomi.current_tenant_id() AND id = target_run_id;
  ELSE
    UPDATE public.ai_task_runs
    SET status = 'failed', completed_at = now(), error_code = clean_code,
        error_retryable = failure_retryable,
        lease_owner = NULL, lease_token = NULL, lease_expires_at = NULL,
        input_tokens = (usage_result->>'input_tokens')::int,
        output_tokens = (usage_result->>'output_tokens')::int,
        cached_input_tokens = (usage_result->>'cached_input_tokens')::int,
        total_tokens = (usage_result->>'total_tokens')::int,
        estimated_cost_usd = (usage_result->>'estimated_cost_usd')::numeric,
        provider_reported_cost_usd = (usage_result->>'provider_reported_cost_usd')::numeric,
        estimated_cost_status = usage_result->>'estimated_cost_status',
        updated_at = now()
    WHERE tenant_id = bomi.current_tenant_id() AND id = target_run_id;
  END IF;

  PERFORM bomi.append_audit_event(
    bomi.current_tenant_id(),
    CASE next_status WHEN 'queued' THEN 'ai_task_run.retry_scheduled'
                     WHEN 'cancelled' THEN 'ai_task_run.cancelled'
                     ELSE 'ai_task_run.failed' END,
    'ai_task_run', target_run_id,
    jsonb_build_object('error_code', clean_code, 'attempt', target_run.attempt,
                       'retryable', failure_retryable,
                       'estimated_cost_status', usage_result->>'estimated_cost_status')
  );
  RETURN next_status;
END
$$;

CREATE OR REPLACE FUNCTION bomi.complete_ai_task_run(
  target_run_id uuid,
  expected_lease_token uuid,
  run_output jsonb,
  supplied_citations jsonb,
  upstream_request_id text,
  usage_input_tokens integer,
  usage_output_tokens integer,
  usage_cached_input_tokens integer,
  usage_total_tokens integer,
  computed_estimated_cost_usd numeric,
  upstream_reported_cost_usd numeric
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  target_run record;
  resulting_status text;
  clean_error text;
  usage_result jsonb;
  clean_request_id text;
BEGIN
  PERFORM bomi.require_ai_task_worker_caller();
  IF bomi.current_user_account_id() IS NULL OR bomi.current_tenant_id() IS NULL THEN
    RAISE EXCEPTION 'worker context is missing' USING ERRCODE = '42501';
  END IF;
  IF upstream_request_id IS NOT NULL AND length(upstream_request_id) > 200 THEN
    RAISE EXCEPTION 'provider request id is invalid' USING ERRCODE = '23514';
  END IF;
  clean_request_id := NULLIF(left(btrim(COALESCE(upstream_request_id, '')), 200), '');
  SELECT runs.* INTO target_run
  FROM public.ai_task_runs AS runs
  WHERE runs.tenant_id = bomi.current_tenant_id()
    AND runs.requested_by_user_account_id = bomi.current_user_account_id()
    AND runs.id = target_run_id
    AND runs.status = 'running'
    AND runs.lease_token = expected_lease_token
    AND runs.lease_expires_at >= now()
  FOR UPDATE;
  IF target_run.id IS NULL THEN
    RAISE EXCEPTION 'ai task run lease was lost' USING ERRCODE = '42501';
  END IF;

  PERFORM bomi.ai_task_validate_output(run_output, supplied_citations);
  usage_result := bomi.ai_task_validate_usage(
    usage_input_tokens, usage_output_tokens, usage_cached_input_tokens, usage_total_tokens,
    computed_estimated_cost_usd, upstream_reported_cost_usd
  );

  IF target_run.cancel_requested_at IS NOT NULL THEN
    resulting_status := 'cancelled';
    clean_error := 'cancelled';
  ELSE
    resulting_status := 'succeeded';
    clean_error := NULL;
  END IF;

  IF resulting_status = 'succeeded' THEN
    INSERT INTO public.ai_task_run_citations (
      tenant_id, run_id, citation_id, source_module, source_kind, source_table,
      source_id, record, scope_type, scope_id, owner_user_account_id
    )
    SELECT bomi.current_tenant_id(), target_run_id,
           (cite.value->>'citationId')::uuid, cite.value->>'sourceModule',
           cite.value->>'sourceKind', cite.value->>'sourceTable',
           (cite.value->>'sourceId')::uuid, cite.value->'record',
           target_run.scope_type, target_run.scope_id, bomi.current_user_account_id()
    FROM pg_catalog.jsonb_array_elements(supplied_citations) AS cite(value)
    ON CONFLICT (tenant_id, run_id, citation_id) DO NOTHING;
  END IF;

  INSERT INTO public.ai_task_run_attempts (
    tenant_id, run_id, attempt_number, status, provider_request_id,
    input_tokens, output_tokens, cached_input_tokens, total_tokens,
    estimated_cost_usd, provider_reported_cost_usd, estimated_cost_status,
    context_manifest, finished_at
  ) VALUES (
    bomi.current_tenant_id(), target_run_id, target_run.attempt, resulting_status,
    clean_request_id,
    (usage_result->>'input_tokens')::int, (usage_result->>'output_tokens')::int,
    (usage_result->>'cached_input_tokens')::int, (usage_result->>'total_tokens')::int,
    (usage_result->>'estimated_cost_usd')::numeric,
    (usage_result->>'provider_reported_cost_usd')::numeric,
    usage_result->>'estimated_cost_status', target_run.context_manifest, now()
  )
  ON CONFLICT (tenant_id, run_id, attempt_number) DO UPDATE
  SET status = EXCLUDED.status, provider_request_id = EXCLUDED.provider_request_id,
      input_tokens = EXCLUDED.input_tokens, output_tokens = EXCLUDED.output_tokens,
      cached_input_tokens = EXCLUDED.cached_input_tokens, total_tokens = EXCLUDED.total_tokens,
      estimated_cost_usd = EXCLUDED.estimated_cost_usd,
      provider_reported_cost_usd = EXCLUDED.provider_reported_cost_usd,
      estimated_cost_status = EXCLUDED.estimated_cost_status,
      context_manifest = EXCLUDED.context_manifest, finished_at = now();

  UPDATE public.ai_task_runs
  SET status = resulting_status,
      output = CASE WHEN resulting_status = 'succeeded' THEN run_output ELSE NULL END,
      error_code = clean_error,
      error_retryable = CASE WHEN resulting_status = 'succeeded' THEN NULL ELSE false END,
      provider_request_id = clean_request_id,
      input_tokens = (usage_result->>'input_tokens')::int,
      output_tokens = (usage_result->>'output_tokens')::int,
      cached_input_tokens = (usage_result->>'cached_input_tokens')::int,
      total_tokens = (usage_result->>'total_tokens')::int,
      estimated_cost_usd = (usage_result->>'estimated_cost_usd')::numeric,
      provider_reported_cost_usd = (usage_result->>'provider_reported_cost_usd')::numeric,
      estimated_cost_status = usage_result->>'estimated_cost_status',
      completed_at = now(),
      lease_owner = NULL,
      lease_token = NULL,
      lease_expires_at = NULL,
      updated_at = now()
  WHERE tenant_id = bomi.current_tenant_id() AND id = target_run_id;

  PERFORM bomi.append_audit_event(
    bomi.current_tenant_id(),
    CASE resulting_status WHEN 'succeeded' THEN 'ai_task_run.succeeded' ELSE 'ai_task_run.cancelled' END,
    'ai_task_run', target_run_id,
    jsonb_build_object(
      'attempt', target_run.attempt,
      'input_tokens', (usage_result->>'input_tokens')::int,
      'output_tokens', (usage_result->>'output_tokens')::int,
      'total_tokens', (usage_result->>'total_tokens')::int,
      'estimated_cost_usd', (usage_result->>'estimated_cost_usd')::numeric,
      'provider_reported_cost_usd', (usage_result->>'provider_reported_cost_usd')::numeric,
      'estimated_cost_status', usage_result->>'estimated_cost_status',
      'citation_count', CASE WHEN resulting_status = 'succeeded' THEN pg_catalog.jsonb_array_length(supplied_citations) ELSE 0 END
    )
  );
  RETURN resulting_status;
END
$$;

CREATE OR REPLACE FUNCTION bomi.review_ai_task_run(
  target_run_id uuid,
  review_decision text,
  review_conclusion text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  target_run record;
  new_id uuid;
BEGIN
  IF bomi.current_user_account_id() IS NULL OR bomi.current_tenant_id() IS NULL
     OR NOT bomi.account_is_active_member(bomi.current_tenant_id(), bomi.current_user_account_id())
  THEN
    RAISE EXCEPTION 'ai review is not granted' USING ERRCODE = '42501';
  END IF;
  SELECT runs.* INTO target_run
  FROM public.ai_task_runs AS runs
  WHERE runs.tenant_id = bomi.current_tenant_id() AND runs.id = target_run_id;
  IF target_run.id IS NULL
     OR NOT bomi.current_actor_holds_ai_permission('ai.review_output', target_run.scope_type, target_run.scope_id)
  THEN
    RAISE EXCEPTION 'ai review is not granted' USING ERRCODE = '42501';
  END IF;
  IF target_run.status <> 'succeeded' OR target_run.output IS NULL THEN
    RAISE EXCEPTION 'only a successful AI output can be reviewed' USING ERRCODE = '23514';
  END IF;
  IF target_run.requested_by_user_account_id = bomi.current_user_account_id() THEN
    RAISE EXCEPTION 'an AI output review is a different actor' USING ERRCODE = '42501';
  END IF;
  IF review_decision IS NULL OR review_decision NOT IN ('accepted', 'accepted_with_changes', 'rejected') THEN
    RAISE EXCEPTION 'review decision is not recognised' USING ERRCODE = '23514';
  END IF;
  IF review_conclusion IS NULL OR length(btrim(review_conclusion)) = 0 OR length(review_conclusion) > 5000 THEN
    RAISE EXCEPTION 'review conclusion is invalid' USING ERRCODE = '23514';
  END IF;

  new_id := pg_catalog.gen_random_uuid();
  INSERT INTO public.ai_task_run_reviews (
    id, tenant_id, run_id, decision, conclusion, scope_type, scope_id, owner_user_account_id
  ) VALUES (
    new_id, bomi.current_tenant_id(), target_run_id, review_decision, btrim(review_conclusion),
    target_run.scope_type, target_run.scope_id, bomi.current_user_account_id()
  );

  PERFORM bomi.append_audit_event(
    bomi.current_tenant_id(), 'ai_task_run.reviewed', 'ai_task_run', target_run_id,
    jsonb_build_object('decision', review_decision)
  );
  RETURN new_id;
END
$$;


CREATE OR REPLACE FUNCTION bomi.record_ai_task_run_context(
  target_run_id uuid,
  expected_lease_token uuid,
  manifest jsonb
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  target_run record;
  updated_count integer;
BEGIN
  PERFORM bomi.require_ai_task_worker_caller();
  IF bomi.current_user_account_id() IS NULL OR bomi.current_tenant_id() IS NULL THEN
    RAISE EXCEPTION 'worker context is missing' USING ERRCODE = '42501';
  END IF;
  PERFORM bomi.ai_task_validate_context_manifest(manifest);
  SELECT runs.* INTO target_run
  FROM public.ai_task_runs AS runs
  WHERE runs.tenant_id = bomi.current_tenant_id()
    AND runs.requested_by_user_account_id = bomi.current_user_account_id()
    AND runs.id = target_run_id
    AND runs.status = 'running'
    AND runs.lease_token = expected_lease_token
    AND runs.lease_expires_at >= now()
  FOR UPDATE;
  IF target_run.id IS NULL THEN
    RETURN false;
  END IF;
  IF manifest->>'taskKey' IS DISTINCT FROM target_run.task_key
     OR (manifest->>'taskVersion')::int IS DISTINCT FROM target_run.task_version
     OR manifest->>'scopeType' IS DISTINCT FROM target_run.scope_type
     OR (manifest->>'scopeId') IS DISTINCT FROM target_run.scope_id::text
     OR (manifest->>'periodDays')::int IS DISTINCT FROM (target_run.parameters->>'periodDays')::int
  THEN
    RAISE EXCEPTION 'context manifest does not match the task run' USING ERRCODE = '23514';
  END IF;
  UPDATE public.ai_task_runs
  SET context_manifest = manifest, updated_at = now()
  WHERE tenant_id = bomi.current_tenant_id() AND id = target_run_id;
  GET DIAGNOSTICS updated_count = ROW_COUNT;
  RETURN updated_count = 1;
END
$$;

CREATE OR REPLACE FUNCTION bomi.ai_task_worker_cancel_requested(
  target_run_id uuid,
  expected_lease_token uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  target_run record;
BEGIN
  PERFORM bomi.require_ai_task_worker_caller();
  IF bomi.current_user_account_id() IS NULL OR bomi.current_tenant_id() IS NULL THEN
    RAISE EXCEPTION 'worker context is missing' USING ERRCODE = '42501';
  END IF;
  SELECT runs.* INTO target_run
  FROM public.ai_task_runs AS runs
  WHERE runs.tenant_id = bomi.current_tenant_id()
    AND runs.requested_by_user_account_id = bomi.current_user_account_id()
    AND runs.id = target_run_id
    AND runs.status = 'running'
    AND runs.lease_token = expected_lease_token
    AND runs.lease_expires_at >= now();
  IF target_run.id IS NULL THEN
    RAISE EXCEPTION 'ai task run lease was lost' USING ERRCODE = '42501';
  END IF;
  RETURN target_run.cancel_requested_at IS NOT NULL;
END
$$;

CREATE OR REPLACE FUNCTION bomi.record_ai_task_run_abandoned_attempt(
  target_run_id uuid,
  expected_attempt integer,
  failure_code text,
  usage_input_tokens integer,
  usage_output_tokens integer,
  usage_cached_input_tokens integer,
  usage_total_tokens integer,
  computed_estimated_cost_usd numeric,
  upstream_reported_cost_usd numeric
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  target_run record;
  usage_result jsonb;
  clean_code text;
BEGIN
  PERFORM bomi.require_ai_task_worker_caller();
  IF bomi.current_user_account_id() IS NULL OR bomi.current_tenant_id() IS NULL THEN
    RAISE EXCEPTION 'worker context is missing' USING ERRCODE = '42501';
  END IF;
  IF expected_attempt IS NULL OR expected_attempt < 1 THEN
    RAISE EXCEPTION 'attempt number is invalid' USING ERRCODE = '22023';
  END IF;
  clean_code := COALESCE(NULLIF(left(btrim(failure_code), 80), ''), 'lease_lost');
  IF clean_code !~ '^[a-z0-9_]{1,80}$' THEN
    RAISE EXCEPTION 'failure code is invalid' USING ERRCODE = '22023';
  END IF;
  usage_result := bomi.ai_task_validate_usage(
    usage_input_tokens, usage_output_tokens, usage_cached_input_tokens, usage_total_tokens,
    computed_estimated_cost_usd, upstream_reported_cost_usd
  );
  SELECT runs.* INTO target_run
  FROM public.ai_task_runs AS runs
  WHERE runs.tenant_id = bomi.current_tenant_id()
    AND runs.requested_by_user_account_id = bomi.current_user_account_id()
    AND runs.id = target_run_id
    AND runs.attempt >= expected_attempt;
  IF target_run.id IS NULL THEN
    RAISE EXCEPTION 'ai task run was not found' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.ai_task_run_attempts (
    tenant_id, run_id, attempt_number, status, error_code, retryable,
    input_tokens, output_tokens, cached_input_tokens, total_tokens,
    estimated_cost_usd, provider_reported_cost_usd, estimated_cost_status,
    context_manifest, finished_at
  ) VALUES (
    bomi.current_tenant_id(), target_run_id, expected_attempt, 'failed', clean_code, false,
    (usage_result->>'input_tokens')::int, (usage_result->>'output_tokens')::int,
    (usage_result->>'cached_input_tokens')::int, (usage_result->>'total_tokens')::int,
    (usage_result->>'estimated_cost_usd')::numeric,
    (usage_result->>'provider_reported_cost_usd')::numeric,
    usage_result->>'estimated_cost_status', target_run.context_manifest, now()
  )
  ON CONFLICT (tenant_id, run_id, attempt_number) DO NOTHING;
  RETURN true;
END
$$;


-- Static allowlisted context queries, mirroring task-catalogue.ts. Each query is
-- an internal constant; callers never provide SQL. The helper is not executable
-- by application or worker roles.
CREATE OR REPLACE FUNCTION bomi.ai_task_context_queries()
RETURNS TABLE (
  task_key text,
  query_index integer,
  source_module text,
  source_kind text,
  source_table text,
  windowed boolean,
  sql text
)
LANGUAGE sql
IMMUTABLE
SET search_path = pg_catalog
AS $context_queries$
  VALUES
  ('inventory', 0, 'inventory', 'inventory_item', 'inventory_items', false, $ctx0$SELECT item.id, pg_catalog.jsonb_build_object(
            'id', item.id, 'name', item.name, 'sku', item.sku,
            'archived_at', item.archived_at, 'created_at', item.created_at
          ) AS record
          FROM public.inventory_items AS item
          WHERE item.tenant_id = bomi.current_tenant_id() AND item.scope_type = $1 AND item.scope_id = $2::uuid
            AND item.archived_at IS NULL
          ORDER BY item.created_at DESC, item.id
          LIMIT $3$ctx0$),
  ('inventory', 1, 'inventory', 'inventory_location', 'inventory_locations', false, $ctx1$SELECT location.id, pg_catalog.jsonb_build_object(
            'id', location.id, 'name', location.name, 'archived_at', location.archived_at, 'created_at', location.created_at
          ) AS record
          FROM public.inventory_locations AS location
          WHERE location.tenant_id = bomi.current_tenant_id() AND location.scope_type = $1 AND location.scope_id = $2::uuid
            AND location.archived_at IS NULL
          ORDER BY location.created_at DESC, location.id
          LIMIT $3$ctx1$),
  ('inventory', 2, 'inventory', 'inventory_movement', 'inventory_movements', true, $ctx2$SELECT movement.id, pg_catalog.jsonb_build_object(
            'id', movement.id, 'item_id', movement.item_id, 'movement_kind', movement.movement_kind,
            'quantity', movement.quantity, 'source_location_id', movement.source_location_id,
            'destination_location_id', movement.destination_location_id, 'reason', movement.reason,
            'created_at', movement.created_at
          ) AS record
          FROM public.inventory_movements AS movement
          WHERE movement.tenant_id = bomi.current_tenant_id() AND movement.scope_type = $1 AND movement.scope_id = $2::uuid
            AND movement.created_at >= now() - ($4::int * interval '1 day')
          ORDER BY movement.created_at DESC, movement.id
          LIMIT $3$ctx2$),
  ('inventory', 3, 'inventory', 'inventory_count', 'inventory_counts', true, $ctx3$SELECT counted.id, pg_catalog.jsonb_build_object(
            'id', counted.id, 'item_id', counted.item_id, 'location_id', counted.location_id,
            'counted_quantity', counted.counted_quantity, 'on_hand_quantity', counted.on_hand_quantity,
            'reason', counted.reason, 'created_at', counted.created_at
          ) AS record
          FROM public.inventory_counts AS counted
          WHERE counted.tenant_id = bomi.current_tenant_id() AND counted.scope_type = $1 AND counted.scope_id = $2::uuid
            AND counted.created_at >= now() - ($4::int * interval '1 day')
          ORDER BY counted.created_at DESC, counted.id
          LIMIT $3$ctx3$),
  ('product_performance', 0, 'commerce', 'commerce_product', 'commerce_products', false, $ctx0$SELECT product.id, pg_catalog.jsonb_build_object(
            'id', product.id, 'slug', product.slug, 'name', product.name,
            'product_type', product.product_type, 'status', product.status, 'created_at', product.created_at
          ) AS record
          FROM public.commerce_products AS product
          WHERE product.tenant_id = bomi.current_tenant_id() AND $1 = 'business' AND product.business_id = $2::uuid
          ORDER BY product.updated_at DESC, product.id
          LIMIT $3$ctx0$),
  ('product_performance', 1, 'commerce', 'commerce_product_variant', 'commerce_product_variants', false, $ctx1$SELECT variant.id, pg_catalog.jsonb_build_object(
            'id', variant.id, 'product_id', variant.product_id, 'sku', variant.sku,
            'name', variant.name, 'status', variant.status, 'created_at', variant.created_at
          ) AS record
          FROM public.commerce_product_variants AS variant
          JOIN public.commerce_products AS product
            ON product.tenant_id = variant.tenant_id AND product.id = variant.product_id
          WHERE variant.tenant_id = bomi.current_tenant_id() AND $1 = 'business' AND product.business_id = $2::uuid
          ORDER BY variant.created_at DESC, variant.id
          LIMIT $3$ctx1$),
  ('product_performance', 2, 'commerce', 'commerce_price', 'commerce_prices', false, $ctx2$SELECT price.id, pg_catalog.jsonb_build_object(
            'id', price.id, 'variant_id', price.variant_id, 'amount_minor', price.amount_minor,
            'compare_at_minor', price.compare_at_minor, 'tax_behavior', price.tax_behavior,
            'created_at', price.created_at
          ) AS record
          FROM public.commerce_prices AS price
          JOIN public.commerce_product_variants AS variant
            ON variant.tenant_id = price.tenant_id AND variant.id = price.variant_id
          JOIN public.commerce_products AS product
            ON product.tenant_id = variant.tenant_id AND product.id = variant.product_id
          WHERE price.tenant_id = bomi.current_tenant_id() AND $1 = 'business' AND product.business_id = $2::uuid
          ORDER BY price.updated_at DESC, price.id
          LIMIT $3$ctx2$),
  ('product_performance', 3, 'commerce', 'commerce_order', 'commerce_orders', true, $ctx3$SELECT orders.id, pg_catalog.jsonb_build_object(
            'id', orders.id, 'public_reference', orders.public_reference, 'status', orders.status,
            'payment_status', orders.payment_status, 'currency_code', orders.currency_code,
            'subtotal_minor', orders.subtotal_minor, 'delivery_fee_minor', orders.delivery_fee_minor,
            'discount_minor', orders.discount_minor, 'tax_minor', orders.tax_minor,
            'total_minor', orders.total_minor, 'fulfilment_method', orders.fulfilment_method,
            'placed_at', orders.placed_at
          ) AS record
          FROM public.commerce_orders AS orders
          WHERE orders.tenant_id = bomi.current_tenant_id() AND $1 = 'business' AND orders.business_id = $2::uuid
            AND orders.placed_at >= now() - ($4::int * interval '1 day')
          ORDER BY orders.placed_at DESC, orders.id
          LIMIT $3$ctx3$),
  ('product_performance', 4, 'commerce', 'commerce_order_line', 'commerce_order_lines', true, $ctx4$SELECT line.id, pg_catalog.jsonb_build_object(
            'id', line.id, 'order_id', line.order_id, 'product_id', line.product_id,
            'sku', line.sku, 'quantity', line.quantity, 'unit_price_minor', line.unit_price_minor,
            'line_total_minor', line.line_total_minor, 'product_name', line.product_name,
            'variant_name', line.variant_name, 'placed_at', orders.placed_at
          ) AS record
          FROM public.commerce_order_lines AS line
          JOIN public.commerce_orders AS orders
            ON orders.tenant_id = line.tenant_id AND orders.id = line.order_id
          WHERE line.tenant_id = bomi.current_tenant_id() AND $1 = 'business' AND orders.business_id = $2::uuid
            AND orders.placed_at >= now() - ($4::int * interval '1 day')
          ORDER BY orders.placed_at DESC, line.id
          LIMIT $3$ctx4$),
  ('procurement', 0, 'procurement', 'procurement_supplier', 'procurement_suppliers', false, $ctx0$SELECT supplier.id, pg_catalog.jsonb_build_object(
            'id', supplier.id, 'name', supplier.name, 'created_at', supplier.created_at
          ) AS record
          FROM public.procurement_suppliers AS supplier
          WHERE supplier.tenant_id = bomi.current_tenant_id() AND supplier.scope_type = $1 AND supplier.scope_id = $2::uuid
          ORDER BY supplier.created_at DESC, supplier.id
          LIMIT $3$ctx0$),
  ('procurement', 1, 'procurement', 'procurement_requisition', 'procurement_requisitions', true, $ctx1$SELECT requisition.id, pg_catalog.jsonb_build_object(
            'id', requisition.id, 'item_id', requisition.item_id, 'quantity', requisition.quantity,
            'description', requisition.description, 'created_at', requisition.created_at
          ) AS record
          FROM public.procurement_requisitions AS requisition
          WHERE requisition.tenant_id = bomi.current_tenant_id() AND requisition.scope_type = $1 AND requisition.scope_id = $2::uuid
            AND requisition.created_at >= now() - ($4::int * interval '1 day')
          ORDER BY requisition.created_at DESC, requisition.id
          LIMIT $3$ctx1$),
  ('procurement', 2, 'procurement', 'procurement_order', 'procurement_orders', true, $ctx2$SELECT orders.id, pg_catalog.jsonb_build_object(
            'id', orders.id, 'requisition_id', orders.requisition_id, 'supplier_id', orders.supplier_id,
            'item_id', orders.item_id, 'quantity', orders.quantity, 'created_at', orders.created_at
          ) AS record
          FROM public.procurement_orders AS orders
          WHERE orders.tenant_id = bomi.current_tenant_id() AND orders.scope_type = $1 AND orders.scope_id = $2::uuid
            AND orders.created_at >= now() - ($4::int * interval '1 day')
          ORDER BY orders.created_at DESC, orders.id
          LIMIT $3$ctx2$),
  ('procurement', 3, 'procurement', 'procurement_receipt', 'procurement_receipts', true, $ctx3$SELECT receipt.id, pg_catalog.jsonb_build_object(
            'id', receipt.id, 'order_id', receipt.order_id, 'location_id', receipt.location_id,
            'created_at', receipt.created_at
          ) AS record
          FROM public.procurement_receipts AS receipt
          WHERE receipt.tenant_id = bomi.current_tenant_id() AND receipt.scope_type = $1 AND receipt.scope_id = $2::uuid
            AND receipt.created_at >= now() - ($4::int * interval '1 day')
          ORDER BY receipt.created_at DESC, receipt.id
          LIMIT $3$ctx3$),
  ('procurement', 4, 'procurement', 'procurement_invoice_match', 'procurement_invoice_matches', true, $ctx4$SELECT matched.id, pg_catalog.jsonb_build_object(
            'id', matched.id, 'receipt_id', matched.receipt_id, 'invoice_id', matched.invoice_id,
            'created_at', matched.created_at
          ) AS record
          FROM public.procurement_invoice_matches AS matched
          WHERE matched.tenant_id = bomi.current_tenant_id() AND matched.scope_type = $1 AND matched.scope_id = $2::uuid
            AND matched.created_at >= now() - ($4::int * interval '1 day')
          ORDER BY matched.created_at DESC, matched.id
          LIMIT $3$ctx4$),
  ('operations', 0, 'reporting', 'operational_exception', 'operational_exceptions', true, $ctx0$SELECT exception_row.id, pg_catalog.jsonb_build_object(
            'id', exception_row.id, 'source_module', exception_row.source_module,
            'source_kind', exception_row.source_kind, 'source_id', exception_row.source_id,
            'description', exception_row.description, 'created_at', exception_row.created_at
          ) AS record
          FROM public.operational_exceptions AS exception_row
          WHERE exception_row.tenant_id = bomi.current_tenant_id() AND exception_row.scope_type = $1 AND exception_row.scope_id = $2::uuid
            AND exception_row.created_at >= now() - ($4::int * interval '1 day')
          ORDER BY exception_row.created_at DESC, exception_row.id
          LIMIT $3$ctx0$),
  ('finance', 0, 'finance', 'finance_ledger_account', 'finance_ledger_accounts', false, $ctx0$SELECT account.id, pg_catalog.jsonb_build_object(
            'id', account.id, 'code', account.code, 'name', account.name,
            'account_type', account.account_type, 'status', account.status
          ) AS record
          FROM public.finance_ledger_accounts AS account
          WHERE account.tenant_id = bomi.current_tenant_id() AND account.scope_type = $1 AND account.scope_id = $2::uuid
          ORDER BY account.code, account.id
          LIMIT $3$ctx0$),
  ('finance', 1, 'finance', 'finance_invoice', 'finance_invoices', true, $ctx1$SELECT invoice.id, pg_catalog.jsonb_build_object(
            'id', invoice.id, 'amount', invoice.amount, 'currency_code', invoice.currency_code,
            'description', invoice.description, 'created_at', invoice.created_at
          ) AS record
          FROM public.finance_invoices AS invoice
          WHERE invoice.tenant_id = bomi.current_tenant_id() AND invoice.scope_type = $1 AND invoice.scope_id = $2::uuid
            AND invoice.created_at >= now() - ($4::int * interval '1 day')
          ORDER BY invoice.created_at DESC, invoice.id
          LIMIT $3$ctx1$),
  ('finance', 2, 'finance', 'finance_payment', 'finance_payments', true, $ctx2$SELECT payment.id, pg_catalog.jsonb_build_object(
            'id', payment.id, 'amount', payment.amount, 'currency_code', payment.currency_code,
            'description', payment.description, 'invoice_id', payment.invoice_id, 'created_at', payment.created_at
          ) AS record
          FROM public.finance_payments AS payment
          WHERE payment.tenant_id = bomi.current_tenant_id() AND payment.scope_type = $1 AND payment.scope_id = $2::uuid
            AND payment.created_at >= now() - ($4::int * interval '1 day')
          ORDER BY payment.created_at DESC, payment.id
          LIMIT $3$ctx2$),
  ('finance', 3, 'finance', 'finance_budget', 'finance_budgets', false, $ctx3$SELECT budget.id, pg_catalog.jsonb_build_object(
            'id', budget.id, 'account_id', budget.account_id, 'amount', budget.amount,
            'currency_code', budget.currency_code, 'period_start', budget.period_start,
            'period_end', budget.period_end
          ) AS record
          FROM public.finance_budgets AS budget
          WHERE budget.tenant_id = bomi.current_tenant_id() AND budget.scope_type = $1 AND budget.scope_id = $2::uuid
          ORDER BY budget.period_end DESC, budget.id
          LIMIT $3$ctx3$),
  ('finance', 4, 'finance', 'finance_commitment', 'finance_commitments', false, $ctx4$SELECT commitment.id, pg_catalog.jsonb_build_object(
            'id', commitment.id, 'account_id', commitment.account_id, 'amount', commitment.amount,
            'currency_code', commitment.currency_code, 'description', commitment.description,
            'created_at', commitment.created_at
          ) AS record
          FROM public.finance_commitments AS commitment
          WHERE commitment.tenant_id = bomi.current_tenant_id() AND commitment.scope_type = $1 AND commitment.scope_id = $2::uuid
          ORDER BY commitment.created_at DESC, commitment.id
          LIMIT $3$ctx4$)
$context_queries$;

-- Worker-only authorised context load. The worker role has no table privileges;
-- this SECURITY DEFINER function validates the live lease token, exact run/task
-- identity and module read permissions before running the static allowlisted
-- queries with tenant and node filters. Minimal response projection is applied
-- again in TypeScript before prompt construction.
CREATE OR REPLACE FUNCTION bomi.load_ai_task_context(
  target_run_id uuid,
  expected_lease_token uuid,
  requested_task_key text,
  requested_task_version integer,
  expected_scope_type text,
  expected_scope_id uuid,
  requested_parameters jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  target_run record;
  query_row record;
  rows_json jsonb;
  queries_json jsonb := '[]'::jsonb;
  period_days integer;
  max_records integer;
BEGIN
  PERFORM bomi.require_ai_task_worker_caller();
  IF bomi.current_user_account_id() IS NULL OR bomi.current_tenant_id() IS NULL THEN
    RAISE EXCEPTION 'worker context is missing' USING ERRCODE = '42501';
  END IF;
  IF requested_task_key IS NULL
     OR requested_task_key NOT IN ('inventory', 'product_performance', 'procurement', 'operations', 'finance')
     OR requested_task_version IS NULL OR requested_task_version <> 1
     OR expected_scope_type IS NULL
     OR expected_scope_type NOT IN ('legal_entity', 'business', 'brand', 'branch', 'location')
     OR expected_scope_id IS NULL
     OR requested_parameters IS NULL
     OR pg_catalog.jsonb_typeof(requested_parameters) <> 'object'
     OR requested_parameters - ARRAY['periodDays', 'maxRecords', 'focus'] <> '{}'::jsonb
     OR pg_catalog.jsonb_typeof(requested_parameters->'periodDays') IS DISTINCT FROM 'number'
     OR pg_catalog.jsonb_typeof(requested_parameters->'maxRecords') IS DISTINCT FROM 'number'
     OR COALESCE(requested_parameters->>'periodDays', '') !~ '^[0-9]{1,4}$'
     OR COALESCE(requested_parameters->>'maxRecords', '') !~ '^[0-9]{1,3}$'
  THEN
    RAISE EXCEPTION 'task context request is invalid' USING ERRCODE = '23514';
  END IF;
  period_days := (requested_parameters->>'periodDays')::int;
  max_records := (requested_parameters->>'maxRecords')::int;
  IF period_days < 1 OR period_days > 365 OR max_records < 1 OR max_records > 50 THEN
    RAISE EXCEPTION 'task context parameters are out of range' USING ERRCODE = '23514';
  END IF;
  IF requested_parameters ? 'focus'
     AND (pg_catalog.jsonb_typeof(requested_parameters->'focus') <> 'string'
          OR length(btrim(COALESCE(requested_parameters->>'focus', ''))) < 1
          OR length(requested_parameters->>'focus') > 1000)
  THEN
    RAISE EXCEPTION 'task context focus is invalid' USING ERRCODE = '23514';
  END IF;
  IF requested_task_key = 'product_performance' AND expected_scope_type <> 'business' THEN
    RAISE EXCEPTION 'task is not available at this node' USING ERRCODE = '23514';
  END IF;

  SELECT runs.* INTO target_run
  FROM public.ai_task_runs AS runs
  WHERE runs.tenant_id = bomi.current_tenant_id()
    AND runs.requested_by_user_account_id = bomi.current_user_account_id()
    AND runs.id = target_run_id
    AND runs.status = 'running'
    AND runs.lease_token = expected_lease_token
    AND runs.lease_expires_at >= now()
  FOR SHARE;
  IF target_run.id IS NULL THEN
    RAISE EXCEPTION 'ai task run lease was lost' USING ERRCODE = '42501';
  END IF;
  IF target_run.task_key IS DISTINCT FROM requested_task_key
     OR target_run.task_version IS DISTINCT FROM requested_task_version
     OR target_run.scope_type IS DISTINCT FROM expected_scope_type
     OR target_run.scope_id IS DISTINCT FROM expected_scope_id
     OR target_run.parameters IS DISTINCT FROM requested_parameters
     OR target_run.cancel_requested_at IS NOT NULL
  THEN
    RAISE EXCEPTION 'task context request does not match the task run' USING ERRCODE = '23514';
  END IF;
  IF NOT bomi.ai_task_actor_has_module_permission(requested_task_key, expected_scope_type, expected_scope_id) THEN
    RAISE EXCEPTION 'task module permission is not granted' USING ERRCODE = '42501';
  END IF;

  FOR query_row IN
    SELECT q.* FROM bomi.ai_task_context_queries() AS q
    WHERE q.task_key = requested_task_key
    ORDER BY q.query_index
  LOOP
    IF query_row.windowed THEN
      EXECUTE pg_catalog.format(
        'SELECT COALESCE(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(''id'', q.id, ''record'', q.record)), ''[]''::jsonb) FROM (%s) AS q',
        query_row.sql
      )
      INTO rows_json
      USING expected_scope_type, expected_scope_id, max_records, period_days;
    ELSE
      EXECUTE pg_catalog.format(
        'SELECT COALESCE(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(''id'', q.id, ''record'', q.record)), ''[]''::jsonb) FROM (%s) AS q',
        query_row.sql
      )
      INTO rows_json
      USING expected_scope_type, expected_scope_id, max_records;
    END IF;
    queries_json := queries_json || pg_catalog.jsonb_build_array(
      pg_catalog.jsonb_build_object(
        'queryIndex', query_row.query_index,
        'sourceModule', query_row.source_module,
        'sourceKind', query_row.source_kind,
        'sourceTable', query_row.source_table,
        'rows', rows_json
      )
    );
  END LOOP;

  RETURN pg_catalog.jsonb_build_object(
    'taskKey', requested_task_key,
    'taskVersion', requested_task_version,
    'scopeType', expected_scope_type,
    'scopeId', expected_scope_id,
    'parameters', requested_parameters,
    'queries', queries_json
  );
END
$$;


-- Ownership: every new table, trigger/helper, validator and RPC is owned by the
-- dedicated NOLOGIN BYPASSRLS owner. SECURITY DEFINER functions therefore run as
-- that owner and its write guard recognises only that owner role.
ALTER TABLE public.ai_provider_connections OWNER TO bomi_ai_task_worker_owner;
ALTER TABLE public.ai_provider_credentials OWNER TO bomi_ai_task_worker_owner;
ALTER TABLE public.ai_executable_models OWNER TO bomi_ai_task_worker_owner;
ALTER TABLE public.ai_task_runs OWNER TO bomi_ai_task_worker_owner;
ALTER TABLE public.ai_task_run_attempts OWNER TO bomi_ai_task_worker_owner;
ALTER TABLE public.ai_task_run_citations OWNER TO bomi_ai_task_worker_owner;
ALTER TABLE public.ai_task_run_reviews OWNER TO bomi_ai_task_worker_owner;

ALTER FUNCTION bomi.reject_invalid_ai_permission() OWNER TO bomi_ai_task_worker_owner;
ALTER FUNCTION bomi.require_ai_infrastructure_function() OWNER TO bomi_ai_task_worker_owner;
ALTER FUNCTION bomi.require_ai_task_worker_caller() OWNER TO bomi_ai_task_worker_owner;
ALTER FUNCTION bomi.ai_task_actor_has_module_permission(text, text, uuid) OWNER TO bomi_ai_task_worker_owner;
ALTER FUNCTION bomi.ai_task_validate_usage(integer, integer, integer, integer, numeric, numeric) OWNER TO bomi_ai_task_worker_owner;
ALTER FUNCTION bomi.ai_task_validate_context_manifest(jsonb) OWNER TO bomi_ai_task_worker_owner;
ALTER FUNCTION bomi.ai_task_validate_output(jsonb, jsonb) OWNER TO bomi_ai_task_worker_owner;
ALTER FUNCTION bomi.ai_task_context_queries() OWNER TO bomi_ai_task_worker_owner;
ALTER FUNCTION bomi.create_ai_provider_connection(uuid, text, text, text, text, text[], jsonb, text, uuid, text, text, text, integer, text) OWNER TO bomi_ai_task_worker_owner;
ALTER FUNCTION bomi.rotate_ai_provider_credential(uuid, text, text, text, integer, text) OWNER TO bomi_ai_task_worker_owner;
ALTER FUNCTION bomi.revoke_ai_provider_connection(uuid) OWNER TO bomi_ai_task_worker_owner;
ALTER FUNCTION bomi.create_ai_executable_model(uuid, text, text, text[], integer, integer, numeric, numeric) OWNER TO bomi_ai_task_worker_owner;
ALTER FUNCTION bomi.read_ai_execution_target(uuid, text, uuid) OWNER TO bomi_ai_task_worker_owner;
ALTER FUNCTION bomi.create_ai_task_run(text, integer, uuid, text, jsonb, text, uuid) OWNER TO bomi_ai_task_worker_owner;
ALTER FUNCTION bomi.cancel_ai_task_run(uuid) OWNER TO bomi_ai_task_worker_owner;
ALTER FUNCTION bomi.claim_ai_task_run(text, integer) OWNER TO bomi_ai_task_worker_owner;
ALTER FUNCTION bomi.renew_ai_task_run_lease(uuid, uuid, integer) OWNER TO bomi_ai_task_worker_owner;
ALTER FUNCTION bomi.record_ai_task_run_failure(uuid, uuid, text, boolean, integer, integer, integer, integer, integer, numeric, numeric) OWNER TO bomi_ai_task_worker_owner;
ALTER FUNCTION bomi.complete_ai_task_run(uuid, uuid, jsonb, jsonb, text, integer, integer, integer, integer, numeric, numeric) OWNER TO bomi_ai_task_worker_owner;
ALTER FUNCTION bomi.review_ai_task_run(uuid, text, text) OWNER TO bomi_ai_task_worker_owner;
ALTER FUNCTION bomi.record_ai_task_run_context(uuid, uuid, jsonb) OWNER TO bomi_ai_task_worker_owner;
ALTER FUNCTION bomi.ai_task_worker_cancel_requested(uuid, uuid) OWNER TO bomi_ai_task_worker_owner;
ALTER FUNCTION bomi.record_ai_task_run_abandoned_attempt(uuid, integer, text, integer, integer, integer, integer, numeric, numeric) OWNER TO bomi_ai_task_worker_owner;
ALTER FUNCTION bomi.load_ai_task_context(uuid, uuid, text, integer, text, uuid, jsonb) OWNER TO bomi_ai_task_worker_owner;

-- The owner needs only the read/execute surface required by the functions above;
-- it cannot delete or truncate any table and the write-guard trigger refuses all
-- direct DML from every role other than the owner executing a definer RPC.
GRANT SELECT ON TABLE
  public.permissions,
  public.ai_permission_grants,
  public.legal_entities,
  public.businesses,
  public.brands,
  public.branches,
  public.locations,
  public.inventory_permission_grants,
  public.commerce_permission_grants,
  public.procurement_permission_grants,
  public.reporting_permission_grants,
  public.finance_permission_grants,
  public.inventory_items,
  public.inventory_locations,
  public.inventory_movements,
  public.inventory_counts,
  public.commerce_products,
  public.commerce_product_variants,
  public.commerce_prices,
  public.commerce_orders,
  public.commerce_order_lines,
  public.procurement_suppliers,
  public.procurement_requisitions,
  public.procurement_orders,
  public.procurement_receipts,
  public.procurement_invoice_matches,
  public.operational_exceptions,
  public.finance_ledger_accounts,
  public.finance_invoices,
  public.finance_payments,
  public.finance_budgets,
  public.finance_commitments
TO bomi_ai_task_worker_owner;

GRANT EXECUTE ON FUNCTION bomi.current_user_account_id() TO bomi_ai_task_worker_owner;
GRANT EXECUTE ON FUNCTION bomi.current_tenant_id() TO bomi_ai_task_worker_owner;
GRANT EXECUTE ON FUNCTION bomi.is_active_member(uuid) TO bomi_ai_task_worker_owner;
GRANT EXECUTE ON FUNCTION bomi.account_is_active_member(uuid, uuid) TO bomi_ai_task_worker_owner;
GRANT EXECUTE ON FUNCTION bomi.organisation_scope_exists(uuid, text, uuid) TO bomi_ai_task_worker_owner;
GRANT EXECUTE ON FUNCTION bomi.current_actor_holds_ai_permission(text, text, uuid) TO bomi_ai_task_worker_owner;
GRANT EXECUTE ON FUNCTION bomi.append_audit_event(uuid, text, text, uuid, jsonb) TO bomi_ai_task_worker_owner;

-- No worker table privileges are granted to API, worker or optional login roles.
REVOKE ALL ON TABLE
  public.ai_provider_connections,
  public.ai_provider_credentials,
  public.ai_executable_models,
  public.ai_task_runs,
  public.ai_task_run_attempts,
  public.ai_task_run_citations,
  public.ai_task_run_reviews
FROM bomi_ai_task_worker;
DO $revoke_login_tables$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'bomi_ai_task_worker_login') THEN
    EXECUTE 'REVOKE ALL ON TABLE
      public.ai_provider_connections,
      public.ai_provider_credentials,
      public.ai_executable_models,
      public.ai_task_runs,
      public.ai_task_run_attempts,
      public.ai_task_run_citations,
      public.ai_task_run_reviews
    FROM bomi_ai_task_worker_login';
  END IF;
END
$revoke_login_tables$;

-- Revoke every new function from PUBLIC and from all non-owner roles first.
DO $revoke_new_functions$
DECLARE
  fn regprocedure;
  role_name text;
BEGIN
  FOR fn IN
    SELECT p.oid::regprocedure
    FROM pg_catalog.pg_proc AS p
    JOIN pg_catalog.pg_namespace AS n ON n.oid = p.pronamespace
    WHERE n.nspname = 'bomi'
      AND p.proname = ANY (ARRAY[
        'reject_invalid_ai_permission',
        'require_ai_infrastructure_function',
        'require_ai_task_worker_caller',
        'ai_task_actor_has_module_permission',
        'ai_task_validate_usage',
        'ai_task_validate_context_manifest',
        'ai_task_validate_output',
        'ai_task_context_queries',
        'create_ai_provider_connection',
        'rotate_ai_provider_credential',
        'revoke_ai_provider_connection',
        'create_ai_executable_model',
        'read_ai_execution_target',
        'create_ai_task_run',
        'cancel_ai_task_run',
        'claim_ai_task_run',
        'renew_ai_task_run_lease',
        'record_ai_task_run_failure',
        'complete_ai_task_run',
        'review_ai_task_run',
        'record_ai_task_run_context',
        'ai_task_worker_cancel_requested',
        'record_ai_task_run_abandoned_attempt',
        'load_ai_task_context'
      ])
  LOOP
    EXECUTE pg_catalog.format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
    FOREACH role_name IN ARRAY ARRAY[
      'bomi_app', 'bomi_login', 'bomi_payment_webhook', 'bomi_notification_worker',
      'bomi_ai_task_worker', 'bomi_ai_task_worker_login',
      'anon', 'authenticated', 'service_role', 'authenticator'
    ] LOOP
      IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = role_name) THEN
        EXECUTE pg_catalog.format('REVOKE ALL ON FUNCTION %s FROM %I', fn, role_name);
      END IF;
    END LOOP;
  END LOOP;
END
$revoke_new_functions$;

-- Application RPCs are executable only by bomi_app.
GRANT EXECUTE ON FUNCTION bomi.create_ai_provider_connection(uuid, text, text, text, text, text[], jsonb, text, uuid, text, text, text, integer, text) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.rotate_ai_provider_credential(uuid, text, text, text, integer, text) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.revoke_ai_provider_connection(uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.create_ai_executable_model(uuid, text, text, text[], integer, integer, numeric, numeric) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.create_ai_task_run(text, integer, uuid, text, jsonb, text, uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.cancel_ai_task_run(uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.review_ai_task_run(uuid, text, text) TO bomi_app;

-- Worker RPCs are executable only by the function-only worker caller group.
GRANT EXECUTE ON FUNCTION bomi.read_ai_execution_target(uuid, text, uuid) TO bomi_ai_task_worker;
GRANT EXECUTE ON FUNCTION bomi.claim_ai_task_run(text, integer) TO bomi_ai_task_worker;
GRANT EXECUTE ON FUNCTION bomi.renew_ai_task_run_lease(uuid, uuid, integer) TO bomi_ai_task_worker;
GRANT EXECUTE ON FUNCTION bomi.record_ai_task_run_failure(uuid, uuid, text, boolean, integer, integer, integer, integer, integer, numeric, numeric) TO bomi_ai_task_worker;
GRANT EXECUTE ON FUNCTION bomi.complete_ai_task_run(uuid, uuid, jsonb, jsonb, text, integer, integer, integer, integer, numeric, numeric) TO bomi_ai_task_worker;
GRANT EXECUTE ON FUNCTION bomi.record_ai_task_run_context(uuid, uuid, jsonb) TO bomi_ai_task_worker;
GRANT EXECUTE ON FUNCTION bomi.ai_task_worker_cancel_requested(uuid, uuid) TO bomi_ai_task_worker;
GRANT EXECUTE ON FUNCTION bomi.record_ai_task_run_abandoned_attempt(uuid, integer, text, integer, integer, integer, integer, numeric, numeric) TO bomi_ai_task_worker;
GRANT EXECUTE ON FUNCTION bomi.load_ai_task_context(uuid, uuid, text, integer, text, uuid, jsonb) TO bomi_ai_task_worker;
