-- BOMI Moments WP05 — consent, restricted share, removal request, download audit and retention purge functions.
-- Apply after database/migrations/0103_moments_governance.sql.

CREATE OR REPLACE FUNCTION bomi.moments_public_record_consent(
  p_token_hash text,
  p_session_id uuid,
  p_notice_version text
)
RETURNS TABLE (
  consent_id uuid,
  notice_version text,
  captured_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  session_row record;
  consent_row record;
BEGIN
  IF p_token_hash IS NULL OR p_token_hash !~ '^[a-f0-9]{64}$'
     OR p_session_id IS NULL
     OR p_notice_version IS NULL OR length(btrim(p_notice_version)) = 0
     OR length(p_notice_version) > 80
  THEN
    RAISE EXCEPTION 'consent_invalid_request' USING ERRCODE = 'P0001';
  END IF;
  SELECT session_row_data.id, session_row_data.tenant_id, session_row_data.business_id,
         session_row_data.installation_id, session_row_data.event_id,
         session_row_data.upload_grant_id, session_row_data.status,
         session_row_data.expires_at
    INTO session_row
    FROM public.moments_upload_sessions AS session_row_data
    JOIN public.moments_upload_grants AS grant_row
      ON grant_row.id = session_row_data.upload_grant_id
     AND grant_row.tenant_id = session_row_data.tenant_id
     AND grant_row.token_hash = p_token_hash
   WHERE session_row_data.id = p_session_id;
  IF session_row.id IS NULL THEN
    RAISE EXCEPTION 'consent_session_unavailable' USING ERRCODE = 'P0001';
  END IF;
  IF session_row.status NOT IN ('pending', 'completed')
     OR (session_row.status = 'pending' AND session_row.expires_at <= now())
  THEN
    RAISE EXCEPTION 'consent_session_unavailable' USING ERRCODE = 'P0001';
  END IF;
  INSERT INTO public.moments_consent_records (
    tenant_id, business_id, installation_id, event_id, upload_grant_id,
    upload_session_id, notice_version, consent_granted
  ) VALUES (
    session_row.tenant_id, session_row.business_id, session_row.installation_id,
    session_row.event_id, session_row.upload_grant_id, session_row.id,
    btrim(p_notice_version), true
  )
  ON CONFLICT (tenant_id, upload_session_id) DO NOTHING
  RETURNING moments_consent_records.id, moments_consent_records.notice_version,
            moments_consent_records.captured_at
    INTO consent_row;
  IF consent_row.id IS NOT NULL THEN
    INSERT INTO public.audit_events (
      tenant_id, actor_user_account_id, action, object_type, object_id, payload
    ) VALUES (
      session_row.tenant_id, NULL, 'moments.consent_recorded',
      'moments_consent_record', consent_row.id,
      jsonb_build_object(
        'eventId', session_row.event_id,
        'uploadGrantId', session_row.upload_grant_id,
        'noticeVersion', consent_row.notice_version,
        'consentGranted', true
      )
    );
    RETURN QUERY SELECT consent_row.id, consent_row.notice_version, consent_row.captured_at;
    RETURN;
  END IF;
  SELECT record_row.id, record_row.notice_version, record_row.captured_at
    INTO consent_row
    FROM public.moments_consent_records AS record_row
   WHERE record_row.tenant_id = session_row.tenant_id
     AND record_row.upload_session_id = session_row.id;
  IF consent_row.id IS NULL THEN
    RAISE EXCEPTION 'consent_record_failed' USING ERRCODE = 'P0001';
  END IF;
  RETURN QUERY SELECT consent_row.id, consent_row.notice_version, consent_row.captured_at;
END
$$;

REVOKE ALL ON FUNCTION bomi.moments_public_record_consent(text, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.moments_public_record_consent(text, uuid, text) TO bomi_app;

CREATE OR REPLACE FUNCTION bomi.moments_public_upload_event_slug(p_token_hash text)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT event_row.public_slug
    FROM public.moments_upload_grants AS grant_row
    JOIN public.moments_events AS event_row
      ON event_row.id = grant_row.event_id
     AND event_row.tenant_id = grant_row.tenant_id
     AND event_row.business_id = grant_row.business_id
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
   WHERE grant_row.token_hash = p_token_hash
     AND grant_row.purpose = 'upload'
     AND grant_row.status = 'active'
     AND grant_row.expires_at > now()
     AND event_row.status = 'active'
     AND event_row.upload_status = 'open'
     AND installation.status = 'active'
   LIMIT 1
$$;

REVOKE ALL ON FUNCTION bomi.moments_public_upload_event_slug(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.moments_public_upload_event_slug(text) TO bomi_app;

CREATE OR REPLACE FUNCTION bomi.moments_public_share_denial_reason(p_token_hash text)
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  grant_row record;
  event_row record;
BEGIN
  SELECT grant_row_data.id, grant_row_data.tenant_id, grant_row_data.business_id,
         grant_row_data.installation_id, grant_row_data.event_id, grant_row_data.status,
         grant_row_data.expires_at
    INTO grant_row
    FROM public.moments_share_grants AS grant_row_data
   WHERE grant_row_data.token_hash = p_token_hash;
  IF grant_row.id IS NULL THEN
    RETURN 'share_not_found';
  END IF;
  IF grant_row.status <> 'active' THEN
    RETURN 'share_revoked';
  END IF;
  IF grant_row.expires_at <= now() THEN
    RETURN 'share_expired';
  END IF;
  SELECT event_row_data.status, event_row_data.gallery_status, event_row_data.gallery_visibility
    INTO event_row
    FROM public.moments_events AS event_row_data
   WHERE event_row_data.id = grant_row.event_id
     AND event_row_data.tenant_id = grant_row.tenant_id
     AND event_row_data.business_id = grant_row.business_id;
  IF event_row.status IS NULL THEN
    RETURN 'event_not_found';
  END IF;
  IF event_row.status <> 'active' THEN
    RETURN 'event_not_active';
  END IF;
  IF event_row.gallery_status <> 'published' THEN
    RETURN 'gallery_not_published';
  END IF;
  IF event_row.gallery_visibility <> 'restricted' THEN
    RETURN 'visibility_not_restricted';
  END IF;
  IF NOT EXISTS (
    SELECT 1
      FROM public.app_installations AS installation
      JOIN public.app_catalogue AS application
        ON application.id = installation.app_id
       AND application.app_key = 'bomi.moments'
       AND application.lifecycle_status = 'published'
       AND application.availability_status = 'available'
      JOIN public.app_versions AS version
        ON version.id = installation.app_version_id
       AND version.app_id = installation.app_id
       AND version.lifecycle_status = 'published'
     WHERE installation.id = grant_row.installation_id
       AND installation.tenant_id = grant_row.tenant_id
       AND installation.business_id = grant_row.business_id
       AND installation.status = 'active'
  ) THEN
    RETURN 'installation_inactive';
  END IF;
  RETURN NULL;
END
$$;

REVOKE ALL ON FUNCTION bomi.moments_public_share_denial_reason(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.moments_public_share_denial_reason(text) TO bomi_app;

CREATE OR REPLACE FUNCTION bomi.moments_public_share_gallery(p_token_hash text)
RETURNS TABLE (
  grant_id uuid,
  tenant_id uuid,
  business_id uuid,
  event_id uuid,
  purpose text,
  grant_expires_at timestamptz,
  event_name text,
  celebrant_or_organizer text,
  event_date text,
  start_time time,
  end_time time,
  description text,
  category_label text,
  public_slug text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT grant_row.id,
         grant_row.tenant_id,
         grant_row.business_id,
         event_row.id,
         grant_row.purpose,
         grant_row.expires_at,
         event_row.name,
         event_row.celebrant_or_organizer,
         event_row.event_date::text,
         event_row.start_time,
         event_row.end_time,
         event_row.description,
         category_row.label,
         event_row.public_slug
    FROM public.moments_share_grants AS grant_row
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
   WHERE grant_row.token_hash = p_token_hash
     AND grant_row.status = 'active'
     AND grant_row.expires_at > now()
     AND event_row.status = 'active'
     AND event_row.gallery_status = 'published'
     AND event_row.gallery_visibility = 'restricted'
     AND installation.status = 'active'
$$;

REVOKE ALL ON FUNCTION bomi.moments_public_share_gallery(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.moments_public_share_gallery(text) TO bomi_app;

CREATE OR REPLACE FUNCTION bomi.moments_public_share_media(p_token_hash text)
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
    JOIN public.moments_share_grants AS grant_row
      ON grant_row.tenant_id = event_row.tenant_id
     AND grant_row.business_id = event_row.business_id
     AND grant_row.event_id = event_row.id
     AND grant_row.token_hash = p_token_hash
     AND grant_row.status = 'active'
     AND grant_row.expires_at > now()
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
   WHERE event_row.status = 'active'
     AND event_row.gallery_status = 'published'
     AND event_row.gallery_visibility = 'restricted'
     AND installation.status = 'active'
     AND media_row.moderation_status = 'approved'
     AND media_row.processing_status = 'ready'
   ORDER BY media_row.uploaded_at, media_row.public_reference
$$;

REVOKE ALL ON FUNCTION bomi.moments_public_share_media(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.moments_public_share_media(text) TO bomi_app;

CREATE OR REPLACE FUNCTION bomi.moments_public_share_media_object(
  p_token_hash text,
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
    JOIN public.moments_share_grants AS grant_row
      ON grant_row.tenant_id = event_row.tenant_id
     AND grant_row.business_id = event_row.business_id
     AND grant_row.event_id = event_row.id
     AND grant_row.token_hash = p_token_hash
     AND grant_row.status = 'active'
     AND grant_row.expires_at > now()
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
   WHERE event_row.status = 'active'
     AND event_row.gallery_status = 'published'
     AND event_row.gallery_visibility = 'restricted'
     AND installation.status = 'active'
     AND media_row.public_reference = p_reference
     AND media_row.moderation_status = 'approved'
     AND media_row.processing_status = 'ready'
     AND p_derivative IN ('original', 'thumbnail')
$$;

REVOKE ALL ON FUNCTION bomi.moments_public_share_media_object(text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.moments_public_share_media_object(text, text, text) TO bomi_app;

CREATE OR REPLACE FUNCTION bomi.moments_public_create_removal_request(
  p_event_slug text,
  p_media_reference text,
  p_reason text,
  p_details text,
  p_requester_name text,
  p_requester_contact text
)
RETURNS TABLE (
  request_id uuid,
  public_reference text,
  created_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  event_row record;
  resolved_media_id uuid;
  new_request_id uuid;
  new_reference text;
  new_created_at timestamptz;
BEGIN
  IF p_event_slug IS NULL OR p_event_slug !~ '^[a-z0-9][a-z0-9-]{1,80}$' THEN
    RAISE EXCEPTION 'removal_invalid_request' USING ERRCODE = 'P0001';
  END IF;
  IF p_reason IS NULL OR p_reason NOT IN ('privacy', 'consent', 'incorrect', 'other') THEN
    RAISE EXCEPTION 'removal_invalid_request' USING ERRCODE = 'P0001';
  END IF;
  IF p_details IS NULL OR length(btrim(p_details)) = 0 OR length(p_details) > 2000 THEN
    RAISE EXCEPTION 'removal_invalid_request' USING ERRCODE = 'P0001';
  END IF;
  IF p_requester_name IS NOT NULL AND length(p_requester_name) > 120 THEN
    RAISE EXCEPTION 'removal_invalid_request' USING ERRCODE = 'P0001';
  END IF;
  IF p_requester_contact IS NOT NULL AND length(p_requester_contact) > 200 THEN
    RAISE EXCEPTION 'removal_invalid_request' USING ERRCODE = 'P0001';
  END IF;
  IF p_media_reference IS NOT NULL AND p_media_reference !~ '^MOM-[A-F0-9]{10}$' THEN
    RAISE EXCEPTION 'removal_invalid_request' USING ERRCODE = 'P0001';
  END IF;
  SELECT event_data.id, event_data.tenant_id, event_data.business_id, event_data.installation_id
    INTO event_row
    FROM public.moments_events AS event_data
   WHERE event_data.public_slug = p_event_slug
   LIMIT 1;
  IF event_row.id IS NULL THEN
    RAISE EXCEPTION 'removal_event_not_found' USING ERRCODE = 'P0001';
  END IF;
  IF p_media_reference IS NOT NULL THEN
    SELECT media_data.id INTO resolved_media_id
      FROM public.moments_media AS media_data
     WHERE media_data.tenant_id = event_row.tenant_id
       AND media_data.business_id = event_row.business_id
       AND media_data.event_id = event_row.id
       AND media_data.public_reference = p_media_reference
     LIMIT 1;
  END IF;
  new_reference := 'REM-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
  INSERT INTO public.moments_removal_requests (
    public_reference, tenant_id, business_id, installation_id, event_id,
    media_id, media_reference, reason, details, requester_name, requester_contact
  ) VALUES (
    new_reference, event_row.tenant_id, event_row.business_id, event_row.installation_id,
    event_row.id, resolved_media_id, p_media_reference, p_reason, btrim(p_details),
    NULLIF(btrim(COALESCE(p_requester_name, '')), ''),
    NULLIF(btrim(COALESCE(p_requester_contact, '')), '')
  ) RETURNING moments_removal_requests.id, moments_removal_requests.public_reference,
              moments_removal_requests.created_at
    INTO new_request_id, new_reference, new_created_at;
  INSERT INTO public.audit_events (
    tenant_id, actor_user_account_id, action, object_type, object_id, payload
  ) VALUES (
    event_row.tenant_id, NULL, 'moments.removal_requested',
    'moments_removal_request', new_request_id,
    jsonb_build_object(
      'eventId', event_row.id,
      'publicReference', new_reference,
      'mediaReference', p_media_reference,
      'reason', p_reason
    )
  );
  RETURN QUERY SELECT new_request_id, new_reference, new_created_at;
END
$$;

REVOKE ALL ON FUNCTION bomi.moments_public_create_removal_request(text, text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.moments_public_create_removal_request(text, text, text, text, text, text) TO bomi_app;

CREATE OR REPLACE FUNCTION bomi.moments_record_share_download(
  p_token_hash text,
  p_reference text,
  p_kind text,
  p_outcome text,
  p_media_count integer,
  p_byte_size bigint,
  p_reason text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  grant_row record;
  resolved_media_id uuid;
BEGIN
  IF p_kind NOT IN ('individual', 'bulk') OR p_outcome NOT IN ('allowed', 'denied') THEN
    RETURN false;
  END IF;
  IF p_reference IS NOT NULL AND p_reference !~ '^MOM-[A-F0-9]{10}$' THEN
    p_reference := NULL;
  END IF;
  SELECT grant_data.id, grant_data.tenant_id, grant_data.business_id, grant_data.event_id
    INTO grant_row
    FROM public.moments_share_grants AS grant_data
   WHERE grant_data.token_hash = p_token_hash;
  IF grant_row.id IS NULL THEN
    RETURN false;
  END IF;
  IF p_reference IS NOT NULL THEN
    SELECT media_data.id INTO resolved_media_id
      FROM public.moments_media AS media_data
     WHERE media_data.tenant_id = grant_row.tenant_id
       AND media_data.business_id = grant_row.business_id
       AND media_data.event_id = grant_row.event_id
       AND media_data.public_reference = p_reference
     LIMIT 1;
  END IF;
  INSERT INTO public.moments_download_events (
    tenant_id, business_id, event_id, media_id, share_grant_id,
    actor_user_account_id, context, kind, outcome, media_count, byte_size,
    media_reference, reason
  ) VALUES (
    grant_row.tenant_id, grant_row.business_id, grant_row.event_id, resolved_media_id,
    grant_row.id, NULL, 'share', p_kind, p_outcome,
    LEAST(GREATEST(COALESCE(p_media_count, 0), 0), 10000),
    LEAST(GREATEST(COALESCE(p_byte_size, 0)::bigint, 0), 1073741824),
    p_reference, left(NULLIF(btrim(COALESCE(p_reason, '')), ''), 120)
  );
  RETURN true;
END
$$;

REVOKE ALL ON FUNCTION bomi.moments_record_share_download(text, text, text, text, integer, bigint, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.moments_record_share_download(text, text, text, text, integer, bigint, text) TO bomi_app;

CREATE OR REPLACE FUNCTION bomi.moments_record_public_download(
  p_slug text,
  p_reference text,
  p_kind text,
  p_outcome text,
  p_media_count integer,
  p_byte_size bigint,
  p_reason text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  event_row record;
  resolved_media_id uuid;
BEGIN
  IF p_kind NOT IN ('individual', 'bulk') OR p_outcome NOT IN ('allowed', 'denied') THEN
    RETURN false;
  END IF;
  IF p_reference IS NOT NULL AND p_reference !~ '^MOM-[A-F0-9]{10}$' THEN
    p_reference := NULL;
  END IF;
  SELECT event_data.id, event_data.tenant_id, event_data.business_id
    INTO event_row
    FROM public.moments_events AS event_data
   WHERE event_data.public_slug = p_slug
   LIMIT 1;
  IF event_row.id IS NULL THEN
    RETURN false;
  END IF;
  IF p_reference IS NOT NULL THEN
    SELECT media_data.id INTO resolved_media_id
      FROM public.moments_media AS media_data
     WHERE media_data.tenant_id = event_row.tenant_id
       AND media_data.business_id = event_row.business_id
       AND media_data.event_id = event_row.id
       AND media_data.public_reference = p_reference
     LIMIT 1;
  END IF;
  INSERT INTO public.moments_download_events (
    tenant_id, business_id, event_id, media_id, share_grant_id,
    actor_user_account_id, context, kind, outcome, media_count, byte_size,
    media_reference, reason
  ) VALUES (
    event_row.tenant_id, event_row.business_id, event_row.id, resolved_media_id,
    NULL, NULL, 'public_gallery', p_kind, p_outcome,
    LEAST(GREATEST(COALESCE(p_media_count, 0), 0), 10000),
    LEAST(GREATEST(COALESCE(p_byte_size, 0)::bigint, 0), 1073741824),
    p_reference, left(NULLIF(btrim(COALESCE(p_reason, '')), ''), 120)
  );
  RETURN true;
END
$$;

REVOKE ALL ON FUNCTION bomi.moments_record_public_download(text, text, text, text, integer, bigint, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.moments_record_public_download(text, text, text, text, integer, bigint, text) TO bomi_app;

CREATE OR REPLACE FUNCTION bomi.moments_record_operator_download(
  p_business_id uuid,
  p_event_id uuid,
  p_media_id uuid,
  p_reference text,
  p_kind text,
  p_outcome text,
  p_media_count integer,
  p_byte_size bigint,
  p_reason text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  actor uuid;
BEGIN
  IF p_kind NOT IN ('individual', 'bulk') OR p_outcome NOT IN ('allowed', 'denied') THEN
    RETURN false;
  END IF;
  actor := bomi.current_user_account_id();
  IF actor IS NULL OR NOT bomi.is_active_member(bomi.current_tenant_id()) THEN
    RAISE EXCEPTION 'download_permission_denied' USING ERRCODE = '42501';
  END IF;
  IF NOT bomi.current_actor_holds_moments_permission('moments.media.download', 'business', p_business_id) THEN
    RAISE EXCEPTION 'download_permission_denied' USING ERRCODE = '42501';
  END IF;
  IF p_event_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.moments_events AS event_data
     WHERE event_data.id = p_event_id
       AND event_data.tenant_id = bomi.current_tenant_id()
       AND event_data.business_id = p_business_id
  ) THEN
    RAISE EXCEPTION 'download_invalid_scope' USING ERRCODE = '23514';
  END IF;
  IF p_media_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.moments_media AS media_data
     WHERE media_data.id = p_media_id
       AND media_data.tenant_id = bomi.current_tenant_id()
       AND media_data.business_id = p_business_id
       AND media_data.event_id = p_event_id
  ) THEN
    RAISE EXCEPTION 'download_invalid_scope' USING ERRCODE = '23514';
  END IF;
  IF p_reference IS NOT NULL AND p_reference !~ '^MOM-[A-F0-9]{10}$' THEN
    p_reference := NULL;
  END IF;
  INSERT INTO public.moments_download_events (
    tenant_id, business_id, event_id, media_id, share_grant_id,
    actor_user_account_id, context, kind, outcome, media_count, byte_size,
    media_reference, reason
  ) VALUES (
    bomi.current_tenant_id(), p_business_id, p_event_id, p_media_id,
    NULL, actor, 'operator', p_kind, p_outcome,
    LEAST(GREATEST(COALESCE(p_media_count, 0), 0), 10000),
    LEAST(GREATEST(COALESCE(p_byte_size, 0)::bigint, 0), 1073741824),
    p_reference, left(NULLIF(btrim(COALESCE(p_reason, '')), ''), 120)
  );
  RETURN true;
END
$$;

REVOKE ALL ON FUNCTION bomi.moments_record_operator_download(uuid, uuid, uuid, text, text, text, integer, bigint, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.moments_record_operator_download(uuid, uuid, uuid, text, text, text, integer, bigint, text) TO bomi_app;

-- ---------------------------------------------------------------------------
-- Retention/deletion maintenance functions. Owned by bomi_media_maintenance_owner
-- and executable only by the dedicated bomi_media_maintenance caller group.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION bomi.moments_purge_media_candidate_ids(
  p_limit integer,
  p_removed_grace_hours integer
)
RETURNS TABLE (media_id uuid)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT media.id
    FROM public.moments_media AS media
    JOIN public.moments_events AS event_row
      ON event_row.id = media.event_id
     AND event_row.tenant_id = media.tenant_id
     AND event_row.business_id = media.business_id
   WHERE media.retention_hold = false
     AND event_row.retention_hold = false
     AND (
       media.retention_until <= now()
       OR (
         media.moderation_status = 'removed'
         AND media.updated_at <= now() - make_interval(
           hours => LEAST(GREATEST(COALESCE(p_removed_grace_hours, 24), 0), 8760)
         )
       )
     )
   ORDER BY media.retention_until ASC, media.id ASC
   LIMIT LEAST(GREATEST(COALESCE(p_limit, 50), 1), 500)
$$;

REVOKE ALL ON FUNCTION bomi.moments_purge_media_candidate_ids(integer, integer) FROM PUBLIC;

CREATE OR REPLACE FUNCTION bomi.moments_lock_media_for_purge(
  p_media_id uuid,
  p_removed_grace_hours integer
)
RETURNS TABLE (
  media_id uuid,
  tenant_id uuid,
  business_id uuid,
  event_id uuid,
  public_reference text,
  bucket text,
  object_key text,
  content_type text,
  byte_size bigint,
  moderation_status text,
  reason text,
  objects jsonb,
  upload_session_id uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  media_row record;
  event_row record;
  reason_value text;
  objects_value jsonb;
BEGIN
  SELECT media.* INTO media_row
    FROM public.moments_media AS media
   WHERE media.id = p_media_id
   FOR UPDATE OF media SKIP LOCKED;
  IF media_row.id IS NULL THEN
    RETURN;
  END IF;
  SELECT event_data.* INTO event_row
    FROM public.moments_events AS event_data
   WHERE event_data.id = media_row.event_id
     AND event_data.tenant_id = media_row.tenant_id
     AND event_data.business_id = media_row.business_id;
  IF event_row.retention_hold OR media_row.retention_hold THEN
    RETURN;
  END IF;
  IF media_row.retention_until <= now() THEN
    reason_value := 'retention_expired';
  ELSIF media_row.moderation_status = 'removed'
        AND media_row.updated_at <= now() - make_interval(
          hours => LEAST(GREATEST(COALESCE(p_removed_grace_hours, 24), 0), 8760)
        )
  THEN
    reason_value := 'removed';
  ELSE
    RETURN;
  END IF;
  SELECT jsonb_build_array(
           jsonb_build_object('bucket', media_row.bucket, 'object_key', media_row.object_key)
         )
         || COALESCE(
           jsonb_agg(
             jsonb_build_object('bucket', derivative.bucket, 'object_key', derivative.object_key)
           ),
           '[]'::jsonb
         )
    INTO objects_value
    FROM public.moments_media_derivatives AS derivative
   WHERE derivative.media_id = media_row.id;
  RETURN QUERY
    SELECT media_row.id, media_row.tenant_id, media_row.business_id, media_row.event_id,
           media_row.public_reference, media_row.bucket, media_row.object_key,
           media_row.content_type, media_row.byte_size, media_row.moderation_status,
           reason_value, objects_value, media_row.upload_session_id;
END
$$;

REVOKE ALL ON FUNCTION bomi.moments_lock_media_for_purge(uuid, integer) FROM PUBLIC;

CREATE OR REPLACE FUNCTION bomi.moments_finalize_media_purge(
  p_media_id uuid,
  p_reason text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  media_row record;
BEGIN
  SELECT media.* INTO media_row
    FROM public.moments_media AS media
   WHERE media.id = p_media_id
   FOR UPDATE;
  IF media_row.id IS NULL THEN
    RETURN false;
  END IF;
  INSERT INTO public.audit_events (
    tenant_id, actor_user_account_id, action, object_type, object_id, payload
  ) VALUES (
    media_row.tenant_id, NULL, 'moments.media_purged', 'moments_media', media_row.id,
    jsonb_build_object(
      'eventId', media_row.event_id,
      'publicReference', media_row.public_reference,
      'reason', COALESCE(NULLIF(btrim(COALESCE(p_reason, '')), ''), 'retention_purge'),
      'contentType', media_row.content_type,
      'byteSize', media_row.byte_size
    )
  );
  DELETE FROM public.moments_media_derivatives AS derivative WHERE derivative.media_id = media_row.id;
  DELETE FROM public.moments_media AS media WHERE media.id = media_row.id;
  DELETE FROM public.moments_upload_sessions AS session_row
   WHERE session_row.id = media_row.upload_session_id
     AND NOT EXISTS (
       SELECT 1 FROM public.moments_media AS remaining WHERE remaining.upload_session_id = session_row.id
     );
  RETURN true;
END
$$;

REVOKE ALL ON FUNCTION bomi.moments_finalize_media_purge(uuid, text) FROM PUBLIC;

CREATE OR REPLACE FUNCTION bomi.moments_purge_session_candidate_ids(
  p_limit integer,
  p_grace_hours integer
)
RETURNS TABLE (session_id uuid)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT session_row.id
    FROM public.moments_upload_sessions AS session_row
   WHERE NOT EXISTS (
           SELECT 1 FROM public.moments_media AS media WHERE media.upload_session_id = session_row.id
         )
     AND (
       (
         session_row.status = 'pending'
         AND session_row.expires_at <= now() - make_interval(
           hours => LEAST(GREATEST(COALESCE(p_grace_hours, 24), 0), 8760)
         )
       )
       OR (
         session_row.status IN ('failed', 'expired')
         AND session_row.created_at <= now() - make_interval(
           hours => LEAST(GREATEST(COALESCE(p_grace_hours, 24), 0), 8760)
         )
       )
     )
   ORDER BY session_row.created_at ASC, session_row.id ASC
   LIMIT LEAST(GREATEST(COALESCE(p_limit, 50), 1), 500)
$$;

REVOKE ALL ON FUNCTION bomi.moments_purge_session_candidate_ids(integer, integer) FROM PUBLIC;

CREATE OR REPLACE FUNCTION bomi.moments_lock_session_for_purge(
  p_session_id uuid,
  p_grace_hours integer
)
RETURNS TABLE (
  session_id uuid,
  tenant_id uuid,
  business_id uuid,
  event_id uuid,
  bucket text,
  object_key text,
  status text,
  reason text,
  objects jsonb
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  session_row record;
  reason_value text;
BEGIN
  SELECT session_data.* INTO session_row
    FROM public.moments_upload_sessions AS session_data
   WHERE session_data.id = p_session_id
   FOR UPDATE OF session_data SKIP LOCKED;
  IF session_row.id IS NULL THEN
    RETURN;
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.moments_media AS media WHERE media.upload_session_id = session_row.id
  ) THEN
    RETURN;
  END IF;
  IF session_row.status = 'pending'
     AND session_row.expires_at <= now() - make_interval(
       hours => LEAST(GREATEST(COALESCE(p_grace_hours, 24), 0), 8760)
     )
  THEN
    reason_value := 'session_expired';
  ELSIF session_row.status IN ('failed', 'expired')
        AND session_row.created_at <= now() - make_interval(
          hours => LEAST(GREATEST(COALESCE(p_grace_hours, 24), 0), 8760)
        )
  THEN
    reason_value := session_row.status;
  ELSE
    RETURN;
  END IF;
  RETURN QUERY
    SELECT session_row.id, session_row.tenant_id, session_row.business_id, session_row.event_id,
           session_row.bucket, session_row.object_key, session_row.status, reason_value,
           jsonb_build_array(
             jsonb_build_object('bucket', session_row.bucket, 'object_key', session_row.object_key)
           );
END
$$;

REVOKE ALL ON FUNCTION bomi.moments_lock_session_for_purge(uuid, integer) FROM PUBLIC;

CREATE OR REPLACE FUNCTION bomi.moments_finalize_session_purge(
  p_session_id uuid,
  p_reason text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  session_row record;
BEGIN
  SELECT session_data.* INTO session_row
    FROM public.moments_upload_sessions AS session_data
   WHERE session_data.id = p_session_id
   FOR UPDATE;
  IF session_row.id IS NULL THEN
    RETURN false;
  END IF;
  INSERT INTO public.audit_events (
    tenant_id, actor_user_account_id, action, object_type, object_id, payload
  ) VALUES (
    session_row.tenant_id, NULL, 'moments.upload_session_purged', 'moments_upload_session',
    session_row.id,
    jsonb_build_object(
      'eventId', session_row.event_id,
      'status', session_row.status,
      'reason', COALESCE(NULLIF(btrim(COALESCE(p_reason, '')), ''), 'session_retention_purge')
    )
  );
  DELETE FROM public.moments_upload_sessions AS session_data WHERE session_data.id = session_row.id;
  RETURN true;
END
$$;

REVOKE ALL ON FUNCTION bomi.moments_finalize_session_purge(uuid, text) FROM PUBLIC;

CREATE OR REPLACE FUNCTION bomi.moments_purge_expired_credentials(p_older_than_days integer)
RETURNS TABLE (
  upload_grants_deleted integer,
  share_grants_deleted integer,
  rate_limit_counters_deleted integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  cutoff timestamptz := now() - make_interval(days => LEAST(GREATEST(COALESCE(p_older_than_days, 30), 1), 3650));
  upload_count integer := 0;
  share_count integer := 0;
  rate_count integer := 0;
BEGIN
  WITH deleted AS (
    DELETE FROM public.moments_upload_grants AS grant_row
     WHERE (grant_row.expires_at <= cutoff OR (grant_row.status = 'revoked' AND grant_row.revoked_at <= cutoff))
       AND NOT EXISTS (
         SELECT 1 FROM public.moments_upload_sessions AS session_row
          WHERE session_row.upload_grant_id = grant_row.id
       )
       AND NOT EXISTS (
         SELECT 1 FROM public.moments_media AS media_row WHERE media_row.upload_grant_id = grant_row.id
       )
    RETURNING grant_row.id, grant_row.tenant_id, grant_row.event_id, grant_row.status
  ), audited AS (
    INSERT INTO public.audit_events (
      tenant_id, actor_user_account_id, action, object_type, object_id, payload
    )
    SELECT tenant_id, NULL, 'moments.upload_grant_purged', 'moments_upload_grant', id,
           jsonb_build_object('eventId', event_id, 'status', status, 'reason', 'credential_retention_purge')
      FROM deleted
    RETURNING 1
  )
  SELECT count(*)::integer INTO upload_count FROM audited;

  WITH deleted AS (
    DELETE FROM public.moments_share_grants AS grant_row
     WHERE (grant_row.expires_at <= cutoff OR (grant_row.status = 'revoked' AND grant_row.revoked_at <= cutoff))
    RETURNING grant_row.id, grant_row.tenant_id, grant_row.event_id, grant_row.status
  ), audited AS (
    INSERT INTO public.audit_events (
      tenant_id, actor_user_account_id, action, object_type, object_id, payload
    )
    SELECT tenant_id, NULL, 'moments.share_grant_purged', 'moments_share_grant', id,
           jsonb_build_object('eventId', event_id, 'status', status, 'reason', 'credential_retention_purge')
      FROM deleted
    RETURNING 1
  )
  SELECT count(*)::integer INTO share_count FROM audited;

  DELETE FROM public.moments_rate_limit_counters AS counter WHERE counter.window_start < cutoff;
  GET DIAGNOSTICS rate_count = ROW_COUNT;
  RETURN QUERY SELECT upload_count, share_count, rate_count;
END
$$;

REVOKE ALL ON FUNCTION bomi.moments_purge_expired_credentials(integer) FROM PUBLIC;

-- Dedicated maintenance grantees: execute only; no direct table access for caller group.
-- The new owner requires CREATE on schema bomi while function ownership is transferred on hosted
-- PostgreSQL where the migration role is not superuser; CREATE is revoked again after the ALTERs.
GRANT CREATE ON SCHEMA bomi TO bomi_media_maintenance_owner;
GRANT SELECT ON TABLE public.moments_events TO bomi_media_maintenance_owner;
GRANT SELECT, UPDATE, DELETE ON TABLE
  public.moments_media,
  public.moments_media_derivatives,
  public.moments_upload_sessions,
  public.moments_upload_grants,
  public.moments_share_grants,
  public.moments_rate_limit_counters
TO bomi_media_maintenance_owner;
GRANT SELECT, INSERT ON TABLE public.audit_events TO bomi_media_maintenance_owner;

REVOKE ALL ON FUNCTION bomi.moments_purge_media_candidate_ids(integer, integer)
  FROM PUBLIC, bomi_app, bomi_media_maintenance;
REVOKE ALL ON FUNCTION bomi.moments_lock_media_for_purge(uuid, integer)
  FROM PUBLIC, bomi_app, bomi_media_maintenance;
REVOKE ALL ON FUNCTION bomi.moments_finalize_media_purge(uuid, text)
  FROM PUBLIC, bomi_app, bomi_media_maintenance;
REVOKE ALL ON FUNCTION bomi.moments_purge_session_candidate_ids(integer, integer)
  FROM PUBLIC, bomi_app, bomi_media_maintenance;
REVOKE ALL ON FUNCTION bomi.moments_lock_session_for_purge(uuid, integer)
  FROM PUBLIC, bomi_app, bomi_media_maintenance;
REVOKE ALL ON FUNCTION bomi.moments_finalize_session_purge(uuid, text)
  FROM PUBLIC, bomi_app, bomi_media_maintenance;
REVOKE ALL ON FUNCTION bomi.moments_purge_expired_credentials(integer)
  FROM PUBLIC, bomi_app, bomi_media_maintenance;

GRANT EXECUTE ON FUNCTION bomi.moments_purge_media_candidate_ids(integer, integer) TO bomi_media_maintenance;
GRANT EXECUTE ON FUNCTION bomi.moments_lock_media_for_purge(uuid, integer) TO bomi_media_maintenance;
GRANT EXECUTE ON FUNCTION bomi.moments_finalize_media_purge(uuid, text) TO bomi_media_maintenance;
GRANT EXECUTE ON FUNCTION bomi.moments_purge_session_candidate_ids(integer, integer) TO bomi_media_maintenance;
GRANT EXECUTE ON FUNCTION bomi.moments_lock_session_for_purge(uuid, integer) TO bomi_media_maintenance;
GRANT EXECUTE ON FUNCTION bomi.moments_finalize_session_purge(uuid, text) TO bomi_media_maintenance;
GRANT EXECUTE ON FUNCTION bomi.moments_purge_expired_credentials(integer) TO bomi_media_maintenance;

ALTER FUNCTION bomi.moments_purge_media_candidate_ids(integer, integer) OWNER TO bomi_media_maintenance_owner;
ALTER FUNCTION bomi.moments_lock_media_for_purge(uuid, integer) OWNER TO bomi_media_maintenance_owner;
ALTER FUNCTION bomi.moments_finalize_media_purge(uuid, text) OWNER TO bomi_media_maintenance_owner;
ALTER FUNCTION bomi.moments_purge_session_candidate_ids(integer, integer) OWNER TO bomi_media_maintenance_owner;
ALTER FUNCTION bomi.moments_lock_session_for_purge(uuid, integer) OWNER TO bomi_media_maintenance_owner;
ALTER FUNCTION bomi.moments_finalize_session_purge(uuid, text) OWNER TO bomi_media_maintenance_owner;
ALTER FUNCTION bomi.moments_purge_expired_credentials(integer) OWNER TO bomi_media_maintenance_owner;

REVOKE CREATE ON SCHEMA bomi FROM bomi_media_maintenance_owner;
GRANT USAGE ON SCHEMA bomi TO bomi_media_maintenance_owner;
