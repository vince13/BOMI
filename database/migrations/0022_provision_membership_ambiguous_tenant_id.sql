-- Fix PL/pgSQL variable/column ambiguity in provision_tenant_login_membership (42702 on hosted invites).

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