-- Archive executable models from the app, and auto-archive models removed from a connection allowlist.

CREATE OR REPLACE FUNCTION bomi.archive_ai_executable_model(target_model_id uuid)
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
     OR NOT bomi.current_actor_holds_ai_permission(
          'ai.manage_providers',
          target_model.scope_type,
          target_model.scope_id
        )
  THEN
    RAISE EXCEPTION 'ai provider management is not granted' USING ERRCODE = '42501';
  END IF;

  IF target_model.status = 'archived' THEN
    RETURN target_model_id;
  END IF;

  IF target_model.status <> 'active' THEN
    RAISE EXCEPTION 'executable model is not active' USING ERRCODE = '23514';
  END IF;

  UPDATE public.ai_executable_models
  SET status = 'archived', updated_at = now()
  WHERE tenant_id = bomi.current_tenant_id() AND id = target_model_id;

  PERFORM bomi.append_audit_event(
    bomi.current_tenant_id(),
    'ai_executable_model.archived',
    'ai_executable_model',
    target_model_id,
    jsonb_build_object(
      'connection_id',
      target_model.connection_id,
      'model_key',
      target_model.model_key
    )
  );

  RETURN target_model_id;
END
$$;

CREATE OR REPLACE FUNCTION bomi.update_ai_provider_connection(
  target_connection_id uuid,
  connection_name text,
  endpoint_url text,
  model_allowlist text[],
  network_settings jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  target_connection record;
  clean_network jsonb := COALESCE(network_settings, '{}'::jsonb);
  endpoint_host text;
  allowed_hosts jsonb;
  host_entry jsonb;
  model_entry text;
BEGIN
  SELECT connection.* INTO target_connection
  FROM public.ai_provider_connections AS connection
  WHERE connection.tenant_id = bomi.current_tenant_id()
    AND connection.id = target_connection_id
  FOR UPDATE;

  IF NOT FOUND OR target_connection.status <> 'active' THEN
    RAISE EXCEPTION 'provider connection is not active' USING ERRCODE = '23514';
  END IF;

  IF bomi.current_user_account_id() IS NULL
     OR bomi.current_tenant_id() IS NULL
     OR NOT bomi.account_is_active_member(bomi.current_tenant_id(), bomi.current_user_account_id())
     OR NOT bomi.current_actor_holds_ai_permission(
          'ai.manage_providers',
          target_connection.scope_type,
          target_connection.scope_id
        )
  THEN
    RAISE EXCEPTION 'ai provider management is not granted' USING ERRCODE = '42501';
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

  IF target_connection.provider_key = 'openrouter' AND endpoint_host <> 'openrouter.ai' THEN
    RAISE EXCEPTION 'provider endpoint does not match the approved provider host' USING ERRCODE = '23514';
  END IF;
  IF target_connection.provider_key = 'groq' AND endpoint_host <> 'api.groq.com' THEN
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

  IF target_connection.provider_key = 'openai_compatible' THEN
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
     AND target_connection.provider_key <> 'openai_compatible'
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

  UPDATE public.ai_executable_models AS em
  SET status = 'archived', updated_at = now()
  WHERE em.tenant_id = bomi.current_tenant_id()
    AND em.connection_id = target_connection_id
    AND em.status = 'active'
    AND NOT (em.model_key = ANY (update_ai_provider_connection.model_allowlist));

  UPDATE public.ai_provider_connections AS conn
  SET name = btrim(connection_name),
      endpoint_url = update_ai_provider_connection.endpoint_url,
      model_allowlist = update_ai_provider_connection.model_allowlist,
      network_settings = clean_network,
      updated_at = now()
  WHERE conn.tenant_id = bomi.current_tenant_id()
    AND conn.id = target_connection_id;

  PERFORM bomi.append_audit_event(
    bomi.current_tenant_id(),
    'ai_provider_connection.updated',
    'ai_provider_connection',
    target_connection_id,
    jsonb_build_object(
      'provider_key',
      target_connection.provider_key,
      'scope_type',
      target_connection.scope_type,
      'scope_id',
      target_connection.scope_id
    )
  );

  RETURN target_connection_id;
END
$$;

ALTER FUNCTION bomi.archive_ai_executable_model(uuid)
  OWNER TO bomi_ai_task_worker_owner;

ALTER FUNCTION bomi.update_ai_provider_connection(uuid, text, text, text[], jsonb)
  OWNER TO bomi_ai_task_worker_owner;

GRANT EXECUTE ON FUNCTION bomi.archive_ai_executable_model(uuid) TO bomi_app;