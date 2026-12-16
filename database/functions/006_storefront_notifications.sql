-- SC-NOT H1/H2: notification intent capture, operator operations, customer opt-out
-- and dedicated least-privilege worker functions.
-- Apply after database/migrations/0036_storefront_notifications.sql and before
-- database/policies/031_storefront_notifications_rls.sql.
-- Every function is SECURITY DEFINER, owned by bomi_notification_owner, uses a fixed
-- search_path=pg_catalog and schema-qualified object names. No tenant identifier or
-- raw recipient/body is accepted as an authorization argument.

-- ---------------------------------------------------------------------------
-- Owner role: minimal table/column privileges only (no DELETE/TRUNCATE anywhere).
-- Worker role: no table privileges at all.
-- ---------------------------------------------------------------------------
-- Migration admin prerequisite: schema bomi ownership or CREATE grant option so the
-- temporary owner CREATE privilege below can be granted and revoked (same pattern as 0035).
GRANT USAGE, CREATE ON SCHEMA bomi TO bomi_notification_owner;
GRANT USAGE ON SCHEMA bomi TO bomi_notification_worker;
GRANT USAGE ON SCHEMA public TO bomi_notification_owner;

REVOKE ALL ON TABLE
  public.commerce_notification_settings,
  public.commerce_notifications,
  public.commerce_notification_attempts,
  public.commerce_notification_preferences,
  public.commerce_notification_suppressions,
  public.commerce_notification_opt_out_tokens
FROM bomi_notification_owner, bomi_notification_worker;

GRANT SELECT, INSERT, UPDATE ON TABLE
  public.commerce_notification_settings,
  public.commerce_notifications,
  public.commerce_notification_preferences,
  public.commerce_notification_suppressions,
  public.commerce_notification_opt_out_tokens
TO bomi_notification_owner;
GRANT SELECT, INSERT ON TABLE public.commerce_notification_attempts
TO bomi_notification_owner;

REVOKE ALL ON TABLE
  public.commerce_orders,
  public.commerce_order_events,
  public.commerce_customers,
  public.commerce_customer_storefronts,
  public.commerce_storefronts,
  public.commerce_consents,
  public.commerce_policy_versions,
  public.permissions,
  public.commerce_permission_grants,
  public.tenant_memberships,
  public.audit_events
FROM bomi_notification_owner, bomi_notification_worker;

GRANT SELECT (id, tenant_id, storefront_id, business_id, customer_id, public_reference,
              status, fulfilment_method, contact_email, contact_phone)
  ON public.commerce_orders TO bomi_notification_owner;
GRANT SELECT (id, tenant_id, order_id, event_type)
  ON public.commerce_order_events TO bomi_notification_owner;
GRANT SELECT (id, tenant_id, business_id, email, phone, status)
  ON public.commerce_customers TO bomi_notification_owner;
GRANT SELECT (id, tenant_id, customer_id, storefront_id, status)
  ON public.commerce_customer_storefronts TO bomi_notification_owner;
GRANT SELECT (id, tenant_id, business_id, name, slug, public_config)
  ON public.commerce_storefronts TO bomi_notification_owner;
GRANT SELECT (id, tenant_id, customer_id, storefront_id, policy_version_id,
              consent_type, granted, accepted_at)
  ON public.commerce_consents TO bomi_notification_owner;
GRANT INSERT (tenant_id, customer_id, storefront_id, policy_version_id, consent_type,
              granted, evidence, accepted_at, withdrawn_at)
  ON public.commerce_consents TO bomi_notification_owner;
GRANT SELECT (id, tenant_id, business_id, policy_type, version, effective_at, status)
  ON public.commerce_policy_versions TO bomi_notification_owner;
GRANT SELECT (id, code) ON public.permissions TO bomi_notification_owner;
GRANT SELECT (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status)
  ON public.commerce_permission_grants TO bomi_notification_owner;
GRANT SELECT (tenant_id, user_account_id, status)
  ON public.tenant_memberships TO bomi_notification_owner;
GRANT INSERT (tenant_id, actor_user_account_id, action, object_type, object_id, payload)
  ON public.audit_events TO bomi_notification_owner;

-- ---------------------------------------------------------------------------
-- Internal helpers (owner only; never granted to application or worker roles).
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION bomi.notification_mask_recipient(
  target_channel text,
  raw_recipient text
)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  trimmed text;
  at_pos integer;
  digits text;
BEGIN
  trimmed := btrim(COALESCE(raw_recipient, ''));
  IF trimmed = '' THEN
    RETURN 'not provided';
  END IF;
  IF target_channel = 'email' THEN
    at_pos := strpos(trimmed, '@');
    IF at_pos > 1 AND at_pos < length(trimmed) THEN
      RETURN left(left(trimmed, at_pos - 1), 1) || '***@' || left(substr(trimmed, at_pos + 1), 190);
    END IF;
    RETURN '***' || CASE WHEN length(trimmed) > 2 THEN right(trimmed, 2) ELSE '' END;
  END IF;
  digits := regexp_replace(trimmed, '[^0-9]', '', 'g');
  IF length(digits) > 4 THEN
    RETURN '***' || right(digits, 4);
  END IF;
  RETURN '***';
END
$$;

CREATE OR REPLACE FUNCTION bomi.notification_backoff_seconds(
  target_notification uuid,
  target_attempt integer
)
RETURNS integer
LANGUAGE plpgsql
IMMUTABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  base_seconds integer;
  bucket bigint;
  jitter integer;
BEGIN
  base_seconds := CASE
    WHEN target_attempt <= 1 THEN 60
    WHEN target_attempt = 2 THEN 300
    WHEN target_attempt = 3 THEN 900
    ELSE 3600
  END;
  bucket := mod(
    mod(
      hashtextextended(COALESCE(target_notification::text, '') || ':' || COALESCE(target_attempt, 0)::text, 0),
      41::bigint
    ) + 41::bigint,
    41::bigint
  );
  jitter := (bucket::integer) - 20;
  RETURN round(base_seconds * (1 + jitter::numeric / 100))::integer;
END
$$;

CREATE OR REPLACE FUNCTION bomi.notification_emit_audit(
  target_tenant uuid,
  target_actor uuid,
  target_action text,
  target_object_type text,
  target_object_id uuid,
  target_payload jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
BEGIN
  IF target_tenant IS NULL OR target_action IS NULL OR target_object_type IS NULL THEN
    RAISE EXCEPTION 'notification audit arguments are required' USING ERRCODE = '23514';
  END IF;
  IF target_payload IS NOT NULL AND jsonb_typeof(target_payload) <> 'object' THEN
    RAISE EXCEPTION 'notification audit payload must be an object' USING ERRCODE = '23514';
  END IF;
  INSERT INTO public.audit_events
    (tenant_id, actor_user_account_id, action, object_type, object_id, payload)
  VALUES
    (target_tenant, target_actor, target_action, target_object_type, target_object_id,
     COALESCE(target_payload, '{}'::jsonb));
END
$$;

CREATE OR REPLACE FUNCTION bomi.notification_operator_assert(
  target_business uuid,
  target_permission text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  v_tenant uuid;
  v_actor uuid;
BEGIN
  v_tenant := NULLIF(pg_catalog.current_setting('bomi.tenant_id', true), '')::uuid;
  v_actor := NULLIF(pg_catalog.current_setting('bomi.user_account_id', true), '')::uuid;
  IF v_tenant IS NULL OR v_actor IS NULL THEN
    RAISE EXCEPTION 'operator context is required' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.tenant_memberships AS membership
     WHERE membership.tenant_id = v_tenant
       AND membership.user_account_id = v_actor
       AND membership.status = 'active'
  ) THEN
    RAISE EXCEPTION 'operator is not an active member' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (
    SELECT 1
      FROM public.commerce_permission_grants AS access_grant
      JOIN public.permissions AS permission ON permission.id = access_grant.permission_id
     WHERE access_grant.tenant_id = v_tenant
       AND access_grant.actor_user_account_id = v_actor
       AND permission.code = target_permission
       AND access_grant.status = 'active'
       AND (
         (access_grant.scope_type = 'tenant' AND access_grant.scope_id IS NULL)
         OR (access_grant.scope_type = 'business' AND access_grant.scope_id = target_business)
       )
  ) THEN
    RAISE EXCEPTION 'permission is not granted' USING ERRCODE = '42501';
  END IF;
  RETURN v_actor;
END
$$;

CREATE OR REPLACE FUNCTION bomi.notification_legal_opted_out(
  target_tenant uuid,
  target_storefront uuid,
  target_customer uuid
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  latest_granted boolean;
BEGIN
  IF target_customer IS NULL THEN
    RETURN false;
  END IF;
  SELECT consent.granted INTO latest_granted
    FROM public.commerce_consents AS consent
   WHERE consent.tenant_id = target_tenant
     AND consent.storefront_id = target_storefront
     AND consent.customer_id = target_customer
     AND consent.consent_type = 'privacy'
   ORDER BY consent.accepted_at DESC, consent.id DESC
   LIMIT 1;
  RETURN latest_granted IS FALSE;
END
$$;

-- ---------------------------------------------------------------------------
-- Order-transaction intent capture (bomi_app only).
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION bomi.commerce_enqueue_notification_intent(
  target_order uuid,
  target_order_event uuid,
  target_event_code text
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  v_tenant uuid;
  v_storefront_context uuid;
  v_actor uuid;
  v_order record;
  v_settings record;
  v_customer_status text;
  v_blocked boolean;
  v_channel text;
  v_template_code text;
  v_raw_recipient text;
  v_masked text;
  v_reason text;
  v_status text;
  v_inserted integer := 0;
BEGIN
  IF target_order IS NULL OR target_order_event IS NULL OR target_event_code IS NULL THEN
    RAISE EXCEPTION 'notification intent arguments are required' USING ERRCODE = '23514';
  END IF;
  IF target_event_code NOT IN (
    'order_placed',
    'status_confirmed',
    'status_preparing',
    'status_ready',
    'status_out_for_delivery',
    'status_completed',
    'status_cancelled',
    'status_rejected'
  ) THEN
    -- Internal or unknown events never create intents and never fail the caller.
    RETURN 0;
  END IF;
  v_tenant := NULLIF(pg_catalog.current_setting('bomi.tenant_id', true), '')::uuid;
  v_storefront_context := NULLIF(pg_catalog.current_setting('bomi.storefront_id', true), '')::uuid;
  v_actor := NULLIF(pg_catalog.current_setting('bomi.user_account_id', true), '')::uuid;
  IF v_tenant IS NULL THEN
    RAISE EXCEPTION 'tenant context is required' USING ERRCODE = '42501';
  END IF;

  SELECT customer_order.id,
         customer_order.storefront_id,
         customer_order.business_id,
         customer_order.customer_id,
         customer_order.public_reference,
         customer_order.contact_email,
         customer_order.contact_phone
    INTO v_order
    FROM public.commerce_orders AS customer_order
    JOIN public.commerce_order_events AS order_event
      ON order_event.order_id = customer_order.id
     AND order_event.tenant_id = customer_order.tenant_id
   WHERE customer_order.id = target_order
     AND customer_order.tenant_id = v_tenant
     AND order_event.id = target_order_event
     AND order_event.event_type = target_event_code;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'notification order event is not valid' USING ERRCODE = '23514';
  END IF;

  IF v_storefront_context IS NOT NULL THEN
    IF v_storefront_context <> v_order.storefront_id THEN
      RAISE EXCEPTION 'storefront is not authorised for this order' USING ERRCODE = '42501';
    END IF;
  ELSE
    IF v_actor IS NULL THEN
      RAISE EXCEPTION 'operator or storefront context is required' USING ERRCODE = '42501';
    END IF;
    PERFORM bomi.notification_operator_assert(v_order.business_id, 'commerce.order.manage');
  END IF;

  SELECT settings.enabled, settings.email_enabled, settings.sms_enabled
    INTO v_settings
    FROM public.commerce_notification_settings AS settings
   WHERE settings.tenant_id = v_tenant
     AND settings.storefront_id = v_order.storefront_id;
  IF NOT FOUND OR v_settings.enabled IS NOT TRUE THEN
    RETURN 0;
  END IF;

  SELECT customer.status INTO v_customer_status
    FROM public.commerce_customers AS customer
   WHERE customer.id = v_order.customer_id
     AND customer.tenant_id = v_tenant;
  SELECT EXISTS (
    SELECT 1 FROM public.commerce_customer_storefronts AS link
     WHERE link.tenant_id = v_tenant
       AND link.customer_id = v_order.customer_id
       AND link.storefront_id = v_order.storefront_id
       AND link.status = 'blocked'
  ) INTO v_blocked;

  FOREACH v_channel IN ARRAY ARRAY['email', 'sms'] LOOP
    IF (v_channel = 'email' AND v_settings.email_enabled IS NOT TRUE)
       OR (v_channel = 'sms' AND v_settings.sms_enabled IS NOT TRUE) THEN
      CONTINUE;
    END IF;
    v_template_code := CASE WHEN v_channel = 'email'
      THEN 'order_status_email_v1' ELSE 'order_status_sms_v1' END;
    v_raw_recipient := CASE WHEN v_channel = 'email'
      THEN v_order.contact_email ELSE v_order.contact_phone END;
    v_reason := NULL;
    IF v_raw_recipient IS NULL OR btrim(v_raw_recipient) = '' THEN
      v_reason := 'no_recipient';
    ELSIF v_customer_status IN ('disabled', 'anonymised') THEN
      v_reason := 'customer_unavailable';
    ELSIF v_blocked THEN
      v_reason := 'customer_blocked';
    ELSIF bomi.notification_legal_opted_out(v_tenant, v_order.storefront_id, v_order.customer_id) THEN
      v_reason := 'legal_opt_out';
    ELSIF EXISTS (
      SELECT 1 FROM public.commerce_notification_preferences AS pref
       WHERE pref.tenant_id = v_tenant
         AND pref.storefront_id = v_order.storefront_id
         AND pref.customer_id = v_order.customer_id
         AND pref.channel = v_channel
         AND pref.category = 'order_status'
         AND pref.opted_out = true
    ) THEN
      v_reason := 'preference_opt_out';
    END IF;
    v_status := CASE WHEN v_reason IS NULL THEN 'queued' ELSE 'suppressed' END;
    v_masked := bomi.notification_mask_recipient(v_channel, v_raw_recipient);
    INSERT INTO public.commerce_notifications
      (tenant_id, business_id, storefront_id, order_id, order_event_id,
       order_public_reference, customer_id, event_code, channel, status,
       recipient_masked, template_code, template_version, attempt_count,
       max_attempts, requeue_count, next_attempt_at, suppressed_reason)
    VALUES
      (v_tenant, v_order.business_id, v_order.storefront_id, v_order.id, target_order_event,
       v_order.public_reference, v_order.customer_id, target_event_code, v_channel, v_status,
       v_masked, v_template_code, '1', 0, 5, 0, now(), v_reason);
    v_inserted := v_inserted + 1;
  END LOOP;
  RETURN v_inserted;
END
$$;

-- ---------------------------------------------------------------------------
-- Operator functions (bomi_app only; permission + active membership + audit).
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION bomi.notification_operator_set_settings(
  target_storefront uuid,
  target_enabled boolean,
  target_email_enabled boolean,
  target_sms_enabled boolean
)
RETURNS TABLE (
  id uuid,
  storefront_id uuid,
  enabled boolean,
  email_enabled boolean,
  sms_enabled boolean,
  updated_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
#variable_conflict use_column
DECLARE
  v_tenant uuid;
  v_business uuid;
  v_actor uuid;
  v_id uuid;
BEGIN
  IF target_storefront IS NULL OR target_enabled IS NULL
     OR target_email_enabled IS NULL OR target_sms_enabled IS NULL THEN
    RAISE EXCEPTION 'notification settings arguments are required' USING ERRCODE = '23514';
  END IF;
  IF target_enabled AND NOT (target_email_enabled OR target_sms_enabled) THEN
    RAISE EXCEPTION 'notification_setting_invalid' USING ERRCODE = '23514';
  END IF;
  v_tenant := NULLIF(pg_catalog.current_setting('bomi.tenant_id', true), '')::uuid;
  IF v_tenant IS NULL THEN
    RAISE EXCEPTION 'operator context is required' USING ERRCODE = '42501';
  END IF;
  SELECT storefront.business_id INTO v_business
    FROM public.commerce_storefronts AS storefront
   WHERE storefront.id = target_storefront
     AND storefront.tenant_id = v_tenant;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'storefront_not_found' USING ERRCODE = 'P0002';
  END IF;
  v_actor := bomi.notification_operator_assert(v_business, 'commerce.notification.operate');
  INSERT INTO public.commerce_notification_settings
    (tenant_id, business_id, storefront_id, enabled, email_enabled, sms_enabled, updated_by)
  VALUES
    (v_tenant, v_business, target_storefront, target_enabled, target_email_enabled,
     target_sms_enabled, v_actor)
  ON CONFLICT (tenant_id, storefront_id) DO UPDATE
    SET enabled = EXCLUDED.enabled,
        email_enabled = EXCLUDED.email_enabled,
        sms_enabled = EXCLUDED.sms_enabled,
        updated_by = EXCLUDED.updated_by,
        updated_at = now()
  RETURNING commerce_notification_settings.id INTO v_id;
  PERFORM bomi.notification_emit_audit(
    v_tenant, v_actor, 'commerce.notification_settings_updated',
    'commerce_notification_settings', v_id,
    jsonb_build_object(
      'storefrontId', target_storefront,
      'enabled', target_enabled,
      'emailEnabled', target_email_enabled,
      'smsEnabled', target_sms_enabled
    )
  );
  RETURN QUERY
    SELECT settings.id, settings.storefront_id, settings.enabled,
           settings.email_enabled, settings.sms_enabled, settings.updated_at
      FROM public.commerce_notification_settings AS settings
     WHERE settings.id = v_id;
END
$$;

CREATE OR REPLACE FUNCTION bomi.notification_operator_requeue(target_notification uuid)
RETURNS TABLE (
  id uuid,
  status text,
  attempt_count integer,
  requeue_count integer,
  next_attempt_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  v_tenant uuid;
  v_actor uuid;
  v_notification record;
BEGIN
  IF target_notification IS NULL THEN
    RAISE EXCEPTION 'notification id is required' USING ERRCODE = '23514';
  END IF;
  v_tenant := NULLIF(pg_catalog.current_setting('bomi.tenant_id', true), '')::uuid;
  IF v_tenant IS NULL THEN
    RAISE EXCEPTION 'operator context is required' USING ERRCODE = '42501';
  END IF;
  SELECT current_notification.id, current_notification.business_id, current_notification.status,
         current_notification.requeue_count, current_notification.customer_id,
         current_notification.storefront_id, current_notification.channel
    INTO v_notification
    FROM public.commerce_notifications AS current_notification
   WHERE current_notification.id = target_notification
     AND current_notification.tenant_id = v_tenant
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'notification_not_found' USING ERRCODE = 'P0002';
  END IF;
  v_actor := bomi.notification_operator_assert(v_notification.business_id, 'commerce.notification.operate');
  IF v_notification.status NOT IN ('failed', 'dead_letter') THEN
    RAISE EXCEPTION 'notification_not_retryable' USING ERRCODE = 'P0001';
  END IF;
  IF v_notification.requeue_count >= 3 THEN
    RAISE EXCEPTION 'notification_not_retryable' USING ERRCODE = 'P0001';
  END IF;
  IF bomi.notification_legal_opted_out(v_tenant, v_notification.storefront_id, v_notification.customer_id)
     OR EXISTS (
       SELECT 1 FROM public.commerce_notification_preferences AS pref
        WHERE pref.tenant_id = v_tenant
          AND pref.storefront_id = v_notification.storefront_id
          AND pref.customer_id = v_notification.customer_id
          AND pref.channel = v_notification.channel
          AND pref.category = 'order_status'
          AND pref.opted_out = true
     ) THEN
    RAISE EXCEPTION 'notification_not_retryable' USING ERRCODE = 'P0001';
  END IF;
  UPDATE public.commerce_notifications AS current_notification
     SET status = 'retry_scheduled',
         attempt_count = 0,
         requeue_count = current_notification.requeue_count + 1,
         next_attempt_at = now(),
         lease_token = NULL,
         lease_expires_at = NULL,
         processing_started_at = NULL,
         provider_message_id = NULL,
         provider_outcome = NULL,
         safe_error_code = NULL,
         failed_at = NULL,
         dead_letter_at = NULL,
         updated_at = now()
   WHERE current_notification.id = v_notification.id;
  PERFORM bomi.notification_emit_audit(
    v_tenant, v_actor, 'commerce.notification_requeued', 'commerce_notification',
    v_notification.id,
    jsonb_build_object(
      'fromStatus', v_notification.status,
      'requeueCount', v_notification.requeue_count + 1
    )
  );
  RETURN QUERY
    SELECT current_notification.id, current_notification.status,
           current_notification.attempt_count, current_notification.requeue_count,
           current_notification.next_attempt_at
      FROM public.commerce_notifications AS current_notification
     WHERE current_notification.id = v_notification.id;
END
$$;

CREATE OR REPLACE FUNCTION bomi.notification_operator_cancel(target_notification uuid)
RETURNS TABLE (
  id uuid,
  status text,
  cancelled_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  v_tenant uuid;
  v_actor uuid;
  v_notification record;
BEGIN
  IF target_notification IS NULL THEN
    RAISE EXCEPTION 'notification id is required' USING ERRCODE = '23514';
  END IF;
  v_tenant := NULLIF(pg_catalog.current_setting('bomi.tenant_id', true), '')::uuid;
  IF v_tenant IS NULL THEN
    RAISE EXCEPTION 'operator context is required' USING ERRCODE = '42501';
  END IF;
  SELECT current_notification.id, current_notification.business_id, current_notification.status
    INTO v_notification
    FROM public.commerce_notifications AS current_notification
   WHERE current_notification.id = target_notification
     AND current_notification.tenant_id = v_tenant
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'notification_not_found' USING ERRCODE = 'P0002';
  END IF;
  v_actor := bomi.notification_operator_assert(v_notification.business_id, 'commerce.notification.operate');
  IF v_notification.status NOT IN ('queued', 'retry_scheduled') THEN
    RAISE EXCEPTION 'notification_not_cancellable' USING ERRCODE = 'P0001';
  END IF;
  UPDATE public.commerce_notifications AS current_notification
     SET status = 'cancelled',
         cancelled_at = now(),
         lease_token = NULL,
         lease_expires_at = NULL,
         updated_at = now()
   WHERE current_notification.id = v_notification.id;
  PERFORM bomi.notification_emit_audit(
    v_tenant, v_actor, 'commerce.notification_cancelled', 'commerce_notification',
    v_notification.id,
    jsonb_build_object('fromStatus', v_notification.status)
  );
  RETURN QUERY
    SELECT current_notification.id, current_notification.status, current_notification.cancelled_at
      FROM public.commerce_notifications AS current_notification
     WHERE current_notification.id = v_notification.id;
END
$$;

CREATE OR REPLACE FUNCTION bomi.notification_operator_set_preference(
  target_storefront uuid,
  target_customer uuid,
  target_channel text,
  target_category text,
  target_opted_out boolean
)
RETURNS TABLE (
  id uuid,
  storefront_id uuid,
  customer_id uuid,
  channel text,
  category text,
  opted_out boolean,
  source text,
  updated_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
#variable_conflict use_column
DECLARE
  v_tenant uuid;
  v_business uuid;
  v_actor uuid;
  v_id uuid;
BEGIN
  IF target_storefront IS NULL OR target_customer IS NULL OR target_opted_out IS NULL THEN
    RAISE EXCEPTION 'notification preference arguments are required' USING ERRCODE = '23514';
  END IF;
  IF target_channel NOT IN ('email', 'sms') THEN
    RAISE EXCEPTION 'validation_failed' USING ERRCODE = '23514';
  END IF;
  IF COALESCE(target_category, '') <> 'order_status' THEN
    RAISE EXCEPTION 'validation_failed' USING ERRCODE = '23514';
  END IF;
  v_tenant := NULLIF(pg_catalog.current_setting('bomi.tenant_id', true), '')::uuid;
  IF v_tenant IS NULL THEN
    RAISE EXCEPTION 'operator context is required' USING ERRCODE = '42501';
  END IF;
  SELECT storefront.business_id INTO v_business
    FROM public.commerce_storefronts AS storefront
   WHERE storefront.id = target_storefront
     AND storefront.tenant_id = v_tenant;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'storefront_not_found' USING ERRCODE = 'P0002';
  END IF;
  v_actor := bomi.notification_operator_assert(v_business, 'commerce.notification.operate');
  IF NOT EXISTS (
    SELECT 1 FROM public.commerce_customers AS customer
     WHERE customer.id = target_customer
       AND customer.tenant_id = v_tenant
       AND customer.business_id = v_business
  ) THEN
    RAISE EXCEPTION 'customer_not_found' USING ERRCODE = 'P0002';
  END IF;
  INSERT INTO public.commerce_notification_preferences
    (tenant_id, business_id, storefront_id, customer_id, channel, category,
     opted_out, source, updated_by)
  VALUES
    (v_tenant, v_business, target_storefront, target_customer, target_channel,
     'order_status', target_opted_out, 'operator', v_actor)
  ON CONFLICT (tenant_id, storefront_id, customer_id, channel, category) DO UPDATE
    SET opted_out = EXCLUDED.opted_out,
        source = 'operator',
        updated_by = EXCLUDED.updated_by,
        updated_at = now()
  RETURNING commerce_notification_preferences.id INTO v_id;
  PERFORM bomi.notification_emit_audit(
    v_tenant, v_actor, 'commerce.notification_preference_updated',
    'commerce_notification_preference', v_id,
    jsonb_build_object(
      'storefrontId', target_storefront,
      'channel', target_channel,
      'category', 'order_status',
      'optedOut', target_opted_out,
      'source', 'operator'
    )
  );
  RETURN QUERY
    SELECT pref.id, pref.storefront_id, pref.customer_id, pref.channel, pref.category,
           pref.opted_out, pref.source, pref.updated_at
      FROM public.commerce_notification_preferences AS pref
     WHERE pref.id = v_id;
END
$$;

CREATE OR REPLACE FUNCTION bomi.notification_operator_list_preferences(
  target_storefront uuid,
  target_customer uuid DEFAULT NULL,
  target_order_reference text DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  storefront_id uuid,
  customer_id uuid,
  customer_masked text,
  channel text,
  category text,
  opted_out boolean,
  source text,
  updated_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  v_tenant uuid;
  v_business uuid;
  v_customer uuid;
  v_order_customer uuid;
BEGIN
  IF target_storefront IS NULL THEN
    RAISE EXCEPTION 'notification preference arguments are required' USING ERRCODE = '23514';
  END IF;
  IF target_order_reference IS NOT NULL
     AND target_order_reference !~ '^ORD-[A-F0-9]{8,16}$' THEN
    RAISE EXCEPTION 'validation_failed' USING ERRCODE = '23514';
  END IF;
  v_tenant := NULLIF(pg_catalog.current_setting('bomi.tenant_id', true), '')::uuid;
  IF v_tenant IS NULL THEN
    RAISE EXCEPTION 'operator context is required' USING ERRCODE = '42501';
  END IF;
  SELECT storefront.business_id INTO v_business
    FROM public.commerce_storefronts AS storefront
   WHERE storefront.id = target_storefront
     AND storefront.tenant_id = v_tenant;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'storefront_not_found' USING ERRCODE = 'P0002';
  END IF;
  PERFORM bomi.notification_operator_assert(v_business, 'commerce.notification.read');

  v_customer := target_customer;
  IF target_order_reference IS NOT NULL THEN
    SELECT customer_order.customer_id INTO v_order_customer
      FROM public.commerce_orders AS customer_order
     WHERE customer_order.tenant_id = v_tenant
       AND customer_order.storefront_id = target_storefront
       AND customer_order.public_reference = target_order_reference;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'order_not_found' USING ERRCODE = 'P0002';
    END IF;
    IF v_customer IS NOT NULL AND v_customer <> v_order_customer THEN
      RAISE EXCEPTION 'validation_failed' USING ERRCODE = '23514';
    END IF;
    v_customer := v_order_customer;
  END IF;

  RETURN QUERY
    SELECT pref.id,
           pref.storefront_id,
           pref.customer_id,
           CASE
             WHEN customer.email IS NOT NULL AND btrim(customer.email) <> ''
               THEN bomi.notification_mask_recipient('email', customer.email)
             ELSE bomi.notification_mask_recipient('sms', customer.phone)
           END,
           pref.channel,
           pref.category,
           pref.opted_out,
           pref.source,
           pref.updated_at
      FROM public.commerce_notification_preferences AS pref
      JOIN public.commerce_customers AS customer
        ON customer.id = pref.customer_id
       AND customer.tenant_id = pref.tenant_id
     WHERE pref.tenant_id = v_tenant
       AND pref.storefront_id = target_storefront
       AND (v_customer IS NULL OR pref.customer_id = v_customer)
     ORDER BY pref.updated_at DESC, pref.id;
END
$$;

CREATE OR REPLACE FUNCTION bomi.notification_operator_manage_suppression(
  target_storefront uuid,
  target_channel text,
  target_recipient_hash text,
  target_recipient_masked text,
  target_reason text,
  target_action text,
  target_suppression uuid
)
RETURNS TABLE (
  id uuid,
  channel text,
  recipient_masked text,
  reason text,
  status text,
  created_at timestamptz,
  revoked_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  v_tenant uuid;
  v_business uuid;
  v_actor uuid;
  v_row record;
BEGIN
  IF target_storefront IS NULL THEN
    RAISE EXCEPTION 'notification suppression arguments are required' USING ERRCODE = '23514';
  END IF;
  IF target_channel IS NOT NULL AND target_channel NOT IN ('email', 'sms') THEN
    RAISE EXCEPTION 'validation_failed' USING ERRCODE = '23514';
  END IF;
  IF target_action NOT IN ('add', 'revoke') THEN
    RAISE EXCEPTION 'validation_failed' USING ERRCODE = '23514';
  END IF;
  v_tenant := NULLIF(pg_catalog.current_setting('bomi.tenant_id', true), '')::uuid;
  IF v_tenant IS NULL THEN
    RAISE EXCEPTION 'operator context is required' USING ERRCODE = '42501';
  END IF;
  SELECT storefront.business_id INTO v_business
    FROM public.commerce_storefronts AS storefront
   WHERE storefront.id = target_storefront
     AND storefront.tenant_id = v_tenant;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'storefront_not_found' USING ERRCODE = 'P0002';
  END IF;
  v_actor := bomi.notification_operator_assert(v_business, 'commerce.notification.operate');

  IF target_action = 'add' THEN
    IF target_channel IS NULL OR target_recipient_hash IS NULL
       OR target_recipient_hash !~ '^[a-f0-9]{64}$' THEN
      RAISE EXCEPTION 'validation_failed' USING ERRCODE = '23514';
    END IF;
    IF target_recipient_masked IS NULL OR btrim(target_recipient_masked) = ''
       OR length(target_recipient_masked) > 255 THEN
      RAISE EXCEPTION 'validation_failed' USING ERRCODE = '23514';
    END IF;
    IF target_reason IS DISTINCT FROM 'manual' THEN
      RAISE EXCEPTION 'notification_suppression_protected' USING ERRCODE = 'P0001';
    END IF;
    SELECT existing.id, existing.reason INTO v_row
      FROM public.commerce_notification_suppressions AS existing
     WHERE existing.tenant_id = v_tenant
       AND existing.channel = target_channel
       AND existing.recipient_hash = target_recipient_hash
       AND existing.status = 'active'
     FOR UPDATE;
    IF FOUND THEN
      IF v_row.reason <> 'manual' THEN
        RAISE EXCEPTION 'notification_suppression_protected' USING ERRCODE = 'P0001';
      END IF;
      RETURN QUERY
        SELECT suppression.id, suppression.channel, suppression.recipient_masked,
               suppression.reason, suppression.status, suppression.created_at,
               suppression.revoked_at
          FROM public.commerce_notification_suppressions AS suppression
         WHERE suppression.id = v_row.id;
      RETURN;
    END IF;
    INSERT INTO public.commerce_notification_suppressions
      (tenant_id, business_id, channel, recipient_hash, recipient_masked,
       reason, status, created_by)
    VALUES
      (v_tenant, v_business, target_channel, target_recipient_hash,
       target_recipient_masked, 'manual', 'active', v_actor)
    RETURNING commerce_notification_suppressions.id INTO v_row.id;
    PERFORM bomi.notification_emit_audit(
      v_tenant, v_actor, 'commerce.notification_suppression_added',
      'commerce_notification_suppression', v_row.id,
      jsonb_build_object(
        'storefrontId', target_storefront,
        'channel', target_channel,
        'reason', 'manual'
      )
    );
    RETURN QUERY
      SELECT suppression.id, suppression.channel, suppression.recipient_masked,
             suppression.reason, suppression.status, suppression.created_at,
             suppression.revoked_at
        FROM public.commerce_notification_suppressions AS suppression
       WHERE suppression.id = v_row.id;
    RETURN;
  END IF;

  IF target_suppression IS NULL THEN
    RAISE EXCEPTION 'validation_failed' USING ERRCODE = '23514';
  END IF;
  SELECT suppression.id, suppression.reason, suppression.status, suppression.channel
    INTO v_row
    FROM public.commerce_notification_suppressions AS suppression
   WHERE suppression.id = target_suppression
     AND suppression.tenant_id = v_tenant
     AND suppression.business_id = v_business
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'notification_suppression_not_found' USING ERRCODE = 'P0002';
  END IF;
  IF target_channel IS NOT NULL AND v_row.channel <> target_channel THEN
    RAISE EXCEPTION 'validation_failed' USING ERRCODE = '23514';
  END IF;
  IF v_row.reason <> 'manual' THEN
    RAISE EXCEPTION 'notification_suppression_protected' USING ERRCODE = 'P0001';
  END IF;
  IF v_row.status <> 'active' THEN
    RAISE EXCEPTION 'notification_suppression_not_active' USING ERRCODE = 'P0001';
  END IF;
  UPDATE public.commerce_notification_suppressions AS suppression
     SET status = 'revoked',
         revoked_by = v_actor,
         revoked_at = now(),
         updated_at = now()
   WHERE suppression.id = v_row.id;
  PERFORM bomi.notification_emit_audit(
    v_tenant, v_actor, 'commerce.notification_suppression_revoked',
    'commerce_notification_suppression', v_row.id,
    jsonb_build_object('storefrontId', target_storefront, 'channel', v_row.channel)
  );
  RETURN QUERY
    SELECT suppression.id, suppression.channel, suppression.recipient_masked,
           suppression.reason, suppression.status, suppression.created_at,
           suppression.revoked_at
      FROM public.commerce_notification_suppressions AS suppression
     WHERE suppression.id = v_row.id;
END
$$;

-- ---------------------------------------------------------------------------
-- Customer opt-out (bomi_app only, storefront credential context, token hash only).
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION bomi.storefront_notification_opt_out(target_token_hash text)
RETURNS TABLE (
  result text,
  channel text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
#variable_conflict use_column
DECLARE
  v_tenant uuid;
  v_storefront uuid;
  v_token record;
  v_policy_id uuid;
  v_result text;
BEGIN
  IF target_token_hash IS NULL OR target_token_hash !~ '^[a-f0-9]{64}$' THEN
    RAISE EXCEPTION 'validation_failed' USING ERRCODE = '23514';
  END IF;
  v_tenant := NULLIF(pg_catalog.current_setting('bomi.tenant_id', true), '')::uuid;
  v_storefront := NULLIF(pg_catalog.current_setting('bomi.storefront_id', true), '')::uuid;
  IF v_tenant IS NULL OR v_storefront IS NULL
     OR NULLIF(pg_catalog.current_setting('bomi.user_account_id', true), '') IS NOT NULL THEN
    RAISE EXCEPTION 'storefront notification opt-out requires storefront context' USING ERRCODE = '42501';
  END IF;
  SELECT token.id, token.tenant_id, token.business_id, token.storefront_id,
         token.customer_id, token.channel, token.category, token.purpose,
         token.expires_at, token.used_at, token.revoked_at
    INTO v_token
    FROM public.commerce_notification_opt_out_tokens AS token
   WHERE token.token_hash = target_token_hash
     AND token.tenant_id = v_tenant
     AND token.storefront_id = v_storefront
   FOR UPDATE;
  IF NOT FOUND THEN
    PERFORM bomi.notification_emit_audit(
      v_tenant, NULL, 'commerce.notification_opt_out_rejected',
      'commerce_notification_opt_out_token', NULL,
      jsonb_build_object('result', 'invalid')
    );
    RETURN QUERY SELECT 'invalid'::text, NULL::text;
    RETURN;
  END IF;
  IF v_token.purpose <> 'order_status_opt_out' THEN
    v_result := 'invalid';
  ELSIF v_token.revoked_at IS NOT NULL THEN
    v_result := 'invalid';
  ELSIF v_token.used_at IS NOT NULL THEN
    v_result := 'used';
  ELSIF v_token.expires_at <= now() THEN
    v_result := 'expired';
  ELSE
    v_result := 'opted_out';
  END IF;
  IF v_result <> 'opted_out' THEN
    PERFORM bomi.notification_emit_audit(
      v_tenant, NULL, 'commerce.notification_opt_out_rejected',
      'commerce_notification_opt_out_token', v_token.id,
      jsonb_build_object('result', v_result)
    );
    RETURN QUERY SELECT v_result, v_token.channel;
    RETURN;
  END IF;

  UPDATE public.commerce_notification_opt_out_tokens AS token
     SET used_at = now()
   WHERE token.id = v_token.id;
  INSERT INTO public.commerce_notification_preferences
    (tenant_id, business_id, storefront_id, customer_id, channel, category,
     opted_out, source, updated_by)
  VALUES
    (v_token.tenant_id, v_token.business_id, v_token.storefront_id, v_token.customer_id,
     v_token.channel, v_token.category, true, 'customer_link', NULL)
  ON CONFLICT (tenant_id, storefront_id, customer_id, channel, category) DO UPDATE
    SET opted_out = true,
        source = 'customer_link',
        updated_by = NULL,
        updated_at = now();

  SELECT policy.id INTO v_policy_id
    FROM public.commerce_policy_versions AS policy
   WHERE policy.tenant_id = v_token.tenant_id
     AND (policy.business_id IS NULL OR policy.business_id = v_token.business_id)
     AND policy.policy_type = 'privacy'
     AND policy.status = 'active'
     AND policy.effective_at <= now()
   ORDER BY policy.effective_at DESC, policy.id DESC
   LIMIT 1;
  IF v_policy_id IS NOT NULL THEN
    INSERT INTO public.commerce_consents
      (tenant_id, customer_id, storefront_id, policy_version_id, consent_type,
       granted, evidence, accepted_at, withdrawn_at)
    VALUES
      (v_token.tenant_id, v_token.customer_id, v_token.storefront_id, v_policy_id,
       'privacy', false,
       jsonb_build_object('source', 'notification_opt_out',
                          'category', v_token.category,
                          'channel', v_token.channel),
       now(), now());
  END IF;

  PERFORM bomi.notification_emit_audit(
    v_tenant, NULL, 'commerce.notification_opt_out_completed',
    'commerce_notification_opt_out_token', v_token.id,
    jsonb_build_object(
      'storefrontId', v_token.storefront_id,
      'channel', v_token.channel,
      'category', v_token.category,
      'result', 'opted_out'
    )
  );
  RETURN QUERY SELECT 'opted_out'::text, v_token.channel;
END
$$;

-- ---------------------------------------------------------------------------
-- Worker functions (bomi_notification_worker only; notification_id + lease only).
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION bomi.notification_reap_expired(target_batch integer)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  v_row record;
  v_count integer := 0;
  v_outcome text;
  v_next_status text;
  v_next_at timestamptz;
BEGIN
  IF target_batch IS NULL OR target_batch < 1 OR target_batch > 100 THEN
    RAISE EXCEPTION 'batch size must be between 1 and 100' USING ERRCODE = '23514';
  END IF;
  FOR v_row IN
    SELECT notification.id, notification.tenant_id, notification.attempt_count,
           notification.max_attempts
      FROM public.commerce_notifications AS notification
     WHERE notification.status = 'processing'
       AND notification.lease_expires_at IS NOT NULL
       AND notification.lease_expires_at <= now()
     ORDER BY notification.lease_expires_at, notification.id
     LIMIT target_batch
     FOR UPDATE SKIP LOCKED
  LOOP
    IF v_row.attempt_count >= v_row.max_attempts THEN
      v_outcome := 'lease_expired_attempts_exhausted';
      v_next_status := 'dead_letter';
      v_next_at := NULL;
    ELSE
      v_outcome := 'lease_expired';
      v_next_status := 'retry_scheduled';
      v_next_at := now();
    END IF;
    INSERT INTO public.commerce_notification_attempts
      (tenant_id, business_id, notification_id, attempt_no, outcome, error_code, next_attempt_at)
    SELECT notification.tenant_id, notification.business_id, notification.id,
           GREATEST(v_row.attempt_count, 1), v_outcome, v_outcome, v_next_at
      FROM public.commerce_notifications AS notification
     WHERE notification.id = v_row.id;
    UPDATE public.commerce_notifications AS notification
       SET status = v_next_status,
           lease_token = NULL,
           lease_expires_at = NULL,
           processing_started_at = NULL,
           provider_outcome = v_outcome,
           safe_error_code = v_outcome,
           next_attempt_at = COALESCE(v_next_at, notification.next_attempt_at),
           dead_letter_at = CASE WHEN v_next_status = 'dead_letter' THEN now() ELSE notification.dead_letter_at END,
           updated_at = now()
     WHERE notification.id = v_row.id;
    PERFORM bomi.notification_emit_audit(
      v_row.tenant_id, NULL, 'commerce.notification_lease_reaped',
      'commerce_notification', v_row.id,
      jsonb_build_object(
        'outcome', v_outcome,
        'attemptNo', GREATEST(v_row.attempt_count, 1),
        'nextStatus', v_next_status
      )
    );
    v_count := v_count + 1;
  END LOOP;
  RETURN v_count;
END
$$;

CREATE OR REPLACE FUNCTION bomi.notification_claim_due(
  target_batch integer,
  target_lease_seconds integer
)
RETURNS TABLE (
  notification_id uuid,
  lease_token uuid,
  attempt_no integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  v_row record;
  v_token uuid;
  v_attempt integer;
BEGIN
  IF target_batch IS NULL OR target_batch < 1 OR target_batch > 100 THEN
    RAISE EXCEPTION 'batch size must be between 1 and 100' USING ERRCODE = '23514';
  END IF;
  IF target_lease_seconds IS NULL OR target_lease_seconds < 60 OR target_lease_seconds > 900 THEN
    RAISE EXCEPTION 'lease seconds must be between 60 and 900' USING ERRCODE = '23514';
  END IF;
  FOR v_row IN
    SELECT notification.id, notification.attempt_count
      FROM public.commerce_notifications AS notification
     WHERE notification.status IN ('queued', 'retry_scheduled')
       AND notification.next_attempt_at <= now()
     ORDER BY notification.next_attempt_at, notification.id
     LIMIT target_batch
     FOR UPDATE SKIP LOCKED
  LOOP
    v_token := gen_random_uuid();
    v_attempt := v_row.attempt_count + 1;
    UPDATE public.commerce_notifications AS notification
       SET status = 'processing',
           lease_token = v_token,
           lease_expires_at = now() + pg_catalog.make_interval(secs => target_lease_seconds),
           processing_started_at = now(),
           attempt_count = v_attempt,
           updated_at = now()
     WHERE notification.id = v_row.id;
    notification_id := v_row.id;
    lease_token := v_token;
    attempt_no := v_attempt;
    RETURN NEXT;
  END LOOP;
END
$$;

CREATE OR REPLACE FUNCTION bomi.notification_get_context(
  target_notification uuid,
  target_lease_token uuid
)
RETURNS TABLE (
  notification_id uuid,
  event_code text,
  channel text,
  template_code text,
  template_version text,
  order_public_reference text,
  storefront_display_name text,
  storefront_slug text,
  support_contact jsonb,
  recipient_address text,
  recipient_masked text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
BEGIN
  IF target_notification IS NULL OR target_lease_token IS NULL THEN
    RAISE EXCEPTION 'notification lease arguments are required' USING ERRCODE = '23514';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.commerce_notifications AS notification
     WHERE notification.id = target_notification
       AND notification.lease_token = target_lease_token
       AND notification.status = 'processing'
       AND notification.lease_expires_at > now()
  ) THEN
    RAISE EXCEPTION 'notification_lease_invalid' USING ERRCODE = 'P0002';
  END IF;
  RETURN QUERY
    SELECT notification.id,
           notification.event_code,
           notification.channel,
           notification.template_code,
           notification.template_version,
           customer_order.public_reference,
           storefront.name,
           storefront.slug,
           jsonb_strip_nulls(jsonb_build_object(
             'email', CASE
               WHEN jsonb_typeof(storefront.public_config -> 'contactEmail') = 'string'
                AND length(btrim(storefront.public_config ->> 'contactEmail')) > 0
               THEN left(btrim(storefront.public_config ->> 'contactEmail'), 200)
             END,
             'phone', CASE
               WHEN jsonb_typeof(storefront.public_config -> 'contactPhone') = 'string'
                AND length(btrim(storefront.public_config ->> 'contactPhone')) > 0
               THEN left(btrim(storefront.public_config ->> 'contactPhone'), 200)
             END
           )),
           CASE notification.channel
             WHEN 'email' THEN customer_order.contact_email
             WHEN 'sms' THEN customer_order.contact_phone
             ELSE NULL
           END,
           notification.recipient_masked
      FROM public.commerce_notifications AS notification
      JOIN public.commerce_orders AS customer_order
        ON customer_order.id = notification.order_id
       AND customer_order.tenant_id = notification.tenant_id
      JOIN public.commerce_storefronts AS storefront
        ON storefront.id = notification.storefront_id
       AND storefront.tenant_id = notification.tenant_id
     WHERE notification.id = target_notification
       AND notification.lease_token = target_lease_token
       AND notification.status = 'processing'
       AND notification.lease_expires_at > now();
END
$$;

CREATE OR REPLACE FUNCTION bomi.notification_register_opt_out_token(
  target_notification uuid,
  target_lease_token uuid,
  target_token_hash text,
  target_expires_at timestamptz
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  v_notification record;
  v_id uuid;
BEGIN
  IF target_notification IS NULL OR target_lease_token IS NULL THEN
    RAISE EXCEPTION 'notification lease arguments are required' USING ERRCODE = '23514';
  END IF;
  IF target_token_hash IS NULL OR target_token_hash !~ '^[a-f0-9]{64}$' THEN
    RAISE EXCEPTION 'validation_failed' USING ERRCODE = '23514';
  END IF;
  IF target_expires_at IS NULL
     OR target_expires_at <= now()
     OR target_expires_at > now() + interval '90 days' THEN
    RAISE EXCEPTION 'validation_failed' USING ERRCODE = '23514';
  END IF;
  SELECT notification.id, notification.tenant_id, notification.business_id,
         notification.storefront_id, notification.customer_id, notification.channel
    INTO v_notification
    FROM public.commerce_notifications AS notification
   WHERE notification.id = target_notification
     AND notification.lease_token = target_lease_token
     AND notification.status = 'processing'
     AND notification.lease_expires_at > now()
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'notification_lease_invalid' USING ERRCODE = 'P0002';
  END IF;
  IF v_notification.customer_id IS NULL THEN
    RAISE EXCEPTION 'validation_failed' USING ERRCODE = '23514';
  END IF;
  INSERT INTO public.commerce_notification_opt_out_tokens
    (tenant_id, business_id, storefront_id, customer_id, notification_id,
     channel, category, purpose, token_hash, expires_at)
  VALUES
    (v_notification.tenant_id, v_notification.business_id, v_notification.storefront_id,
     v_notification.customer_id, v_notification.id, v_notification.channel,
     'order_status', 'order_status_opt_out', target_token_hash, target_expires_at)
  RETURNING commerce_notification_opt_out_tokens.id INTO v_id;
  RETURN v_id;
END
$$;

CREATE OR REPLACE FUNCTION bomi.notification_authorize_send(
  target_notification uuid,
  target_lease_token uuid,
  target_recipient_hash text
)
RETURNS TABLE (
  allowed boolean,
  reason_code text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  v_notification record;
  v_settings record;
  v_order record;
  v_customer_status text;
  v_blocked boolean;
  v_reason text;
BEGIN
  IF target_notification IS NULL OR target_lease_token IS NULL THEN
    RAISE EXCEPTION 'notification lease arguments are required' USING ERRCODE = '23514';
  END IF;
  IF target_recipient_hash IS NULL OR target_recipient_hash !~ '^[a-f0-9]{64}$' THEN
    RAISE EXCEPTION 'validation_failed' USING ERRCODE = '23514';
  END IF;
  SELECT notification.id, notification.tenant_id, notification.business_id,
         notification.storefront_id, notification.customer_id, notification.channel,
         notification.attempt_count, notification.status
    INTO v_notification
    FROM public.commerce_notifications AS notification
   WHERE notification.id = target_notification
     AND notification.lease_token = target_lease_token
     AND notification.status = 'processing'
     AND notification.lease_expires_at > now()
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'notification_lease_invalid' USING ERRCODE = 'P0002';
  END IF;

  SELECT settings.enabled, settings.email_enabled, settings.sms_enabled
    INTO v_settings
    FROM public.commerce_notification_settings AS settings
   WHERE settings.tenant_id = v_notification.tenant_id
     AND settings.storefront_id = v_notification.storefront_id;
  SELECT customer_order.contact_email, customer_order.contact_phone
    INTO v_order
    FROM public.commerce_orders AS customer_order
   WHERE customer_order.id = (
     SELECT notification.order_id FROM public.commerce_notifications AS notification
      WHERE notification.id = v_notification.id
   )
     AND customer_order.tenant_id = v_notification.tenant_id;
  SELECT customer.status INTO v_customer_status
    FROM public.commerce_customers AS customer
   WHERE customer.id = v_notification.customer_id
     AND customer.tenant_id = v_notification.tenant_id;
  SELECT EXISTS (
    SELECT 1 FROM public.commerce_customer_storefronts AS link
     WHERE link.tenant_id = v_notification.tenant_id
       AND link.customer_id = v_notification.customer_id
       AND link.storefront_id = v_notification.storefront_id
       AND link.status = 'blocked'
  ) INTO v_blocked;

  v_reason := NULL;
  IF v_settings.enabled IS NOT TRUE THEN
    v_reason := 'notifications_disabled';
  ELSIF (v_notification.channel = 'email' AND v_settings.email_enabled IS NOT TRUE)
     OR (v_notification.channel = 'sms' AND v_settings.sms_enabled IS NOT TRUE) THEN
    v_reason := 'channel_disabled';
  ELSIF (v_notification.channel = 'email' AND (v_order.contact_email IS NULL OR btrim(v_order.contact_email) = ''))
     OR (v_notification.channel = 'sms' AND (v_order.contact_phone IS NULL OR btrim(v_order.contact_phone) = '')) THEN
    v_reason := 'no_recipient';
  ELSIF v_customer_status IN ('disabled', 'anonymised') THEN
    v_reason := 'customer_unavailable';
  ELSIF v_blocked THEN
    v_reason := 'customer_blocked';
  ELSIF bomi.notification_legal_opted_out(
    v_notification.tenant_id, v_notification.storefront_id, v_notification.customer_id
  ) THEN
    v_reason := 'legal_opt_out';
  ELSIF EXISTS (
    SELECT 1 FROM public.commerce_notification_preferences AS pref
     WHERE pref.tenant_id = v_notification.tenant_id
       AND pref.storefront_id = v_notification.storefront_id
       AND pref.customer_id = v_notification.customer_id
       AND pref.channel = v_notification.channel
       AND pref.category = 'order_status'
       AND pref.opted_out = true
  ) THEN
    v_reason := 'preference_opt_out';
  ELSIF EXISTS (
    SELECT 1 FROM public.commerce_notification_suppressions AS suppression
     WHERE suppression.tenant_id = v_notification.tenant_id
       AND suppression.channel = v_notification.channel
       AND suppression.recipient_hash = target_recipient_hash
       AND suppression.status = 'active'
  ) THEN
    v_reason := 'provider_suppression';
  END IF;

  IF v_reason IS NULL THEN
    RETURN QUERY SELECT true, 'allowed'::text;
    RETURN;
  END IF;

  UPDATE public.commerce_notifications AS notification
     SET status = 'suppressed',
         suppressed_reason = v_reason,
         provider_outcome = 'suppressed',
         lease_token = NULL,
         lease_expires_at = NULL,
         processing_started_at = NULL,
         updated_at = now()
   WHERE notification.id = v_notification.id;
  INSERT INTO public.commerce_notification_attempts
    (tenant_id, business_id, notification_id, attempt_no, outcome, error_code, next_attempt_at)
  VALUES
    (v_notification.tenant_id, v_notification.business_id, v_notification.id,
     GREATEST(v_notification.attempt_count, 1), 'suppressed', v_reason, NULL);
  PERFORM bomi.notification_emit_audit(
    v_notification.tenant_id, NULL, 'commerce.notification_suppressed',
    'commerce_notification', v_notification.id,
    jsonb_build_object(
      'reasonCode', v_reason,
      'attemptNo', GREATEST(v_notification.attempt_count, 1)
    )
  );
  RETURN QUERY SELECT false, v_reason;
END
$$;

CREATE OR REPLACE FUNCTION bomi.notification_record_result(
  target_notification uuid,
  target_lease_token uuid,
  target_outcome text,
  target_provider_message_id text,
  target_error_code text,
  target_retry_after_seconds integer
)
RETURNS TABLE (
  status text,
  attempt_no integer,
  next_attempt_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  v_notification record;
  v_new_status text;
  v_next_at timestamptz;
  v_provider_id text;
  v_error_code text;
  v_delay integer;
  v_outcome text;
BEGIN
  IF target_notification IS NULL OR target_lease_token IS NULL OR target_outcome IS NULL THEN
    RAISE EXCEPTION 'notification result arguments are required' USING ERRCODE = '23514';
  END IF;
  v_outcome := target_outcome;
  IF v_outcome NOT IN (
    'accepted', 'mock_accepted', 'transient_failure', 'mock_transient_failure',
    'permanent_failure', 'mock_permanent_failure', 'outcome_unknown', 'mock_outcome_unknown'
  ) THEN
    RAISE EXCEPTION 'validation_failed' USING ERRCODE = '23514';
  END IF;
  IF target_provider_message_id IS NOT NULL AND length(target_provider_message_id) > 200 THEN
    RAISE EXCEPTION 'validation_failed' USING ERRCODE = '23514';
  END IF;
  IF target_error_code IS NOT NULL AND target_error_code !~ '^[a-z0-9_]{1,64}$' THEN
    RAISE EXCEPTION 'validation_failed' USING ERRCODE = '23514';
  END IF;
  IF target_retry_after_seconds IS NOT NULL
     AND (target_retry_after_seconds < 0 OR target_retry_after_seconds > 86400) THEN
    RAISE EXCEPTION 'validation_failed' USING ERRCODE = '23514';
  END IF;
  v_provider_id := NULLIF(left(btrim(COALESCE(target_provider_message_id, '')), 200), '');
  v_error_code := target_error_code;

  SELECT notification.id, notification.tenant_id, notification.business_id,
         notification.attempt_count, notification.max_attempts
    INTO v_notification
    FROM public.commerce_notifications AS notification
   WHERE notification.id = target_notification
     AND notification.lease_token = target_lease_token
     AND notification.status = 'processing'
     AND notification.lease_expires_at > now()
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'notification_lease_invalid' USING ERRCODE = 'P0002';
  END IF;

  IF v_outcome IN ('accepted', 'mock_accepted') THEN
    v_new_status := 'sent';
    v_next_at := NULL;
    v_provider_id := COALESCE(v_provider_id, 'mock-' || left(v_notification.id::text, 8));
    v_error_code := NULL;
  ELSIF v_outcome IN ('permanent_failure', 'mock_permanent_failure') THEN
    v_new_status := 'failed';
    v_next_at := NULL;
    v_error_code := COALESCE(v_error_code, 'permanent_failure');
  ELSIF v_notification.attempt_count >= v_notification.max_attempts THEN
    v_new_status := 'dead_letter';
    v_next_at := NULL;
    v_error_code := COALESCE(v_error_code, 'attempts_exhausted');
  ELSE
    v_new_status := 'retry_scheduled';
    IF target_retry_after_seconds IS NOT NULL THEN
      v_delay := LEAST(target_retry_after_seconds, 3600);
    ELSE
      v_delay := bomi.notification_backoff_seconds(v_notification.id, v_notification.attempt_count);
    END IF;
    v_next_at := now() + pg_catalog.make_interval(secs => v_delay);
    v_error_code := COALESCE(v_error_code, 'transient_failure');
  END IF;

  INSERT INTO public.commerce_notification_attempts
    (tenant_id, business_id, notification_id, attempt_no, outcome,
     provider_message_id, error_code, retry_after_seconds, next_attempt_at)
  VALUES
    (v_notification.tenant_id, v_notification.business_id, v_notification.id,
     GREATEST(v_notification.attempt_count, 1), v_outcome, v_provider_id,
     v_error_code, target_retry_after_seconds, v_next_at);

  UPDATE public.commerce_notifications AS notification
     SET status = v_new_status,
         lease_token = NULL,
         lease_expires_at = NULL,
         processing_started_at = NULL,
         provider_message_id = CASE
           WHEN v_new_status = 'sent' THEN v_provider_id ELSE notification.provider_message_id END,
         provider_outcome = v_outcome,
         safe_error_code = CASE
           WHEN v_new_status = 'sent' THEN NULL
           ELSE COALESCE(v_error_code, notification.safe_error_code) END,
         next_attempt_at = COALESCE(v_next_at, notification.next_attempt_at),
         sent_at = CASE WHEN v_new_status = 'sent' THEN now() ELSE notification.sent_at END,
         failed_at = CASE WHEN v_new_status = 'failed' THEN now() ELSE notification.failed_at END,
         dead_letter_at = CASE WHEN v_new_status = 'dead_letter' THEN now() ELSE notification.dead_letter_at END,
         updated_at = now()
   WHERE notification.id = v_notification.id;

  PERFORM bomi.notification_emit_audit(
    v_notification.tenant_id, NULL, 'commerce.notification_result_recorded',
    'commerce_notification', v_notification.id,
    jsonb_build_object(
      'status', v_new_status,
      'outcome', v_outcome,
      'attemptNo', GREATEST(v_notification.attempt_count, 1),
      'errorCode', v_error_code,
      'nextAttemptAt', v_next_at
    )
  );
  RETURN QUERY SELECT v_new_status, GREATEST(v_notification.attempt_count, 1), v_next_at;
END
$$;

-- ---------------------------------------------------------------------------
-- ACL reconciliation: remove PUBLIC and every unexpected grantee, grant only the
-- intended caller role, then transfer ownership to bomi_notification_owner.
-- ---------------------------------------------------------------------------
DO $function_acl$
DECLARE
  target_function regprocedure;
  grantee_oid oid;
  grantee_name text;
BEGIN
  FOR target_function IN
    SELECT proc.oid::regprocedure
      FROM pg_catalog.pg_proc AS proc
      JOIN pg_catalog.pg_namespace AS namespace ON namespace.oid = proc.pronamespace
     WHERE namespace.nspname = 'bomi'
       AND proc.proname IN (
         'commerce_enqueue_notification_intent',
         'notification_mask_recipient',
         'notification_backoff_seconds',
         'notification_emit_audit',
         'notification_operator_assert',
         'notification_legal_opted_out',
         'notification_operator_set_settings',
         'notification_operator_requeue',
         'notification_operator_cancel',
         'notification_operator_set_preference',
         'notification_operator_list_preferences',
         'notification_operator_manage_suppression',
         'storefront_notification_opt_out',
         'notification_reap_expired',
         'notification_claim_due',
         'notification_get_context',
         'notification_register_opt_out_token',
         'notification_authorize_send',
         'notification_record_result'
       )
  LOOP
    EXECUTE pg_catalog.format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', target_function);
    FOR grantee_oid, grantee_name IN
      SELECT DISTINCT acl.grantee, pg_catalog.pg_get_userbyid(acl.grantee)
        FROM pg_catalog.pg_proc AS proc
        CROSS JOIN LATERAL pg_catalog.aclexplode(
          COALESCE(proc.proacl, pg_catalog.acldefault('f', proc.proowner))
        ) AS acl
       WHERE proc.oid = target_function
         AND acl.grantee <> 0
         AND acl.grantee <> proc.proowner
    LOOP
      EXECUTE pg_catalog.format(
        'REVOKE ALL ON FUNCTION %s FROM %I', target_function, grantee_name
      );
    END LOOP;
  END LOOP;
END
$function_acl$;

REVOKE ALL ON FUNCTION bomi.commerce_enqueue_notification_intent(uuid, uuid, text) FROM PUBLIC, bomi_login, bomi_notification_worker;
REVOKE ALL ON FUNCTION bomi.notification_operator_set_settings(uuid, boolean, boolean, boolean) FROM PUBLIC, bomi_login, bomi_notification_worker;
REVOKE ALL ON FUNCTION bomi.notification_operator_requeue(uuid) FROM PUBLIC, bomi_login, bomi_notification_worker;
REVOKE ALL ON FUNCTION bomi.notification_operator_cancel(uuid) FROM PUBLIC, bomi_login, bomi_notification_worker;
REVOKE ALL ON FUNCTION bomi.notification_operator_set_preference(uuid, uuid, text, text, boolean) FROM PUBLIC, bomi_login, bomi_notification_worker;
REVOKE ALL ON FUNCTION bomi.notification_operator_list_preferences(uuid, uuid, text) FROM PUBLIC, bomi_login, bomi_notification_worker;
REVOKE ALL ON FUNCTION bomi.notification_operator_manage_suppression(uuid, text, text, text, text, text, uuid) FROM PUBLIC, bomi_login, bomi_notification_worker;
REVOKE ALL ON FUNCTION bomi.storefront_notification_opt_out(text) FROM PUBLIC, bomi_login, bomi_notification_worker;
REVOKE ALL ON FUNCTION bomi.notification_reap_expired(integer) FROM PUBLIC, bomi_app, bomi_login;
REVOKE ALL ON FUNCTION bomi.notification_claim_due(integer, integer) FROM PUBLIC, bomi_app, bomi_login;
REVOKE ALL ON FUNCTION bomi.notification_get_context(uuid, uuid) FROM PUBLIC, bomi_app, bomi_login;
REVOKE ALL ON FUNCTION bomi.notification_register_opt_out_token(uuid, uuid, text, timestamptz) FROM PUBLIC, bomi_app, bomi_login;
REVOKE ALL ON FUNCTION bomi.notification_authorize_send(uuid, uuid, text) FROM PUBLIC, bomi_app, bomi_login;
REVOKE ALL ON FUNCTION bomi.notification_record_result(uuid, uuid, text, text, text, integer) FROM PUBLIC, bomi_app, bomi_login;

GRANT EXECUTE ON FUNCTION bomi.commerce_enqueue_notification_intent(uuid, uuid, text) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.notification_operator_set_settings(uuid, boolean, boolean, boolean) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.notification_operator_requeue(uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.notification_operator_cancel(uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.notification_operator_set_preference(uuid, uuid, text, text, boolean) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.notification_operator_list_preferences(uuid, uuid, text) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.notification_operator_manage_suppression(uuid, text, text, text, text, text, uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.storefront_notification_opt_out(text) TO bomi_app;

GRANT EXECUTE ON FUNCTION bomi.notification_reap_expired(integer) TO bomi_notification_worker;
GRANT EXECUTE ON FUNCTION bomi.notification_claim_due(integer, integer) TO bomi_notification_worker;
GRANT EXECUTE ON FUNCTION bomi.notification_get_context(uuid, uuid) TO bomi_notification_worker;
GRANT EXECUTE ON FUNCTION bomi.notification_register_opt_out_token(uuid, uuid, text, timestamptz) TO bomi_notification_worker;
GRANT EXECUTE ON FUNCTION bomi.notification_authorize_send(uuid, uuid, text) TO bomi_notification_worker;
GRANT EXECUTE ON FUNCTION bomi.notification_record_result(uuid, uuid, text, text, text, integer) TO bomi_notification_worker;

ALTER FUNCTION bomi.commerce_enqueue_notification_intent(uuid, uuid, text) OWNER TO bomi_notification_owner;
ALTER FUNCTION bomi.notification_mask_recipient(text, text) OWNER TO bomi_notification_owner;
ALTER FUNCTION bomi.notification_backoff_seconds(uuid, integer) OWNER TO bomi_notification_owner;
ALTER FUNCTION bomi.notification_emit_audit(uuid, uuid, text, text, uuid, jsonb) OWNER TO bomi_notification_owner;
ALTER FUNCTION bomi.notification_operator_assert(uuid, text) OWNER TO bomi_notification_owner;
ALTER FUNCTION bomi.notification_legal_opted_out(uuid, uuid, uuid) OWNER TO bomi_notification_owner;
ALTER FUNCTION bomi.notification_operator_set_settings(uuid, boolean, boolean, boolean) OWNER TO bomi_notification_owner;
ALTER FUNCTION bomi.notification_operator_requeue(uuid) OWNER TO bomi_notification_owner;
ALTER FUNCTION bomi.notification_operator_cancel(uuid) OWNER TO bomi_notification_owner;
ALTER FUNCTION bomi.notification_operator_set_preference(uuid, uuid, text, text, boolean) OWNER TO bomi_notification_owner;
ALTER FUNCTION bomi.notification_operator_list_preferences(uuid, uuid, text) OWNER TO bomi_notification_owner;
ALTER FUNCTION bomi.notification_operator_manage_suppression(uuid, text, text, text, text, text, uuid) OWNER TO bomi_notification_owner;
ALTER FUNCTION bomi.storefront_notification_opt_out(text) OWNER TO bomi_notification_owner;
ALTER FUNCTION bomi.notification_reap_expired(integer) OWNER TO bomi_notification_owner;
ALTER FUNCTION bomi.notification_claim_due(integer, integer) OWNER TO bomi_notification_owner;
ALTER FUNCTION bomi.notification_get_context(uuid, uuid) OWNER TO bomi_notification_owner;
ALTER FUNCTION bomi.notification_register_opt_out_token(uuid, uuid, text, timestamptz) OWNER TO bomi_notification_owner;
ALTER FUNCTION bomi.notification_authorize_send(uuid, uuid, text) OWNER TO bomi_notification_owner;
ALTER FUNCTION bomi.notification_record_result(uuid, uuid, text, text, text, integer) OWNER TO bomi_notification_owner;

REVOKE CREATE ON SCHEMA bomi FROM bomi_notification_owner;
REVOKE ALL ON SCHEMA bomi FROM bomi_notification_worker;
GRANT USAGE ON SCHEMA bomi TO bomi_notification_owner, bomi_notification_worker;
