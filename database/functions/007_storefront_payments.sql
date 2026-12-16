-- SC-PAY WP1 payment SECURITY DEFINER functions (owned by bomi_payment_owner after apply).
-- Apply after database/migrations/0037_storefront_payments_foundation.sql.

REVOKE ALL ON TABLE
  public.commerce_storefront_payment_settings,
  public.commerce_payment_intents,
  public.commerce_payment_provider_events
FROM bomi_payment_owner, bomi_payment_webhook;

GRANT SELECT, INSERT, UPDATE ON TABLE
  public.commerce_storefront_payment_settings,
  public.commerce_payment_intents,
  public.commerce_payment_provider_events
TO bomi_payment_owner;
GRANT SELECT ON TABLE public.commerce_payment_provider_registry TO bomi_payment_owner;

REVOKE ALL ON TABLE
  public.commerce_orders,
  public.commerce_storefronts,
  public.permissions,
  public.commerce_permission_grants,
  public.tenant_memberships,
  public.audit_events
FROM bomi_payment_owner, bomi_payment_webhook;

GRANT SELECT (
    id, tenant_id, business_id, storefront_id, public_reference,
    currency_code, total_minor, payment_status
  ),
  UPDATE (payment_status, updated_at)
  ON public.commerce_orders TO bomi_payment_owner;
GRANT SELECT (id, tenant_id, business_id)
  ON public.commerce_storefronts TO bomi_payment_owner;
GRANT SELECT (id, code) ON public.permissions TO bomi_payment_owner;
GRANT SELECT (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status)
  ON public.commerce_permission_grants TO bomi_payment_owner;
GRANT SELECT (tenant_id, user_account_id, status) ON public.tenant_memberships TO bomi_payment_owner;
GRANT INSERT (tenant_id, actor_user_account_id, action, object_type, object_id, payload)
  ON public.audit_events TO bomi_payment_owner;

GRANT EXECUTE ON FUNCTION bomi.record_commerce_audit(text, text, uuid, jsonb) TO bomi_payment_owner;
GRANT EXECUTE ON FUNCTION bomi.commerce_business_write_allowed(uuid, text) TO bomi_payment_owner;
GRANT EXECUTE ON FUNCTION bomi.commerce_payment_provider_is_active(text) TO bomi_payment_owner;
GRANT EXECUTE ON FUNCTION bomi.current_user_account_id() TO bomi_payment_owner;
GRANT EXECUTE ON FUNCTION bomi.current_tenant_id() TO bomi_payment_owner;
GRANT EXECUTE ON FUNCTION bomi.current_storefront_id() TO bomi_payment_owner;
GRANT EXECUTE ON FUNCTION bomi.is_active_member(uuid) TO bomi_payment_owner;

REVOKE ALL ON TABLE
  public.commerce_storefront_payment_settings,
  public.commerce_payment_intents,
  public.commerce_payment_provider_events
FROM PUBLIC;

DO $revoke_other_roles$
DECLARE
  role_name text;
BEGIN
  FOREACH role_name IN ARRAY ARRAY[
    'bomi_login', 'bomi_payment_webhook', 'anon', 'authenticated',
    'service_role', 'authenticator'
  ] LOOP
    IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = role_name) THEN
      EXECUTE pg_catalog.format(
        'REVOKE ALL ON TABLE
           public.commerce_storefront_payment_settings,
           public.commerce_payment_intents,
           public.commerce_payment_provider_events
         FROM %I',
        role_name
      );
    END IF;
  END LOOP;
END
$revoke_other_roles$;

GRANT SELECT ON TABLE
  public.commerce_storefront_payment_settings,
  public.commerce_payment_intents,
  public.commerce_payment_provider_events
TO bomi_app;

CREATE OR REPLACE FUNCTION bomi.payment_operator_assert(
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
    RAISE EXCEPTION 'payment permission check requires business and permission' USING ERRCODE = '23514';
  END IF;
  IF NOT bomi.commerce_business_write_allowed(target_business, permission_code) THEN
    RAISE EXCEPTION 'payment permission denied' USING ERRCODE = '42501';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION bomi.payment_intent_transition_allowed(from_status text, to_status text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = pg_catalog
AS $$
  SELECT CASE
    WHEN from_status = to_status THEN true
    WHEN from_status = 'created' AND to_status IN ('requires_action', 'processing', 'failed', 'abandoned') THEN true
    WHEN from_status = 'requires_action' AND to_status IN ('processing', 'failed', 'abandoned') THEN true
    WHEN from_status = 'processing' AND to_status IN ('succeeded', 'failed') THEN true
    WHEN from_status = 'succeeded' AND to_status = 'refund_pending' THEN true
    WHEN from_status = 'refund_pending' AND to_status IN ('refunded_partial', 'refunded_full') THEN true
    ELSE false
  END
$$;

CREATE OR REPLACE FUNCTION bomi.commerce_create_payment_intent(
  target_order uuid,
  target_idempotency_key text DEFAULT NULL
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
         customer_order.payment_status
    INTO v_order
    FROM public.commerce_orders AS customer_order
   WHERE customer_order.id = target_order
     AND customer_order.tenant_id = v_tenant
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'order was not found' USING ERRCODE = '23503';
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

  SELECT settings.enabled, settings.provider
    INTO v_settings
    FROM public.commerce_storefront_payment_settings AS settings
   WHERE settings.tenant_id = v_tenant
     AND settings.storefront_id = v_order.storefront_id;
  IF FOUND AND v_settings.enabled IS TRUE THEN
    v_provider := v_settings.provider;
  END IF;

  IF NOT bomi.commerce_payment_provider_is_active(v_provider) THEN
    RAISE EXCEPTION 'payment provider is not active' USING ERRCODE = '23514';
  END IF;

  IF v_order.total_minor IS NULL OR v_order.total_minor <= 0 THEN
    RAISE EXCEPTION 'order amount is not payable' USING ERRCODE = '23514';
  END IF;

  v_provider_reference :=
    lower(v_provider) || '_' || pg_catalog.replace(pg_catalog.gen_random_uuid()::text, '-', '');

  INSERT INTO public.commerce_payment_intents (
    tenant_id, business_id, storefront_id, order_id, order_public_reference,
    provider, provider_reference, status, currency_code, amount_minor,
    idempotency_key, expires_at
  ) VALUES (
    v_tenant, v_order.business_id, v_order.storefront_id, v_order.id, v_order.public_reference,
    v_provider, v_provider_reference, 'created', v_order.currency_code, v_order.total_minor,
    target_idempotency_key, pg_catalog.now() + interval '30 minutes'
  )
  ON CONFLICT (storefront_id, idempotency_key) DO NOTHING
  RETURNING id INTO v_intent_id;

  IF v_intent_id IS NULL AND target_idempotency_key IS NOT NULL THEN
    SELECT intent.id INTO v_intent_id
      FROM public.commerce_payment_intents AS intent
     WHERE intent.storefront_id = v_order.storefront_id
       AND intent.idempotency_key = target_idempotency_key;
  END IF;

  PERFORM bomi.record_commerce_audit(
    'commerce.payment_intent_created',
    'commerce_payment_intent',
    v_intent_id,
    pg_catalog.jsonb_build_object(
      'orderId', v_order.id,
      'provider', v_provider,
      'amountMinor', v_order.total_minor,
      'currencyCode', v_order.currency_code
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
  v_event_id uuid;
  v_apply_result text := 'pending';
  v_existing_result text;
BEGIN
  IF NOT bomi.commerce_payment_provider_is_active(target_provider) THEN
    RAISE EXCEPTION 'payment provider is not active' USING ERRCODE = '23514';
  END IF;

  IF target_provider IS NULL
     OR target_provider_event_id IS NULL
     OR target_provider_reference IS NULL
     OR target_event_type IS NULL
     OR target_normalized_status IS NULL
     OR target_amount_minor IS NULL
     OR target_currency_code IS NULL
     OR target_payload_digest IS NULL THEN
    RAISE EXCEPTION 'payment event arguments are required' USING ERRCODE = '23514';
  END IF;

  SELECT apply_result INTO v_existing_result
    FROM public.commerce_payment_provider_events AS provider_event
   WHERE provider_event.provider = target_provider
     AND provider_event.provider_event_id = target_provider_event_id;
  IF FOUND THEN
    RETURN v_existing_result;
  END IF;

  SELECT intent.id,
         intent.tenant_id,
         intent.storefront_id,
         intent.order_id,
         intent.status,
         intent.amount_minor,
         intent.currency_code,
         intent.provider
    INTO v_intent
    FROM public.commerce_payment_intents AS intent
   WHERE intent.provider = target_provider
     AND intent.provider_reference = target_provider_reference
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'payment intent was not found' USING ERRCODE = '23503';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtext(v_intent.id::text || ':payment_intent')
  );

  PERFORM pg_catalog.set_config('bomi.tenant_id', v_intent.tenant_id::text, true);
  PERFORM pg_catalog.set_config('bomi.storefront_id', v_intent.storefront_id::text, true);

  IF target_amount_minor <> v_intent.amount_minor THEN
    v_apply_result := 'rejected_amount';
  ELSIF upper(target_currency_code) <> v_intent.currency_code THEN
    v_apply_result := 'rejected_currency';
  ELSIF v_intent.status = target_normalized_status THEN
    v_apply_result := 'duplicate_ignored';
  ELSIF NOT bomi.payment_intent_transition_allowed(v_intent.status, target_normalized_status) THEN
    IF v_intent.status IN ('succeeded', 'refunded_partial', 'refunded_full')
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
     WHERE intent.id = v_intent.id
       AND intent.tenant_id = v_intent.tenant_id;

    IF target_normalized_status = 'succeeded' THEN
      PERFORM pg_catalog.set_config('bomi.payment_status_mutation', 'authorized', true);
      UPDATE public.commerce_orders AS customer_order
         SET payment_status = 'paid',
             updated_at = pg_catalog.now()
       WHERE customer_order.id = v_intent.order_id
         AND customer_order.tenant_id = v_intent.tenant_id
         AND customer_order.total_minor = v_intent.amount_minor
         AND customer_order.currency_code = v_intent.currency_code;
      PERFORM pg_catalog.set_config('bomi.payment_status_mutation', '', true);

      PERFORM bomi.record_commerce_audit(
        'commerce.payment_succeeded',
        'commerce_payment_intent',
        v_intent.id,
        pg_catalog.jsonb_build_object('orderId', v_intent.order_id)
      );
    ELSIF target_normalized_status = 'failed' THEN
      PERFORM pg_catalog.set_config('bomi.payment_status_mutation', 'authorized', true);
      UPDATE public.commerce_orders AS customer_order
         SET payment_status = 'failed',
             updated_at = pg_catalog.now()
       WHERE customer_order.id = v_intent.order_id
         AND customer_order.tenant_id = v_intent.tenant_id
         AND customer_order.payment_status IN ('not_required', 'pending');
      PERFORM pg_catalog.set_config('bomi.payment_status_mutation', '', true);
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

ALTER FUNCTION bomi.payment_operator_assert(uuid, text) OWNER TO bomi_payment_owner;
ALTER FUNCTION bomi.payment_intent_transition_allowed(text, text) OWNER TO bomi_payment_owner;
ALTER FUNCTION bomi.commerce_create_payment_intent(uuid, text) OWNER TO bomi_payment_owner;
ALTER FUNCTION bomi.commerce_apply_payment_provider_event(
  text, text, text, text, text, bigint, text, text
) OWNER TO bomi_payment_owner;
ALTER FUNCTION bomi.enforce_commerce_order_payment_status_guard() OWNER TO bomi_payment_owner;

REVOKE ALL ON FUNCTION bomi.payment_operator_assert(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.payment_intent_transition_allowed(text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.commerce_create_payment_intent(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.commerce_apply_payment_provider_event(
  text, text, text, text, text, bigint, text, text
) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION bomi.payment_operator_assert(uuid, text) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.commerce_create_payment_intent(uuid, text) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.commerce_apply_payment_provider_event(
  text, text, text, text, text, bigint, text, text
) TO bomi_app, bomi_payment_webhook;