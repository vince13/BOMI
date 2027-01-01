-- BOMI BL-01 & BL-02 local migration (authored for review; NOT applied to hosted).
-- BL-01: Model B independent tenant provisioning bootstraps tenant-root access.manage_grants
--        and workflow.read / workflow.submit for the initiating owner in the new tenant
--        (never workflow.approve, preserving no-self-approval, and never modifying host tenant).
-- BL-02: Post-activation profile columns on legal_entities and businesses,
--        D-3 scoped profile administration authorization (reusing access.manage_grants
--        and shared.manage_organisation without adding new permission codes),
--        tightened RLS UPDATE policies across tenants/legal_entities/businesses/brands/branches/locations,
--        column-level UPDATE privilege on tenants (excluding status — deferred to BL-03),
--        immutability guard on identity/parent/status columns during profile updates,
--        and upgraded field-diff audit recording + scoped audit read policy.
-- Keep database/prisma/schema.prisma in sync with additive columns below.

-- 1. Additive nullable profile columns (safe for existing records).
ALTER TABLE public.legal_entities
  ADD COLUMN IF NOT EXISTS registration_number text,
  ADD COLUMN IF NOT EXISTS jurisdiction text;

ALTER TABLE public.businesses
  ADD COLUMN IF NOT EXISTS profile_summary text,
  ADD COLUMN IF NOT EXISTS contact_email text,
  ADD COLUMN IF NOT EXISTS contact_phone text;

COMMENT ON COLUMN public.legal_entities.registration_number IS
  'Optional official company / legal registration identifier owned by the legal entity.';
COMMENT ON COLUMN public.legal_entities.jurisdiction IS
  'Optional registration jurisdiction (country / state) owned by the legal entity.';
COMMENT ON COLUMN public.businesses.profile_summary IS
  'Optional internal operational description of the business. Distinct from customer-facing storefront copy.';
COMMENT ON COLUMN public.businesses.contact_email IS
  'Optional internal operational contact email for the business. Distinct from storefront public contact.';
COMMENT ON COLUMN public.businesses.contact_phone IS
  'Optional internal operational contact phone for the business. Distinct from storefront public contact.';

-- 2. BL-01 Model B independent tenant provisioning bootstrap support.
-- Narrowly permits SECURITY DEFINER provisioning to grant workflow.read and workflow.submit
-- (never workflow.approve) to the initiating owner in a brand-new Model B tenant.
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

-- Align onboarding activation grant allowance with assertMayActivateOnboarding():
-- tenant-root access.manage_grants holders (including Model B independent-tenant owners
-- who deliberately do not hold workflow.approve) may write activation bootstrap grants
-- for a distinct bootstrap subject during an active onboarding activation transaction.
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
      OR bomi.current_actor_holds_grant_administration('tenant', NULL)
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
  IF v_actor IS NULL OR v_host_tenant IS NULL THEN
    RAISE EXCEPTION 'session tenant and actor are required' USING ERRCODE = '42501';
  END IF;
  IF NOT bomi.actor_may_initiate_business_activation() THEN
    RAISE EXCEPTION 'business activation is not granted' USING ERRCODE = '42501';
  END IF;
  v_name := btrim(p_legal_name);
  IF v_name = '' OR length(v_name) > 200 THEN
    RAISE EXCEPTION 'legal name is required' USING ERRCODE = '23514';
  END IF;

  INSERT INTO tenants (legal_name, status) VALUES (v_name, 'active') RETURNING id INTO v_new_tenant;

  INSERT INTO tenant_memberships (tenant_id, user_account_id, status)
  VALUES (v_new_tenant, v_actor, 'active')
  ON CONFLICT (tenant_id, user_account_id) DO UPDATE SET status = 'active';

  SELECT id INTO v_perm_manage FROM permissions WHERE code = 'access.manage_grants';
  SELECT id INTO v_perm_wf_read FROM permissions WHERE code = 'workflow.read';
  SELECT id INTO v_perm_wf_submit FROM permissions WHERE code = 'workflow.submit';

  -- Bootstrap the initiating owner inside the newly created independent tenant so they can
  -- create and submit their first onboarding draft and invite an independent reviewer/admin.
  -- workflow.approve is intentionally NOT granted (no-self-approval preserved).
  PERFORM pg_catalog.set_config('bomi.tenant_id', v_new_tenant::text, true);
  PERFORM pg_catalog.set_config('bomi.grant_bootstrap', 'designated', true);
  PERFORM pg_catalog.set_config('bomi.model_b_bootstrap', v_new_tenant::text, true);
  BEGIN
    IF v_perm_manage IS NOT NULL THEN
      INSERT INTO access_permission_grants (
        tenant_id, actor_user_account_id, permission_id, scope_type, scope_id,
        status, owner_user_account_id, provisioned_by
      ) VALUES (
        v_new_tenant, v_actor, v_perm_manage, 'tenant', NULL,
        'active', v_actor, 'model_b_independent_provision'
      );
    END IF;
    IF v_perm_wf_read IS NOT NULL THEN
      INSERT INTO workflow_permission_grants (
        tenant_id, actor_user_account_id, permission_id, scope_type, scope_id,
        status, owner_user_account_id
      ) VALUES (
        v_new_tenant, v_actor, v_perm_wf_read, 'tenant', NULL,
        'active', v_actor
      );
    END IF;
    IF v_perm_wf_submit IS NOT NULL THEN
      INSERT INTO workflow_permission_grants (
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

  INSERT INTO audit_events (tenant_id, actor_user_account_id, action, object_type, object_id, payload)
  VALUES (
    v_host_tenant,
    v_actor,
    'independent_tenant_provisioned',
    'tenant',
    v_new_tenant,
    jsonb_build_object('provisioned_tenant_id', v_new_tenant, 'legal_name', v_name)
  );

  RETURN v_new_tenant;
END;
$$;

-- 3. BL-02 Scoped profile administration authorization (D-3: reuses existing catalogue codes).
-- Tenant profile: tenant-root authority only.
-- Legal entity profile: tenant-root or exact legal_entity authority.
-- Business profile: tenant-root or exact business authority (plus operating-business match).
-- Brand / branch / location: tenant-root, owning business, or exact node authority (plus operating-business match).
CREATE OR REPLACE FUNCTION bomi.current_actor_may_manage_organisation_profile(
  target_scope_type text,
  target_scope_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = pg_catalog
AS $$
  SELECT
    bomi.current_tenant_id() IS NOT NULL
    AND bomi.current_user_account_id() IS NOT NULL
    AND bomi.is_active_member(bomi.current_tenant_id())
    AND (
      target_scope_type IN ('tenant', 'legal_entity')
      OR NULLIF(pg_catalog.btrim(pg_catalog.current_setting('bomi.operating_business_id', true)), '') IS NULL
      OR bomi.scope_within_operating_business(target_scope_type, target_scope_id)
    )
    AND EXISTS (
      SELECT 1
      FROM public.access_permission_grants AS g
      JOIN public.permissions AS p ON p.id = g.permission_id
      WHERE g.tenant_id = bomi.current_tenant_id()
        AND g.actor_user_account_id = bomi.current_user_account_id()
        AND p.code IN ('access.manage_grants', 'shared.manage_organisation')
        AND g.status = 'active'
        AND bomi.permission_grant_eligible_at_scope(
          p.code,
          p.duty_scope,
          g.scope_type,
          g.scope_id
        )
        AND (
          (g.scope_type = 'tenant' AND g.scope_id IS NULL)
          OR (
            target_scope_type <> 'tenant'
            AND g.scope_type = target_scope_type
            AND g.scope_id IS NOT DISTINCT FROM target_scope_id
          )
          OR (
            target_scope_type IN ('brand', 'branch', 'location')
            AND g.scope_type = 'business'
            AND g.scope_id = bomi.scope_business_id(
              bomi.current_tenant_id(),
              target_scope_type,
              target_scope_id
            )
          )
        )
    )
$$;

-- 4. BL-02 Column-level UPDATE grant on tenants (excludes status; status lifecycle is BL-03)
-- and strict RLS UPDATE policies across tenants and all organisation hierarchy tables.
GRANT UPDATE (legal_name, display_time_zone, display_time_zone_label, updated_at)
  ON public.tenants TO bomi_app;

DROP POLICY IF EXISTS tenants_admin_update ON public.tenants;
CREATE POLICY tenants_admin_update ON public.tenants
  FOR UPDATE TO bomi_app
  USING (
    bomi.is_active_member(id)
    AND id = bomi.current_tenant_id()
    AND bomi.current_actor_may_manage_organisation_profile('tenant', NULL)
  )
  WITH CHECK (
    bomi.is_active_member(id)
    AND id = bomi.current_tenant_id()
    AND bomi.current_actor_may_manage_organisation_profile('tenant', NULL)
  );

DROP POLICY IF EXISTS legal_entities_update ON public.legal_entities;
CREATE POLICY legal_entities_update ON public.legal_entities
  FOR UPDATE TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_may_manage_organisation_profile('legal_entity', id)
  )
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_may_manage_organisation_profile('legal_entity', id)
  );

DROP POLICY IF EXISTS businesses_update ON public.businesses;
CREATE POLICY businesses_update ON public.businesses
  FOR UPDATE TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_may_manage_organisation_profile('business', id)
  )
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_may_manage_organisation_profile('business', id)
  );

DROP POLICY IF EXISTS brands_update ON public.brands;
CREATE POLICY brands_update ON public.brands
  FOR UPDATE TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_may_manage_organisation_profile('brand', id)
  )
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_may_manage_organisation_profile('brand', id)
  );

DROP POLICY IF EXISTS branches_update ON public.branches;
CREATE POLICY branches_update ON public.branches
  FOR UPDATE TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_may_manage_organisation_profile('branch', id)
  )
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_may_manage_organisation_profile('branch', id)
  );

DROP POLICY IF EXISTS locations_update ON public.locations;
CREATE POLICY locations_update ON public.locations
  FOR UPDATE TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_may_manage_organisation_profile('location', id)
  )
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_may_manage_organisation_profile('location', id)
  );

-- 5. BL-02 Immutability & updated_at trigger on profile updates by bomi_app.
-- Prevents altering primary keys, tenant ownership, parent hierarchy links, or lifecycle status
-- through profile updates (lifecycle status changes belong strictly to BL-03).
CREATE OR REPLACE FUNCTION bomi.enforce_organisation_profile_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  IF CURRENT_USER <> 'bomi_app' THEN
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.created_at IS DISTINCT FROM OLD.created_at
     OR NEW.status IS DISTINCT FROM OLD.status
  THEN
    RAISE EXCEPTION 'immutable organisation identity or status column cannot be modified'
      USING ERRCODE = '42501';
  END IF;

  IF TG_TABLE_NAME <> 'tenants' THEN
    IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id THEN
      RAISE EXCEPTION 'tenant ownership cannot be modified' USING ERRCODE = '42501';
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'businesses' THEN
    IF NEW.legal_entity_id IS DISTINCT FROM OLD.legal_entity_id THEN
      RAISE EXCEPTION 'business legal_entity_id cannot be modified' USING ERRCODE = '42501';
    END IF;
  ELSIF TG_TABLE_NAME = 'brands' THEN
    IF NEW.business_id IS DISTINCT FROM OLD.business_id THEN
      RAISE EXCEPTION 'brand business_id cannot be modified' USING ERRCODE = '42501';
    END IF;
  ELSIF TG_TABLE_NAME = 'branches' THEN
    IF NEW.business_id IS DISTINCT FROM OLD.business_id
       OR NEW.brand_id IS DISTINCT FROM OLD.brand_id THEN
      RAISE EXCEPTION 'branch parent hierarchy cannot be modified' USING ERRCODE = '42501';
    END IF;
  ELSIF TG_TABLE_NAME = 'locations' THEN
    IF NEW.branch_id IS DISTINCT FROM OLD.branch_id THEN
      RAISE EXCEPTION 'location branch_id cannot be modified' USING ERRCODE = '42501';
    END IF;
  END IF;

  NEW.updated_at := pg_catalog.now();
  RETURN NEW;
END
$$;

DROP TRIGGER IF EXISTS tenants_profile_update_guard ON public.tenants;
CREATE TRIGGER tenants_profile_update_guard
  BEFORE UPDATE ON public.tenants
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_organisation_profile_update();

DROP TRIGGER IF EXISTS legal_entities_profile_update_guard ON public.legal_entities;
CREATE TRIGGER legal_entities_profile_update_guard
  BEFORE UPDATE ON public.legal_entities
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_organisation_profile_update();

DROP TRIGGER IF EXISTS businesses_profile_update_guard ON public.businesses;
CREATE TRIGGER businesses_profile_update_guard
  BEFORE UPDATE ON public.businesses
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_organisation_profile_update();

DROP TRIGGER IF EXISTS brands_profile_update_guard ON public.brands;
CREATE TRIGGER brands_profile_update_guard
  BEFORE UPDATE ON public.brands
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_organisation_profile_update();

DROP TRIGGER IF EXISTS branches_profile_update_guard ON public.branches;
CREATE TRIGGER branches_profile_update_guard
  BEFORE UPDATE ON public.branches
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_organisation_profile_update();

DROP TRIGGER IF EXISTS locations_profile_update_guard ON public.locations;
CREATE TRIGGER locations_profile_update_guard
  BEFORE UPDATE ON public.locations
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_organisation_profile_update();

-- 6. Upgrade bomi.record_organisation_change() to handle tenants (id = tenant_id) and record
-- previous_values + changed_fields on UPDATE, while preserving previous_status for CI-03.
CREATE OR REPLACE FUNCTION bomi.record_organisation_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  new_json jsonb := pg_catalog.to_jsonb(NEW);
  old_json jsonb;
  audit_payload jsonb := new_json;
  target_tenant_id uuid;
  prev_map jsonb := '{}'::jsonb;
  changed_keys jsonb := '[]'::jsonb;
  k text;
BEGIN
  IF TG_TABLE_NAME = 'tenants' THEN
    target_tenant_id := NEW.id;
  ELSE
    target_tenant_id := (new_json ->> 'tenant_id')::uuid;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    old_json := pg_catalog.to_jsonb(OLD);
    IF old_json ? 'status' THEN
      audit_payload := audit_payload
        || pg_catalog.jsonb_build_object('previous_status', old_json ->> 'status');
    END IF;
    FOR k IN SELECT pg_catalog.jsonb_object_keys(new_json) LOOP
      IF k <> 'updated_at' AND (old_json -> k) IS DISTINCT FROM (new_json -> k) THEN
        prev_map := prev_map || pg_catalog.jsonb_build_object(k, old_json -> k);
        changed_keys := changed_keys || pg_catalog.to_jsonb(k);
      END IF;
    END LOOP;
    audit_payload := audit_payload || pg_catalog.jsonb_build_object(
      'previous_values', prev_map,
      'changed_fields', changed_keys
    );
  END IF;

  PERFORM bomi.append_audit_event(
    target_tenant_id,
    pg_catalog.lower(TG_OP),
    TG_TABLE_NAME,
    NEW.id,
    audit_payload
  );
  RETURN NEW;
END
$$;

DROP TRIGGER IF EXISTS tenants_audit ON public.tenants;
CREATE TRIGGER tenants_audit
  AFTER UPDATE ON public.tenants
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

-- 7. Scoped profile audit read policy for authorised profile administrators
-- (matches CI-03 pattern without broadening general audit.read).
DROP POLICY IF EXISTS audit_events_organisation_profile_admin_select ON public.audit_events;
CREATE POLICY audit_events_organisation_profile_admin_select ON public.audit_events
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND object_type IN ('tenants', 'legal_entities', 'businesses', 'brands', 'branches', 'locations')
    AND (
      (
        object_type = 'tenants'
        AND bomi.current_actor_may_manage_organisation_profile('tenant', NULL)
      )
      OR (
        object_type = 'legal_entities'
        AND bomi.current_actor_may_manage_organisation_profile('legal_entity', object_id)
      )
      OR (
        object_type = 'businesses'
        AND bomi.current_actor_may_manage_organisation_profile('business', object_id)
      )
      OR (
        object_type = 'brands'
        AND bomi.current_actor_may_manage_organisation_profile('brand', object_id)
      )
      OR (
        object_type = 'branches'
        AND bomi.current_actor_may_manage_organisation_profile('branch', object_id)
      )
      OR (
        object_type = 'locations'
        AND bomi.current_actor_may_manage_organisation_profile('location', object_id)
      )
    )
  );

REVOKE ALL ON FUNCTION bomi.current_actor_may_manage_organisation_profile(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.current_actor_may_manage_organisation_profile(text, uuid) TO bomi_app;
REVOKE ALL ON FUNCTION bomi.enforce_organisation_profile_update() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.enforce_organisation_profile_update() TO bomi_app;
REVOKE ALL ON FUNCTION bomi.enforce_grant_administration() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.enforce_grant_administration() TO bomi_app;
REVOKE ALL ON FUNCTION bomi.onboarding_activation_grant_allowed(text, uuid, uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.onboarding_activation_grant_allowed(text, uuid, uuid, uuid) TO bomi_app;
REVOKE ALL ON FUNCTION bomi.provision_independent_tenant_for_initiator(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.provision_independent_tenant_for_initiator(text) TO bomi_app;
REVOKE ALL ON FUNCTION bomi.record_organisation_change() FROM PUBLIC, bomi_app;
