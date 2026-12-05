-- BOMI-IMPL-005 grant administration.
-- access.manage_grants is required at the exact scope being administered.
-- The provisioning role designates an administrator. The request role cannot.

INSERT INTO permissions (id, code, name, duty_scope, description) VALUES
  ('11111111-1111-4111-8111-111111111121', 'access.manage_grants', 'Administer grants', 'shared', 'Create, revoke, or appoint grant administration at one exact scope. A grant at one node does not cover another node. Tenant-root authority is a separate scope.');

CREATE TABLE access_permission_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  actor_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  permission_id uuid NOT NULL REFERENCES permissions (id),
  scope_type text NOT NULL CHECK (scope_type IN ('tenant', 'legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid,
  status text NOT NULL CHECK (status IN ('active', 'revoked')),
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  provisioned_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (scope_type = 'tenant' AND scope_id IS NULL)
    OR (scope_type <> 'tenant' AND scope_id IS NOT NULL)
  )
);

COMMENT ON TABLE access_permission_grants IS
  'Assigns access.manage_grants to one actor at one exact scope. Tenant root does not follow from a business, branch, or location grant. The row does not grant evidence, workforce, workflow, or module permissions.';

CREATE UNIQUE INDEX access_permission_grants_one_active
  ON access_permission_grants (
    tenant_id,
    actor_user_account_id,
    permission_id,
    scope_type,
    (COALESCE(scope_id, '00000000-0000-0000-0000-000000000000'::uuid))
  )
  WHERE status = 'active';

CREATE INDEX access_permission_grants_tenant_idx
  ON access_permission_grants (tenant_id, actor_user_account_id);

CREATE OR REPLACE FUNCTION bomi.current_actor_holds_grant_administration(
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
    FROM public.access_permission_grants AS access_grant
    JOIN public.permissions AS permission ON permission.id = access_grant.permission_id
    WHERE access_grant.tenant_id = bomi.current_tenant_id()
      AND access_grant.actor_user_account_id = bomi.current_user_account_id()
      AND permission.code = 'access.manage_grants'
      AND access_grant.scope_type = current_actor_holds_grant_administration.scope_type
      AND access_grant.scope_id IS NOT DISTINCT FROM current_actor_holds_grant_administration.scope_id
      AND access_grant.status = 'active'
  )
$$;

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
  SELECT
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
    )
$$;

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
  ELSIF TG_TABLE_NAME = 'module_access_grants' THEN
    admin_scope_type := NEW.scope_type;
    admin_scope_id := NEW.scope_id;
    subject_id := NEW.actor_user_account_id;
  ELSIF TG_TABLE_NAME = 'roles' OR TG_TABLE_NAME = 'role_permissions' THEN
    admin_scope_type := 'tenant';
    admin_scope_id := NULL;
    subject_id := NULL;
  ELSIF TG_TABLE_NAME = 'authority_limits' THEN
    admin_scope_type := NEW.scope_type;
    admin_scope_id := NEW.scope_id;
    subject_id := NULL;
  ELSIF TG_TABLE_NAME = 'organisational_memberships' THEN
    admin_scope_type := NEW.scope_type;
    admin_scope_id := NEW.scope_id;
    subject_id := NULL;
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

  IF NOT bomi.grant_write_allowed(admin_scope_type, admin_scope_id, subject_id, root_may_appoint) THEN
    RAISE EXCEPTION 'grant administration is not granted' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION bomi.bootstrap_grant_administrator(
  target_tenant uuid,
  administrator uuid,
  scope_type text,
  scope_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
DECLARE
  created_id uuid;
BEGIN
  IF CURRENT_USER = 'bomi_app' THEN
    RAISE EXCEPTION 'grant administrator bootstrap is a provisioning operation' USING ERRCODE = '42501';
  END IF;
  IF NOT bomi.account_is_active_member(target_tenant, administrator) THEN
    RAISE EXCEPTION 'grant administrator is not an active member of the tenant' USING ERRCODE = '23514';
  END IF;
  PERFORM pg_catalog.set_config('bomi.tenant_id', target_tenant::text, true);
  IF NOT bomi.organisation_scope_exists(target_tenant, scope_type, scope_id) THEN
    RAISE EXCEPTION 'bootstrap scope is outside the tenant' USING ERRCODE = '23514';
  END IF;
  PERFORM pg_catalog.set_config('bomi.grant_bootstrap', 'designated', true);
  BEGIN
    INSERT INTO public.access_permission_grants (
      tenant_id,
      actor_user_account_id,
      permission_id,
      scope_type,
      scope_id,
      status,
      owner_user_account_id,
      provisioned_by
    ) VALUES (
      target_tenant,
      administrator,
      '11111111-1111-4111-8111-111111111121',
      scope_type,
      scope_id,
      'active',
      administrator,
      session_user
    )
    RETURNING id INTO created_id;
    PERFORM pg_catalog.set_config('bomi.grant_bootstrap', '', true);
  EXCEPTION
    WHEN OTHERS THEN
      PERFORM pg_catalog.set_config('bomi.grant_bootstrap', '', true);
      RAISE;
  END;
  RETURN created_id;
END
$$;

REVOKE ALL ON FUNCTION bomi.current_actor_holds_grant_administration(text, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.grant_write_allowed(text, uuid, uuid, boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.enforce_grant_administration() FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.bootstrap_grant_administrator(uuid, uuid, text, uuid) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION bomi.current_actor_holds_grant_administration(text, uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.grant_write_allowed(text, uuid, uuid, boolean) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.enforce_grant_administration() TO bomi_app;

CREATE TRIGGER evidence_permission_grants_administration
  BEFORE INSERT OR UPDATE ON evidence_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_grant_administration();

CREATE TRIGGER workforce_permission_grants_administration
  BEFORE INSERT OR UPDATE ON workforce_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_grant_administration();

CREATE TRIGGER workflow_permission_grants_administration
  BEFORE INSERT OR UPDATE ON workflow_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_grant_administration();

CREATE TRIGGER module_access_grants_administration
  BEFORE INSERT OR UPDATE ON module_access_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_grant_administration();

CREATE TRIGGER roles_administration
  BEFORE INSERT OR UPDATE ON roles
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_grant_administration();

CREATE TRIGGER role_permissions_administration
  BEFORE INSERT OR UPDATE ON role_permissions
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_grant_administration();

CREATE TRIGGER authority_limits_administration
  BEFORE INSERT OR UPDATE ON authority_limits
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_grant_administration();

CREATE TRIGGER organisational_memberships_administration
  BEFORE INSERT OR UPDATE ON organisational_memberships
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_grant_administration();

CREATE TRIGGER access_permission_grants_owner
  BEFORE INSERT OR UPDATE ON access_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();

CREATE TRIGGER access_permission_grants_scope
  BEFORE INSERT OR UPDATE ON access_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();

CREATE TRIGGER access_permission_grants_administration
  BEFORE INSERT OR UPDATE ON access_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_grant_administration();

CREATE TRIGGER access_permission_grants_audit
  AFTER INSERT OR UPDATE ON access_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();
