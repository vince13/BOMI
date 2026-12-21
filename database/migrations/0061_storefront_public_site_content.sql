-- Public site presentation for a connected storefront.
-- Hours and published website policies must be readable before catalogue publication.
-- Storefront sessions cannot SELECT unpublished commerce_storefronts rows, so this
-- SECURITY DEFINER helper returns only the approved presentation fields.

CREATE OR REPLACE FUNCTION bomi.storefront_public_site_content()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT jsonb_build_object(
    'openingHoursNote', COALESCE(storefront.public_config->>'openingHoursNote', ''),
    'websitePolicies', COALESCE(storefront.public_config->'websitePolicies', '{}'::jsonb)
  )
  FROM public.commerce_storefronts AS storefront
  WHERE storefront.id = bomi.current_storefront_id()
    AND storefront.tenant_id = bomi.current_tenant_id()
    AND storefront.status = 'active'
$$;

REVOKE ALL ON FUNCTION bomi.storefront_public_site_content() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.storefront_public_site_content() TO bomi_app;
