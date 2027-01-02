-- BOMI App Hub WP02 helper functions. Apply after database/migrations/0100_app_placements.sql.
-- Public helpers fail closed unless a valid signed storefront session is present.

CREATE OR REPLACE FUNCTION bomi.app_placement_compatible(
  target_installation uuid,
  target_channel uuid,
  target_placement_type text
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.app_installations AS installation
    JOIN public.app_versions AS version
      ON version.id = installation.app_version_id
     AND version.app_id = installation.app_id
    JOIN public.app_catalogue AS application
      ON application.id = installation.app_id
    JOIN public.app_channels AS channel
      ON channel.id = target_channel
     AND channel.tenant_id = installation.tenant_id
     AND channel.business_id = installation.business_id
    JOIN public.app_channel_placement_capabilities AS capability
      ON capability.channel_id = channel.id
     AND capability.tenant_id = channel.tenant_id
     AND capability.placement_type = target_placement_type
     AND capability.enabled = true
    JOIN public.app_channel_adapters AS adapter
      ON adapter.code = channel.adapter_code
     AND adapter.lifecycle_status = 'active'
    WHERE installation.id = target_installation
      AND installation.tenant_id = bomi.current_tenant_id()
      AND installation.status <> 'uninstalled'
      AND channel.status = 'active'
      AND target_placement_type = ANY(version.supported_placement_types)
      AND target_placement_type = ANY(adapter.supported_placement_types)
      AND channel.channel_type = ANY(application.supported_channels)
      AND application.lifecycle_status = 'published'
      AND application.availability_status = 'available'
  )
$$;

REVOKE ALL ON FUNCTION bomi.app_placement_compatible(uuid, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.app_placement_compatible(uuid, uuid, text) TO bomi_app;

CREATE OR REPLACE FUNCTION bomi.storefront_app_read_session()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT bomi.current_tenant_id() IS NOT NULL
    AND bomi.current_storefront_id() IS NOT NULL
    AND COALESCE(pg_catalog.current_setting('bomi.storefront_auth', true), '') = 'on'
    AND EXISTS (
      SELECT 1
      FROM public.commerce_storefronts AS storefront
      WHERE storefront.id = bomi.current_storefront_id()
        AND storefront.tenant_id = bomi.current_tenant_id()
        AND storefront.status = 'active'
        AND storefront.publication_state = 'published'
    )
$$;

REVOKE ALL ON FUNCTION bomi.storefront_app_read_session() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.storefront_app_read_session() TO bomi_app;

CREATE OR REPLACE FUNCTION bomi.app_channel_matches_storefront(target_channel uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.app_channels AS channel
    WHERE channel.id = target_channel
      AND channel.tenant_id = bomi.current_tenant_id()
      AND channel.storefront_id = bomi.current_storefront_id()
      AND channel.status = 'active'
      AND bomi.storefront_app_read_session()
  )
$$;

REVOKE ALL ON FUNCTION bomi.app_channel_matches_storefront(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.app_channel_matches_storefront(uuid) TO bomi_app;

CREATE OR REPLACE FUNCTION bomi.app_placement_public_visible(target_placement uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.app_placements AS placement
    JOIN public.app_channels AS channel
      ON channel.id = placement.channel_id
     AND channel.tenant_id = placement.tenant_id
     AND channel.business_id = placement.business_id
    JOIN public.app_installations AS installation
      ON installation.id = placement.installation_id
     AND installation.tenant_id = placement.tenant_id
     AND installation.business_id = placement.business_id
    JOIN public.app_versions AS version
      ON version.id = installation.app_version_id
     AND version.app_id = installation.app_id
    JOIN public.app_catalogue AS application
      ON application.id = installation.app_id
    JOIN public.app_channel_placement_capabilities AS capability
      ON capability.channel_id = channel.id
     AND capability.tenant_id = channel.tenant_id
     AND capability.placement_type = placement.placement_type
     AND capability.enabled = true
    JOIN public.app_channel_adapters AS adapter
      ON adapter.code = channel.adapter_code
     AND adapter.lifecycle_status = 'active'
    WHERE placement.id = target_placement
      AND placement.tenant_id = bomi.current_tenant_id()
      AND placement.business_id = channel.business_id
      AND placement.status = 'published'
      AND channel.status = 'active'
      AND channel.storefront_id = bomi.current_storefront_id()
      AND installation.status = 'active'
      AND application.lifecycle_status = 'published'
      AND application.availability_status = 'available'
      AND version.lifecycle_status = 'published'
      AND placement.placement_type = ANY(version.supported_placement_types)
      AND placement.placement_type = ANY(adapter.supported_placement_types)
      AND channel.channel_type = ANY(application.supported_channels)
      AND bomi.storefront_app_read_session()
  )
$$;

REVOKE ALL ON FUNCTION bomi.app_placement_public_visible(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.app_placement_public_visible(uuid) TO bomi_app;

CREATE OR REPLACE FUNCTION bomi.app_installation_public_visible(target_installation uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.app_placements AS placement
    WHERE placement.installation_id = target_installation
      AND placement.tenant_id = bomi.current_tenant_id()
      AND bomi.app_placement_public_visible(placement.id)
  )
$$;

REVOKE ALL ON FUNCTION bomi.app_installation_public_visible(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.app_installation_public_visible(uuid) TO bomi_app;
