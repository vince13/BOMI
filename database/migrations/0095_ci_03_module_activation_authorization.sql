-- CI-03 post-activation registered activity management.
-- Additive, forward-only changes:
--   * module eligibility for grant scopes (descendant scopes resolve the owning business)
--   * operational authorization helpers ignore grants gated by withdrawn activities
--   * all grant families participate in operational/operating-context discovery
--   * existing permission helpers enforce module eligibility (preserving rows and history)
--   * cross-module authorization consults both source and target module activation
--   * inactive owner rows remain editable when ownership is unchanged
--   * organisation audit payloads retain the previous status on updates
-- No grant rows are revoked, recreated, or widened by this migration.

CREATE OR REPLACE FUNCTION bomi.permission_industry_module(
  p_permission_code text,
  p_duty_scope text
)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = pg_catalog
AS $$
  SELECT CASE
    WHEN p_duty_scope IN ('food_and_beverage', 'hospitality', 'construction')
      THEN p_duty_scope
    WHEN p_permission_code LIKE 'food_and_beverage.%'
      OR p_permission_code LIKE 'fb.%'
      THEN 'food_and_beverage'
    WHEN p_permission_code LIKE 'hospitality.%'
      THEN 'hospitality'
    WHEN p_permission_code LIKE 'construction.%'
      THEN 'construction'
    ELSE NULL
  END
$$;

CREATE OR REPLACE FUNCTION bomi.module_active_for_grant_scope_in_tenant(
  p_tenant_id uuid,
  p_module_code text,
  p_scope_type text,
  p_scope_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = pg_catalog, public
AS $$
  SELECT CASE
    WHEN p_tenant_id IS NULL OR p_module_code IS NULL OR p_scope_id IS NULL THEN false
    WHEN p_scope_type = 'tenant' THEN false
    WHEN p_scope_type IN ('business', 'legal_entity') THEN EXISTS (
      SELECT 1
        FROM public.industry_module_activations AS activation
       WHERE activation.tenant_id = p_tenant_id
         AND activation.module_code = p_module_code
         AND activation.scope_type = p_scope_type
         AND activation.scope_id = p_scope_id
         AND activation.status = 'active'
    )
    WHEN p_scope_type IN ('brand', 'branch', 'location') THEN
      EXISTS (
        SELECT 1
          FROM public.industry_module_activations AS activation
         WHERE activation.tenant_id = p_tenant_id
           AND activation.module_code = p_module_code
           AND activation.scope_type = p_scope_type
           AND activation.scope_id = p_scope_id
           AND activation.status = 'active'
      )
      OR EXISTS (
        SELECT 1
          FROM public.industry_module_activations AS activation
         WHERE activation.tenant_id = p_tenant_id
           AND activation.module_code = p_module_code
           AND activation.scope_type = 'business'
           AND activation.scope_id = bomi.scope_business_id(
             p_tenant_id,
             p_scope_type,
             p_scope_id
           )
           AND activation.status = 'active'
      )
    ELSE false
  END
$$;

CREATE OR REPLACE FUNCTION bomi.module_active_for_grant_scope(
  p_module_code text,
  p_scope_type text,
  p_scope_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = pg_catalog, public
AS $$
  SELECT bomi.module_active_for_grant_scope_in_tenant(
    bomi.current_tenant_id(),
    p_module_code,
    p_scope_type,
    p_scope_id
  )
$$;

CREATE OR REPLACE FUNCTION bomi.permission_grant_eligible_at_scope_in_tenant(
  p_tenant_id uuid,
  p_permission_code text,
  p_duty_scope text,
  p_scope_type text,
  p_scope_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = pg_catalog, public
AS $$
  SELECT CASE
    WHEN bomi.permission_industry_module(p_permission_code, p_duty_scope) IS NULL THEN true
    ELSE bomi.module_active_for_grant_scope_in_tenant(
      p_tenant_id,
      bomi.permission_industry_module(p_permission_code, p_duty_scope),
      p_scope_type,
      p_scope_id
    )
  END
$$;

CREATE OR REPLACE FUNCTION bomi.permission_grant_eligible_at_scope(
  p_permission_code text,
  p_duty_scope text,
  p_scope_type text,
  p_scope_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = pg_catalog, public
AS $$
  SELECT bomi.permission_grant_eligible_at_scope_in_tenant(
    bomi.current_tenant_id(),
    p_permission_code,
    p_duty_scope,
    p_scope_type,
    p_scope_id
  )
$$;

-- Operational business access: a stored grant only counts while its module gate is eligible.
CREATE OR REPLACE FUNCTION bomi.actor_has_operational_grant_for_business(p_business_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = pg_catalog, public
AS $$
  WITH grants AS (
    SELECT g.scope_type, g.scope_id
      FROM access_permission_grants AS g
      JOIN permissions AS p ON p.id = g.permission_id
     WHERE g.tenant_id = bomi.current_tenant_id()
       AND g.actor_user_account_id = bomi.current_user_account_id()
       AND g.status = 'active'
       AND bomi.permission_grant_eligible_at_scope(p.code, p.duty_scope, g.scope_type, g.scope_id)
    UNION ALL
    SELECT g.scope_type, g.scope_id FROM workforce_permission_grants AS g
      JOIN permissions AS p ON p.id = g.permission_id
     WHERE g.tenant_id = bomi.current_tenant_id()
       AND g.actor_user_account_id = bomi.current_user_account_id()
       AND g.status = 'active'
       AND bomi.permission_grant_eligible_at_scope(p.code, p.duty_scope, g.scope_type, g.scope_id)
    UNION ALL
    SELECT g.scope_type, g.scope_id FROM workflow_permission_grants AS g
      JOIN permissions AS p ON p.id = g.permission_id
     WHERE g.tenant_id = bomi.current_tenant_id()
       AND g.actor_user_account_id = bomi.current_user_account_id()
       AND g.status = 'active'
       AND bomi.permission_grant_eligible_at_scope(p.code, p.duty_scope, g.scope_type, g.scope_id)
    UNION ALL
    SELECT g.scope_type, g.scope_id FROM evidence_permission_grants AS g
      JOIN permissions AS p ON p.id = g.permission_id
     WHERE g.tenant_id = bomi.current_tenant_id()
       AND g.actor_user_account_id = bomi.current_user_account_id()
       AND g.status = 'active'
       AND bomi.permission_grant_eligible_at_scope(p.code, p.duty_scope, g.scope_type, g.scope_id)
    UNION ALL
    SELECT g.scope_type, g.scope_id FROM finance_permission_grants AS g
      JOIN permissions AS p ON p.id = g.permission_id
     WHERE g.tenant_id = bomi.current_tenant_id()
       AND g.actor_user_account_id = bomi.current_user_account_id()
       AND g.status = 'active'
       AND bomi.permission_grant_eligible_at_scope(p.code, p.duty_scope, g.scope_type, g.scope_id)
    UNION ALL
    SELECT g.scope_type, g.scope_id FROM procurement_permission_grants AS g
      JOIN permissions AS p ON p.id = g.permission_id
     WHERE g.tenant_id = bomi.current_tenant_id()
       AND g.actor_user_account_id = bomi.current_user_account_id()
       AND g.status = 'active'
       AND bomi.permission_grant_eligible_at_scope(p.code, p.duty_scope, g.scope_type, g.scope_id)
    UNION ALL
    SELECT g.scope_type, g.scope_id FROM inventory_permission_grants AS g
      JOIN permissions AS p ON p.id = g.permission_id
     WHERE g.tenant_id = bomi.current_tenant_id()
       AND g.actor_user_account_id = bomi.current_user_account_id()
       AND g.status = 'active'
       AND bomi.permission_grant_eligible_at_scope(p.code, p.duty_scope, g.scope_type, g.scope_id)
    UNION ALL
    SELECT g.scope_type, g.scope_id FROM asset_permission_grants AS g
      JOIN permissions AS p ON p.id = g.permission_id
     WHERE g.tenant_id = bomi.current_tenant_id()
       AND g.actor_user_account_id = bomi.current_user_account_id()
       AND g.status = 'active'
       AND bomi.permission_grant_eligible_at_scope(p.code, p.duty_scope, g.scope_type, g.scope_id)
    UNION ALL
    SELECT g.scope_type, g.scope_id FROM fb_permission_grants AS g
      JOIN permissions AS p ON p.id = g.permission_id
     WHERE g.tenant_id = bomi.current_tenant_id()
       AND g.actor_user_account_id = bomi.current_user_account_id()
       AND g.status = 'active'
       AND bomi.permission_grant_eligible_at_scope(p.code, p.duty_scope, g.scope_type, g.scope_id)
    UNION ALL
    SELECT g.scope_type, g.scope_id FROM hospitality_permission_grants AS g
      JOIN permissions AS p ON p.id = g.permission_id
     WHERE g.tenant_id = bomi.current_tenant_id()
       AND g.actor_user_account_id = bomi.current_user_account_id()
       AND g.status = 'active'
       AND bomi.permission_grant_eligible_at_scope(p.code, p.duty_scope, g.scope_type, g.scope_id)
    UNION ALL
    SELECT g.scope_type, g.scope_id FROM construction_permission_grants AS g
      JOIN permissions AS p ON p.id = g.permission_id
     WHERE g.tenant_id = bomi.current_tenant_id()
       AND g.actor_user_account_id = bomi.current_user_account_id()
       AND g.status = 'active'
       AND bomi.permission_grant_eligible_at_scope(p.code, p.duty_scope, g.scope_type, g.scope_id)
    UNION ALL
    SELECT g.scope_type, g.scope_id FROM reporting_permission_grants AS g
      JOIN permissions AS p ON p.id = g.permission_id
     WHERE g.tenant_id = bomi.current_tenant_id()
       AND g.actor_user_account_id = bomi.current_user_account_id()
       AND g.status = 'active'
       AND bomi.permission_grant_eligible_at_scope(p.code, p.duty_scope, g.scope_type, g.scope_id)
    UNION ALL
    SELECT g.scope_type, g.scope_id FROM ai_permission_grants AS g
      JOIN permissions AS p ON p.id = g.permission_id
     WHERE g.tenant_id = bomi.current_tenant_id()
       AND g.actor_user_account_id = bomi.current_user_account_id()
       AND g.status = 'active'
       AND bomi.permission_grant_eligible_at_scope(p.code, p.duty_scope, g.scope_type, g.scope_id)
    UNION ALL
    SELECT g.scope_type, g.scope_id FROM recruitment_permission_grants AS g
      JOIN permissions AS p ON p.id = g.permission_id
     WHERE g.tenant_id = bomi.current_tenant_id()
       AND g.actor_user_account_id = bomi.current_user_account_id()
       AND g.status = 'active'
       AND bomi.permission_grant_eligible_at_scope(p.code, p.duty_scope, g.scope_type, g.scope_id)
    UNION ALL
    SELECT g.scope_type, g.scope_id FROM commerce_permission_grants AS g
      JOIN permissions AS p ON p.id = g.permission_id
     WHERE g.tenant_id = bomi.current_tenant_id()
       AND g.actor_user_account_id = bomi.current_user_account_id()
       AND g.status = 'active'
       AND g.scope_type = 'business'
       AND bomi.permission_grant_eligible_at_scope(p.code, p.duty_scope, g.scope_type, g.scope_id)
  ),
  tenant_commerce AS (
    SELECT 1
      FROM commerce_permission_grants AS g
      JOIN permissions AS p ON p.id = g.permission_id
     WHERE g.tenant_id = bomi.current_tenant_id()
       AND g.actor_user_account_id = bomi.current_user_account_id()
       AND g.status = 'active'
       AND g.scope_type = 'tenant'
       AND g.scope_id IS NULL
       AND bomi.permission_grant_eligible_at_scope(p.code, p.duty_scope, g.scope_type, g.scope_id)
  )
  SELECT EXISTS (
    SELECT 1
      FROM grants AS g
     WHERE bomi.scope_business_id(bomi.current_tenant_id(), g.scope_type, g.scope_id) = p_business_id
  )
  OR EXISTS (SELECT 1 FROM tenant_commerce);
$$;

-- Keep operating-context discovery aligned: withdrawn-module grants do not make a business accessible.
CREATE OR REPLACE FUNCTION bomi.authorised_operating_contexts(p_user_account_id uuid)
RETURNS TABLE (
  tenant_id uuid,
  tenant_legal_name text,
  business_id uuid,
  business_name text,
  arrangement text,
  is_business_owner boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  WITH member_tenants AS (
    SELECT m.tenant_id, t.legal_name AS tenant_legal_name
      FROM tenant_memberships AS m
      JOIN tenants AS t ON t.id = m.tenant_id
     WHERE m.user_account_id = p_user_account_id
       AND m.status = 'active'
       AND t.status = 'active'
  ),
  candidate_businesses AS (
    SELECT b.tenant_id, b.id AS business_id, b.name AS business_name,
           (b.owner_user_account_id = p_user_account_id) AS is_business_owner
      FROM businesses AS b
      JOIN member_tenants AS mt ON mt.tenant_id = b.tenant_id
     WHERE b.status = 'active'
  ),
  accessible AS (
    SELECT cb.*
      FROM candidate_businesses AS cb
     WHERE cb.is_business_owner
        OR EXISTS (
          SELECT 1 FROM access_permission_grants AS g
            JOIN permissions AS p ON p.id = g.permission_id
           WHERE g.tenant_id = cb.tenant_id
             AND g.actor_user_account_id = p_user_account_id
             AND g.status = 'active'
             AND bomi.scope_business_id(cb.tenant_id, g.scope_type, g.scope_id) = cb.business_id
             AND bomi.permission_grant_eligible_at_scope_in_tenant(
               cb.tenant_id, p.code, p.duty_scope, g.scope_type, g.scope_id
             )
        )
        OR EXISTS (
          SELECT 1 FROM workforce_permission_grants AS g
            JOIN permissions AS p ON p.id = g.permission_id
           WHERE g.tenant_id = cb.tenant_id AND g.actor_user_account_id = p_user_account_id
             AND g.status = 'active'
             AND bomi.scope_business_id(cb.tenant_id, g.scope_type, g.scope_id) = cb.business_id
             AND bomi.permission_grant_eligible_at_scope_in_tenant(
               cb.tenant_id, p.code, p.duty_scope, g.scope_type, g.scope_id
             )
        )
        OR EXISTS (
          SELECT 1 FROM workflow_permission_grants AS g
            JOIN permissions AS p ON p.id = g.permission_id
           WHERE g.tenant_id = cb.tenant_id AND g.actor_user_account_id = p_user_account_id
             AND g.status = 'active'
             AND bomi.scope_business_id(cb.tenant_id, g.scope_type, g.scope_id) = cb.business_id
             AND bomi.permission_grant_eligible_at_scope_in_tenant(
               cb.tenant_id, p.code, p.duty_scope, g.scope_type, g.scope_id
             )
        )
        OR EXISTS (
          SELECT 1 FROM evidence_permission_grants AS g
            JOIN permissions AS p ON p.id = g.permission_id
           WHERE g.tenant_id = cb.tenant_id AND g.actor_user_account_id = p_user_account_id
             AND g.status = 'active'
             AND bomi.scope_business_id(cb.tenant_id, g.scope_type, g.scope_id) = cb.business_id
             AND bomi.permission_grant_eligible_at_scope_in_tenant(
               cb.tenant_id, p.code, p.duty_scope, g.scope_type, g.scope_id
             )
        )
        OR EXISTS (
          SELECT 1 FROM finance_permission_grants AS g
            JOIN permissions AS p ON p.id = g.permission_id
           WHERE g.tenant_id = cb.tenant_id AND g.actor_user_account_id = p_user_account_id
             AND g.status = 'active'
             AND bomi.scope_business_id(cb.tenant_id, g.scope_type, g.scope_id) = cb.business_id
             AND bomi.permission_grant_eligible_at_scope_in_tenant(
               cb.tenant_id, p.code, p.duty_scope, g.scope_type, g.scope_id
             )
        )
        OR EXISTS (
          SELECT 1 FROM procurement_permission_grants AS g
            JOIN permissions AS p ON p.id = g.permission_id
           WHERE g.tenant_id = cb.tenant_id AND g.actor_user_account_id = p_user_account_id
             AND g.status = 'active'
             AND bomi.scope_business_id(cb.tenant_id, g.scope_type, g.scope_id) = cb.business_id
             AND bomi.permission_grant_eligible_at_scope_in_tenant(
               cb.tenant_id, p.code, p.duty_scope, g.scope_type, g.scope_id
             )
        )
        OR EXISTS (
          SELECT 1 FROM inventory_permission_grants AS g
            JOIN permissions AS p ON p.id = g.permission_id
           WHERE g.tenant_id = cb.tenant_id AND g.actor_user_account_id = p_user_account_id
             AND g.status = 'active'
             AND bomi.scope_business_id(cb.tenant_id, g.scope_type, g.scope_id) = cb.business_id
             AND bomi.permission_grant_eligible_at_scope_in_tenant(
               cb.tenant_id, p.code, p.duty_scope, g.scope_type, g.scope_id
             )
        )
        OR EXISTS (
          SELECT 1 FROM asset_permission_grants AS g
            JOIN permissions AS p ON p.id = g.permission_id
           WHERE g.tenant_id = cb.tenant_id AND g.actor_user_account_id = p_user_account_id
             AND g.status = 'active'
             AND bomi.scope_business_id(cb.tenant_id, g.scope_type, g.scope_id) = cb.business_id
             AND bomi.permission_grant_eligible_at_scope_in_tenant(
               cb.tenant_id, p.code, p.duty_scope, g.scope_type, g.scope_id
             )
        )
        OR EXISTS (
          SELECT 1 FROM fb_permission_grants AS g
            JOIN permissions AS p ON p.id = g.permission_id
           WHERE g.tenant_id = cb.tenant_id AND g.actor_user_account_id = p_user_account_id
             AND g.status = 'active'
             AND bomi.scope_business_id(cb.tenant_id, g.scope_type, g.scope_id) = cb.business_id
             AND bomi.permission_grant_eligible_at_scope_in_tenant(
               cb.tenant_id, p.code, p.duty_scope, g.scope_type, g.scope_id
             )
        )
        OR EXISTS (
          SELECT 1 FROM hospitality_permission_grants AS g
            JOIN permissions AS p ON p.id = g.permission_id
           WHERE g.tenant_id = cb.tenant_id AND g.actor_user_account_id = p_user_account_id
             AND g.status = 'active'
             AND bomi.scope_business_id(cb.tenant_id, g.scope_type, g.scope_id) = cb.business_id
             AND bomi.permission_grant_eligible_at_scope_in_tenant(
               cb.tenant_id, p.code, p.duty_scope, g.scope_type, g.scope_id
             )
        )
        OR EXISTS (
          SELECT 1 FROM construction_permission_grants AS g
            JOIN permissions AS p ON p.id = g.permission_id
           WHERE g.tenant_id = cb.tenant_id AND g.actor_user_account_id = p_user_account_id
             AND g.status = 'active'
             AND bomi.scope_business_id(cb.tenant_id, g.scope_type, g.scope_id) = cb.business_id
             AND bomi.permission_grant_eligible_at_scope_in_tenant(
               cb.tenant_id, p.code, p.duty_scope, g.scope_type, g.scope_id
             )
        )
        OR EXISTS (
          SELECT 1 FROM reporting_permission_grants AS g
            JOIN permissions AS p ON p.id = g.permission_id
           WHERE g.tenant_id = cb.tenant_id AND g.actor_user_account_id = p_user_account_id
             AND g.status = 'active'
             AND bomi.scope_business_id(cb.tenant_id, g.scope_type, g.scope_id) = cb.business_id
             AND bomi.permission_grant_eligible_at_scope_in_tenant(
               cb.tenant_id, p.code, p.duty_scope, g.scope_type, g.scope_id
             )
        )
        OR EXISTS (
          SELECT 1 FROM ai_permission_grants AS g
            JOIN permissions AS p ON p.id = g.permission_id
           WHERE g.tenant_id = cb.tenant_id AND g.actor_user_account_id = p_user_account_id
             AND g.status = 'active'
             AND bomi.scope_business_id(cb.tenant_id, g.scope_type, g.scope_id) = cb.business_id
             AND bomi.permission_grant_eligible_at_scope_in_tenant(
               cb.tenant_id, p.code, p.duty_scope, g.scope_type, g.scope_id
             )
        )
        OR EXISTS (
          SELECT 1 FROM recruitment_permission_grants AS g
            JOIN permissions AS p ON p.id = g.permission_id
           WHERE g.tenant_id = cb.tenant_id AND g.actor_user_account_id = p_user_account_id
             AND g.status = 'active'
             AND bomi.scope_business_id(cb.tenant_id, g.scope_type, g.scope_id) = cb.business_id
             AND bomi.permission_grant_eligible_at_scope_in_tenant(
               cb.tenant_id, p.code, p.duty_scope, g.scope_type, g.scope_id
             )
        )
        OR EXISTS (
          SELECT 1 FROM commerce_permission_grants AS g
            JOIN permissions AS p ON p.id = g.permission_id
           WHERE g.tenant_id = cb.tenant_id AND g.actor_user_account_id = p_user_account_id
             AND g.status = 'active'
             AND (
               (g.scope_type = 'tenant' AND g.scope_id IS NULL)
               OR (g.scope_type = 'business' AND g.scope_id = cb.business_id)
             )
             AND bomi.permission_grant_eligible_at_scope_in_tenant(
               cb.tenant_id, p.code, p.duty_scope, g.scope_type, g.scope_id
             )
        )
  ),
  tenant_business_counts AS (
    SELECT tenant_id, COUNT(*)::int AS cnt FROM accessible GROUP BY tenant_id
  )
  SELECT a.tenant_id, mt.tenant_legal_name, a.business_id, a.business_name,
         CASE WHEN tbc.cnt > 1 THEN 'model_a' ELSE 'model_b' END AS arrangement,
         a.is_business_owner
    FROM accessible AS a
    JOIN member_tenants AS mt ON mt.tenant_id = a.tenant_id
    JOIN tenant_business_counts AS tbc ON tbc.tenant_id = a.tenant_id
   ORDER BY mt.tenant_legal_name, a.business_name, a.business_id;
$$;

-- Cross-module grants only authorize while both modules remain eligible at the grant scope.
CREATE OR REPLACE FUNCTION bomi.current_actor_may_cross_module(
  source_module text,
  target_module text,
  action text,
  scope_type text,
  scope_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = pg_catalog, public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.module_access_grants AS access_grant
    WHERE access_grant.tenant_id = bomi.current_tenant_id()
      AND access_grant.actor_user_account_id = bomi.current_user_account_id()
      AND access_grant.source_module = current_actor_may_cross_module.source_module
      AND access_grant.target_module = current_actor_may_cross_module.target_module
      AND access_grant.action = current_actor_may_cross_module.action
      AND access_grant.scope_type = current_actor_may_cross_module.scope_type
      AND access_grant.scope_id = current_actor_may_cross_module.scope_id
      AND access_grant.status = 'active'
      AND bomi.module_active_for_grant_scope(
        access_grant.source_module,
        access_grant.scope_type,
        access_grant.scope_id
      )
      AND bomi.module_active_for_grant_scope(
        access_grant.target_module,
        access_grant.scope_type,
        access_grant.scope_id
      )
  )
$$;

COMMENT ON FUNCTION bomi.current_actor_may_cross_module(text, text, text, text, uuid) IS
  'True only for an active grant that matches the session actor, modules, action, and the same scope node, while both modules remain actively registered for that scope. A parent grant does not cover a child node.';

-- Existing permission helpers: an active grant is still not authoritative when its
-- industry module duty has been withdrawn at the grant scope.
CREATE OR REPLACE FUNCTION bomi.current_actor_holds_catalogue_permission(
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
    FROM public.evidence_permission_grants AS access_grant
    JOIN public.permissions AS permission ON permission.id = access_grant.permission_id
    WHERE access_grant.tenant_id = bomi.current_tenant_id()
      AND access_grant.actor_user_account_id = bomi.current_user_account_id()
      AND permission.code = current_actor_holds_catalogue_permission.permission_code
      AND access_grant.scope_type = current_actor_holds_catalogue_permission.scope_type
      AND access_grant.scope_id IS NOT DISTINCT FROM current_actor_holds_catalogue_permission.scope_id
      AND access_grant.status = 'active'
      AND bomi.permission_grant_eligible_at_scope(
        permission.code,
        permission.duty_scope,
        access_grant.scope_type,
        access_grant.scope_id
      )
  )
$$;

CREATE OR REPLACE FUNCTION bomi.current_actor_holds_workforce_permission(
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
    FROM public.workforce_permission_grants AS access_grant
    JOIN public.permissions AS permission ON permission.id = access_grant.permission_id
    WHERE access_grant.tenant_id = bomi.current_tenant_id()
      AND access_grant.actor_user_account_id = bomi.current_user_account_id()
      AND permission.code = current_actor_holds_workforce_permission.permission_code
      AND access_grant.scope_type = current_actor_holds_workforce_permission.scope_type
      AND access_grant.scope_id = current_actor_holds_workforce_permission.scope_id
      AND access_grant.status = 'active'
      AND bomi.permission_grant_eligible_at_scope(
        permission.code,
        permission.duty_scope,
        access_grant.scope_type,
        access_grant.scope_id
      )
  )
$$;

CREATE OR REPLACE FUNCTION bomi.current_actor_holds_workflow_permission(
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
    FROM public.workflow_permission_grants AS access_grant
    JOIN public.permissions AS permission ON permission.id = access_grant.permission_id
    WHERE access_grant.tenant_id = bomi.current_tenant_id()
      AND access_grant.actor_user_account_id = bomi.current_user_account_id()
      AND permission.code = current_actor_holds_workflow_permission.permission_code
      AND access_grant.scope_type = current_actor_holds_workflow_permission.scope_type
      AND access_grant.scope_id IS NOT DISTINCT FROM current_actor_holds_workflow_permission.scope_id
      AND access_grant.status = 'active'
      AND (current_actor_holds_workflow_permission.scope_type <> 'tenant' OR access_grant.scope_id IS NULL)
      AND bomi.permission_grant_eligible_at_scope(
        permission.code,
        permission.duty_scope,
        access_grant.scope_type,
        access_grant.scope_id
      )
  )
  OR (
    current_actor_holds_workflow_permission.scope_type IS DISTINCT FROM 'tenant'
    AND current_actor_holds_workflow_permission.permission_code IN (
      'workflow.approve',
      'workflow.submit',
      'workflow.read'
    )
    AND EXISTS (
      SELECT 1
      FROM public.workflow_permission_grants AS access_grant
      JOIN public.permissions AS permission ON permission.id = access_grant.permission_id
      WHERE access_grant.tenant_id = bomi.current_tenant_id()
        AND access_grant.actor_user_account_id = bomi.current_user_account_id()
        AND permission.code = current_actor_holds_workflow_permission.permission_code
        AND access_grant.scope_type = 'tenant'
        AND access_grant.scope_id IS NULL
        AND access_grant.status = 'active'
        AND bomi.permission_grant_eligible_at_scope(
          permission.code,
          permission.duty_scope,
          access_grant.scope_type,
          access_grant.scope_id
        )
    )
  )
$$;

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
      AND bomi.permission_grant_eligible_at_scope(
        permission.code,
        permission.duty_scope,
        access_grant.scope_type,
        access_grant.scope_id
      )
  )
$$;

CREATE OR REPLACE FUNCTION bomi.current_actor_holds_finance_permission(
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
    FROM public.finance_permission_grants AS access_grant
    JOIN public.permissions AS permission ON permission.id = access_grant.permission_id
    WHERE access_grant.tenant_id = bomi.current_tenant_id()
      AND access_grant.actor_user_account_id = bomi.current_user_account_id()
      AND permission.code = current_actor_holds_finance_permission.permission_code
      AND access_grant.scope_type = current_actor_holds_finance_permission.scope_type
      AND access_grant.scope_id IS NOT DISTINCT FROM current_actor_holds_finance_permission.scope_id
      AND access_grant.status = 'active'
      AND bomi.permission_grant_eligible_at_scope(
        permission.code,
        permission.duty_scope,
        access_grant.scope_type,
        access_grant.scope_id
      )
  )
$$;

CREATE OR REPLACE FUNCTION bomi.current_actor_holds_supply_permission(
  permission_code text,
  scope_type text,
  scope_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = pg_catalog
AS $$
  SELECT CASE
    WHEN current_actor_holds_supply_permission.permission_code LIKE 'procurement.%' THEN EXISTS (
      SELECT 1
      FROM public.procurement_permission_grants AS access_grant
      JOIN public.permissions AS permission ON permission.id = access_grant.permission_id
      WHERE access_grant.tenant_id = bomi.current_tenant_id()
        AND access_grant.actor_user_account_id = bomi.current_user_account_id()
        AND permission.code = current_actor_holds_supply_permission.permission_code
        AND access_grant.scope_type = current_actor_holds_supply_permission.scope_type
        AND access_grant.scope_id IS NOT DISTINCT FROM current_actor_holds_supply_permission.scope_id
        AND access_grant.status = 'active'
        AND bomi.permission_grant_eligible_at_scope(permission.code, permission.duty_scope, access_grant.scope_type, access_grant.scope_id)
    )
    WHEN current_actor_holds_supply_permission.permission_code LIKE 'inventory.%' THEN EXISTS (
      SELECT 1
      FROM public.inventory_permission_grants AS access_grant
      JOIN public.permissions AS permission ON permission.id = access_grant.permission_id
      WHERE access_grant.tenant_id = bomi.current_tenant_id()
        AND access_grant.actor_user_account_id = bomi.current_user_account_id()
        AND permission.code = current_actor_holds_supply_permission.permission_code
        AND access_grant.scope_type = current_actor_holds_supply_permission.scope_type
        AND access_grant.scope_id IS NOT DISTINCT FROM current_actor_holds_supply_permission.scope_id
        AND access_grant.status = 'active'
        AND bomi.permission_grant_eligible_at_scope(permission.code, permission.duty_scope, access_grant.scope_type, access_grant.scope_id)
    )
    WHEN current_actor_holds_supply_permission.permission_code LIKE 'asset.%' THEN EXISTS (
      SELECT 1
      FROM public.asset_permission_grants AS access_grant
      JOIN public.permissions AS permission ON permission.id = access_grant.permission_id
      WHERE access_grant.tenant_id = bomi.current_tenant_id()
        AND access_grant.actor_user_account_id = bomi.current_user_account_id()
        AND permission.code = current_actor_holds_supply_permission.permission_code
        AND access_grant.scope_type = current_actor_holds_supply_permission.scope_type
        AND access_grant.scope_id IS NOT DISTINCT FROM current_actor_holds_supply_permission.scope_id
        AND access_grant.status = 'active'
        AND bomi.permission_grant_eligible_at_scope(permission.code, permission.duty_scope, access_grant.scope_type, access_grant.scope_id)
    )
    ELSE false
  END
$$;

CREATE OR REPLACE FUNCTION bomi.current_actor_holds_fb_permission(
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
    FROM public.fb_permission_grants AS access_grant
    JOIN public.permissions AS permission ON permission.id = access_grant.permission_id
    WHERE access_grant.tenant_id = bomi.current_tenant_id()
      AND access_grant.actor_user_account_id = bomi.current_user_account_id()
      AND permission.code = current_actor_holds_fb_permission.permission_code
      AND access_grant.scope_type = current_actor_holds_fb_permission.scope_type
      AND access_grant.scope_id IS NOT DISTINCT FROM current_actor_holds_fb_permission.scope_id
      AND access_grant.status = 'active'
      AND bomi.permission_grant_eligible_at_scope(
        permission.code,
        permission.duty_scope,
        access_grant.scope_type,
        access_grant.scope_id
      )
  )
$$;

CREATE OR REPLACE FUNCTION bomi.current_actor_holds_reporting_permission(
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
    FROM public.reporting_permission_grants AS access_grant
    JOIN public.permissions AS permission ON permission.id = access_grant.permission_id
    WHERE access_grant.tenant_id = bomi.current_tenant_id()
      AND access_grant.actor_user_account_id = bomi.current_user_account_id()
      AND permission.code = current_actor_holds_reporting_permission.permission_code
      AND access_grant.scope_type = current_actor_holds_reporting_permission.scope_type
      AND access_grant.scope_id IS NOT DISTINCT FROM current_actor_holds_reporting_permission.scope_id
      AND access_grant.status = 'active'
      AND bomi.permission_grant_eligible_at_scope(
        permission.code,
        permission.duty_scope,
        access_grant.scope_type,
        access_grant.scope_id
      )
  )
$$;

CREATE OR REPLACE FUNCTION bomi.current_actor_holds_ai_permission(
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
    FROM public.ai_permission_grants AS access_grant
    JOIN public.permissions AS permission ON permission.id = access_grant.permission_id
    WHERE access_grant.tenant_id = bomi.current_tenant_id()
      AND access_grant.actor_user_account_id = bomi.current_user_account_id()
      AND permission.code = current_actor_holds_ai_permission.permission_code
      AND access_grant.scope_type = current_actor_holds_ai_permission.scope_type
      AND access_grant.scope_id IS NOT DISTINCT FROM current_actor_holds_ai_permission.scope_id
      AND access_grant.status = 'active'
      AND bomi.permission_grant_eligible_at_scope(
        permission.code,
        permission.duty_scope,
        access_grant.scope_type,
        access_grant.scope_id
      )
  )
$$;

CREATE OR REPLACE FUNCTION bomi.current_actor_holds_hospitality_permission(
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
    FROM public.hospitality_permission_grants AS access_grant
    JOIN public.permissions AS permission ON permission.id = access_grant.permission_id
    WHERE access_grant.tenant_id = bomi.current_tenant_id()
      AND access_grant.actor_user_account_id = bomi.current_user_account_id()
      AND permission.code = current_actor_holds_hospitality_permission.permission_code
      AND access_grant.scope_type = current_actor_holds_hospitality_permission.scope_type
      AND access_grant.scope_id IS NOT DISTINCT FROM current_actor_holds_hospitality_permission.scope_id
      AND access_grant.status = 'active'
      AND bomi.permission_grant_eligible_at_scope(
        permission.code,
        permission.duty_scope,
        access_grant.scope_type,
        access_grant.scope_id
      )
  )
$$;

CREATE OR REPLACE FUNCTION bomi.current_actor_holds_construction_permission(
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
    FROM public.construction_permission_grants AS access_grant
    JOIN public.permissions AS permission ON permission.id = access_grant.permission_id
    WHERE access_grant.tenant_id = bomi.current_tenant_id()
      AND access_grant.actor_user_account_id = bomi.current_user_account_id()
      AND permission.code = current_actor_holds_construction_permission.permission_code
      AND access_grant.scope_type = current_actor_holds_construction_permission.scope_type
      AND access_grant.scope_id IS NOT DISTINCT FROM current_actor_holds_construction_permission.scope_id
      AND access_grant.status = 'active'
      AND bomi.permission_grant_eligible_at_scope(
        permission.code,
        permission.duty_scope,
        access_grant.scope_type,
        access_grant.scope_id
      )
  )
$$;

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
      AND bomi.permission_grant_eligible_at_scope(
        permission.code,
        permission.duty_scope,
        access_grant.scope_type,
        access_grant.scope_id
      )
  )
$$;

CREATE OR REPLACE FUNCTION bomi.commerce_business_write_allowed(
  target_business uuid,
  permission_code text
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.commerce_permission_grants AS access_grant
    JOIN public.permissions AS permission ON permission.id = access_grant.permission_id
    WHERE access_grant.tenant_id = bomi.current_tenant_id()
      AND access_grant.actor_user_account_id = bomi.current_user_account_id()
      AND permission.code = commerce_business_write_allowed.permission_code
      AND access_grant.status = 'active'
      AND (
        (access_grant.scope_type = 'tenant' AND access_grant.scope_id IS NULL)
        OR (access_grant.scope_type = 'business' AND access_grant.scope_id = commerce_business_write_allowed.target_business)
      )
      AND bomi.permission_grant_eligible_at_scope(
        permission.code,
        permission.duty_scope,
        access_grant.scope_type,
        access_grant.scope_id
      )
  )
$$;

-- Inactive owners must not block ordinary updates (e.g. withdrawing an activation row) that leave ownership unchanged.
CREATE OR REPLACE FUNCTION bomi.reject_inactive_owner()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  IF TG_OP = 'UPDATE'
     AND NEW.owner_user_account_id IS NOT DISTINCT FROM OLD.owner_user_account_id THEN
    RETURN NEW;
  END IF;
  IF NOT bomi.account_is_active_member(NEW.tenant_id, NEW.owner_user_account_id) THEN
    RAISE EXCEPTION 'owner is not an active member of the tenant' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END
$$;

-- Audit events keep the full new row plus the prior status for explicit transition display.
-- Trigger-only SECURITY DEFINER posture matches 0014: no request role EXECUTE grant.
CREATE OR REPLACE FUNCTION bomi.record_organisation_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  audit_payload jsonb;
BEGIN
  audit_payload := pg_catalog.to_jsonb(NEW);
  IF TG_OP = 'UPDATE'
     AND pg_catalog.to_jsonb(OLD) ? 'status'
  THEN
    audit_payload := audit_payload
      || pg_catalog.jsonb_build_object(
        'previous_status', pg_catalog.to_jsonb(OLD) ->> 'status'
      );
  END IF;
  PERFORM bomi.append_audit_event(
    NEW.tenant_id,
    pg_catalog.lower(TG_OP),
    TG_TABLE_NAME,
    NEW.id,
    audit_payload
  );
  RETURN NEW;
END
$$;

-- Registered-activity audit rows are readable to scoped grant administrators
-- through the dedicated history API without broadening general audit access.
DROP POLICY IF EXISTS audit_events_activity_grant_admin_select ON public.audit_events;
CREATE POLICY audit_events_activity_grant_admin_select ON public.audit_events
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND object_type = 'industry_module_activations'
    AND EXISTS (
      SELECT 1
        FROM public.access_permission_grants AS g
        JOIN public.permissions AS p ON p.id = g.permission_id
       WHERE g.tenant_id = audit_events.tenant_id
         AND g.actor_user_account_id = bomi.current_user_account_id()
         AND p.code = 'access.manage_grants'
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
             g.scope_type = COALESCE(NULLIF(audit_events.payload->>'scope_type', ''), '')
             AND g.scope_id IS NOT DISTINCT FROM (
               CASE
                 WHEN audit_events.payload->>'scope_id' ~*
                   '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                   THEN (audit_events.payload->>'scope_id')::uuid
                 ELSE NULL
               END
             )
           )
           OR (
             g.scope_type = 'business'
             AND audit_events.payload->>'scope_type' IN ('brand', 'branch', 'location')
             AND g.scope_id = bomi.scope_business_id(
               audit_events.tenant_id,
               audit_events.payload->>'scope_type',
               CASE
                 WHEN audit_events.payload->>'scope_id' ~*
                   '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                   THEN (audit_events.payload->>'scope_id')::uuid
                 ELSE NULL
               END
             )
           )
         )
    )
  );

REVOKE ALL ON FUNCTION bomi.permission_industry_module(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.permission_industry_module(text, text) TO bomi_app;
REVOKE ALL ON FUNCTION bomi.module_active_for_grant_scope_in_tenant(uuid, text, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.module_active_for_grant_scope_in_tenant(uuid, text, text, uuid) TO bomi_app;
REVOKE ALL ON FUNCTION bomi.module_active_for_grant_scope(text, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.module_active_for_grant_scope(text, text, uuid) TO bomi_app;
REVOKE ALL ON FUNCTION bomi.permission_grant_eligible_at_scope_in_tenant(uuid, text, text, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.permission_grant_eligible_at_scope_in_tenant(uuid, text, text, text, uuid) TO bomi_app;
REVOKE ALL ON FUNCTION bomi.permission_grant_eligible_at_scope(text, text, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.permission_grant_eligible_at_scope(text, text, text, uuid) TO bomi_app;
REVOKE ALL ON FUNCTION bomi.actor_has_operational_grant_for_business(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.actor_has_operational_grant_for_business(uuid) TO bomi_app;
REVOKE ALL ON FUNCTION bomi.authorised_operating_contexts(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.authorised_operating_contexts(uuid) TO bomi_app;
REVOKE ALL ON FUNCTION bomi.current_actor_may_cross_module(text, text, text, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.current_actor_may_cross_module(text, text, text, text, uuid) TO bomi_app;
REVOKE ALL ON FUNCTION bomi.reject_inactive_owner() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.reject_inactive_owner() TO bomi_app;
REVOKE ALL ON FUNCTION bomi.record_organisation_change() FROM PUBLIC, bomi_app;

-- Preserve the AI task worker's existing trigger/definer call path in deployed
-- environments where the role exists. The disposable core schema has no AI role.
DO $ai_worker_grants$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'bomi_ai_task_worker_owner') THEN
    GRANT EXECUTE ON FUNCTION bomi.permission_industry_module(text, text) TO bomi_ai_task_worker_owner;
    GRANT EXECUTE ON FUNCTION bomi.module_active_for_grant_scope_in_tenant(uuid, text, text, uuid) TO bomi_ai_task_worker_owner;
    GRANT EXECUTE ON FUNCTION bomi.module_active_for_grant_scope(text, text, uuid) TO bomi_ai_task_worker_owner;
    GRANT EXECUTE ON FUNCTION bomi.permission_grant_eligible_at_scope_in_tenant(uuid, text, text, text, uuid) TO bomi_ai_task_worker_owner;
    GRANT EXECUTE ON FUNCTION bomi.permission_grant_eligible_at_scope(text, text, text, uuid) TO bomi_ai_task_worker_owner;
    GRANT EXECUTE ON FUNCTION bomi.scope_business_id(uuid, text, uuid) TO bomi_ai_task_worker_owner;
    GRANT SELECT ON TABLE public.industry_module_activations TO bomi_ai_task_worker_owner;
  END IF;
END
$ai_worker_grants$;
