-- Membership-based tenant labels for tenant discovery without selecting bomi.tenant_id.
-- SECURITY DEFINER reads only tenants linked to active memberships for the given account.
-- Does not create or mutate accounts, memberships, or grants.

CREATE OR REPLACE FUNCTION bomi.authorised_tenant_labels(p_user_account_id uuid)
RETURNS TABLE(tenant_id uuid, legal_name text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT t.id, t.legal_name
  FROM public.tenant_memberships AS m
  INNER JOIN public.tenants AS t ON t.id = m.tenant_id
  WHERE m.user_account_id = p_user_account_id
    AND m.status = 'active'
    AND t.status = 'active'
  ORDER BY t.legal_name ASC, t.id ASC
$$;

REVOKE ALL ON FUNCTION bomi.authorised_tenant_labels(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.authorised_tenant_labels(uuid) TO bomi_app;