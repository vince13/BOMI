-- Membership checks used by row-level security.
-- SECURITY DEFINER is limited to a boolean lookup so the request role cannot read other tenants' membership rows.
-- search_path is fixed. The function owner must remain the migration role, not bomi_app.
--
-- Callers must set bomi.user_account_id with set_config(..., true) inside the same transaction.
-- The third argument true makes the setting local to that transaction, so a pooled connection
-- does not keep the previous request's actor. A session-level setting (false) survives COMMIT
-- and is unsafe on a pooled connection. Any holder of the bomi_app credential can still set
-- the value; this function does not verify a token. That verification is BOMI-IMPL-002.

CREATE SCHEMA IF NOT EXISTS bomi;

CREATE OR REPLACE FUNCTION bomi.current_user_account_id()
RETURNS uuid
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(current_setting('bomi.user_account_id', true), '')::uuid
$$;

CREATE OR REPLACE FUNCTION bomi.is_active_member(target_tenant uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.tenant_memberships AS membership
    WHERE membership.tenant_id = target_tenant
      AND membership.user_account_id = NULLIF(current_setting('bomi.user_account_id', true), '')::uuid
      AND membership.status = 'active'
  )
$$;

REVOKE ALL ON FUNCTION bomi.current_user_account_id() FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.is_active_member(uuid) FROM PUBLIC;
GRANT USAGE ON SCHEMA bomi TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.current_user_account_id() TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.is_active_member(uuid) TO bomi_app;
