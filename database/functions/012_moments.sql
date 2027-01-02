-- BOMI Moments WP03 helper and public guest functions.
-- Apply after database/migrations/0101_moments.sql.
-- Guest functions are SECURITY DEFINER, token-scoped and fail closed without a valid grant.

CREATE OR REPLACE FUNCTION bomi.record_moments_audit(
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
  IF actor IS NULL OR NOT bomi.is_active_member(bomi.current_tenant_id()) THEN
    RAISE EXCEPTION 'moments audit requires an active session actor' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.audit_events (tenant_id, actor_user_account_id, action, object_type, object_id, payload)
  VALUES (
    bomi.current_tenant_id(),
    actor,
    record_moments_audit.target_action,
    record_moments_audit.target_object_type,
    record_moments_audit.target_object_id,
    COALESCE(record_moments_audit.target_payload, '{}'::jsonb)
  );
END
$$;

REVOKE ALL ON FUNCTION bomi.record_moments_audit(text, text, uuid, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.record_moments_audit(text, text, uuid, jsonb) TO bomi_app;

CREATE OR REPLACE FUNCTION bomi.current_actor_holds_moments_permission(
  permission_code text,
  scope_type text,
  scope_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = pg_catalog
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.moments_permission_grants AS access_grant
    JOIN public.permissions AS permission ON permission.id = access_grant.permission_id
    WHERE access_grant.tenant_id = bomi.current_tenant_id()
      AND access_grant.actor_user_account_id = bomi.current_user_account_id()
      AND permission.code = current_actor_holds_moments_permission.permission_code
      AND access_grant.scope_type = current_actor_holds_moments_permission.scope_type
      AND access_grant.scope_id = current_actor_holds_moments_permission.scope_id
      AND access_grant.status = 'active'
  )
$$;

REVOKE ALL ON FUNCTION bomi.current_actor_holds_moments_permission(text, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.current_actor_holds_moments_permission(text, text, uuid) TO bomi_app;

CREATE OR REPLACE FUNCTION bomi.moments_rate_limit_hit(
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
  window_start_value timestamptz;
  current_hits integer;
BEGIN
  IF target_bucket IS NULL OR length(target_bucket) = 0 OR max_hits < 1 OR window_seconds < 1 THEN
    RETURN false;
  END IF;
  window_start_value := to_timestamp(
    floor(extract(epoch FROM now()) / window_seconds) * window_seconds
  );
  INSERT INTO public.moments_rate_limit_counters (bucket_key, window_start, hit_count)
  VALUES (target_bucket, window_start_value, 1)
  ON CONFLICT (bucket_key, window_start)
  DO UPDATE SET hit_count = public.moments_rate_limit_counters.hit_count + 1
  RETURNING hit_count INTO current_hits;
  RETURN current_hits <= max_hits;
END
$$;

REVOKE ALL ON FUNCTION bomi.moments_rate_limit_hit(text, integer, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.moments_rate_limit_hit(text, integer, integer) TO bomi_app;

CREATE OR REPLACE FUNCTION bomi.moments_public_upload_context(p_token_hash text)
RETURNS TABLE (
  tenant_id uuid,
  business_id uuid,
  installation_id uuid,
  event_id uuid,
  upload_grant_id uuid,
  event_name text,
  celebrant_or_organizer text,
  event_date text,
  start_time time,
  end_time time,
  category_label text,
  grant_expires_at timestamptz,
  upload_max_bytes bigint,
  allowed_image_types text[],
  retention_days integer
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT grant_row.tenant_id,
         grant_row.business_id,
         grant_row.installation_id,
         event_row.id AS event_id,
         grant_row.id AS upload_grant_id,
         event_row.name AS event_name,
         event_row.celebrant_or_organizer,
         event_row.event_date::text,
         event_row.start_time,
         event_row.end_time,
         category_row.label AS category_label,
         grant_row.expires_at AS grant_expires_at,
         LEAST(
           GREATEST(
             COALESCE(NULLIF(config_row.config ->> 'uploadMaxBytes', '')::bigint, 10485760),
             1
           ),
           26214400
         ) AS upload_max_bytes,
         COALESCE(
           (
             SELECT array_agg(allowed.value ORDER BY allowed.value)
               FROM jsonb_array_elements_text(
                 COALESCE(
                   config_row.config -> 'allowedImageTypes',
                   '["image/jpeg","image/png","image/webp"]'::jsonb
                 )
               ) AS allowed(value)
              WHERE allowed.value IN ('image/jpeg', 'image/png', 'image/webp')
           ),
           ARRAY['image/jpeg', 'image/png', 'image/webp']::text[]
         ) AS allowed_image_types,
         GREATEST(
           1,
           LEAST(
             COALESCE(NULLIF(config_row.config ->> 'retentionDays', '')::integer, 90),
             3650
           )
         ) AS retention_days
    FROM public.moments_upload_grants AS grant_row
    JOIN public.moments_events AS event_row
      ON event_row.id = grant_row.event_id
     AND event_row.tenant_id = grant_row.tenant_id
     AND event_row.business_id = grant_row.business_id
    JOIN public.moments_event_categories AS category_row
      ON category_row.id = event_row.category_id
     AND category_row.tenant_id = event_row.tenant_id
    JOIN public.app_installations AS installation
      ON installation.id = grant_row.installation_id
     AND installation.tenant_id = grant_row.tenant_id
     AND installation.business_id = grant_row.business_id
    JOIN public.app_catalogue AS application
      ON application.id = installation.app_id
     AND application.app_key = 'bomi.moments'
     AND application.lifecycle_status = 'published'
     AND application.availability_status = 'available'
    JOIN public.app_versions AS version
      ON version.id = installation.app_version_id
     AND version.app_id = installation.app_id
     AND version.lifecycle_status = 'published'
    LEFT JOIN LATERAL (
      SELECT config_version.config
        FROM public.app_installation_config_versions AS config_version
       WHERE config_version.tenant_id = event_row.tenant_id
         AND config_version.installation_id = event_row.installation_id
       ORDER BY config_version.version DESC
       LIMIT 1
    ) AS config_row ON true
   WHERE grant_row.token_hash = p_token_hash
     AND grant_row.purpose = 'upload'
     AND grant_row.status = 'active'
     AND grant_row.expires_at > now()
     AND event_row.status = 'active'
     AND event_row.upload_status = 'open'
     AND installation.status = 'active'
$$;

REVOKE ALL ON FUNCTION bomi.moments_public_upload_context(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.moments_public_upload_context(text) TO bomi_app;

CREATE OR REPLACE FUNCTION bomi.moments_public_create_upload_session(
  p_token_hash text,
  p_session_id uuid,
  p_bucket text,
  p_idempotency_key text,
  p_content_type text,
  p_byte_size bigint,
  p_filename text
)
RETURNS TABLE (
  session_id uuid,
  tenant_id uuid,
  business_id uuid,
  installation_id uuid,
  event_id uuid,
  upload_grant_id uuid,
  bucket text,
  object_key text,
  content_type text,
  byte_size bigint,
  expires_at timestamptz,
  status text,
  replay boolean,
  media_id uuid,
  public_reference text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  ctx record;
  existing record;
  pending_count integer;
  media_count integer;
  extension text;
  computed_key text;
  new_expires timestamptz := now() + interval '15 minutes';
  safe_filename text;
BEGIN
  IF p_session_id IS NULL THEN
    RAISE EXCEPTION 'upload_invalid_request' USING ERRCODE = 'P0001';
  END IF;
  IF p_idempotency_key IS NULL OR p_idempotency_key !~ '^[A-Za-z0-9._:-]{16,128}$' THEN
    RAISE EXCEPTION 'upload_invalid_request' USING ERRCODE = 'P0001';
  END IF;
  SELECT context_row.* INTO ctx
    FROM bomi.moments_public_upload_context(p_token_hash) AS context_row;
  IF ctx.event_id IS NULL THEN
    RAISE EXCEPTION 'upload_not_authorized' USING ERRCODE = 'P0001';
  END IF;
  SELECT session_row.*, media_row.id AS media_id, media_row.public_reference
    INTO existing
    FROM public.moments_upload_sessions AS session_row
    LEFT JOIN public.moments_media AS media_row
      ON media_row.upload_session_id = session_row.id
   WHERE session_row.upload_grant_id = ctx.upload_grant_id
     AND session_row.idempotency_key = p_idempotency_key;
  IF FOUND THEN
    IF existing.status = 'completed' THEN
      RETURN QUERY
        SELECT existing.id, existing.tenant_id, existing.business_id, existing.installation_id,
               existing.event_id, existing.upload_grant_id, existing.bucket, existing.object_key,
               existing.expected_content_type, existing.expected_byte_size, existing.expires_at,
               existing.status, true, existing.media_id, existing.public_reference;
      RETURN;
    END IF;
    IF existing.status = 'pending' AND existing.expires_at > now() THEN
      RETURN QUERY
        SELECT existing.id, existing.tenant_id, existing.business_id, existing.installation_id,
               existing.event_id, existing.upload_grant_id, existing.bucket, existing.object_key,
               existing.expected_content_type, existing.expected_byte_size, existing.expires_at,
               existing.status, true, NULL::uuid, NULL::text;
      RETURN;
    END IF;
    IF existing.status = 'pending' THEN
      RAISE EXCEPTION 'upload_session_expired' USING ERRCODE = 'P0001';
    END IF;
    RAISE EXCEPTION 'upload_session_unavailable' USING ERRCODE = 'P0001';
  END IF;

  IF p_content_type IS NULL OR NOT (p_content_type = ANY(ctx.allowed_image_types)) THEN
    RAISE EXCEPTION 'upload_invalid_type' USING ERRCODE = 'P0001';
  END IF;
  IF p_byte_size IS NULL OR p_byte_size < 1 OR p_byte_size > ctx.upload_max_bytes THEN
    RAISE EXCEPTION 'upload_too_large' USING ERRCODE = 'P0001';
  END IF;
  IF p_bucket IS NULL OR length(btrim(p_bucket)) = 0 OR p_bucket = 'public' THEN
    RAISE EXCEPTION 'upload_storage_unavailable' USING ERRCODE = 'P0001';
  END IF;

  SELECT count(*) INTO pending_count
    FROM public.moments_upload_sessions AS session_row
   WHERE session_row.upload_grant_id = ctx.upload_grant_id
     AND session_row.status = 'pending'
     AND session_row.expires_at > now();
  IF pending_count >= 3 THEN
    RAISE EXCEPTION 'upload_pending_limit' USING ERRCODE = 'P0001';
  END IF;
  SELECT count(*) INTO media_count
    FROM public.moments_media AS media_row
   WHERE media_row.tenant_id = ctx.tenant_id
     AND media_row.event_id = ctx.event_id
     AND media_row.moderation_status <> 'removed';
  IF media_count >= 500 THEN
    RAISE EXCEPTION 'upload_quantity_limit' USING ERRCODE = 'P0001';
  END IF;

  extension := CASE p_content_type
    WHEN 'image/png' THEN '.png'
    WHEN 'image/webp' THEN '.webp'
    ELSE '.jpg'
  END;
  computed_key := ctx.tenant_id::text || '/moments/' || ctx.installation_id::text || '/' ||
    ctx.event_id::text || '/' || p_session_id::text || extension;
  safe_filename := left(COALESCE(NULLIF(btrim(p_filename), ''), 'photo'), 255);

  INSERT INTO public.moments_upload_sessions (
    id, tenant_id, business_id, installation_id, event_id, upload_grant_id,
    idempotency_key, status, expected_content_type, expected_byte_size,
    bucket, object_key, original_filename, expires_at
  ) VALUES (
    p_session_id, ctx.tenant_id, ctx.business_id, ctx.installation_id, ctx.event_id,
    ctx.upload_grant_id, p_idempotency_key, 'pending', p_content_type, p_byte_size,
    btrim(p_bucket), computed_key, safe_filename, new_expires
  );

  RETURN QUERY
    SELECT p_session_id, ctx.tenant_id, ctx.business_id, ctx.installation_id, ctx.event_id,
           ctx.upload_grant_id, btrim(p_bucket), computed_key, p_content_type, p_byte_size,
           new_expires, 'pending', false, NULL::uuid, NULL::text;
EXCEPTION
  WHEN unique_violation THEN
    SELECT session_row.*, media_row.id AS media_id, media_row.public_reference
      INTO existing
      FROM public.moments_upload_sessions AS session_row
      LEFT JOIN public.moments_media AS media_row
        ON media_row.upload_session_id = session_row.id
     WHERE session_row.upload_grant_id = ctx.upload_grant_id
       AND session_row.idempotency_key = p_idempotency_key;
    IF FOUND THEN
      RETURN QUERY
        SELECT existing.id, existing.tenant_id, existing.business_id, existing.installation_id,
               existing.event_id, existing.upload_grant_id, existing.bucket, existing.object_key,
               existing.expected_content_type, existing.expected_byte_size, existing.expires_at,
               existing.status, true, existing.media_id, existing.public_reference;
      RETURN;
    END IF;
    RAISE;
END
$$;

REVOKE ALL ON FUNCTION bomi.moments_public_create_upload_session(text, uuid, text, text, text, bigint, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.moments_public_create_upload_session(text, uuid, text, text, text, bigint, text) TO bomi_app;

CREATE OR REPLACE FUNCTION bomi.moments_public_get_upload_session(
  p_token_hash text,
  p_session_id uuid
)
RETURNS TABLE (
  session_id uuid,
  tenant_id uuid,
  business_id uuid,
  installation_id uuid,
  event_id uuid,
  upload_grant_id uuid,
  bucket text,
  object_key text,
  content_type text,
  byte_size bigint,
  original_filename text,
  status text,
  expires_at timestamptz,
  media_id uuid,
  public_reference text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT session_row.id,
         session_row.tenant_id,
         session_row.business_id,
         session_row.installation_id,
         session_row.event_id,
         session_row.upload_grant_id,
         session_row.bucket,
         session_row.object_key,
         session_row.expected_content_type,
         session_row.expected_byte_size,
         session_row.original_filename,
         session_row.status,
         session_row.expires_at,
         media_row.id AS media_id,
         media_row.public_reference
    FROM public.moments_upload_sessions AS session_row
    JOIN public.moments_upload_grants AS grant_row
      ON grant_row.id = session_row.upload_grant_id
     AND grant_row.tenant_id = session_row.tenant_id
     AND grant_row.token_hash = p_token_hash
    LEFT JOIN public.moments_media AS media_row
      ON media_row.upload_session_id = session_row.id
   WHERE session_row.id = p_session_id
$$;

REVOKE ALL ON FUNCTION bomi.moments_public_get_upload_session(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.moments_public_get_upload_session(text, uuid) TO bomi_app;

CREATE OR REPLACE FUNCTION bomi.moments_public_finalize_upload(
  p_token_hash text,
  p_session_id uuid,
  p_content_type text,
  p_byte_size bigint,
  p_checksum_sha256 text,
  p_width integer,
  p_height integer,
  p_thumb_bucket text,
  p_thumb_key text,
  p_thumb_content_type text,
  p_thumb_byte_size bigint,
  p_thumb_width integer,
  p_thumb_height integer
)
RETURNS TABLE (
  media_id uuid,
  public_reference text,
  moderation_status text,
  duplicate boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  ctx record;
  session_row record;
  existing_media record;
  media_count integer;
  new_media_id uuid;
  new_reference text;
BEGIN
  SELECT context_row.* INTO ctx
    FROM bomi.moments_public_upload_context(p_token_hash) AS context_row;
  IF ctx.event_id IS NULL THEN
    RAISE EXCEPTION 'upload_not_authorized' USING ERRCODE = 'P0001';
  END IF;
  SELECT upload_session.* INTO session_row
    FROM public.moments_upload_sessions AS upload_session
   WHERE upload_session.id = p_session_id
     AND upload_session.upload_grant_id = ctx.upload_grant_id
     AND upload_session.tenant_id = ctx.tenant_id
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'upload_session_unavailable' USING ERRCODE = 'P0001';
  END IF;
  IF session_row.status = 'completed' THEN
    SELECT media_row.id, media_row.public_reference, media_row.moderation_status
      INTO existing_media
      FROM public.moments_media AS media_row
     WHERE media_row.upload_session_id = session_row.id;
    IF FOUND THEN
      RETURN QUERY
        SELECT existing_media.id, existing_media.public_reference,
               existing_media.moderation_status, true;
      RETURN;
    END IF;
    RAISE EXCEPTION 'upload_session_unavailable' USING ERRCODE = 'P0001';
  END IF;
  IF session_row.status = 'pending' AND session_row.expires_at <= now() THEN
    RAISE EXCEPTION 'upload_session_expired' USING ERRCODE = 'P0001';
  END IF;
  IF session_row.status <> 'pending' THEN
    RAISE EXCEPTION 'upload_session_unavailable' USING ERRCODE = 'P0001';
  END IF;
  IF p_content_type IS DISTINCT FROM session_row.expected_content_type
     OR p_byte_size IS DISTINCT FROM session_row.expected_byte_size
  THEN
    RAISE EXCEPTION 'upload_verification_failed' USING ERRCODE = 'P0001';
  END IF;
  IF p_checksum_sha256 IS NOT NULL AND p_checksum_sha256 !~ '^[a-f0-9]{64}$' THEN
    RAISE EXCEPTION 'upload_verification_failed' USING ERRCODE = 'P0001';
  END IF;
  IF p_thumb_bucket IS NULL OR length(btrim(p_thumb_bucket)) = 0
     OR p_thumb_key IS NULL OR length(btrim(p_thumb_key)) = 0
     OR p_thumb_content_type IS NULL OR p_thumb_content_type <> 'image/jpeg'
     OR p_thumb_byte_size IS NULL OR p_thumb_byte_size < 1
  THEN
    RAISE EXCEPTION 'upload_verification_failed' USING ERRCODE = 'P0001';
  END IF;
  SELECT count(*) INTO media_count
    FROM public.moments_media AS media_row
   WHERE media_row.tenant_id = ctx.tenant_id
     AND media_row.event_id = ctx.event_id
     AND media_row.moderation_status <> 'removed';
  IF media_count >= 500 THEN
    RAISE EXCEPTION 'upload_quantity_limit' USING ERRCODE = 'P0001';
  END IF;

  new_media_id := gen_random_uuid();
  new_reference := 'MOM-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
  INSERT INTO public.moments_media (
    id, public_reference, tenant_id, business_id, installation_id, event_id,
    upload_grant_id, upload_session_id, bucket, object_key, original_filename,
    content_type, byte_size, checksum_sha256, width, height,
    moderation_status, processing_status, retention_until
  ) VALUES (
    new_media_id, new_reference, ctx.tenant_id, ctx.business_id, ctx.installation_id,
    ctx.event_id, ctx.upload_grant_id, session_row.id, session_row.bucket,
    session_row.object_key, session_row.original_filename, p_content_type, p_byte_size,
    p_checksum_sha256, p_width, p_height, 'pending', 'ready',
    now() + make_interval(days => ctx.retention_days)
  );
  INSERT INTO public.moments_media_derivatives (
    tenant_id, business_id, media_id, kind, bucket, object_key, content_type,
    byte_size, width, height
  ) VALUES (
    ctx.tenant_id, ctx.business_id, new_media_id, 'thumbnail', btrim(p_thumb_bucket),
    p_thumb_key, p_thumb_content_type, p_thumb_byte_size, p_thumb_width, p_thumb_height
  );
  UPDATE public.moments_upload_sessions
     SET status = 'completed', completed_at = now()
   WHERE id = session_row.id;
  INSERT INTO public.audit_events (
    tenant_id, actor_user_account_id, action, object_type, object_id, payload
  ) VALUES (
    ctx.tenant_id, NULL, 'moments.media_uploaded', 'moments_media', new_media_id,
    jsonb_build_object(
      'eventId', ctx.event_id,
      'publicReference', new_reference,
      'moderationStatus', 'pending'
    )
  );
  RETURN QUERY SELECT new_media_id, new_reference, 'pending'::text, false;
END
$$;

REVOKE ALL ON FUNCTION bomi.moments_public_finalize_upload(text, uuid, text, bigint, text, integer, integer, text, text, text, bigint, integer, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.moments_public_finalize_upload(text, uuid, text, bigint, text, integer, integer, text, text, text, bigint, integer, integer) TO bomi_app;

CREATE OR REPLACE FUNCTION bomi.moments_public_fail_upload_session(
  p_token_hash text,
  p_session_id uuid,
  p_reason text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  updated_count integer;
BEGIN
  UPDATE public.moments_upload_sessions AS upload_session
     SET status = 'failed', failed_reason = left(COALESCE(p_reason, 'upload_failed'), 300)
    FROM public.moments_upload_grants AS grant_row
   WHERE upload_session.id = p_session_id
     AND upload_session.upload_grant_id = grant_row.id
     AND grant_row.token_hash = p_token_hash
     AND upload_session.status = 'pending';
  GET DIAGNOSTICS updated_count = ROW_COUNT;
  RETURN updated_count > 0;
END
$$;

REVOKE ALL ON FUNCTION bomi.moments_public_fail_upload_session(text, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.moments_public_fail_upload_session(text, uuid, text) TO bomi_app;

CREATE OR REPLACE FUNCTION bomi.moments_public_gallery(p_slug text)
RETURNS TABLE (
  name text,
  celebrant_or_organizer text,
  event_date text,
  start_time time,
  end_time time,
  description text,
  category_label text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT event_row.name,
         event_row.celebrant_or_organizer,
         event_row.event_date::text,
         event_row.start_time,
         event_row.end_time,
         event_row.description,
         category_row.label
    FROM public.moments_events AS event_row
    JOIN public.moments_event_categories AS category_row
      ON category_row.id = event_row.category_id
     AND category_row.tenant_id = event_row.tenant_id
    JOIN public.app_installations AS installation
      ON installation.id = event_row.installation_id
     AND installation.tenant_id = event_row.tenant_id
     AND installation.business_id = event_row.business_id
    JOIN public.app_catalogue AS application
      ON application.id = installation.app_id
     AND application.app_key = 'bomi.moments'
     AND application.lifecycle_status = 'published'
     AND application.availability_status = 'available'
    JOIN public.app_versions AS version
      ON version.id = installation.app_version_id
     AND version.app_id = installation.app_id
     AND version.lifecycle_status = 'published'
   WHERE event_row.public_slug = p_slug
     AND event_row.status = 'active'
     AND event_row.gallery_status = 'published'
     AND event_row.gallery_visibility = 'public'
     AND installation.status = 'active'
$$;

REVOKE ALL ON FUNCTION bomi.moments_public_gallery(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.moments_public_gallery(text) TO bomi_app;

CREATE OR REPLACE FUNCTION bomi.moments_public_gallery_media(p_slug text)
RETURNS TABLE (
  media_reference text,
  content_type text,
  width integer,
  height integer,
  byte_size bigint,
  uploaded_at timestamptz,
  has_thumbnail boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT media_row.public_reference,
         media_row.content_type,
         media_row.width,
         media_row.height,
         media_row.byte_size,
         media_row.uploaded_at,
         EXISTS (
           SELECT 1
             FROM public.moments_media_derivatives AS derivative
            WHERE derivative.media_id = media_row.id
              AND derivative.kind = 'thumbnail'
         ) AS has_thumbnail
    FROM public.moments_media AS media_row
    JOIN public.moments_events AS event_row
      ON event_row.id = media_row.event_id
     AND event_row.tenant_id = media_row.tenant_id
     AND event_row.business_id = media_row.business_id
    JOIN public.app_installations AS installation
      ON installation.id = event_row.installation_id
     AND installation.tenant_id = event_row.tenant_id
     AND installation.business_id = event_row.business_id
    JOIN public.app_catalogue AS application
      ON application.id = installation.app_id
     AND application.app_key = 'bomi.moments'
     AND application.lifecycle_status = 'published'
     AND application.availability_status = 'available'
    JOIN public.app_versions AS version
      ON version.id = installation.app_version_id
     AND version.app_id = installation.app_id
     AND version.lifecycle_status = 'published'
   WHERE event_row.public_slug = p_slug
     AND event_row.status = 'active'
     AND event_row.gallery_status = 'published'
     AND event_row.gallery_visibility = 'public'
     AND installation.status = 'active'
     AND media_row.moderation_status = 'approved'
     AND media_row.processing_status = 'ready'
   ORDER BY media_row.uploaded_at, media_row.public_reference
$$;

REVOKE ALL ON FUNCTION bomi.moments_public_gallery_media(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.moments_public_gallery_media(text) TO bomi_app;

CREATE OR REPLACE FUNCTION bomi.moments_public_gallery_media_object(
  p_slug text,
  p_reference text,
  p_derivative text
)
RETURNS TABLE (
  bucket text,
  object_key text,
  content_type text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT COALESCE(derivative.bucket, media_row.bucket)::text,
         COALESCE(derivative.object_key, media_row.object_key)::text,
         COALESCE(derivative.content_type, media_row.content_type)::text
    FROM public.moments_media AS media_row
    JOIN public.moments_events AS event_row
      ON event_row.id = media_row.event_id
     AND event_row.tenant_id = media_row.tenant_id
     AND event_row.business_id = media_row.business_id
    JOIN public.app_installations AS installation
      ON installation.id = event_row.installation_id
     AND installation.tenant_id = event_row.tenant_id
     AND installation.business_id = event_row.business_id
    JOIN public.app_catalogue AS application
      ON application.id = installation.app_id
     AND application.app_key = 'bomi.moments'
     AND application.lifecycle_status = 'published'
     AND application.availability_status = 'available'
    JOIN public.app_versions AS version
      ON version.id = installation.app_version_id
     AND version.app_id = installation.app_id
     AND version.lifecycle_status = 'published'
    LEFT JOIN public.moments_media_derivatives AS derivative
      ON derivative.media_id = media_row.id
     AND derivative.kind = 'thumbnail'
     AND p_derivative = 'thumbnail'
   WHERE event_row.public_slug = p_slug
     AND event_row.status = 'active'
     AND event_row.gallery_status = 'published'
     AND event_row.gallery_visibility = 'public'
     AND installation.status = 'active'
     AND media_row.public_reference = p_reference
     AND media_row.moderation_status = 'approved'
     AND media_row.processing_status = 'ready'
     AND p_derivative IN ('original', 'thumbnail')
$$;

REVOKE ALL ON FUNCTION bomi.moments_public_gallery_media_object(text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.moments_public_gallery_media_object(text, text, text) TO bomi_app;


-- Include Moments grants in operating-business discovery and authority.
-- Keep operating-business discovery and operating-business authority aligned with
-- the App Hub grant table. Equivalent to the 0095 definitions plus apps_permission_grants.

CREATE OR REPLACE FUNCTION bomi.actor_has_operational_grant_for_business(p_business_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = pg_catalog, public
AS $$
  WITH grants AS (
    SELECT g.scope_type, g.scope_id
      FROM (
        SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM access_permission_grants
        UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM workforce_permission_grants
        UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM workflow_permission_grants
        UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM evidence_permission_grants
        UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM finance_permission_grants
        UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM procurement_permission_grants
        UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM inventory_permission_grants
        UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM asset_permission_grants
        UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM fb_permission_grants
        UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM hospitality_permission_grants
        UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM construction_permission_grants
        UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM reporting_permission_grants
        UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM ai_permission_grants
        UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM recruitment_permission_grants
        UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM apps_permission_grants
        UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM moments_permission_grants
      ) AS g
      JOIN permissions AS p ON p.id = g.permission_id
     WHERE g.tenant_id = bomi.current_tenant_id()
       AND g.actor_user_account_id = bomi.current_user_account_id()
       AND g.status = 'active'
       AND bomi.permission_grant_eligible_at_scope(p.code, p.duty_scope, g.scope_type, g.scope_id)
    UNION ALL
    SELECT g.scope_type, g.scope_id FROM commerce_permission_grants AS g
      JOIN permissions AS p ON p.id = g.permission_id
     WHERE g.tenant_id = bomi.current_tenant_id()
       AND g.actor_user_account_id = bomi.current_user_account_id()
       AND g.status = 'active'
       AND g.scope_type = 'business'
       AND bomi.permission_grant_eligible_at_scope(p.code, p.duty_scope, g.scope_type, g.scope_id)
  ),
  tenant_commerce AS (
    SELECT 1
      FROM commerce_permission_grants AS g
      JOIN permissions AS p ON p.id = g.permission_id
     WHERE g.tenant_id = bomi.current_tenant_id()
       AND g.actor_user_account_id = bomi.current_user_account_id()
       AND g.status = 'active'
       AND g.scope_type = 'tenant'
       AND g.scope_id IS NULL
       AND bomi.permission_grant_eligible_at_scope(p.code, p.duty_scope, g.scope_type, g.scope_id)
  )
  SELECT EXISTS (
    SELECT 1
      FROM grants AS g
     WHERE bomi.scope_business_id(bomi.current_tenant_id(), g.scope_type, g.scope_id) = p_business_id
  )
  OR EXISTS (SELECT 1 FROM tenant_commerce);
$$;

CREATE OR REPLACE FUNCTION bomi.authorised_operating_contexts(p_user_account_id uuid)
RETURNS TABLE (
  tenant_id uuid,
  tenant_legal_name text,
  business_id uuid,
  business_name text,
  arrangement text,
  is_business_owner boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  WITH member_tenants AS (
    SELECT m.tenant_id, t.legal_name AS tenant_legal_name
      FROM tenant_memberships AS m
      JOIN tenants AS t ON t.id = m.tenant_id
     WHERE m.user_account_id = p_user_account_id
       AND m.status = 'active'
       AND t.status = 'active'
  ),
  candidate_businesses AS (
    SELECT b.tenant_id, b.id AS business_id, b.name AS business_name,
           (b.owner_user_account_id = p_user_account_id) AS is_business_owner
      FROM businesses AS b
      JOIN member_tenants AS mt ON mt.tenant_id = b.tenant_id
     WHERE b.status = 'active'
  ),
  accessible AS (
    SELECT cb.*
      FROM candidate_businesses AS cb
     WHERE cb.is_business_owner
        OR EXISTS (
          SELECT 1
            FROM (
              SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM access_permission_grants
              UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM workforce_permission_grants
              UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM workflow_permission_grants
              UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM evidence_permission_grants
              UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM finance_permission_grants
              UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM procurement_permission_grants
              UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM inventory_permission_grants
              UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM asset_permission_grants
              UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM fb_permission_grants
              UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM hospitality_permission_grants
              UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM construction_permission_grants
              UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM reporting_permission_grants
              UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM ai_permission_grants
              UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM recruitment_permission_grants
              UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM apps_permission_grants
        UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM moments_permission_grants
            ) AS g
            JOIN permissions AS p ON p.id = g.permission_id
           WHERE g.tenant_id = cb.tenant_id
             AND g.actor_user_account_id = p_user_account_id
             AND g.status = 'active'
             AND bomi.scope_business_id(cb.tenant_id, g.scope_type, g.scope_id) = cb.business_id
             AND bomi.permission_grant_eligible_at_scope_in_tenant(
               cb.tenant_id, p.code, p.duty_scope, g.scope_type, g.scope_id
             )
        )
        OR EXISTS (
          SELECT 1 FROM commerce_permission_grants AS g
            JOIN permissions AS p ON p.id = g.permission_id
           WHERE g.tenant_id = cb.tenant_id AND g.actor_user_account_id = p_user_account_id
             AND g.status = 'active'
             AND (
               (g.scope_type = 'tenant' AND g.scope_id IS NULL)
               OR (g.scope_type = 'business' AND g.scope_id = cb.business_id)
             )
             AND bomi.permission_grant_eligible_at_scope_in_tenant(
               cb.tenant_id, p.code, p.duty_scope, g.scope_type, g.scope_id
             )
        )
  ),
  tenant_business_counts AS (
    SELECT tenant_id, COUNT(*)::int AS cnt FROM accessible GROUP BY tenant_id
  )
  SELECT a.tenant_id, mt.tenant_legal_name, a.business_id, a.business_name,
         CASE WHEN tbc.cnt > 1 THEN 'model_a' ELSE 'model_b' END AS arrangement,
         a.is_business_owner
    FROM accessible AS a
    JOIN member_tenants AS mt ON mt.tenant_id = a.tenant_id
    JOIN tenant_business_counts AS tbc ON tbc.tenant_id = a.tenant_id
   ORDER BY mt.tenant_legal_name, a.business_name, a.business_id;
$$;

REVOKE ALL ON FUNCTION bomi.actor_has_operational_grant_for_business(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.actor_has_operational_grant_for_business(uuid) TO bomi_app;
REVOKE ALL ON FUNCTION bomi.authorised_operating_contexts(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.authorised_operating_contexts(uuid) TO bomi_app;
