-- Allow ai.manage_providers (in addition to ai.test_providers) to run and record
-- synthetic provider connection checks at the connection's scope.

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
     OR NOT (
       bomi.current_actor_holds_ai_permission('ai.test_providers', connection_row.scope_type, connection_row.scope_id)
       OR bomi.current_actor_holds_ai_permission('ai.manage_providers', connection_row.scope_type, connection_row.scope_id)
     )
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
     OR NOT (
       bomi.current_actor_holds_ai_permission('ai.test_providers', connection_row.scope_type, connection_row.scope_id)
       OR bomi.current_actor_holds_ai_permission('ai.manage_providers', connection_row.scope_type, connection_row.scope_id)
     )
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

ALTER FUNCTION bomi.record_ai_provider_connection_test(uuid, uuid, text, integer, text)
  OWNER TO bomi_ai_task_worker_owner;

ALTER FUNCTION bomi.read_ai_connection_test_target(uuid, uuid)
  OWNER TO bomi_ai_task_worker_owner;

GRANT EXECUTE ON FUNCTION bomi.record_ai_provider_connection_test(uuid, uuid, text, integer, text) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.read_ai_connection_test_target(uuid, uuid) TO bomi_app;