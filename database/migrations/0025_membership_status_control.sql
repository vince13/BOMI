-- BOMI membership suspension / revocation control (0025).
-- Additive: one SECURITY DEFINER function and one audit trigger.
-- No table grant is widened. bomi_app still has SELECT only on tenant_memberships.
-- Hosted application is a separate owner-authorised step.

CREATE OR REPLACE FUNCTION bomi.set_tenant_membership_status(
  target_user_account_id uuid,
  new_status text
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  v_tenant uuid := bomi.current_tenant_id();
  v_actor uuid := bomi.current_user_account_id();
  v_current text;
  v_other_admins integer;
BEGIN
  IF v_tenant IS NULL OR v_actor IS NULL THEN
    RAISE EXCEPTION 'tenant and actor are required' USING ERRCODE = '42501';
  END IF;
  IF new_status NOT IN ('active', 'suspended', 'revoked') THEN
    RAISE EXCEPTION 'membership status is not valid' USING ERRCODE = '23514';
  END IF;
  IF target_user_account_id IS NULL THEN
    RAISE EXCEPTION 'user account is required' USING ERRCODE = '23514';
  END IF;
  IF target_user_account_id = v_actor THEN
    RAISE EXCEPTION 'you cannot change your own membership' USING ERRCODE = '42501';
  END IF;
  IF NOT bomi.current_actor_holds_grant_administration('tenant', NULL) THEN
    RAISE EXCEPTION 'tenant access administration is required' USING ERRCODE = '42501';
  END IF;

  SELECT tm.status INTO v_current
    FROM public.tenant_memberships AS tm
   WHERE tm.tenant_id = v_tenant
     AND tm.user_account_id = target_user_account_id
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'membership not found' USING ERRCODE = '23503';
  END IF;
  IF v_current = new_status THEN
    RETURN new_status;
  END IF;

  -- Removing the last active tenant access administrator would lock the tenant out.
  IF new_status <> 'active' AND EXISTS (
    SELECT 1
      FROM public.access_permission_grants AS grant_row
      JOIN public.permissions AS permission ON permission.id = grant_row.permission_id
     WHERE grant_row.tenant_id = v_tenant
       AND grant_row.actor_user_account_id = target_user_account_id
       AND grant_row.scope_type = 'tenant'
       AND grant_row.scope_id IS NULL
       AND grant_row.status = 'active'
       AND permission.code = 'access.manage_grants'
  ) THEN
    SELECT count(*) INTO v_other_admins
      FROM public.access_permission_grants AS grant_row
      JOIN public.permissions AS permission ON permission.id = grant_row.permission_id
      JOIN public.tenant_memberships AS membership
        ON membership.tenant_id = grant_row.tenant_id
       AND membership.user_account_id = grant_row.actor_user_account_id
       AND membership.status = 'active'
     WHERE grant_row.tenant_id = v_tenant
       AND grant_row.scope_type = 'tenant'
       AND grant_row.scope_id IS NULL
       AND grant_row.status = 'active'
       AND permission.code = 'access.manage_grants'
       AND grant_row.actor_user_account_id <> target_user_account_id;
    IF v_other_admins = 0 THEN
      RAISE EXCEPTION 'cannot remove the last active tenant access administrator'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  UPDATE public.tenant_memberships
     SET status = new_status
   WHERE tenant_id = v_tenant
     AND user_account_id = target_user_account_id;
  RETURN new_status;
END
$$;

COMMENT ON FUNCTION bomi.set_tenant_membership_status(uuid, text) IS
  'Explicit, audited tenant membership status change. Suspended and revoked members fail the active-membership check on the next API request.';

REVOKE ALL ON FUNCTION bomi.set_tenant_membership_status(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.set_tenant_membership_status(uuid, text) TO bomi_app;

-- Audit every status change. record_organisation_change writes NEW.tenant_id, NEW.id and the actor.
DROP TRIGGER IF EXISTS tenant_memberships_audit ON tenant_memberships;
CREATE TRIGGER tenant_memberships_audit
  AFTER UPDATE ON tenant_memberships
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

-- Tenant access administrators may read every membership in their tenant.
-- The existing self-select policy remains for ordinary members.
DROP POLICY IF EXISTS tenant_memberships_admin_select ON tenant_memberships;
CREATE POLICY tenant_memberships_admin_select ON tenant_memberships
  FOR SELECT TO bomi_app
  USING (
    tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_grant_administration('tenant', NULL)
  );

-- Tenant access administrators need to resolve the accounts they administer.
-- Ordinary members keep the existing self-select policy.
DROP POLICY IF EXISTS user_accounts_tenant_admin_select ON user_accounts;
CREATE POLICY user_accounts_tenant_admin_select ON user_accounts
  FOR SELECT TO bomi_app
  USING (
    bomi.current_actor_holds_grant_administration('tenant', NULL)
    AND EXISTS (
      SELECT 1
        FROM tenant_memberships AS membership
       WHERE membership.user_account_id = user_accounts.id
         AND membership.tenant_id = bomi.current_tenant_id()
         AND membership.status = 'active'
    )
  );
