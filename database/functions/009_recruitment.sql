-- Recruitment helpers. Apply after 0058. These functions do not create workforce records.

CREATE OR REPLACE FUNCTION bomi.current_actor_holds_recruitment_permission(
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
    FROM public.recruitment_permission_grants AS access_grant
    JOIN public.permissions AS permission ON permission.id = access_grant.permission_id
    WHERE access_grant.tenant_id = bomi.current_tenant_id()
      AND access_grant.actor_user_account_id = bomi.current_user_account_id()
      AND permission.code = current_actor_holds_recruitment_permission.permission_code
      AND access_grant.scope_type = current_actor_holds_recruitment_permission.scope_type
      AND access_grant.scope_id = current_actor_holds_recruitment_permission.scope_id
      AND access_grant.status = 'active'
  )
$$;

REVOKE ALL ON FUNCTION bomi.current_actor_holds_recruitment_permission(text, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.current_actor_holds_recruitment_permission(text, text, uuid) TO bomi_app;
