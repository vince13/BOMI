-- BL-03: Business & Tenant Lifecycle Management
--
-- Scope (per Owner Authorisation):
--   - Operating business (public.businesses.status):
--       active <-> suspended, active -> archived, suspended -> archived.
--       archived is terminal.
--   - Tenant (public.tenants.status):
--       active <-> suspended (reversible, non-destructive).
--   - Legal entity (public.legal_entities.status):
--       No new legal entity lifecycle or APIs. Existing protection against bomi_app status
--       mutations is preserved, and archiving a legal entity while non-archived child
--       businesses exist is blocked by trigger.
--
-- Security model:
--   - Reuses existing tenant-root authority (active tenant-root access.manage_grants or
--     tenant-root shared.manage_organisation). Zero new permission codes; zero backfills.
--   - Preserves BL-02 column/trigger immutability: bomi_app cannot directly UPDATE
--     tenants.status or businesses.status; all authorised transitions run through locked,
--     audited SECURITY DEFINER functions in schema bomi.
--   - Non-destructive public availability: storefronts, recruitment openings, grants, and
--     historical records remain intact; parent hierarchy status gates public storefront,
--     public recruitment, and background worker claims.
--   - Idempotent: safe to re-apply cleanly on PostgreSQL 16 and 17.

-- 1. Expand public.businesses.status CHECK constraint to allow 'suspended' alongside
--    'active' and 'archived' (idempotent dynamic drop + named constraint).
DO $$
DECLARE
  v_constraint_name text;
BEGIN
  FOR v_constraint_name IN
    SELECT c.conname
    FROM pg_catalog.pg_constraint AS c
    JOIN pg_catalog.pg_class AS r ON r.oid = c.conrelid
    JOIN pg_catalog.pg_namespace AS n ON n.oid = r.relnamespace
    WHERE n.nspname = 'public'
      AND r.relname = 'businesses'
      AND c.contype = 'c'
      AND pg_catalog.pg_get_constraintdef(c.oid) ~* '\mstatus\M'
  LOOP
    EXECUTE pg_catalog.format(
      'ALTER TABLE public.businesses DROP CONSTRAINT %I',
      v_constraint_name
    );
  END LOOP;

  ALTER TABLE public.businesses
    ADD CONSTRAINT businesses_status_check
    CHECK (status IN ('active', 'suspended', 'archived'));
END;
$$;

-- 2. Tenant-root lifecycle authority helpers (strictly tenant-root, active membership,
--    active grant; never satisfied by business-scoped, legal-entity-scoped, revoked, or
--    cross-tenant grants).
CREATE OR REPLACE FUNCTION bomi.user_has_tenant_root_lifecycle_authority(
  target_tenant_id uuid,
  target_user_account_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT
    target_tenant_id IS NOT NULL
    AND target_user_account_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.tenant_memberships AS m
      WHERE m.tenant_id = target_tenant_id
        AND m.user_account_id = target_user_account_id
        AND m.status = 'active'
    )
    AND EXISTS (
      SELECT 1
      FROM public.access_permission_grants AS g
      JOIN public.permissions AS p ON p.id = g.permission_id
      WHERE g.tenant_id = target_tenant_id
        AND g.actor_user_account_id = target_user_account_id
        AND g.status = 'active'
        AND g.scope_type = 'tenant'
        AND g.scope_id IS NULL
        AND p.code IN ('access.manage_grants', 'shared.manage_organisation')
    );
$$;

CREATE OR REPLACE FUNCTION bomi.current_actor_may_manage_lifecycle()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT
    bomi.current_tenant_id() IS NOT NULL
    AND bomi.current_user_account_id() IS NOT NULL
    AND bomi.user_has_tenant_root_lifecycle_authority(
      bomi.current_tenant_id(),
      bomi.current_user_account_id()
    );
$$;

-- 3. Update bomi.authorised_tenant_labels so authenticated tenant-root administrators can
--    discover their suspended tenant in order to sign in and reactivate it through the
--    allow-listed recovery flow without direct SQL intervention. Ordinary members and
--    business-scoped administrators only see active tenants.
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
    AND (
      t.status = 'active'
      OR (
        t.status = 'suspended'
        AND bomi.user_has_tenant_root_lifecycle_authority(t.id, p_user_account_id)
      )
    )
  ORDER BY t.legal_name ASC, t.id ASC
$$;

-- 4. Parent hierarchy availability helper for public storefronts, public recruitment, and
--    background workers. Non-destructive: checks owning business and tenant status without
--    mutating storefront publication_state or recruitment opening status.
CREATE OR REPLACE FUNCTION bomi.storefront_hierarchy_active(target_storefront uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.commerce_storefronts AS s
    JOIN public.businesses AS b
      ON b.tenant_id = s.tenant_id
     AND b.id = s.business_id
    JOIN public.tenants AS t
      ON t.id = s.tenant_id
    WHERE s.id = target_storefront
      AND b.status = 'active'
      AND t.status = 'active'
  );
$$;

-- 4b. Definer helper used by background worker claim functions so they can enforce
--     tenant/business lifecycle availability without direct table privileges being
--     broadened for the notification or AI worker owner roles.
CREATE OR REPLACE FUNCTION bomi.organisation_lifecycle_scope_active(
  target_tenant_id uuid,
  target_scope_type text,
  target_scope_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.tenants AS t
    WHERE t.id = target_tenant_id
      AND t.status = 'active'
      AND (
        target_scope_type IN ('tenant', 'legal_entity')
        OR EXISTS (
          SELECT 1
          FROM public.businesses AS b
          WHERE b.tenant_id = t.id
            AND b.id = bomi.scope_business_id(t.id, target_scope_type, target_scope_id)
            AND b.status = 'active'
        )
      )
  );
$$;

-- 5. Strengthen bomi.enforce_organisation_profile_update() trigger:
--    - Enforces terminal archived business status (23514) for ALL callers.
--    - Preserves legal entity integrity: blocks archiving a legal entity while any child
--      business is non-archived (23514).
--    - Preserves BL-02 protection: bomi_app still cannot directly UPDATE status, identity,
--      tenant_id, or parent hierarchy columns on any organisation table (42501).
CREATE OR REPLACE FUNCTION bomi.enforce_organisation_profile_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  IF TG_TABLE_NAME = 'businesses'
     AND OLD.status = 'archived'
     AND NEW.status IS DISTINCT FROM OLD.status
  THEN
    RAISE EXCEPTION 'archived business status is terminal'
      USING ERRCODE = '23514';
  END IF;

  IF TG_TABLE_NAME = 'legal_entities'
     AND NEW.status = 'archived'
     AND OLD.status IS DISTINCT FROM NEW.status
  THEN
    IF EXISTS (
      SELECT 1
      FROM public.businesses AS b
      WHERE b.tenant_id = OLD.tenant_id
        AND b.legal_entity_id = OLD.id
        AND b.status <> 'archived'
    ) THEN
      RAISE EXCEPTION 'legal entity cannot be archived while non-archived operating businesses remain'
        USING ERRCODE = '23514';
    END IF;
  END IF;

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

-- 6. Hardened SECURITY DEFINER lifecycle transition functions.
--    Only callable by an authenticated tenant-root administrator for the active session
--    tenant. Business archived state is terminal. All transitions are locked (FOR UPDATE)
--    and audited with actor, previous status, next status, and optional reason.
CREATE OR REPLACE FUNCTION bomi.transition_business_lifecycle_status(
  target_business_id uuid,
  next_status text,
  transition_reason text DEFAULT NULL
)
RETURNS TABLE (
  business_id uuid,
  status text,
  previous_status text,
  already_applied boolean,
  actor_user_account_id uuid,
  changed_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  v_tenant_id uuid := bomi.current_tenant_id();
  v_actor_id uuid := bomi.current_user_account_id();
  v_tenant_status text;
  v_current_status text;
  v_business_name text;
  v_reason text;
  v_now timestamptz := pg_catalog.now();
BEGIN
  IF v_tenant_id IS NULL OR v_actor_id IS NULL OR NOT bomi.current_actor_may_manage_lifecycle() THEN
    RAISE EXCEPTION 'tenant-root administrator authority is required for business lifecycle transitions'
      USING ERRCODE = '42501';
  END IF;

  IF next_status IS NULL OR next_status NOT IN ('active', 'suspended', 'archived') THEN
    RAISE EXCEPTION 'invalid business lifecycle status'
      USING ERRCODE = '22023';
  END IF;

  SELECT t.status
    INTO v_tenant_status
    FROM public.tenants AS t
   WHERE t.id = v_tenant_id;

  IF v_tenant_status IS NULL THEN
    RAISE EXCEPTION 'tenant not found'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_tenant_status <> 'active' THEN
    RAISE EXCEPTION 'tenant is suspended; reactivate the organisation before changing business lifecycle status'
      USING ERRCODE = '42501';
  END IF;

  SELECT b.status, b.name
    INTO v_current_status, v_business_name
    FROM public.businesses AS b
   WHERE b.id = target_business_id
     AND b.tenant_id = v_tenant_id
   FOR UPDATE;

  IF v_current_status IS NULL THEN
    RAISE EXCEPTION 'business not found in active tenant'
      USING ERRCODE = 'P0002';
  END IF;

  v_reason := NULLIF(pg_catalog.btrim(COALESCE(transition_reason, '')), '');

  IF v_current_status = next_status THEN
    business_id := target_business_id;
    status := v_current_status;
    previous_status := v_current_status;
    already_applied := true;
    actor_user_account_id := v_actor_id;
    changed_at := v_now;
    RETURN NEXT;
    RETURN;
  END IF;

  IF v_current_status = 'archived' THEN
    RAISE EXCEPTION 'archived business status is terminal'
      USING ERRCODE = '23514';
  END IF;

  UPDATE public.businesses AS b
     SET status = next_status,
         updated_at = v_now
   WHERE b.id = target_business_id
     AND b.tenant_id = v_tenant_id;

  PERFORM bomi.append_audit_event(
    v_tenant_id,
    'business_lifecycle_status_changed',
    'businesses',
    target_business_id,
    pg_catalog.jsonb_build_object(
      'business_id', target_business_id,
      'business_name', v_business_name,
      'previous_status', v_current_status,
      'status', next_status,
      'changed_fields', pg_catalog.jsonb_build_array('status'),
      'previous_values', pg_catalog.jsonb_build_object('status', v_current_status),
      'reason', v_reason
    )
  );

  business_id := target_business_id;
  status := next_status;
  previous_status := v_current_status;
  already_applied := false;
  actor_user_account_id := v_actor_id;
  changed_at := v_now;
  RETURN NEXT;
END;
$$;

CREATE OR REPLACE FUNCTION bomi.transition_tenant_lifecycle_status(
  next_status text,
  transition_reason text DEFAULT NULL
)
RETURNS TABLE (
  tenant_id uuid,
  status text,
  previous_status text,
  already_applied boolean,
  actor_user_account_id uuid,
  changed_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  v_tenant_id uuid := bomi.current_tenant_id();
  v_actor_id uuid := bomi.current_user_account_id();
  v_current_status text;
  v_legal_name text;
  v_reason text;
  v_now timestamptz := pg_catalog.now();
BEGIN
  IF v_tenant_id IS NULL OR v_actor_id IS NULL OR NOT bomi.current_actor_may_manage_lifecycle() THEN
    RAISE EXCEPTION 'tenant-root administrator authority is required for tenant lifecycle transitions'
      USING ERRCODE = '42501';
  END IF;

  IF next_status IS NULL OR next_status NOT IN ('active', 'suspended') THEN
    RAISE EXCEPTION 'invalid tenant lifecycle status'
      USING ERRCODE = '22023';
  END IF;

  SELECT t.status, t.legal_name
    INTO v_current_status, v_legal_name
    FROM public.tenants AS t
   WHERE t.id = v_tenant_id
   FOR UPDATE;

  IF v_current_status IS NULL THEN
    RAISE EXCEPTION 'tenant not found'
      USING ERRCODE = 'P0002';
  END IF;

  v_reason := NULLIF(pg_catalog.btrim(COALESCE(transition_reason, '')), '');

  IF v_current_status = next_status THEN
    tenant_id := v_tenant_id;
    status := v_current_status;
    previous_status := v_current_status;
    already_applied := true;
    actor_user_account_id := v_actor_id;
    changed_at := v_now;
    RETURN NEXT;
    RETURN;
  END IF;

  UPDATE public.tenants AS t
     SET status = next_status,
         updated_at = v_now
   WHERE t.id = v_tenant_id;

  PERFORM bomi.append_audit_event(
    v_tenant_id,
    'tenant_lifecycle_status_changed',
    'tenants',
    v_tenant_id,
    pg_catalog.jsonb_build_object(
      'tenant_id', v_tenant_id,
      'legal_name', v_legal_name,
      'previous_status', v_current_status,
      'status', next_status,
      'changed_fields', pg_catalog.jsonb_build_array('status'),
      'previous_values', pg_catalog.jsonb_build_object('status', v_current_status),
      'reason', v_reason
    )
  );

  tenant_id := v_tenant_id;
  status := next_status;
  previous_status := v_current_status;
  already_applied := false;
  actor_user_account_id := v_actor_id;
  changed_at := v_now;
  RETURN NEXT;
END;
$$;

-- 6b. Read-only impact-preview aggregate count helpers (SECURITY DEFINER, strictly
--     tenant-root admin only, current session tenant only, returns integer counts only).
CREATE OR REPLACE FUNCTION bomi.business_lifecycle_impact_counts(target_business_id uuid)
RETURNS TABLE (
  business_id uuid,
  business_name text,
  current_status text,
  active_businesses_total integer,
  active_users_with_grants integer,
  active_storefronts integer,
  published_storefronts integer,
  published_recruitment_openings integer,
  open_workflow_tasks integer
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  v_tenant_id uuid := bomi.current_tenant_id();
  v_business_name text;
  v_current_status text;
  v_active_businesses integer := 0;
  v_users_with_grants integer := 0;
  v_active_storefronts integer := 0;
  v_published_storefronts integer := 0;
  v_published_openings integer := 0;
  v_open_tasks integer := 0;
  v_grant_tables text[] := ARRAY[
    'access_permission_grants',
    'workforce_permission_grants',
    'workflow_permission_grants',
    'evidence_permission_grants',
    'finance_permission_grants',
    'procurement_permission_grants',
    'inventory_permission_grants',
    'asset_permission_grants',
    'fb_permission_grants',
    'reporting_permission_grants',
    'ai_permission_grants',
    'hospitality_permission_grants',
    'construction_permission_grants',
    'commerce_permission_grants',
    'recruitment_permission_grants',
    'module_access_grants'
  ];
  v_tbl text;
  v_union_sql text := '';
BEGIN
  IF v_tenant_id IS NULL OR NOT bomi.current_actor_may_manage_lifecycle() THEN
    RAISE EXCEPTION 'tenant-root administrator authority is required for lifecycle previews'
      USING ERRCODE = '42501';
  END IF;

  SELECT b.name, b.status
    INTO v_business_name, v_current_status
    FROM public.businesses AS b
   WHERE b.id = target_business_id
     AND b.tenant_id = v_tenant_id;

  IF v_current_status IS NULL THEN
    RAISE EXCEPTION 'business not found in active tenant'
      USING ERRCODE = 'P0002';
  END IF;

  SELECT pg_catalog.count(*)::integer
    INTO v_active_businesses
    FROM public.businesses AS b
   WHERE b.tenant_id = v_tenant_id
     AND b.status = 'active';

  FOREACH v_tbl IN ARRAY v_grant_tables LOOP
    IF pg_catalog.to_regclass(pg_catalog.format('public.%I', v_tbl)) IS NOT NULL THEN
      IF v_union_sql <> '' THEN
        v_union_sql := v_union_sql || ' UNION ';
      END IF;
      v_union_sql := v_union_sql || pg_catalog.format(
        'SELECT g.actor_user_account_id FROM public.%I AS g '
        || 'WHERE g.tenant_id = $1 AND g.status = ''active'' '
        || 'AND bomi.scope_business_id($1, g.scope_type, g.scope_id) = $2',
        v_tbl
      );
    END IF;
  END LOOP;

  IF v_union_sql <> '' THEN
    EXECUTE 'SELECT pg_catalog.count(DISTINCT actor_user_account_id)::integer FROM ('
      || v_union_sql || ') AS u'
      INTO v_users_with_grants
      USING v_tenant_id, target_business_id;
  END IF;

  IF pg_catalog.to_regclass('public.commerce_storefronts') IS NOT NULL THEN
    SELECT
      pg_catalog.count(*) FILTER (WHERE s.status = 'active')::integer,
      pg_catalog.count(*) FILTER (WHERE s.publication_state = 'published')::integer
      INTO v_active_storefronts, v_published_storefronts
      FROM public.commerce_storefronts AS s
     WHERE s.tenant_id = v_tenant_id
       AND s.business_id = target_business_id;
  END IF;

  IF pg_catalog.to_regclass('public.recruitment_openings') IS NOT NULL THEN
    SELECT pg_catalog.count(*)::integer
      INTO v_published_openings
      FROM public.recruitment_openings AS o
     WHERE o.tenant_id = v_tenant_id
       AND o.business_id = target_business_id
       AND o.status = 'published';
  END IF;

  IF pg_catalog.to_regclass('public.workflow_tasks') IS NOT NULL THEN
    SELECT pg_catalog.count(*)::integer
      INTO v_open_tasks
      FROM public.workflow_tasks AS wt
     WHERE wt.tenant_id = v_tenant_id
       AND wt.status = 'submitted'
       AND bomi.scope_business_id(v_tenant_id, wt.scope_type, wt.scope_id) = target_business_id;
  END IF;

  business_id := target_business_id;
  business_name := v_business_name;
  current_status := v_current_status;
  active_businesses_total := COALESCE(v_active_businesses, 0);
  active_users_with_grants := COALESCE(v_users_with_grants, 0);
  active_storefronts := COALESCE(v_active_storefronts, 0);
  published_storefronts := COALESCE(v_published_storefronts, 0);
  published_recruitment_openings := COALESCE(v_published_openings, 0);
  open_workflow_tasks := COALESCE(v_open_tasks, 0);
  RETURN NEXT;
END;
$$;

CREATE OR REPLACE FUNCTION bomi.tenant_lifecycle_impact_counts()
RETURNS TABLE (
  tenant_id uuid,
  legal_name text,
  current_status text,
  active_legal_entities integer,
  active_businesses integer,
  suspended_businesses integer,
  archived_businesses integer,
  active_memberships integer,
  published_storefronts integer,
  published_recruitment_openings integer
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  v_tenant_id uuid := bomi.current_tenant_id();
  v_legal_name text;
  v_current_status text;
  v_active_les integer := 0;
  v_active_biz integer := 0;
  v_suspended_biz integer := 0;
  v_archived_biz integer := 0;
  v_active_members integer := 0;
  v_published_sf integer := 0;
  v_published_openings integer := 0;
BEGIN
  IF v_tenant_id IS NULL OR NOT bomi.current_actor_may_manage_lifecycle() THEN
    RAISE EXCEPTION 'tenant-root administrator authority is required for lifecycle previews'
      USING ERRCODE = '42501';
  END IF;

  SELECT t.legal_name, t.status
    INTO v_legal_name, v_current_status
    FROM public.tenants AS t
   WHERE t.id = v_tenant_id;

  IF v_current_status IS NULL THEN
    RAISE EXCEPTION 'tenant not found'
      USING ERRCODE = 'P0002';
  END IF;

  SELECT pg_catalog.count(*)::integer
    INTO v_active_les
    FROM public.legal_entities AS le
   WHERE le.tenant_id = v_tenant_id
     AND le.status = 'active';

  SELECT
    pg_catalog.count(*) FILTER (WHERE b.status = 'active')::integer,
    pg_catalog.count(*) FILTER (WHERE b.status = 'suspended')::integer,
    pg_catalog.count(*) FILTER (WHERE b.status = 'archived')::integer
    INTO v_active_biz, v_suspended_biz, v_archived_biz
    FROM public.businesses AS b
   WHERE b.tenant_id = v_tenant_id;

  SELECT pg_catalog.count(*)::integer
    INTO v_active_members
    FROM public.tenant_memberships AS m
   WHERE m.tenant_id = v_tenant_id
     AND m.status = 'active';

  IF pg_catalog.to_regclass('public.commerce_storefronts') IS NOT NULL THEN
    SELECT pg_catalog.count(*)::integer
      INTO v_published_sf
      FROM public.commerce_storefronts AS s
     WHERE s.tenant_id = v_tenant_id
       AND s.publication_state = 'published';
  END IF;

  IF pg_catalog.to_regclass('public.recruitment_openings') IS NOT NULL THEN
    SELECT pg_catalog.count(*)::integer
      INTO v_published_openings
      FROM public.recruitment_openings AS o
     WHERE o.tenant_id = v_tenant_id
       AND o.status = 'published';
  END IF;

  tenant_id := v_tenant_id;
  legal_name := v_legal_name;
  current_status := v_current_status;
  active_legal_entities := COALESCE(v_active_les, 0);
  active_businesses := COALESCE(v_active_biz, 0);
  suspended_businesses := COALESCE(v_suspended_biz, 0);
  archived_businesses := COALESCE(v_archived_biz, 0);
  active_memberships := COALESCE(v_active_members, 0);
  published_storefronts := COALESCE(v_published_sf, 0);
  published_recruitment_openings := COALESCE(v_published_openings, 0);
  RETURN NEXT;
END;
$$;

-- 7. Background worker suspension checks (guarded for slim disposable test schemas where
--    optional commerce notification or AI task tables are not loaded).
--    Non-destructive: queued notifications and AI runs remain preserved in queue and are
--    not claimed while their owning business or tenant is suspended/archived.
DO $$
BEGIN
  IF pg_catalog.to_regclass('public.commerce_notifications') IS NOT NULL
     AND pg_catalog.to_regprocedure('bomi.notification_claim_due(integer, integer)') IS NOT NULL
  THEN
    EXECUTE $fn$
      CREATE OR REPLACE FUNCTION bomi.notification_claim_due(
        target_batch integer,
        target_lease_seconds integer
      )
      RETURNS TABLE (
        notification_id uuid,
        lease_token uuid,
        attempt_no integer
      )
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path = pg_catalog
      AS $body$
      DECLARE
        v_row record;
        v_token uuid;
        v_attempt integer;
      BEGIN
        IF target_batch IS NULL OR target_batch < 1 OR target_batch > 100 THEN
          RAISE EXCEPTION 'batch size must be between 1 and 100' USING ERRCODE = '23514';
        END IF;
        IF target_lease_seconds IS NULL OR target_lease_seconds < 60 OR target_lease_seconds > 900 THEN
          RAISE EXCEPTION 'lease seconds must be between 60 and 900' USING ERRCODE = '23514';
        END IF;
        FOR v_row IN
          SELECT notification.id, notification.attempt_count
            FROM public.commerce_notifications AS notification
           WHERE notification.status IN ('queued', 'retry_scheduled')
             AND notification.next_attempt_at <= pg_catalog.now()
             AND bomi.organisation_lifecycle_scope_active(
               notification.tenant_id,
               'business',
               notification.business_id
             )
           ORDER BY notification.next_attempt_at, notification.id
           LIMIT target_batch
           FOR UPDATE SKIP LOCKED
        LOOP
          v_token := pg_catalog.gen_random_uuid();
          v_attempt := v_row.attempt_count + 1;
          UPDATE public.commerce_notifications AS notification
             SET status = 'processing',
                 lease_token = v_token,
                 lease_expires_at = pg_catalog.now() + pg_catalog.make_interval(secs => target_lease_seconds),
                 processing_started_at = pg_catalog.now(),
                 attempt_count = v_attempt,
                 updated_at = pg_catalog.now()
           WHERE notification.id = v_row.id;
          notification_id := v_row.id;
          lease_token := v_token;
          attempt_no := v_attempt;
          RETURN NEXT;
        END LOOP;
      END
      $body$;
    $fn$;
  END IF;
END;
$$;

DO $$
BEGIN
  IF pg_catalog.to_regclass('public.ai_task_runs') IS NOT NULL
     AND pg_catalog.to_regprocedure('bomi.claim_ai_task_run(text, integer)') IS NOT NULL
  THEN
    EXECUTE $fn$
      CREATE OR REPLACE FUNCTION bomi.claim_ai_task_run(worker_identifier text, requested_lease_seconds integer)
      RETURNS TABLE (
        claimed_run_id uuid,
        claimed_tenant_id uuid,
        claimed_owner_user_account_id uuid,
        claimed_task_key text,
        claimed_task_version integer,
        claimed_model_id uuid,
        claimed_scope_type text,
        claimed_scope_id uuid,
        claimed_parameters jsonb,
        claimed_attempt integer,
        claimed_max_attempts integer,
        claimed_lease_token uuid
      )
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path = pg_catalog
      AS $body$
      DECLARE
        lease_seconds integer;
        selected_run record;
      BEGIN
        PERFORM bomi.require_ai_task_worker_caller();
        IF worker_identifier IS NULL OR pg_catalog.length(pg_catalog.btrim(worker_identifier)) < 1 OR pg_catalog.length(pg_catalog.btrim(worker_identifier)) > 120 THEN
          RAISE EXCEPTION 'worker identifier is invalid' USING ERRCODE = '22023';
        END IF;
        IF requested_lease_seconds IS NULL OR requested_lease_seconds < 5 OR requested_lease_seconds > 900 THEN
          RAISE EXCEPTION 'worker lease seconds are out of range' USING ERRCODE = '22023';
        END IF;
        lease_seconds := requested_lease_seconds;

        UPDATE public.ai_task_runs AS runs
        SET status = 'cancelled', completed_at = pg_catalog.now(), error_code = 'cancelled',
            lease_owner = NULL, lease_token = NULL, lease_expires_at = NULL, updated_at = pg_catalog.now()
        WHERE runs.status = 'running' AND runs.lease_expires_at < pg_catalog.now()
          AND runs.cancel_requested_at IS NOT NULL;

        UPDATE public.ai_task_runs AS runs
        SET status = 'failed', completed_at = pg_catalog.now(), error_code = 'lease_exhausted',
            error_retryable = true, lease_owner = NULL, lease_token = NULL,
            lease_expires_at = NULL, updated_at = pg_catalog.now()
        WHERE runs.status = 'running' AND runs.lease_expires_at < pg_catalog.now()
          AND runs.cancel_requested_at IS NULL AND runs.attempt >= runs.max_attempts;

        SELECT runs.id, runs.tenant_id, runs.requested_by_user_account_id, runs.task_key, runs.task_version,
               runs.model_id, runs.scope_type, runs.scope_id, runs.parameters, runs.attempt, runs.max_attempts
        INTO selected_run
        FROM public.ai_task_runs AS runs
        WHERE runs.cancel_requested_at IS NULL
          AND bomi.organisation_lifecycle_scope_active(
            runs.tenant_id,
            runs.scope_type,
            runs.scope_id
          )
          AND (
            (runs.status = 'queued' AND runs.available_at <= pg_catalog.now())
            OR (runs.status = 'running' AND runs.lease_expires_at < pg_catalog.now() AND runs.attempt < runs.max_attempts)
          )
        ORDER BY runs.created_at, runs.id
        FOR UPDATE OF runs SKIP LOCKED
        LIMIT 1;

        IF selected_run.id IS NULL THEN
          RETURN;
        END IF;

        UPDATE public.ai_task_runs AS runs
        SET status = 'running',
            attempt = selected_run.attempt + 1,
            lease_owner = pg_catalog.btrim(worker_identifier),
            lease_token = pg_catalog.gen_random_uuid(),
            lease_expires_at = pg_catalog.now() + pg_catalog.make_interval(secs => lease_seconds),
            started_at = COALESCE(runs.started_at, pg_catalog.now()),
            available_at = pg_catalog.now(),
            error_code = NULL,
            error_retryable = NULL,
            updated_at = pg_catalog.now()
        WHERE runs.tenant_id = selected_run.tenant_id AND runs.id = selected_run.id
        RETURNING runs.id, runs.tenant_id, runs.requested_by_user_account_id, runs.task_key,
                  runs.task_version, runs.model_id, runs.scope_type, runs.scope_id,
                  runs.parameters, runs.attempt, runs.max_attempts, runs.lease_token
        INTO claimed_run_id, claimed_tenant_id, claimed_owner_user_account_id, claimed_task_key,
             claimed_task_version, claimed_model_id, claimed_scope_type, claimed_scope_id,
             claimed_parameters, claimed_attempt, claimed_max_attempts, claimed_lease_token;
        RETURN NEXT;
      END
      $body$;
    $fn$;
  END IF;
END;
$$;

-- 8. Explicit function privileges (least-privilege; revoke PUBLIC on all new/updated functions).
REVOKE ALL ON FUNCTION bomi.user_has_tenant_root_lifecycle_authority(uuid, uuid) FROM PUBLIC, bomi_app;
REVOKE ALL ON FUNCTION bomi.current_actor_may_manage_lifecycle() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.current_actor_may_manage_lifecycle() TO bomi_app;
REVOKE ALL ON FUNCTION bomi.authorised_tenant_labels(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.authorised_tenant_labels(uuid) TO bomi_app;
REVOKE ALL ON FUNCTION bomi.storefront_hierarchy_active(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.storefront_hierarchy_active(uuid) TO bomi_app;
REVOKE ALL ON FUNCTION bomi.organisation_lifecycle_scope_active(uuid, text, uuid) FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'bomi_notification_owner') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION bomi.organisation_lifecycle_scope_active(uuid, text, uuid) TO bomi_notification_owner';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'bomi_ai_task_worker_owner') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION bomi.organisation_lifecycle_scope_active(uuid, text, uuid) TO bomi_ai_task_worker_owner';
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION bomi.enforce_organisation_profile_update() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.enforce_organisation_profile_update() TO bomi_app;
REVOKE ALL ON FUNCTION bomi.transition_business_lifecycle_status(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.transition_business_lifecycle_status(uuid, text, text) TO bomi_app;
REVOKE ALL ON FUNCTION bomi.transition_tenant_lifecycle_status(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.transition_tenant_lifecycle_status(text, text) TO bomi_app;
REVOKE ALL ON FUNCTION bomi.business_lifecycle_impact_counts(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.business_lifecycle_impact_counts(uuid) TO bomi_app;
REVOKE ALL ON FUNCTION bomi.tenant_lifecycle_impact_counts() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.tenant_lifecycle_impact_counts() TO bomi_app;
