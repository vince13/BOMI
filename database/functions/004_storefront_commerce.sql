-- Workstream G Phase 1 commerce helper functions.
-- Apply after database/migrations/0030_storefront_commerce_foundation.sql.
-- SECURITY DEFINER helpers are limited to boolean/visibility lookups and credential metadata.
-- They do not set an actor, tenant or storefront. The request path sets those transaction-locally.

CREATE OR REPLACE FUNCTION bomi.current_storefront_id()
RETURNS uuid
LANGUAGE sql
STABLE
SET search_path = pg_catalog
AS $$
  SELECT NULLIF(pg_catalog.current_setting('bomi.storefront_id', true), '')::uuid
$$;

CREATE OR REPLACE FUNCTION bomi.commerce_business_write_allowed(
  target_business uuid,
  permission_code text
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.commerce_permission_grants AS access_grant
    JOIN public.permissions AS permission ON permission.id = access_grant.permission_id
    WHERE access_grant.tenant_id = bomi.current_tenant_id()
      AND access_grant.actor_user_account_id = bomi.current_user_account_id()
      AND permission.code = commerce_business_write_allowed.permission_code
      AND access_grant.status = 'active'
      AND (
        (access_grant.scope_type = 'tenant' AND access_grant.scope_id IS NULL)
        OR (access_grant.scope_type = 'business' AND access_grant.scope_id = commerce_business_write_allowed.target_business)
      )
  )
$$;

CREATE OR REPLACE FUNCTION bomi.storefront_business_id(target_storefront uuid)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT storefront.business_id
  FROM public.commerce_storefronts AS storefront
  WHERE storefront.id = storefront_business_id.target_storefront
    AND storefront.tenant_id = bomi.current_tenant_id()
$$;

CREATE OR REPLACE FUNCTION bomi.commerce_storefront_write_allowed(
  target_storefront uuid,
  permission_code text
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.commerce_storefronts AS storefront
    WHERE storefront.id = commerce_storefront_write_allowed.target_storefront
      AND storefront.tenant_id = bomi.current_tenant_id()
      AND bomi.commerce_business_write_allowed(
        storefront.business_id,
        commerce_storefront_write_allowed.permission_code
      )
  )
$$;

CREATE OR REPLACE FUNCTION bomi.commerce_product_write_allowed(
  target_product uuid,
  permission_code text
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.commerce_products AS product
    WHERE product.id = commerce_product_write_allowed.target_product
      AND product.tenant_id = bomi.current_tenant_id()
      AND bomi.commerce_business_write_allowed(
        product.business_id,
        commerce_product_write_allowed.permission_code
      )
  )
$$;

CREATE OR REPLACE FUNCTION bomi.commerce_variant_write_allowed(
  target_variant uuid,
  permission_code text
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.commerce_product_variants AS variant
    WHERE variant.id = commerce_variant_write_allowed.target_variant
      AND variant.tenant_id = bomi.current_tenant_id()
      AND bomi.commerce_product_write_allowed(
        variant.product_id,
        commerce_variant_write_allowed.permission_code
      )
  )
$$;

CREATE OR REPLACE FUNCTION bomi.commerce_price_list_write_allowed(
  target_price_list uuid,
  permission_code text
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.commerce_price_lists AS price_list
    WHERE price_list.id = commerce_price_list_write_allowed.target_price_list
      AND price_list.tenant_id = bomi.current_tenant_id()
      AND bomi.commerce_business_write_allowed(
        price_list.business_id,
        commerce_price_list_write_allowed.permission_code
      )
  )
$$;

CREATE OR REPLACE FUNCTION bomi.commerce_zone_write_allowed(
  target_zone uuid,
  permission_code text
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.commerce_delivery_zones AS zone
    WHERE zone.id = commerce_zone_write_allowed.target_zone
      AND zone.tenant_id = bomi.current_tenant_id()
      AND bomi.commerce_storefront_write_allowed(
        zone.storefront_id,
        commerce_zone_write_allowed.permission_code
      )
  )
$$;

CREATE OR REPLACE FUNCTION bomi.commerce_order_write_allowed(
  target_order uuid,
  permission_code text
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.commerce_orders AS customer_order
    WHERE customer_order.id = commerce_order_write_allowed.target_order
      AND customer_order.tenant_id = bomi.current_tenant_id()
      AND bomi.commerce_business_write_allowed(
        customer_order.business_id,
        commerce_order_write_allowed.permission_code
      )
  )
$$;

CREATE OR REPLACE FUNCTION bomi.storefront_product_published(
  target_storefront uuid,
  target_product uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.commerce_storefronts AS storefront
    JOIN public.commerce_storefront_catalogue AS catalogue
      ON catalogue.storefront_id = storefront.id
     AND catalogue.tenant_id = storefront.tenant_id
    JOIN public.commerce_products AS product
      ON product.id = catalogue.product_id
     AND product.tenant_id = catalogue.tenant_id
    WHERE storefront.id = storefront_product_published.target_storefront
      AND storefront.tenant_id = bomi.current_tenant_id()
      AND storefront.status = 'active'
      AND storefront.publication_state = 'published'
      AND catalogue.status = 'published'
      AND product.status = 'active'
      AND product.id = storefront_product_published.target_product
  )
$$;

CREATE OR REPLACE FUNCTION bomi.storefront_variant_published(
  target_storefront uuid,
  target_variant uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.commerce_product_variants AS variant
    WHERE variant.id = storefront_variant_published.target_variant
      AND variant.tenant_id = bomi.current_tenant_id()
      AND variant.status = 'active'
      AND bomi.storefront_product_published(
        storefront_variant_published.target_storefront,
        variant.product_id
      )
  )
$$;

CREATE OR REPLACE FUNCTION bomi.storefront_price_list_visible(
  target_storefront uuid,
  target_price_list uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.commerce_storefront_catalogue AS catalogue
    WHERE catalogue.storefront_id = storefront_price_list_visible.target_storefront
      AND catalogue.tenant_id = bomi.current_tenant_id()
      AND catalogue.price_list_id = storefront_price_list_visible.target_price_list
      AND catalogue.status = 'published'
      AND bomi.storefront_product_published(
        storefront_price_list_visible.target_storefront,
        catalogue.product_id
      )
  )
$$;

CREATE OR REPLACE FUNCTION bomi.storefront_media_visible(
  target_storefront uuid,
  target_media uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.commerce_product_media AS product_media
    JOIN public.commerce_media AS media
      ON media.id = product_media.media_id
     AND media.tenant_id = product_media.tenant_id
    WHERE media.id = storefront_media_visible.target_media
      AND media.tenant_id = bomi.current_tenant_id()
      AND media.status = 'approved'
      AND media.visibility = 'public'
      AND bomi.storefront_product_published(
        storefront_media_visible.target_storefront,
        product_media.product_id
      )
  )
$$;

CREATE OR REPLACE FUNCTION bomi.storefront_delivery_zone_visible(
  target_storefront uuid,
  target_zone uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.commerce_delivery_zones AS zone
    WHERE zone.id = storefront_delivery_zone_visible.target_zone
      AND zone.storefront_id = storefront_delivery_zone_visible.target_storefront
      AND zone.tenant_id = bomi.current_tenant_id()
      AND zone.status = 'active'
  )
$$;

CREATE OR REPLACE FUNCTION bomi.storefront_collection_point_visible(
  target_storefront uuid,
  target_point uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.commerce_collection_points AS point
    WHERE point.id = storefront_collection_point_visible.target_point
      AND point.storefront_id = storefront_collection_point_visible.target_storefront
      AND point.tenant_id = bomi.current_tenant_id()
      AND point.status = 'active'
  )
$$;

CREATE OR REPLACE FUNCTION bomi.storefront_policy_visible(target_policy uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.commerce_policy_versions AS policy
    JOIN public.commerce_storefronts AS storefront
      ON storefront.tenant_id = policy.tenant_id
    WHERE policy.id = storefront_policy_visible.target_policy
      AND policy.tenant_id = bomi.current_tenant_id()
      AND policy.status = 'active'
      AND (policy.business_id IS NULL OR policy.business_id = storefront.business_id)
      AND storefront.id = bomi.current_storefront_id()
  )
$$;

CREATE OR REPLACE FUNCTION bomi.storefront_slot_visible(
  target_storefront uuid,
  target_slot uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.commerce_delivery_slots AS slot
    JOIN public.commerce_delivery_zones AS zone
      ON zone.id = slot.zone_id
     AND zone.tenant_id = slot.tenant_id
    WHERE slot.id = storefront_slot_visible.target_slot
      AND slot.status = 'active'
      AND zone.storefront_id = storefront_slot_visible.target_storefront
      AND zone.tenant_id = bomi.current_tenant_id()
      AND zone.status = 'active'
  )
$$;

CREATE OR REPLACE FUNCTION bomi.storefront_quote_visible(target_quote uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.commerce_quotes AS quote
    WHERE quote.id = storefront_quote_visible.target_quote
      AND quote.storefront_id = bomi.current_storefront_id()
      AND quote.tenant_id = bomi.current_tenant_id()
  )
$$;

CREATE OR REPLACE FUNCTION bomi.storefront_order_visible(target_order uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.commerce_orders AS customer_order
    WHERE customer_order.id = storefront_order_visible.target_order
      AND customer_order.storefront_id = bomi.current_storefront_id()
      AND customer_order.tenant_id = bomi.current_tenant_id()
  )
$$;

CREATE OR REPLACE FUNCTION bomi.record_commerce_audit(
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
DECLARE
  actor uuid;
BEGIN
  actor := bomi.current_user_account_id();
  IF actor IS NULL THEN
    IF bomi.current_storefront_id() IS NULL THEN
      RAISE EXCEPTION 'commerce audit requires an actor or storefront' USING ERRCODE = '42501';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM public.commerce_storefronts AS storefront
      WHERE storefront.id = bomi.current_storefront_id()
        AND storefront.tenant_id = bomi.current_tenant_id()
    ) THEN
      RAISE EXCEPTION 'storefront is not visible in this tenant' USING ERRCODE = '42501';
    END IF;
  ELSIF NOT bomi.is_active_member(bomi.current_tenant_id()) THEN
    RAISE EXCEPTION 'commerce audit actor is not an active member' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.audit_events (tenant_id, actor_user_account_id, action, object_type, object_id, payload)
  VALUES (
    bomi.current_tenant_id(),
    actor,
    record_commerce_audit.target_action,
    record_commerce_audit.target_object_type,
    record_commerce_audit.target_object_id,
    record_commerce_audit.target_payload
  );
END
$$;

CREATE OR REPLACE FUNCTION bomi.storefront_guest_customer(
  target_storefront uuid,
  target_full_name text,
  target_email text,
  target_phone text
)
RETURNS TABLE (
  id uuid,
  full_name text,
  email text,
  phone text,
  status text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  target_business uuid;
  matched_id uuid;
BEGIN
  IF bomi.current_user_account_id() IS NOT NULL THEN
    RAISE EXCEPTION 'guest customer creation is a public storefront operation' USING ERRCODE = '42501';
  END IF;
  SELECT storefront.business_id INTO target_business
  FROM public.commerce_storefronts AS storefront
  WHERE storefront.id = storefront_guest_customer.target_storefront
    AND storefront.tenant_id = bomi.current_tenant_id()
    AND storefront.status = 'active'
    AND storefront.publication_state = 'published';
  IF target_business IS NULL THEN
    RAISE EXCEPTION 'storefront is not visible in this tenant' USING ERRCODE = '42501';
  END IF;
  SELECT customer.id INTO matched_id
  FROM public.commerce_customers AS customer
  WHERE customer.tenant_id = bomi.current_tenant_id()
    AND customer.business_id = target_business
    AND (
      (storefront_guest_customer.target_email IS NOT NULL
        AND lower(customer.email) = lower(storefront_guest_customer.target_email))
      OR (storefront_guest_customer.target_phone IS NOT NULL
        AND customer.phone = storefront_guest_customer.target_phone)
    )
  ORDER BY customer.created_at
  LIMIT 1;
  IF matched_id IS NULL THEN
    INSERT INTO public.commerce_customers (tenant_id, business_id, full_name, email, phone, status)
    VALUES (
      bomi.current_tenant_id(),
      target_business,
      storefront_guest_customer.target_full_name,
      storefront_guest_customer.target_email,
      storefront_guest_customer.target_phone,
      'guest'
    )
    RETURNING commerce_customers.id INTO matched_id;
  END IF;
  INSERT INTO public.commerce_customer_storefronts (tenant_id, customer_id, storefront_id, last_order_at)
  VALUES (bomi.current_tenant_id(), matched_id, storefront_guest_customer.target_storefront, now())
  ON CONFLICT (customer_id, storefront_id) DO UPDATE
    SET last_order_at = now(),
        status = CASE WHEN public.commerce_customer_storefronts.status = 'blocked' THEN 'blocked' ELSE 'active' END;
  RETURN QUERY
  SELECT customer.id, customer.full_name, customer.email, customer.phone,
         CASE WHEN link.status = 'blocked' THEN 'blocked' ELSE customer.status END
  FROM public.commerce_customers AS customer
  JOIN public.commerce_customer_storefronts AS link
    ON link.customer_id = customer.id
   AND link.storefront_id = storefront_guest_customer.target_storefront
   AND link.tenant_id = customer.tenant_id
  WHERE customer.id = matched_id
    AND customer.tenant_id = bomi.current_tenant_id();
END
$$;

CREATE OR REPLACE FUNCTION bomi.storefront_convert_quote(target_quote uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  converted_id uuid;
BEGIN
  IF bomi.current_user_account_id() IS NOT NULL THEN
    RAISE EXCEPTION 'quote conversion is a public storefront operation' USING ERRCODE = '42501';
  END IF;
  UPDATE public.commerce_quotes
     SET status = 'converted', updated_at = now()
   WHERE id = storefront_convert_quote.target_quote
     AND tenant_id = bomi.current_tenant_id()
     AND storefront_id = bomi.current_storefront_id()
     AND status = 'open'
     AND expires_at > now()
     AND EXISTS (
       SELECT 1 FROM public.commerce_storefronts AS storefront
       WHERE storefront.id = bomi.current_storefront_id()
         AND storefront.tenant_id = bomi.current_tenant_id()
         AND storefront.status = 'active'
         AND storefront.publication_state = 'published'
     )
   RETURNING id INTO converted_id;
  RETURN converted_id IS NOT NULL;
END
$$;

CREATE OR REPLACE FUNCTION bomi.storefront_customer_belongs(
  target_customer uuid,
  target_storefront uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.commerce_customers AS customer
    JOIN public.commerce_storefronts AS storefront
      ON storefront.id = storefront_customer_belongs.target_storefront
     AND storefront.tenant_id = customer.tenant_id
    WHERE customer.id = storefront_customer_belongs.target_customer
      AND customer.tenant_id = bomi.current_tenant_id()
      AND customer.business_id = storefront.business_id
  )
$$;

CREATE OR REPLACE FUNCTION bomi.commerce_customer_write_allowed(
  target_customer uuid,
  permission_code text
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.commerce_customers AS customer
    WHERE customer.id = commerce_customer_write_allowed.target_customer
      AND customer.tenant_id = bomi.current_tenant_id()
      AND bomi.commerce_business_write_allowed(
        customer.business_id,
        commerce_customer_write_allowed.permission_code
      )
  )
$$;

CREATE OR REPLACE FUNCTION bomi.storefront_credential_lookup(target_key_prefix text)
RETURNS TABLE (
  id uuid,
  tenant_id uuid,
  storefront_id uuid,
  status text,
  expires_at timestamptz,
  secret_hash text,
  signing_ciphertext text,
  signing_iv text,
  signing_tag text,
  key_version integer
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
BEGIN
  IF bomi.current_user_account_id() IS NOT NULL THEN
    RAISE EXCEPTION 'storefront credential lookup is a public request operation' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  SELECT
    credential.id,
    credential.tenant_id,
    credential.storefront_id,
    credential.status,
    credential.expires_at,
    credential.secret_hash,
    credential.signing_ciphertext,
    credential.signing_iv,
    credential.signing_tag,
    credential.key_version
  FROM public.commerce_storefront_credentials AS credential
  WHERE credential.key_prefix = storefront_credential_lookup.target_key_prefix;
END
$$;

CREATE OR REPLACE FUNCTION bomi.storefront_credential_mark_used(target_credential uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
BEGIN
  IF bomi.current_user_account_id() IS NOT NULL THEN
    RAISE EXCEPTION 'storefront credential use is a public request operation' USING ERRCODE = '42501';
  END IF;
  UPDATE public.commerce_storefront_credentials
    SET last_used_at = now()
    WHERE id = storefront_credential_mark_used.target_credential
      AND status = 'active';
END
$$;

CREATE OR REPLACE FUNCTION bomi.storefront_nonce_accept(
  target_credential uuid,
  target_nonce text,
  target_expires_at timestamptz
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  inserted_id uuid;
BEGIN
  IF bomi.current_user_account_id() IS NOT NULL THEN
    RAISE EXCEPTION 'storefront nonce acceptance is a public request operation' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.commerce_storefront_request_nonces (credential_id, nonce, expires_at)
  VALUES (storefront_nonce_accept.target_credential, storefront_nonce_accept.target_nonce, storefront_nonce_accept.target_expires_at)
  ON CONFLICT (credential_id, nonce) DO NOTHING
  RETURNING id INTO inserted_id;
  RETURN inserted_id IS NOT NULL;
END
$$;

CREATE OR REPLACE FUNCTION bomi.storefront_rate_limit_hit(
  target_bucket text,
  max_hits integer,
  window_seconds integer
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  v_window_start timestamptz;
  current_hits integer;
BEGIN
  IF max_hits <= 0 OR window_seconds <= 0 THEN
    RETURN false;
  END IF;
  v_window_start := pg_catalog.to_timestamp(
    pg_catalog.floor(pg_catalog.date_part('epoch', pg_catalog.clock_timestamp()) / window_seconds) * window_seconds
  );
  INSERT INTO public.commerce_rate_limit_counters (bucket_key, window_start, hit_count)
  VALUES (storefront_rate_limit_hit.target_bucket, v_window_start, 1)
  ON CONFLICT (bucket_key, window_start) DO UPDATE
    SET hit_count = commerce_rate_limit_counters.hit_count + 1
  RETURNING hit_count INTO current_hits;
  RETURN current_hits <= max_hits;
END
$$;

REVOKE ALL ON FUNCTION bomi.current_storefront_id() FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.commerce_business_write_allowed(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.storefront_business_id(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.commerce_storefront_write_allowed(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.commerce_product_write_allowed(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.commerce_variant_write_allowed(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.commerce_price_list_write_allowed(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.commerce_zone_write_allowed(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.commerce_order_write_allowed(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.storefront_product_published(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.storefront_variant_published(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.storefront_price_list_visible(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.storefront_media_visible(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.storefront_delivery_zone_visible(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.storefront_collection_point_visible(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.storefront_policy_visible(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.storefront_slot_visible(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.storefront_quote_visible(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.storefront_order_visible(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.record_commerce_audit(text, text, uuid, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.storefront_guest_customer(uuid, text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.storefront_convert_quote(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.storefront_customer_belongs(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.commerce_customer_write_allowed(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.storefront_credential_lookup(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.storefront_credential_mark_used(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.storefront_nonce_accept(uuid, text, timestamptz) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.storefront_rate_limit_hit(text, integer, integer) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION bomi.current_storefront_id() TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.commerce_business_write_allowed(uuid, text) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.storefront_business_id(uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.commerce_storefront_write_allowed(uuid, text) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.commerce_product_write_allowed(uuid, text) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.commerce_variant_write_allowed(uuid, text) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.commerce_price_list_write_allowed(uuid, text) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.commerce_zone_write_allowed(uuid, text) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.commerce_order_write_allowed(uuid, text) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.storefront_product_published(uuid, uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.storefront_variant_published(uuid, uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.storefront_price_list_visible(uuid, uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.storefront_media_visible(uuid, uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.storefront_delivery_zone_visible(uuid, uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.storefront_collection_point_visible(uuid, uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.storefront_policy_visible(uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.storefront_slot_visible(uuid, uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.storefront_quote_visible(uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.storefront_order_visible(uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.record_commerce_audit(text, text, uuid, jsonb) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.storefront_guest_customer(uuid, text, text, text) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.storefront_convert_quote(uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.storefront_customer_belongs(uuid, uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.commerce_customer_write_allowed(uuid, text) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.storefront_credential_lookup(text) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.storefront_credential_mark_used(uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.storefront_nonce_accept(uuid, text, timestamptz) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.storefront_rate_limit_hit(text, integer, integer) TO bomi_app;
