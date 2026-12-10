-- BOMI-IMPL-018: controlled tenant login membership provisioning from authorised sessions.

CREATE OR REPLACE FUNCTION bomi.actor_may_provision_tenant_membership()
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = pg_catalog
AS $$
  SELECT
    EXISTS (
      SELECT 1
        FROM public.access_permission_grants AS g
        JOIN public.permissions AS p ON p.id = g.permission_id
       WHERE g.tenant_id = bomi.current_tenant_id()
         AND g.actor_user_account_id = bomi.current_user_account_id()
         AND p.code = 'access.manage_grants'
         AND g.scope_type = 'tenant'
         AND g.scope_id IS NULL
         AND g.status = 'active'
    )
    OR EXISTS (
      SELECT 1
        FROM public.workforce_permission_grants AS g
        JOIN public.permissions AS p ON p.id = g.permission_id
       WHERE g.tenant_id = bomi.current_tenant_id()
         AND g.actor_user_account_id = bomi.current_user_account_id()
         AND p.code = 'workforce.manage_employment'
         AND g.scope_type = 'tenant'
         AND g.scope_id IS NULL
         AND g.status = 'active'
    )
$$;

COMMENT ON FUNCTION bomi.actor_may_provision_tenant_membership() IS
  'True when the session actor may invite or attach a tenant login (grant administrators or tenant workforce employment managers).';

CREATE OR REPLACE FUNCTION bomi.provision_tenant_login_membership(p_supabase_user_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  v_tenant_id uuid;
  v_account_id uuid;
BEGIN
  v_tenant_id := bomi.current_tenant_id();
  IF v_tenant_id IS NULL THEN
    RAISE EXCEPTION 'tenant is not selected' USING ERRCODE = '42501';
  END IF;
  IF p_supabase_user_id IS NULL THEN
    RAISE EXCEPTION 'supabase user id is required' USING ERRCODE = '23514';
  END IF;
  IF NOT bomi.actor_may_provision_tenant_membership() THEN
    RAISE EXCEPTION 'tenant membership provisioning is not granted' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.user_accounts (id, supabase_user_id, status)
  VALUES (gen_random_uuid(), p_supabase_user_id, 'active')
  ON CONFLICT (supabase_user_id) DO UPDATE
    SET status = 'active'
  RETURNING id INTO v_account_id;

  IF v_account_id IS NULL THEN
    SELECT ua.id INTO v_account_id
      FROM public.user_accounts AS ua
     WHERE ua.supabase_user_id = p_supabase_user_id;
  END IF;

  INSERT INTO public.tenant_memberships (id, tenant_id, user_account_id, status)
  VALUES (gen_random_uuid(), v_tenant_id, v_account_id, 'active')
  ON CONFLICT (tenant_id, user_account_id) DO UPDATE
    SET status = 'active';

  RETURN v_account_id;
END
$$;

COMMENT ON FUNCTION bomi.provision_tenant_login_membership(uuid) IS
  'Links a Supabase Auth user to an active user_accounts row and tenant_memberships for the current tenant. Idempotent.';

REVOKE ALL ON FUNCTION bomi.actor_may_provision_tenant_membership() FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.provision_tenant_login_membership(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.actor_may_provision_tenant_membership() TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.provision_tenant_login_membership(uuid) TO bomi_app;