-- Update active executable model metadata and remove provider connection check records.

CREATE OR REPLACE FUNCTION bomi.update_ai_executable_model(
  target_model_id uuid,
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
  target_model record;
BEGIN
  SELECT model.* INTO target_model
  FROM public.ai_executable_models AS model
  WHERE model.tenant_id = bomi.current_tenant_id()
    AND model.id = target_model_id
  FOR UPDATE;

  IF target_model.id IS NULL
     OR bomi.current_user_account_id() IS NULL
     OR NOT bomi.account_is_active_member(bomi.current_tenant_id(), bomi.current_user_account_id())
     OR NOT bomi.current_actor_holds_ai_permission('ai.manage_providers', target_model.scope_type, target_model.scope_id)
  THEN
    RAISE EXCEPTION 'ai provider management is not granted' USING ERRCODE = '42501';
  END IF;

  IF target_model.status <> 'active' THEN
    RAISE EXCEPTION 'executable model is not active' USING ERRCODE = '23514';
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

  UPDATE public.ai_executable_models
  SET display_name = btrim(model_display_name),
      capabilities = model_capabilities,
      context_window_tokens = model_context_window_tokens,
      max_output_tokens = model_max_output_tokens,
      input_cost_per_million_usd = model_input_cost_per_million_usd,
      output_cost_per_million_usd = model_output_cost_per_million_usd,
      updated_at = now()
  WHERE tenant_id = bomi.current_tenant_id() AND id = target_model_id;

  PERFORM bomi.append_audit_event(
    bomi.current_tenant_id(), 'ai_executable_model.updated', 'ai_executable_model', target_model_id,
    jsonb_build_object('display_name', btrim(model_display_name))
  );

  RETURN target_model_id;
END
$$;

CREATE OR REPLACE FUNCTION bomi.delete_ai_provider_connection_test(target_test_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  test_row record;
BEGIN
  SELECT test.* INTO test_row
  FROM public.ai_provider_connection_tests AS test
  WHERE test.tenant_id = bomi.current_tenant_id()
    AND test.id = target_test_id
  FOR UPDATE;

  IF test_row.id IS NULL
     OR bomi.current_user_account_id() IS NULL
     OR NOT bomi.account_is_active_member(bomi.current_tenant_id(), bomi.current_user_account_id())
  THEN
    RAISE EXCEPTION 'ai provider test access is not granted' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.ai_provider_connections AS connection
    WHERE connection.tenant_id = test_row.tenant_id
      AND connection.id = test_row.connection_id
      AND (
        bomi.current_actor_holds_ai_permission('ai.test_providers', connection.scope_type, connection.scope_id)
        OR bomi.current_actor_holds_ai_permission('ai.manage_providers', connection.scope_type, connection.scope_id)
      )
  ) THEN
    RAISE EXCEPTION 'ai provider test access is not granted' USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.ai_provider_connection_tests
  WHERE tenant_id = bomi.current_tenant_id() AND id = target_test_id;

  PERFORM bomi.append_audit_event(
    bomi.current_tenant_id(),
    'ai_provider_connection_test.deleted',
    'ai_provider_connection_test',
    target_test_id,
    jsonb_build_object('connection_id', test_row.connection_id, 'model_id', test_row.model_id)
  );

  RETURN target_test_id;
END
$$;

ALTER FUNCTION bomi.update_ai_executable_model(uuid, text, text[], integer, integer, numeric, numeric)
  OWNER TO bomi_ai_task_worker_owner;

ALTER FUNCTION bomi.delete_ai_provider_connection_test(uuid)
  OWNER TO bomi_ai_task_worker_owner;

GRANT EXECUTE ON FUNCTION bomi.update_ai_executable_model(uuid, text, text[], integer, integer, numeric, numeric) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.delete_ai_provider_connection_test(uuid) TO bomi_app;