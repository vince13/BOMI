-- Workstream G — SC-REG functions.
-- Apply after 0031. Additive; no hosted execution.
-- Re-encryption is controlled by a permission-checked function and the credential trigger permits
-- only ciphertext/key-version changes while the transaction-local re-encryption flag is set.

CREATE OR REPLACE FUNCTION bomi.enforce_storefront_credential_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
DECLARE
  reencrypting boolean := pg_catalog.current_setting('bomi.credential_reencrypt', true) = 'on';
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
       OR NEW.storefront_id IS DISTINCT FROM OLD.storefront_id
       OR NEW.key_prefix IS DISTINCT FROM OLD.key_prefix
       OR NEW.secret_hash IS DISTINCT FROM OLD.secret_hash
       OR NEW.created_by IS DISTINCT FROM OLD.created_by
       OR (OLD.status = 'revoked' AND NEW.status IS DISTINCT FROM 'revoked')
    THEN
      RAISE EXCEPTION 'a storefront credential cannot be widened or reactivated' USING ERRCODE = '42501';
    END IF;
    IF (
      NEW.signing_ciphertext IS DISTINCT FROM OLD.signing_ciphertext
      OR NEW.signing_iv IS DISTINCT FROM OLD.signing_iv
      OR NEW.signing_tag IS DISTINCT FROM OLD.signing_tag
      OR NEW.key_version IS DISTINCT FROM OLD.key_version
    ) AND NOT reencrypting THEN
      RAISE EXCEPTION 'storefront credential re-encryption is a controlled operation' USING ERRCODE = '42501';
    END IF;
    IF NEW.key_version < OLD.key_version THEN
      RAISE EXCEPTION 'storefront credential key version cannot move backwards' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION bomi.storefront_reencrypt_credential(
  target_credential uuid,
  new_ciphertext text,
  new_iv text,
  new_tag text,
  new_key_version integer
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  credential record;
BEGIN
  SELECT id, tenant_id, storefront_id, status, key_version
    INTO credential
    FROM public.commerce_storefront_credentials
   WHERE id = storefront_reencrypt_credential.target_credential
   FOR UPDATE;
  IF NOT FOUND OR credential.status <> 'active' THEN
    RAISE EXCEPTION 'active storefront credential was not found' USING ERRCODE = '42501';
  END IF;
  IF NOT bomi.commerce_storefront_write_allowed(credential.storefront_id, 'commerce.storefront.write') THEN
    RAISE EXCEPTION 'storefront credential re-encryption is not granted' USING ERRCODE = '42501';
  END IF;
  IF new_key_version IS NULL OR new_key_version <= credential.key_version THEN
    RAISE EXCEPTION 'a newer credential key version is required' USING ERRCODE = '23514';
  END IF;
  IF new_ciphertext IS NULL OR new_iv IS NULL OR new_tag IS NULL
     OR length(new_ciphertext) = 0 OR length(new_iv) = 0 OR length(new_tag) = 0 THEN
    RAISE EXCEPTION 're-encrypted credential material is required' USING ERRCODE = '23514';
  END IF;

  PERFORM pg_catalog.set_config('bomi.credential_reencrypt', 'on', true);
  BEGIN
    UPDATE public.commerce_storefront_credentials
       SET signing_ciphertext = storefront_reencrypt_credential.new_ciphertext,
           signing_iv = storefront_reencrypt_credential.new_iv,
           signing_tag = storefront_reencrypt_credential.new_tag,
           key_version = storefront_reencrypt_credential.new_key_version,
           updated_at = now()
     WHERE id = storefront_reencrypt_credential.target_credential;
  EXCEPTION
    WHEN OTHERS THEN
      PERFORM pg_catalog.set_config('bomi.credential_reencrypt', '', true);
      RAISE;
  END;
  PERFORM pg_catalog.set_config('bomi.credential_reencrypt', '', true);
END
$$;

CREATE OR REPLACE FUNCTION bomi.storefront_record_auth_event(
  target_credential uuid,
  target_outcome text,
  target_reason text,
  target_ip text,
  target_path text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  event_tenant uuid;
  event_storefront uuid;
BEGIN
  IF bomi.current_user_account_id() IS NOT NULL THEN
    RAISE EXCEPTION 'storefront auth events are a public request operation' USING ERRCODE = '42501';
  END IF;
  IF target_outcome NOT IN ('allowed', 'denied', 'rate_limited') THEN
    RAISE EXCEPTION 'storefront auth outcome is not recognised' USING ERRCODE = '23514';
  END IF;
  IF target_reason !~ '^[a-z0-9_]{1,64}$' THEN
    RAISE EXCEPTION 'storefront auth reason is not recognised' USING ERRCODE = '23514';
  END IF;
  IF length(target_ip) < 1 OR length(target_ip) > 64
     OR length(target_path) < 1 OR length(target_path) > 512 THEN
    RAISE EXCEPTION 'storefront auth event context is not valid' USING ERRCODE = '23514';
  END IF;

  IF target_credential IS NOT NULL THEN
    SELECT tenant_id, storefront_id
      INTO event_tenant, event_storefront
      FROM public.commerce_storefront_credentials
     WHERE id = storefront_record_auth_event.target_credential;
    IF NOT FOUND THEN
      target_credential := NULL;
      event_tenant := NULL;
      event_storefront := NULL;
    END IF;
  END IF;

  INSERT INTO public.commerce_storefront_auth_events
    (tenant_id, storefront_id, credential_id, outcome, reason, ip, path)
  VALUES (
    event_tenant,
    event_storefront,
    target_credential,
    target_outcome,
    target_reason,
    target_ip,
    target_path
  );
END
$$;

CREATE OR REPLACE FUNCTION bomi.storefront_auth_monitoring(window_minutes integer)
RETURNS TABLE (
  outcome text,
  reason text,
  event_count bigint,
  last_seen timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  bounded_minutes integer;
BEGIN
  IF bomi.commerce_business_write_allowed(NULL, 'commerce.storefront.write') IS NOT TRUE THEN
    RAISE EXCEPTION 'storefront auth monitoring is not granted' USING ERRCODE = '42501';
  END IF;
  bounded_minutes := least(1440, greatest(5, coalesce(window_minutes, 60)));
  RETURN QUERY
  SELECT event.outcome, event.reason, count(*)::bigint, max(event.occurred_at)
    FROM public.commerce_storefront_auth_events AS event
   WHERE event.tenant_id = bomi.current_tenant_id()
     AND event.occurred_at >= now() - pg_catalog.make_interval(mins => bounded_minutes)
   GROUP BY event.outcome, event.reason
   ORDER BY event.outcome, event.reason;
END
$$;

CREATE OR REPLACE FUNCTION bomi.storefront_security_cleanup(
  nonce_retention_hours integer,
  rate_limit_retention_hours integer,
  auth_event_retention_days integer
)
RETURNS TABLE (
  deleted_nonces bigint,
  deleted_rate_limits bigint,
  deleted_auth_events bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  nonce_count bigint;
  rate_count bigint;
  event_count bigint;
BEGIN
  IF bomi.current_user_account_id() IS NOT NULL THEN
    RAISE EXCEPTION 'security retention is a maintenance operation' USING ERRCODE = '42501';
  END IF;
  IF nonce_retention_hours < 1 OR rate_limit_retention_hours < 1 OR auth_event_retention_days < 1 THEN
    RAISE EXCEPTION 'retention windows must be positive' USING ERRCODE = '23514';
  END IF;

  DELETE FROM public.commerce_storefront_request_nonces
   WHERE expires_at < now() - pg_catalog.make_interval(hours => nonce_retention_hours);
  GET DIAGNOSTICS nonce_count = ROW_COUNT;

  DELETE FROM public.commerce_rate_limit_counters
   WHERE window_start < now() - pg_catalog.make_interval(hours => rate_limit_retention_hours);
  GET DIAGNOSTICS rate_count = ROW_COUNT;

  DELETE FROM public.commerce_storefront_auth_events
   WHERE occurred_at < now() - pg_catalog.make_interval(days => auth_event_retention_days);
  GET DIAGNOSTICS event_count = ROW_COUNT;

  RETURN QUERY SELECT nonce_count, rate_count, event_count;
END
$$;

REVOKE ALL ON FUNCTION bomi.enforce_storefront_credential_update() FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.storefront_reencrypt_credential(uuid, text, text, text, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.storefront_record_auth_event(uuid, text, text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.storefront_auth_monitoring(integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.storefront_security_cleanup(integer, integer, integer) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION bomi.storefront_reencrypt_credential(uuid, text, text, text, integer) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.storefront_record_auth_event(uuid, text, text, text, text) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.storefront_auth_monitoring(integer) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.storefront_security_cleanup(integer, integer, integer) TO bomi_app;
