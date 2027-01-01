-- BOMI BL01-PROD-001 Remediation (Option A — Forward Migration 0097).
-- Authorises active tenant-root `access.manage_grants` holders (in addition to any explicit
-- tenant-root `shared.initiate_business_activation` holders) to initiate, confirm, audit,
-- and complete Model A and Model B business activations across PostgreSQL RLS and functions.
--
-- Strictly enforces:
--   - Authenticated active tenant membership (`bomi.is_active_member(bomi.current_tenant_id())`).
--   - Exact tenant-root scope (`g.scope_type = 'tenant' AND g.scope_id IS NULL`) and `g.status = 'active'`.
--   - Business-scoped `access.manage_grants`, revoked/inactive grants, ordinary members, and
--     cross-tenant actors remain strictly denied.
--   - No new permission codes; no grant backfills; preserves RLS, FORCE RLS, SECURITY DEFINER
--     safety, explicit schema qualification, and existing audit behaviour.
--   - Does NOT modify or reapply migration 0096.

-- 1. Single authoritative PostgreSQL helper for business-activation initiation authority.
CREATE OR REPLACE FUNCTION bomi.actor_may_initiate_business_activation()
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = pg_catalog
AS $$
  SELECT
    bomi.current_tenant_id() IS NOT NULL
    AND bomi.current_user_account_id() IS NOT NULL
    AND bomi.is_active_member(bomi.current_tenant_id())
    AND EXISTS (
      SELECT 1
        FROM public.access_permission_grants AS g
        JOIN public.permissions AS p ON p.id = g.permission_id
       WHERE g.tenant_id = bomi.current_tenant_id()
         AND g.actor_user_account_id = bomi.current_user_account_id()
         AND g.status = 'active'
         AND g.scope_type = 'tenant'
         AND g.scope_id IS NULL
         AND p.code IN ('access.manage_grants', 'shared.initiate_business_activation')
    );
$$;

-- 2. Align RLS INSERT/UPDATE policies on public.business_activation_requests with Option A.
-- Preserves ENABLE ROW LEVEL SECURITY and FORCE ROW LEVEL SECURITY.
DROP POLICY IF EXISTS business_activation_requests_insert ON public.business_activation_requests;
CREATE POLICY business_activation_requests_insert ON public.business_activation_requests
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(host_tenant_id)
    AND host_tenant_id = bomi.current_tenant_id()
    AND initiator_user_account_id = bomi.current_user_account_id()
    AND bomi.actor_may_initiate_business_activation()
  );

DROP POLICY IF EXISTS business_activation_requests_update ON public.business_activation_requests;
CREATE POLICY business_activation_requests_update ON public.business_activation_requests
  FOR UPDATE TO bomi_app
  USING (
    bomi.is_active_member(host_tenant_id)
    AND host_tenant_id = bomi.current_tenant_id()
    AND (
      initiator_user_account_id = bomi.current_user_account_id()
      OR EXISTS (
        SELECT 1
          FROM public.access_permission_grants AS g
          JOIN public.permissions AS p ON p.id = g.permission_id
         WHERE g.tenant_id = business_activation_requests.host_tenant_id
           AND g.actor_user_account_id = bomi.current_user_account_id()
           AND g.status = 'active'
           AND g.scope_type = 'tenant'
           AND g.scope_id IS NULL
           AND p.code = 'access.manage_grants'
      )
    )
  )
  WITH CHECK (
    bomi.is_active_member(host_tenant_id)
    AND host_tenant_id = bomi.current_tenant_id()
    AND (
      initiator_user_account_id = bomi.current_user_account_id()
      OR EXISTS (
        SELECT 1
          FROM public.access_permission_grants AS g
          JOIN public.permissions AS p ON p.id = g.permission_id
         WHERE g.tenant_id = business_activation_requests.host_tenant_id
           AND g.actor_user_account_id = bomi.current_user_account_id()
           AND g.status = 'active'
           AND g.scope_type = 'tenant'
           AND g.scope_id IS NULL
           AND p.code = 'access.manage_grants'
      )
    )
  );

-- 3. Harden SECURITY DEFINER independent-tenant provisioning with explicit active-member
-- and Option A tenant-root authority verification, explicit schema-qualified object references,
-- and preserved Model B owner bootstrap + audit trail.
CREATE OR REPLACE FUNCTION bomi.provision_independent_tenant_for_initiator(p_legal_name text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_actor uuid;
  v_host_tenant uuid;
  v_new_tenant uuid;
  v_name text;
  v_perm_manage uuid;
  v_perm_wf_read uuid;
  v_perm_wf_submit uuid;
BEGIN
  v_actor := bomi.current_user_account_id();
  v_host_tenant := bomi.current_tenant_id();
  IF v_actor IS NULL OR v_host_tenant IS NULL OR NOT bomi.is_active_member(v_host_tenant) THEN
    RAISE EXCEPTION 'active session tenant and actor are required' USING ERRCODE = '42501';
  END IF;
  IF NOT bomi.actor_may_initiate_business_activation() THEN
    RAISE EXCEPTION 'business activation is not granted' USING ERRCODE = '42501';
  END IF;
  v_name := pg_catalog.btrim(p_legal_name);
  IF v_name IS NULL OR v_name = '' OR pg_catalog.length(v_name) > 200 THEN
    RAISE EXCEPTION 'legal name is required' USING ERRCODE = '23514';
  END IF;

  INSERT INTO public.tenants (legal_name, status)
  VALUES (v_name, 'active')
  RETURNING id INTO v_new_tenant;

  INSERT INTO public.tenant_memberships (tenant_id, user_account_id, status)
  VALUES (v_new_tenant, v_actor, 'active')
  ON CONFLICT (tenant_id, user_account_id) DO UPDATE SET status = 'active';

  SELECT id INTO v_perm_manage FROM public.permissions WHERE code = 'access.manage_grants';
  SELECT id INTO v_perm_wf_read FROM public.permissions WHERE code = 'workflow.read';
  SELECT id INTO v_perm_wf_submit FROM public.permissions WHERE code = 'workflow.submit';

  -- Bootstrap the initiating owner inside the newly created independent tenant so they can
  -- create and submit their first onboarding draft and invite an independent reviewer/admin.
  -- workflow.approve is intentionally NOT granted (no-self-approval preserved).
  PERFORM pg_catalog.set_config('bomi.tenant_id', v_new_tenant::text, true);
  PERFORM pg_catalog.set_config('bomi.grant_bootstrap', 'designated', true);
  PERFORM pg_catalog.set_config('bomi.model_b_bootstrap', v_new_tenant::text, true);
  BEGIN
    IF v_perm_manage IS NOT NULL THEN
      INSERT INTO public.access_permission_grants (
        tenant_id, actor_user_account_id, permission_id, scope_type, scope_id,
        status, owner_user_account_id, provisioned_by
      ) VALUES (
        v_new_tenant, v_actor, v_perm_manage, 'tenant', NULL,
        'active', v_actor, 'model_b_independent_provision'
      );
    END IF;
    IF v_perm_wf_read IS NOT NULL THEN
      INSERT INTO public.workflow_permission_grants (
        tenant_id, actor_user_account_id, permission_id, scope_type, scope_id,
        status, owner_user_account_id
      ) VALUES (
        v_new_tenant, v_actor, v_perm_wf_read, 'tenant', NULL,
        'active', v_actor
      );
    END IF;
    IF v_perm_wf_submit IS NOT NULL THEN
      INSERT INTO public.workflow_permission_grants (
        tenant_id, actor_user_account_id, permission_id, scope_type, scope_id,
        status, owner_user_account_id
      ) VALUES (
        v_new_tenant, v_actor, v_perm_wf_submit, 'tenant', NULL,
        'active', v_actor
      );
    END IF;
    PERFORM pg_catalog.set_config('bomi.model_b_bootstrap', '', true);
    PERFORM pg_catalog.set_config('bomi.grant_bootstrap', '', true);
    PERFORM pg_catalog.set_config('bomi.tenant_id', v_host_tenant::text, true);
  EXCEPTION
    WHEN OTHERS THEN
      PERFORM pg_catalog.set_config('bomi.model_b_bootstrap', '', true);
      PERFORM pg_catalog.set_config('bomi.grant_bootstrap', '', true);
      PERFORM pg_catalog.set_config('bomi.tenant_id', v_host_tenant::text, true);
      RAISE;
  END;

  INSERT INTO public.audit_events (
    tenant_id, actor_user_account_id, action, object_type, object_id, payload
  ) VALUES (
    v_host_tenant,
    v_actor,
    'independent_tenant_provisioned',
    'tenant',
    v_new_tenant,
    pg_catalog.jsonb_build_object('provisioned_tenant_id', v_new_tenant, 'legal_name', v_name)
  );

  RETURN v_new_tenant;
END;
$$;

-- 4. Align Model A starter self-grant path with Option A so tenant-root `access.manage_grants`
-- initiators receive the approved `inventory.read` / `workforce.read` starter grants when
-- completing Model A activation (strictly scoped to the newly activated business).
CREATE OR REPLACE FUNCTION bomi.model_a_starter_self_grant_allowed(
  scope_type text,
  scope_id uuid,
  subject_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = pg_catalog
AS $$
  SELECT scope_type = 'business'
    AND scope_id IS NOT NULL
    AND subject_id = bomi.current_user_account_id()
    AND pg_catalog.current_setting('bomi.model_a_starter_grants', true) <> ''
    AND pg_catalog.current_setting('bomi.model_a_starter_grants', true) = scope_id::text
    AND bomi.actor_may_initiate_business_activation()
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
    IF CURRENT_USER = 'bomi_app' AND TG_OP = 'INSERT' THEN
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
     OR TG_TABLE_NAME = 'construction_permission_grants'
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
    IF TG_TABLE_NAME = 'workflow_permission_grants'
       AND pg_catalog.current_setting('bomi.model_b_bootstrap', true) <> ''
       AND pg_catalog.current_setting('bomi.model_b_bootstrap', true) = NEW.tenant_id::text
       AND NEW.scope_type = 'tenant'
       AND NEW.scope_id IS NULL
    THEN
      SELECT permission.code INTO permission_code
      FROM public.permissions AS permission
      WHERE permission.id = NEW.permission_id;
      IF permission_code IN ('workflow.read', 'workflow.submit') THEN
        RETURN NEW;
      END IF;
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
       AND bomi.actor_may_initiate_business_activation()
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

-- 5. Preserve strict function ACLs (no PUBLIC execute; bomi_app execute only).
REVOKE ALL ON FUNCTION bomi.actor_may_initiate_business_activation() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.actor_may_initiate_business_activation() TO bomi_app;
REVOKE ALL ON FUNCTION bomi.provision_independent_tenant_for_initiator(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.provision_independent_tenant_for_initiator(text) TO bomi_app;
REVOKE ALL ON FUNCTION bomi.model_a_starter_self_grant_allowed(text, uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.model_a_starter_self_grant_allowed(text, uuid, uuid) TO bomi_app;
REVOKE ALL ON FUNCTION bomi.enforce_grant_administration() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.enforce_grant_administration() TO bomi_app;
REVOKE ALL ON FUNCTION bomi.record_business_activation_audit(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.record_business_activation_audit(uuid) TO bomi_app;
