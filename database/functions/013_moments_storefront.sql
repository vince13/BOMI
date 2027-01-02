-- BOMI Moments WP04 signed storefront helpers.
-- Apply after database/migrations/0102_moments_storefront_api.sql.
-- All reads/writes require the signed storefront session (current_storefront_id + storefront_auth)
-- and a published dedicated_page placement for bomi.moments on that channel/business.

CREATE OR REPLACE FUNCTION bomi.moments_storefront_has_published_page()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.app_placements AS placement
    JOIN public.app_installations AS installation
      ON installation.id = placement.installation_id
     AND installation.tenant_id = placement.tenant_id
     AND installation.business_id = placement.business_id
    JOIN public.app_catalogue AS application ON application.id = installation.app_id
    WHERE placement.tenant_id = bomi.current_tenant_id()
      AND application.app_key = 'bomi.moments'
      AND placement.placement_type IN (
        'dedicated_page',
        'page_section',
        'embedded_component',
        'contextual_action'
      )
      AND placement.status = 'published'
      AND bomi.app_placement_public_visible(placement.id)
  )
$$;

REVOKE ALL ON FUNCTION bomi.moments_storefront_has_published_page() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.moments_storefront_has_published_page() TO bomi_app;

CREATE OR REPLACE FUNCTION bomi.moments_storefront_business_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT storefront.business_id
    FROM public.commerce_storefronts AS storefront
   WHERE storefront.id = bomi.current_storefront_id()
     AND storefront.tenant_id = bomi.current_tenant_id()
     AND storefront.status = 'active'
     AND storefront.publication_state = 'published'
$$;

REVOKE ALL ON FUNCTION bomi.moments_storefront_business_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.moments_storefront_business_id() TO bomi_app;

CREATE OR REPLACE FUNCTION bomi.moments_storefront_event_public(target_event uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT bomi.storefront_app_read_session()
    AND bomi.moments_storefront_has_published_page()
    AND EXISTS (
      SELECT 1
      FROM public.moments_events AS event_row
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
      WHERE event_row.id = target_event
        AND event_row.tenant_id = bomi.current_tenant_id()
        AND event_row.business_id = bomi.moments_storefront_business_id()
        AND event_row.status = 'active'
        AND event_row.gallery_status = 'published'
        AND event_row.gallery_visibility = 'public'
        AND installation.status = 'active'
    )
$$;

REVOKE ALL ON FUNCTION bomi.moments_storefront_event_public(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.moments_storefront_event_public(uuid) TO bomi_app;

CREATE OR REPLACE FUNCTION bomi.moments_storefront_public_events()
RETURNS TABLE (
  slug text,
  name text,
  celebrant_or_organizer text,
  category_label text,
  event_date text,
  start_time time,
  end_time time,
  description text,
  upload_available boolean,
  approved_media_count integer,
  cover_reference text,
  cover_content_type text,
  cover_width integer,
  cover_height integer
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT event_row.public_slug,
         event_row.name,
         event_row.celebrant_or_organizer,
         category_row.label,
         event_row.event_date::text,
         event_row.start_time,
         event_row.end_time,
         event_row.description,
         event_row.upload_status = 'open' AS upload_available,
         (
           SELECT count(*)::integer
             FROM public.moments_media AS media_row
            WHERE media_row.tenant_id = event_row.tenant_id
              AND media_row.event_id = event_row.id
              AND media_row.moderation_status = 'approved'
              AND media_row.processing_status = 'ready'
         ) AS approved_media_count,
         cover_row.public_reference AS cover_reference,
         cover_row.content_type AS cover_content_type,
         cover_row.width AS cover_width,
         cover_row.height AS cover_height
    FROM public.moments_events AS event_row
    JOIN public.moments_event_categories AS category_row
      ON category_row.id = event_row.category_id
     AND category_row.tenant_id = event_row.tenant_id
    LEFT JOIN LATERAL (
      SELECT media_row.public_reference, media_row.content_type, media_row.width, media_row.height
        FROM public.moments_media AS media_row
       WHERE media_row.tenant_id = event_row.tenant_id
         AND media_row.event_id = event_row.id
         AND media_row.moderation_status = 'approved'
         AND media_row.processing_status = 'ready'
       ORDER BY media_row.uploaded_at DESC, media_row.public_reference
       LIMIT 1
    ) AS cover_row ON true
   WHERE event_row.tenant_id = bomi.current_tenant_id()
     AND event_row.business_id = bomi.moments_storefront_business_id()
     AND bomi.moments_storefront_event_public(event_row.id)
   ORDER BY event_row.event_date DESC, event_row.created_at DESC, event_row.id
$$;

REVOKE ALL ON FUNCTION bomi.moments_storefront_public_events() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.moments_storefront_public_events() TO bomi_app;

CREATE OR REPLACE FUNCTION bomi.moments_storefront_public_event(p_slug text)
RETURNS TABLE (
  slug text,
  name text,
  celebrant_or_organizer text,
  category_label text,
  event_date text,
  start_time time,
  end_time time,
  description text,
  upload_available boolean,
  approved_media_count integer,
  cover_reference text,
  cover_content_type text,
  cover_width integer,
  cover_height integer
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT *
    FROM bomi.moments_storefront_public_events() AS public_events
   WHERE public_events.slug = p_slug
   LIMIT 1
$$;

REVOKE ALL ON FUNCTION bomi.moments_storefront_public_event(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.moments_storefront_public_event(text) TO bomi_app;

CREATE OR REPLACE FUNCTION bomi.moments_storefront_event_media(p_slug text)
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
   WHERE event_row.public_slug = p_slug
     AND bomi.moments_storefront_event_public(event_row.id)
     AND media_row.moderation_status = 'approved'
     AND media_row.processing_status = 'ready'
   ORDER BY media_row.uploaded_at, media_row.public_reference
$$;

REVOKE ALL ON FUNCTION bomi.moments_storefront_event_media(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.moments_storefront_event_media(text) TO bomi_app;

CREATE OR REPLACE FUNCTION bomi.moments_storefront_media_object(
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
    LEFT JOIN public.moments_media_derivatives AS derivative
      ON derivative.media_id = media_row.id
     AND derivative.kind = 'thumbnail'
     AND p_derivative = 'thumbnail'
   WHERE event_row.public_slug = p_slug
     AND bomi.moments_storefront_event_public(event_row.id)
     AND media_row.public_reference = p_reference
     AND media_row.moderation_status = 'approved'
     AND media_row.processing_status = 'ready'
     AND p_derivative IN ('original', 'thumbnail')
$$;

REVOKE ALL ON FUNCTION bomi.moments_storefront_media_object(text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.moments_storefront_media_object(text, text, text) TO bomi_app;

CREATE OR REPLACE FUNCTION bomi.moments_storefront_create_upload_grant(
  p_slug text,
  p_token_hash text,
  p_expires_at timestamptz,
  p_label text
)
RETURNS TABLE (
  grant_id uuid,
  event_id uuid,
  tenant_id uuid,
  business_id uuid,
  installation_id uuid,
  expires_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  event_row record;
  new_grant_id uuid;
BEGIN
  IF p_token_hash IS NULL OR p_token_hash !~ '^[a-f0-9]{64}$' THEN
    RAISE EXCEPTION 'upload_invalid_request' USING ERRCODE = 'P0001';
  END IF;
  IF p_expires_at IS NULL OR p_expires_at <= now() OR p_expires_at > now() + interval '24 hours' THEN
    RAISE EXCEPTION 'upload_invalid_request' USING ERRCODE = 'P0001';
  END IF;
  SELECT moments_event.id, moments_event.tenant_id, moments_event.business_id,
         moments_event.installation_id, moments_event.upload_status
    INTO event_row
    FROM public.moments_events AS moments_event
   WHERE moments_event.public_slug = p_slug
     AND moments_event.tenant_id = bomi.current_tenant_id()
     AND moments_event.business_id = bomi.moments_storefront_business_id()
   LIMIT 1;
  IF event_row.id IS NULL THEN
    RAISE EXCEPTION 'event_not_public' USING ERRCODE = 'P0001';
  END IF;
  IF NOT bomi.moments_storefront_event_public(event_row.id) THEN
    RAISE EXCEPTION 'event_not_public' USING ERRCODE = 'P0001';
  END IF;
  IF event_row.upload_status <> 'open' THEN
    RAISE EXCEPTION 'upload_closed' USING ERRCODE = 'P0001';
  END IF;
  INSERT INTO public.moments_upload_grants (
    tenant_id, business_id, installation_id, event_id, label, token_hash,
    purpose, status, expires_at, created_by
  ) VALUES (
    event_row.tenant_id, event_row.business_id, event_row.installation_id,
    event_row.id, left(COALESCE(NULLIF(btrim(p_label), ''), 'Website upload entry'), 120),
    p_token_hash, 'upload', 'active', p_expires_at, NULL
  ) RETURNING id INTO new_grant_id;
  INSERT INTO public.audit_events (
    tenant_id, actor_user_account_id, action, object_type, object_id, payload
  ) VALUES (
    event_row.tenant_id, NULL, 'moments.upload_grant_issued', 'moments_upload_grant',
    new_grant_id,
    jsonb_build_object(
      'eventId', event_row.id,
      'publicSlug', p_slug,
      'source', 'storefront_website_entry',
      'expiresAt', p_expires_at
    )
  );
  RETURN QUERY
    SELECT new_grant_id, event_row.id, event_row.tenant_id, event_row.business_id,
           event_row.installation_id, p_expires_at;
END
$$;

REVOKE ALL ON FUNCTION bomi.moments_storefront_create_upload_grant(text, text, timestamptz, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.moments_storefront_create_upload_grant(text, text, timestamptz, text) TO bomi_app;
