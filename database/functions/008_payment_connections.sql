-- SC-PAY INT-01: payment connections, webhook secret access, OD-PAY-01 payment function updates.
-- Apply after migrations 0043-0048 and policies 033.

GRANT SELECT (status, payment_method) ON public.commerce_orders TO bomi_payment_owner;

REVOKE ALL ON TABLE
  public.commerce_business_payment_connection,
  public.commerce_business_payment_connection_event,
  public.commerce_business_payment_connection_secret,
  public.commerce_business_payment_policy,
  public.commerce_storefront_payment_policy,
  public.commerce_payment_late_success_review
FROM bomi_payment_owner, bomi_payment_webhook;

GRANT SELECT, INSERT, UPDATE ON TABLE
  public.commerce_business_payment_connection,
  public.commerce_business_payment_connection_event,
  public.commerce_business_payment_connection_secret,
  public.commerce_business_payment_policy,
  public.commerce_storefront_payment_policy,
  public.commerce_payment_late_success_review
TO bomi_payment_owner;

GRANT SELECT ON TABLE
  public.commerce_business_payment_connection,
  public.commerce_payment_intents
TO bomi_payment_webhook;

CREATE OR REPLACE FUNCTION bomi.payment_connection_assert(
  target_business uuid,
  permission_code text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
BEGIN
  IF target_business IS NULL OR permission_code IS NULL THEN
    RAISE EXCEPTION 'payment connection permission requires business and permission' USING ERRCODE = '23514';
  END IF;
  IF NOT bomi.commerce_business_write_allowed(target_business, permission_code) THEN
    RAISE EXCEPTION 'payment connection permission denied' USING ERRCODE = '42501';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION bomi.commerce_create_payment_connection(
  target_business uuid,
  target_provider text,
  target_display_name text,
  target_environment text DEFAULT 'test'
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  v_tenant uuid;
  v_actor uuid;
  v_connection_id uuid;
BEGIN
  v_tenant := NULLIF(pg_catalog.current_setting('bomi.tenant_id', true), '')::uuid;
  v_actor := NULLIF(pg_catalog.current_setting('bomi.user_account_id', true), '')::uuid;
  IF v_tenant IS NULL OR v_actor IS NULL THEN
    RAISE EXCEPTION 'tenant and operator context required' USING ERRCODE = '42501';
  END IF;
  PERFORM bomi.payment_connection_assert(target_business, 'commerce.payment.connect');
  IF NOT bomi.commerce_payment_provider_is_active(target_provider) THEN
    RAISE EXCEPTION 'payment provider is not active' USING ERRCODE = '23514';
  END IF;
  INSERT INTO public.commerce_business_payment_connection (
    tenant_id, business_id, provider, display_name, environment, status
  ) VALUES (
    v_tenant, target_business, target_provider, target_display_name, target_environment, 'draft'
  )
  RETURNING id INTO v_connection_id;
  INSERT INTO public.commerce_business_payment_connection_event (
    tenant_id, connection_id, event_type, actor_user_account_id, payload
  ) VALUES (
    v_tenant, v_connection_id, 'connection_created', v_actor,
    pg_catalog.jsonb_build_object('provider', target_provider, 'environment', target_environment)
  );
  PERFORM bomi.record_commerce_audit(
    'commerce.payment_connection_created',
    'commerce_business_payment_connection',
    v_connection_id,
    pg_catalog.jsonb_build_object('businessId', target_business, 'provider', target_provider)
  );
  RETURN v_connection_id;
END;
$$;

CREATE OR REPLACE FUNCTION bomi.commerce_store_payment_connection_secret(
  target_connection uuid,
  target_slot text,
  target_key_version integer,
  target_encrypted_payload jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  v_tenant uuid;
  v_connection record;
BEGIN
  v_tenant := NULLIF(pg_catalog.current_setting('bomi.tenant_id', true), '')::uuid;
  IF v_tenant IS NULL THEN
    RAISE EXCEPTION 'tenant context required' USING ERRCODE = '42501';
  END IF;
  SELECT connection.id, connection.business_id, connection.status
    INTO v_connection
    FROM public.commerce_business_payment_connection AS connection
   WHERE connection.id = target_connection
     AND connection.tenant_id = v_tenant
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'connection was not found' USING ERRCODE = '23503';
  END IF;
  PERFORM bomi.payment_connection_assert(v_connection.business_id, 'commerce.payment.connect');
  IF target_slot NOT IN ('api_secret', 'webhook_secret', 'subscription_secret') THEN
    RAISE EXCEPTION 'invalid credential slot' USING ERRCODE = '23514';
  END IF;
  UPDATE public.commerce_business_payment_connection_secret AS secret
     SET active = false,
         revoked_at = pg_catalog.now()
   WHERE secret.connection_id = target_connection
     AND secret.slot = target_slot
     AND secret.active = true;
  INSERT INTO public.commerce_business_payment_connection_secret (
    tenant_id, connection_id, slot, key_version, encrypted_payload, active
  ) VALUES (
    v_tenant, target_connection, target_slot, target_key_version, target_encrypted_payload, true
  );
  UPDATE public.commerce_business_payment_connection AS connection
     SET status = CASE
           WHEN v_connection.status IN ('draft', 'pending_verification') THEN 'active'
           ELSE connection.status
         END,
         updated_at = pg_catalog.now()
   WHERE connection.id = target_connection
     AND connection.tenant_id = v_tenant;
END;
$$;

CREATE OR REPLACE FUNCTION bomi.commerce_link_storefront_payment_connection(
  target_storefront uuid,
  target_provider text,
  target_connection uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  v_tenant uuid;
  v_storefront record;
  v_connection record;
BEGIN
  v_tenant := NULLIF(pg_catalog.current_setting('bomi.tenant_id', true), '')::uuid;
  IF v_tenant IS NULL THEN
    RAISE EXCEPTION 'tenant context required' USING ERRCODE = '42501';
  END IF;
  SELECT storefront.id, storefront.business_id
    INTO v_storefront
    FROM public.commerce_storefronts AS storefront
   WHERE storefront.id = target_storefront
     AND storefront.tenant_id = v_tenant;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'storefront was not found' USING ERRCODE = '23503';
  END IF;
  PERFORM bomi.payment_operator_assert(v_storefront.business_id, 'commerce.payment.configure');
  SELECT connection.id, connection.provider, connection.business_id, connection.status
    INTO v_connection
    FROM public.commerce_business_payment_connection AS connection
   WHERE connection.id = target_connection
     AND connection.tenant_id = v_tenant;
  IF NOT FOUND OR v_connection.business_id <> v_storefront.business_id THEN
    RAISE EXCEPTION 'connection is not valid for storefront business' USING ERRCODE = '23514';
  END IF;
  IF v_connection.provider IS DISTINCT FROM target_provider THEN
    RAISE EXCEPTION 'connection provider mismatch' USING ERRCODE = '23514';
  END IF;
  UPDATE public.commerce_storefront_payment_provider_enablements AS enablement
     SET connection_id = target_connection,
         updated_at = pg_catalog.now()
   WHERE enablement.tenant_id = v_tenant
     AND enablement.storefront_id = target_storefront
     AND enablement.provider = target_provider;
END;
$$;

CREATE OR REPLACE FUNCTION bomi.commerce_revoke_payment_connection(
  target_connection uuid,
  target_reason text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  v_tenant uuid;
  v_actor uuid;
  v_connection record;
BEGIN
  v_tenant := NULLIF(pg_catalog.current_setting('bomi.tenant_id', true), '')::uuid;
  v_actor := NULLIF(pg_catalog.current_setting('bomi.user_account_id', true), '')::uuid;
  IF v_tenant IS NULL OR v_actor IS NULL THEN
    RAISE EXCEPTION 'tenant and operator context required' USING ERRCODE = '42501';
  END IF;
  SELECT connection.id, connection.business_id
    INTO v_connection
    FROM public.commerce_business_payment_connection AS connection
   WHERE connection.id = target_connection
     AND connection.tenant_id = v_tenant
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'connection was not found' USING ERRCODE = '23503';
  END IF;
  PERFORM bomi.payment_connection_assert(v_connection.business_id, 'commerce.payment.connect');
  UPDATE public.commerce_business_payment_connection AS connection
     SET status = 'revoked',
         updated_at = pg_catalog.now()
   WHERE connection.id = target_connection;
  INSERT INTO public.commerce_business_payment_connection_event (
    tenant_id, connection_id, event_type, actor_user_account_id, payload
  ) VALUES (
    v_tenant, target_connection, 'connection_revoked', v_actor,
    pg_catalog.jsonb_build_object('reason', target_reason)
  );
  PERFORM bomi.record_commerce_audit(
    'commerce.payment_connection_revoked',
    'commerce_business_payment_connection',
    target_connection,
    pg_catalog.jsonb_build_object('reason', target_reason)
  );
END;
$$;

CREATE OR REPLACE FUNCTION bomi.commerce_payment_webhook_resolve_intent(
  target_provider text,
  target_provider_reference text
)
RETURNS TABLE (
  intent_id uuid,
  tenant_id uuid,
  connection_id uuid,
  connection_status text,
  business_id uuid,
  storefront_id uuid,
  order_id uuid
)
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = pg_catalog
AS $$
  SELECT intent.id,
         intent.tenant_id,
         intent.connection_id,
         connection.status,
         intent.business_id,
         intent.storefront_id,
         intent.order_id
    FROM public.commerce_payment_intents AS intent
    LEFT JOIN public.commerce_business_payment_connection AS connection
      ON connection.tenant_id = intent.tenant_id
     AND connection.id = intent.connection_id
   WHERE intent.provider = target_provider
     AND intent.provider_reference = target_provider_reference
   LIMIT 1
$$;

CREATE OR REPLACE FUNCTION bomi.commerce_payment_webhook_secret_payloads(
  target_connection uuid,
  target_slot text,
  target_provider text DEFAULT NULL,
  target_provider_reference text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = pg_catalog
AS $$
  SELECT COALESCE(
    (
      SELECT pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object(
          'keyVersion', secret.key_version,
          'encryptedPayload', secret.encrypted_payload,
          'active', secret.active,
          'revokedAt', secret.revoked_at
        )
        ORDER BY secret.active DESC, secret.created_at DESC
      )
        FROM public.commerce_business_payment_connection_secret AS secret
        INNER JOIN public.commerce_business_payment_connection AS connection
          ON connection.tenant_id = secret.tenant_id
         AND connection.id = secret.connection_id
       WHERE secret.connection_id = target_connection
         AND secret.slot = target_slot
         AND EXISTS (
           SELECT 1
             FROM pg_catalog.pg_auth_members AS membership
             JOIN pg_catalog.pg_roles AS member_role ON member_role.oid = membership.member
             JOIN pg_catalog.pg_roles AS granted_role ON granted_role.oid = membership.roleid
            WHERE member_role.rolname = session_user
              AND granted_role.rolname = 'bomi_payment_webhook'
         )
         AND NOT EXISTS (
           SELECT 1
             FROM pg_catalog.pg_auth_members AS membership
             JOIN pg_catalog.pg_roles AS member_role ON member_role.oid = membership.member
             JOIN pg_catalog.pg_roles AS granted_role ON granted_role.oid = membership.roleid
            WHERE member_role.rolname = session_user
              AND granted_role.rolname IN ('bomi_app', 'bomi_login')
         )
         AND target_provider IS NOT NULL
         AND target_provider_reference IS NOT NULL
         AND length(btrim(target_provider_reference)) > 0
         AND EXISTS (
           SELECT 1
             FROM bomi.commerce_payment_webhook_resolve_intent(
               target_provider,
               target_provider_reference
             ) AS resolved
            WHERE resolved.connection_id = target_connection
         )
         AND (
           secret.active = true
           OR (
             secret.revoked_at IS NOT NULL
             AND secret.revoked_at > pg_catalog.now() - interval '24 hours'
           )
         )
    ),
    '[]'::jsonb
  )
$$;

CREATE OR REPLACE FUNCTION bomi.commerce_is_prepaid_payment_method(target_method text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = pg_catalog
AS $$
  SELECT target_method IN ('online_prepaid', 'pos_prepaid', 'manual_offline')
$$;

CREATE OR REPLACE FUNCTION bomi.commerce_public_cod_allowed(target_storefront uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = pg_catalog
AS $$
  SELECT COALESCE(business_policy.cod_allowed, false) = true
     AND COALESCE(storefront_policy.cod_restricted, false) = false
    FROM public.commerce_storefronts AS storefront
    LEFT JOIN public.commerce_business_payment_policy AS business_policy
      ON business_policy.tenant_id = storefront.tenant_id
     AND business_policy.business_id = storefront.business_id
    LEFT JOIN public.commerce_storefront_payment_policy AS storefront_policy
      ON storefront_policy.tenant_id = storefront.tenant_id
     AND storefront_policy.storefront_id = storefront.id
   WHERE storefront.id = target_storefront
     AND storefront.tenant_id = bomi.current_tenant_id()
$$;

CREATE OR REPLACE FUNCTION bomi.commerce_create_payment_intent(
  target_order uuid,
  target_idempotency_key text DEFAULT NULL,
  target_selected_provider text DEFAULT NULL,
  target_checkout_mode text DEFAULT 'redirect',
  target_payment_method text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  v_tenant uuid;
  v_actor uuid;
  v_storefront_context uuid;
  v_order record;
  v_settings record;
  v_provider text := 'mock';
  v_provider_reference text;
  v_intent_id uuid;
  v_connection_id uuid;
  v_connection_status text;
BEGIN
  v_tenant := NULLIF(pg_catalog.current_setting('bomi.tenant_id', true), '')::uuid;
  v_actor := NULLIF(pg_catalog.current_setting('bomi.user_account_id', true), '')::uuid;
  v_storefront_context := NULLIF(pg_catalog.current_setting('bomi.storefront_id', true), '')::uuid;
  IF v_tenant IS NULL THEN
    RAISE EXCEPTION 'tenant context is required' USING ERRCODE = '42501';
  END IF;
  IF target_order IS NULL THEN
    RAISE EXCEPTION 'order is required' USING ERRCODE = '23514';
  END IF;

  SELECT customer_order.id,
         customer_order.business_id,
         customer_order.storefront_id,
         customer_order.public_reference,
         customer_order.currency_code,
         customer_order.total_minor,
         customer_order.payment_status,
         customer_order.payment_method,
         customer_order.status AS order_status
    INTO v_order
    FROM public.commerce_orders AS customer_order
   WHERE customer_order.id = target_order
     AND customer_order.tenant_id = v_tenant
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'order was not found' USING ERRCODE = '23503';
  END IF;

  IF v_order.order_status = 'cancelled' THEN
    RAISE EXCEPTION 'order is cancelled' USING ERRCODE = '23514';
  END IF;

  IF v_storefront_context IS NOT NULL THEN
    IF v_storefront_context <> v_order.storefront_id THEN
      RAISE EXCEPTION 'storefront is not authorised for this order' USING ERRCODE = '42501';
    END IF;
  ELSE
    IF v_actor IS NULL THEN
      RAISE EXCEPTION 'operator or storefront context is required' USING ERRCODE = '42501';
    END IF;
    PERFORM bomi.payment_operator_assert(v_order.business_id, 'commerce.payment.configure');
  END IF;

  IF target_idempotency_key IS NOT NULL THEN
    SELECT intent.id INTO v_intent_id
      FROM public.commerce_payment_intents AS intent
     WHERE intent.storefront_id = v_order.storefront_id
       AND intent.idempotency_key = target_idempotency_key;
    IF FOUND THEN
      RETURN v_intent_id;
    END IF;
  END IF;

  SELECT settings.enabled, settings.preferred_provider
    INTO v_settings
    FROM public.commerce_storefront_payment_settings AS settings
   WHERE settings.tenant_id = v_tenant
     AND settings.storefront_id = v_order.storefront_id;
  IF NOT FOUND OR v_settings.enabled IS DISTINCT FROM TRUE THEN
    RAISE EXCEPTION 'storefront payments are not enabled' USING ERRCODE = '23514';
  END IF;

  IF target_selected_provider IS NOT NULL THEN
    v_provider := target_selected_provider;
    IF NOT bomi.commerce_payment_checkout_provider_eligible(
      v_tenant, v_order.storefront_id, v_provider, v_order.currency_code,
      target_checkout_mode, target_payment_method
    ) THEN
      RAISE EXCEPTION 'payment provider is not eligible for this checkout' USING ERRCODE = '23514';
    END IF;
  ELSE
    v_provider := v_settings.preferred_provider;
  END IF;

  IF NOT bomi.commerce_payment_provider_is_active(v_provider) THEN
    RAISE EXCEPTION 'payment provider is not active' USING ERRCODE = '23514';
  END IF;

  SELECT enablement.connection_id
    INTO v_connection_id
    FROM public.commerce_storefront_payment_provider_enablements AS enablement
   WHERE enablement.tenant_id = v_tenant
     AND enablement.storefront_id = v_order.storefront_id
     AND enablement.provider = v_provider
     AND enablement.enabled = true;

  IF v_connection_id IS NOT NULL THEN
    SELECT connection.status
      INTO v_connection_status
      FROM public.commerce_business_payment_connection AS connection
     WHERE connection.tenant_id = v_tenant
       AND connection.id = v_connection_id
       AND connection.business_id = v_order.business_id
       AND connection.provider = v_provider;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'payment connection is not valid for storefront' USING ERRCODE = '23514';
    END IF;
    IF v_connection_status IN ('degraded', 'revoked', 'expired') THEN
      RAISE EXCEPTION 'payment connection is not available for checkout' USING ERRCODE = '23514';
    END IF;
  END IF;

  IF v_order.total_minor IS NULL OR v_order.total_minor <= 0 THEN
    RAISE EXCEPTION 'order amount is not payable' USING ERRCODE = '23514';
  END IF;

  UPDATE public.commerce_payment_intents AS prior_intent
     SET status = 'abandoned',
         updated_at = pg_catalog.now()
   WHERE prior_intent.tenant_id = v_tenant
     AND prior_intent.order_id = v_order.id
     AND prior_intent.status NOT IN (
       'succeeded', 'failed', 'abandoned', 'refunded_partial', 'refunded_full'
     );

  v_provider_reference :=
    lower(v_provider) || '_' || pg_catalog.replace(pg_catalog.gen_random_uuid()::text, '-', '');

  INSERT INTO public.commerce_payment_intents (
    tenant_id, business_id, storefront_id, order_id, order_public_reference,
    provider, provider_reference, status, currency_code, amount_minor,
    idempotency_key, expires_at, connection_id
  ) VALUES (
    v_tenant, v_order.business_id, v_order.storefront_id, v_order.id, v_order.public_reference,
    v_provider, v_provider_reference, 'created', v_order.currency_code, v_order.total_minor,
    target_idempotency_key, pg_catalog.now() + interval '30 minutes', v_connection_id
  )
  ON CONFLICT (storefront_id, idempotency_key) DO NOTHING
  RETURNING id INTO v_intent_id;

  IF v_intent_id IS NULL AND target_idempotency_key IS NOT NULL THEN
    SELECT intent.id INTO v_intent_id
      FROM public.commerce_payment_intents AS intent
     WHERE intent.storefront_id = v_order.storefront_id
       AND intent.idempotency_key = target_idempotency_key;
  END IF;

  IF bomi.commerce_is_prepaid_payment_method(v_order.payment_method)
     AND v_order.payment_status = 'not_required' THEN
    PERFORM pg_catalog.set_config('bomi.payment_status_mutation', 'authorized', true);
    UPDATE public.commerce_orders AS customer_order
       SET payment_status = 'pending',
           updated_at = pg_catalog.now()
     WHERE customer_order.id = v_order.id
       AND customer_order.tenant_id = v_tenant;
    PERFORM pg_catalog.set_config('bomi.payment_status_mutation', '', true);
  END IF;

  PERFORM bomi.record_commerce_audit(
    'commerce.payment_intent_created',
    'commerce_payment_intent',
    v_intent_id,
    pg_catalog.jsonb_build_object(
      'orderId', v_order.id,
      'provider', v_provider,
      'connectionId', v_connection_id
    )
  );
  RETURN v_intent_id;
END;
$$;

CREATE OR REPLACE FUNCTION bomi.commerce_apply_payment_provider_event(
  target_provider text,
  target_provider_event_id text,
  target_provider_reference text,
  target_event_type text,
  target_normalized_status text,
  target_amount_minor bigint,
  target_currency_code text,
  target_payload_digest text
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  v_intent record;
  v_order record;
  v_event_id uuid;
  v_apply_result text := 'pending';
  v_existing_result text;
  v_connection_status text;
BEGIN
  IF NOT bomi.commerce_payment_provider_is_active(target_provider) THEN
    RAISE EXCEPTION 'payment provider is not active' USING ERRCODE = '23514';
  END IF;

  SELECT apply_result INTO v_existing_result
    FROM public.commerce_payment_provider_events AS provider_event
   WHERE provider_event.provider = target_provider
     AND provider_event.provider_event_id = target_provider_event_id;
  IF FOUND THEN
    RETURN v_existing_result;
  END IF;

  SELECT intent.id, intent.tenant_id, intent.storefront_id, intent.order_id,
         intent.status, intent.amount_minor, intent.currency_code,
         intent.provider, intent.connection_id
    INTO v_intent
    FROM public.commerce_payment_intents AS intent
   WHERE intent.provider = target_provider
     AND intent.provider_reference = target_provider_reference
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'payment intent was not found' USING ERRCODE = '23503';
  END IF;

  IF v_intent.connection_id IS NOT NULL THEN
    SELECT connection.status
      INTO v_connection_status
      FROM public.commerce_business_payment_connection AS connection
     WHERE connection.id = v_intent.connection_id;
    IF v_connection_status = 'revoked' THEN
      PERFORM bomi.record_commerce_audit(
        'commerce.payment.revoked_connection_webhook',
        'commerce_payment_intent',
        v_intent.id,
        pg_catalog.jsonb_build_object('providerEventId', target_provider_event_id)
      );
    END IF;
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(v_intent.id::text || ':payment_intent'));
  PERFORM pg_catalog.set_config('bomi.tenant_id', v_intent.tenant_id::text, true);
  PERFORM pg_catalog.set_config('bomi.storefront_id', v_intent.storefront_id::text, true);

  SELECT customer_order.status, customer_order.payment_status, customer_order.payment_method
    INTO v_order
    FROM public.commerce_orders AS customer_order
   WHERE customer_order.id = v_intent.order_id
     AND customer_order.tenant_id = v_intent.tenant_id;

  IF target_amount_minor <> v_intent.amount_minor THEN
    v_apply_result := 'rejected_amount';
  ELSIF upper(target_currency_code) <> v_intent.currency_code THEN
    v_apply_result := 'rejected_currency';
  ELSIF v_intent.status = target_normalized_status THEN
    v_apply_result := 'duplicate_ignored';
  ELSIF NOT bomi.payment_intent_transition_allowed(v_intent.status, target_normalized_status) THEN
    IF target_normalized_status = 'succeeded'
       AND v_intent.status IN ('abandoned', 'failed')
       AND v_order.status NOT IN ('cancelled', 'completed') THEN
      v_apply_result := 'late_success_review';
      INSERT INTO public.commerce_payment_late_success_review (
        tenant_id, order_id, payment_intent_id, provider_event_id, status
      ) VALUES (
        v_intent.tenant_id, v_intent.order_id, v_intent.id, target_provider_event_id, 'open'
      );
    ELSIF v_intent.status IN ('succeeded', 'refunded_partial', 'refunded_full')
       AND target_normalized_status IN ('failed', 'abandoned', 'processing', 'created', 'requires_action') THEN
      v_apply_result := 'rejected_terminal_conflict';
    ELSE
      v_apply_result := 'rejected_transition';
    END IF;
  ELSE
    v_apply_result := 'applied';
    UPDATE public.commerce_payment_intents AS intent
       SET status = target_normalized_status,
           updated_at = pg_catalog.now()
     WHERE intent.id = v_intent.id;

    IF target_normalized_status = 'succeeded' THEN
      IF v_order.status IN ('cancelled', 'completed') THEN
        INSERT INTO public.commerce_payment_late_success_review (
          tenant_id, order_id, payment_intent_id, provider_event_id, status
        ) VALUES (
          v_intent.tenant_id, v_intent.order_id, v_intent.id, target_provider_event_id, 'open'
        );
      ELSE
        PERFORM pg_catalog.set_config('bomi.payment_status_mutation', 'authorized', true);
        UPDATE public.commerce_orders AS customer_order
           SET payment_status = 'paid',
               updated_at = pg_catalog.now()
         WHERE customer_order.id = v_intent.order_id
           AND customer_order.tenant_id = v_intent.tenant_id;
        PERFORM pg_catalog.set_config('bomi.payment_status_mutation', '', true);
      END IF;
      PERFORM bomi.record_commerce_audit(
        'commerce.payment_succeeded',
        'commerce_payment_intent',
        v_intent.id,
        pg_catalog.jsonb_build_object('orderId', v_intent.order_id)
      );
    END IF;
  END IF;

  INSERT INTO public.commerce_payment_provider_events (
    tenant_id, payment_intent_id, provider, provider_event_id, event_type,
    normalized_status, amount_minor, currency_code, payload_digest,
    apply_result, applied_at
  ) VALUES (
    v_intent.tenant_id, v_intent.id, target_provider, target_provider_event_id, target_event_type,
    target_normalized_status, target_amount_minor, upper(target_currency_code), target_payload_digest,
    v_apply_result,
    CASE WHEN v_apply_result = 'applied' THEN pg_catalog.now() ELSE NULL END
  )
  ON CONFLICT (provider, provider_event_id) DO NOTHING
  RETURNING id INTO v_event_id;

  IF v_event_id IS NULL THEN
    SELECT provider_event.apply_result INTO v_apply_result
      FROM public.commerce_payment_provider_events AS provider_event
     WHERE provider_event.provider = target_provider
       AND provider_event.provider_event_id = target_provider_event_id;
  END IF;

  RETURN v_apply_result;
END;
$$;

ALTER FUNCTION bomi.payment_connection_assert(uuid, text) OWNER TO bomi_payment_owner;
ALTER FUNCTION bomi.commerce_create_payment_connection(uuid, text, text, text) OWNER TO bomi_payment_owner;
ALTER FUNCTION bomi.commerce_store_payment_connection_secret(uuid, text, integer, jsonb) OWNER TO bomi_payment_owner;
ALTER FUNCTION bomi.commerce_link_storefront_payment_connection(uuid, text, uuid) OWNER TO bomi_payment_owner;
ALTER FUNCTION bomi.commerce_revoke_payment_connection(uuid, text) OWNER TO bomi_payment_owner;
ALTER FUNCTION bomi.commerce_payment_webhook_resolve_intent(text, text) OWNER TO bomi_payment_owner;
ALTER FUNCTION bomi.commerce_payment_webhook_secret_payloads(uuid, text, text, text) OWNER TO bomi_payment_owner;
ALTER FUNCTION bomi.commerce_is_prepaid_payment_method(text) OWNER TO bomi_payment_owner;
ALTER FUNCTION bomi.commerce_public_cod_allowed(uuid) OWNER TO bomi_payment_owner;

REVOKE ALL ON FUNCTION bomi.payment_connection_assert(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.commerce_create_payment_connection(uuid, text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.commerce_store_payment_connection_secret(uuid, text, integer, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.commerce_link_storefront_payment_connection(uuid, text, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.commerce_revoke_payment_connection(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.commerce_payment_webhook_resolve_intent(text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.commerce_payment_webhook_secret_payloads(uuid, text, text, text) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION bomi.payment_connection_assert(uuid, text) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.commerce_create_payment_connection(uuid, text, text, text) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.commerce_store_payment_connection_secret(uuid, text, integer, jsonb) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.commerce_link_storefront_payment_connection(uuid, text, uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.commerce_revoke_payment_connection(uuid, text) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.commerce_payment_webhook_resolve_intent(text, text) TO bomi_payment_webhook;
GRANT EXECUTE ON FUNCTION bomi.commerce_payment_webhook_secret_payloads(uuid, text, text, text) TO bomi_payment_webhook;
GRANT EXECUTE ON FUNCTION bomi.commerce_public_cod_allowed(uuid) TO bomi_app;