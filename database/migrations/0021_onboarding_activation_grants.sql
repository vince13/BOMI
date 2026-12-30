-- BOMI-IMPL-018: allow activator to bootstrap operational grants at the new business node
-- without business-scoped access.manage_grants (tenant-root activator only).

CREATE OR REPLACE FUNCTION bomi.onboarding_activation_grant_allowed(
  scope_type text,
  scope_id uuid,
  subject_id uuid,
  owner_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = pg_catalog
AS $$
  SELECT
    pg_catalog.current_setting('bomi.onboarding_activation', true) = '1'
    AND subject_id IS NOT NULL
    AND subject_id IS DISTINCT FROM owner_id
    AND owner_id = bomi.current_user_account_id()
    AND subject_id::text = pg_catalog.current_setting('bomi.onboarding_activation_subject', true)
    AND (
      bomi.current_actor_holds_workflow_permission('workflow.approve', 'tenant', NULL)
      OR EXISTS (
        SELECT 1
          FROM public.access_permission_grants AS g
          JOIN public.permissions AS p ON p.id = g.permission_id
         WHERE g.tenant_id = bomi.current_tenant_id()
           AND g.actor_user_account_id = bomi.current_user_account_id()
           AND g.status = 'active'
           AND g.scope_type = 'tenant'
           AND g.scope_id IS NULL
           AND p.code = 'shared.initiate_business_activation'
      )
    )
    AND (
      scope_type = 'tenant'
      OR (
        scope_type = 'business'
        AND scope_id IS NOT NULL
        AND bomi.organisation_scope_exists(bomi.current_tenant_id(), scope_type, scope_id)
      )
    )
$$;

REVOKE ALL ON FUNCTION bomi.onboarding_activation_grant_allowed(text, uuid, uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.onboarding_activation_grant_allowed(text, uuid, uuid, uuid) TO bomi_app;

CREATE OR REPLACE FUNCTION bomi.model_a_starter_self_grant_allowed(
  scope_type text,
  scope_id uuid,
  subject_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = pg_catalog, public
AS $$
  SELECT scope_type = 'business'
    AND scope_id IS NOT NULL
    AND subject_id = bomi.current_user_account_id()
    AND pg_catalog.current_setting('bomi.model_a_starter_grants', true) <> ''
    AND pg_catalog.current_setting('bomi.model_a_starter_grants', true) = scope_id::text
    AND EXISTS (
      SELECT 1
        FROM public.access_permission_grants AS g
        JOIN public.permissions AS p ON p.id = g.permission_id
       WHERE g.tenant_id = bomi.current_tenant_id()
         AND g.actor_user_account_id = bomi.current_user_account_id()
         AND g.status = 'active'
         AND g.scope_type = 'tenant'
         AND g.scope_id IS NULL
         AND p.code = 'shared.initiate_business_activation'
    )
$$;

REVOKE ALL ON FUNCTION bomi.model_a_starter_self_grant_allowed(text, uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.model_a_starter_self_grant_allowed(text, uuid, uuid) TO bomi_app;

CREATE OR REPLACE FUNCTION bomi.grant_write_allowed(
  scope_type text,
  scope_id uuid,
  subject_id uuid,
  root_may_appoint boolean
)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = pg_catalog
AS $$
  SELECT bomi.model_a_starter_self_grant_allowed(scope_type, scope_id, subject_id)
  OR (
    (
      subject_id IS NULL
      OR subject_id IS DISTINCT FROM bomi.current_user_account_id()
    )
    AND (
      bomi.current_actor_holds_grant_administration(scope_type, scope_id)
      OR (
        root_may_appoint
        AND scope_type IS DISTINCT FROM 'tenant'
        AND bomi.current_actor_holds_grant_administration('tenant', NULL)
      )
      OR bomi.onboarding_activation_grant_allowed(
        scope_type,
        scope_id,
        subject_id,
        bomi.current_user_account_id()
      )
    )
  )
$$;

REVOKE ALL ON FUNCTION bomi.grant_write_allowed(text, uuid, uuid, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.grant_write_allowed(text, uuid, uuid, boolean) TO bomi_app;

CREATE OR REPLACE FUNCTION bomi.enforce_grant_administration()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
DECLARE
  permission_code text;
  admin_scope_type text;
  admin_scope_id uuid;
  subject_id uuid;
  owner_id uuid;
  root_may_appoint boolean := false;
BEGIN
  IF TG_TABLE_NAME = 'access_permission_grants' THEN
    SELECT permission.code INTO permission_code
    FROM public.permissions AS permission
    WHERE permission.id = NEW.permission_id;
    IF permission_code IS DISTINCT FROM 'access.manage_grants' THEN
      RAISE EXCEPTION 'permission is outside grant administration' USING ERRCODE = '23514';
    END IF;
    IF CURRENT_USER = 'bomi_app' THEN
      NEW.provisioned_by := NULL;
    END IF;
    IF TG_OP = 'UPDATE' THEN
      IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
         OR NEW.actor_user_account_id IS DISTINCT FROM OLD.actor_user_account_id
         OR NEW.permission_id IS DISTINCT FROM OLD.permission_id
         OR NEW.scope_type IS DISTINCT FROM OLD.scope_type
         OR NEW.scope_id IS DISTINCT FROM OLD.scope_id
         OR NEW.owner_user_account_id IS DISTINCT FROM OLD.owner_user_account_id
         OR NEW.provisioned_by IS DISTINCT FROM OLD.provisioned_by
         OR (OLD.status = 'revoked' AND NEW.status IS DISTINCT FROM 'revoked')
      THEN
        RAISE EXCEPTION 'an access grant cannot be widened' USING ERRCODE = '42501';
      END IF;
    END IF;
    admin_scope_type := NEW.scope_type;
    admin_scope_id := NEW.scope_id;
    subject_id := NEW.actor_user_account_id;
    owner_id := NEW.owner_user_account_id;
    root_may_appoint := true;
  ELSIF TG_TABLE_NAME = 'evidence_permission_grants'
     OR TG_TABLE_NAME = 'workforce_permission_grants'
     OR TG_TABLE_NAME = 'workflow_permission_grants'
     OR TG_TABLE_NAME = 'finance_permission_grants'
     OR TG_TABLE_NAME = 'procurement_permission_grants'
     OR TG_TABLE_NAME = 'inventory_permission_grants'
     OR TG_TABLE_NAME = 'asset_permission_grants'
     OR TG_TABLE_NAME = 'fb_permission_grants'
     OR TG_TABLE_NAME = 'reporting_permission_grants'
     OR TG_TABLE_NAME = 'ai_permission_grants'
     OR TG_TABLE_NAME = 'hospitality_permission_grants'
  THEN
    admin_scope_type := NEW.scope_type;
    admin_scope_id := NEW.scope_id;
    subject_id := NEW.actor_user_account_id;
    owner_id := NEW.owner_user_account_id;
  ELSIF TG_TABLE_NAME = 'module_access_grants' THEN
    admin_scope_type := NEW.scope_type;
    admin_scope_id := NEW.scope_id;
    subject_id := NEW.actor_user_account_id;
    owner_id := NEW.owner_user_account_id;
  ELSIF TG_TABLE_NAME = 'roles' OR TG_TABLE_NAME = 'role_permissions' THEN
    admin_scope_type := 'tenant';
    admin_scope_id := NULL;
    subject_id := NULL;
    owner_id := NULL;
  ELSIF TG_TABLE_NAME = 'authority_limits' THEN
    admin_scope_type := NEW.scope_type;
    admin_scope_id := NEW.scope_id;
    subject_id := NULL;
    owner_id := NULL;
  ELSIF TG_TABLE_NAME = 'organisational_memberships' THEN
    admin_scope_type := NEW.scope_type;
    admin_scope_id := NEW.scope_id;
    subject_id := NULL;
    owner_id := NULL;
  ELSE
    RAISE EXCEPTION 'grant table is not recognised' USING ERRCODE = '23514';
  END IF;

  IF TG_TABLE_NAME = 'role_permissions' OR TG_TABLE_NAME = 'authority_limits' THEN
    SELECT permission.code INTO permission_code
    FROM public.permissions AS permission
    WHERE permission.id = NEW.permission_id;
    IF permission_code = 'access.manage_grants' THEN
      RAISE EXCEPTION 'administrative authority is stored only as an access grant' USING ERRCODE = '23514';
    END IF;
  END IF;

  IF CURRENT_USER <> 'bomi_app' THEN
    IF TG_TABLE_NAME = 'access_permission_grants'
       AND pg_catalog.current_setting('bomi.grant_bootstrap', true) = 'designated'
    THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'grant administration is not granted' USING ERRCODE = '42501';
  END IF;

  IF TG_TABLE_NAME IN ('inventory_permission_grants', 'workforce_permission_grants') THEN
    SELECT permission.code INTO permission_code
    FROM public.permissions AS permission
    WHERE permission.id = NEW.permission_id;
    IF permission_code IN ('inventory.read', 'workforce.read')
       AND admin_scope_type = 'business'
       AND admin_scope_id IS NOT NULL
       AND pg_catalog.current_setting('bomi.model_a_starter_grants', true) <> ''
       AND pg_catalog.current_setting('bomi.model_a_starter_grants', true) = admin_scope_id::text
       AND subject_id = bomi.current_user_account_id()
       AND owner_id = bomi.current_user_account_id()
       AND EXISTS (
         SELECT 1
           FROM public.access_permission_grants AS g
           JOIN public.permissions AS p ON p.id = g.permission_id
          WHERE g.tenant_id = bomi.current_tenant_id()
            AND g.actor_user_account_id = bomi.current_user_account_id()
            AND g.status = 'active'
            AND g.scope_type = 'tenant'
            AND g.scope_id IS NULL
            AND p.code = 'shared.initiate_business_activation'
       )
    THEN
      RETURN NEW;
    END IF;
  END IF;

  IF bomi.onboarding_activation_grant_allowed(admin_scope_type, admin_scope_id, subject_id, owner_id) THEN
    RETURN NEW;
  END IF;

  IF NOT bomi.grant_write_allowed(admin_scope_type, admin_scope_id, subject_id, root_may_appoint) THEN
    RAISE EXCEPTION 'grant administration is not granted' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$$;