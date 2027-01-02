-- BOMI App Hub WP01 helper functions. Apply after database/migrations/0099_app_hub_foundation.sql.
-- These helpers enforce exact-node app permission checks and write app hub audit records.

CREATE OR REPLACE FUNCTION bomi.current_actor_holds_apps_permission(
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
    FROM public.apps_permission_grants AS access_grant
    JOIN public.permissions AS permission ON permission.id = access_grant.permission_id
    WHERE access_grant.tenant_id = bomi.current_tenant_id()
      AND access_grant.actor_user_account_id = bomi.current_user_account_id()
      AND permission.code = current_actor_holds_apps_permission.permission_code
      AND access_grant.scope_type = current_actor_holds_apps_permission.scope_type
      AND access_grant.scope_id = current_actor_holds_apps_permission.scope_id
      AND access_grant.status = 'active'
  )
$$;

REVOKE ALL ON FUNCTION bomi.current_actor_holds_apps_permission(text, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.current_actor_holds_apps_permission(text, text, uuid) TO bomi_app;

CREATE OR REPLACE FUNCTION bomi.record_app_hub_audit(
  target_action text,
  target_object_type text,
  target_object_id uuid,
  target_payload jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  actor uuid;
BEGIN
  actor := bomi.current_user_account_id();
  IF actor IS NULL OR NOT bomi.is_active_member(bomi.current_tenant_id()) THEN
    RAISE EXCEPTION 'app hub audit requires an active session actor' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.audit_events (tenant_id, actor_user_account_id, action, object_type, object_id, payload)
  VALUES (
    bomi.current_tenant_id(),
    actor,
    record_app_hub_audit.target_action,
    record_app_hub_audit.target_object_type,
    record_app_hub_audit.target_object_id,
    COALESCE(record_app_hub_audit.target_payload, '{}'::jsonb)
  );
END
$$;

REVOKE ALL ON FUNCTION bomi.record_app_hub_audit(text, text, uuid, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.record_app_hub_audit(text, text, uuid, jsonb) TO bomi_app;

-- Keep operating-business discovery and operating-business authority aligned with
-- the App Hub grant table. Equivalent to the 0095 definitions plus apps_permission_grants.

CREATE OR REPLACE FUNCTION bomi.actor_has_operational_grant_for_business(p_business_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = pg_catalog, public
AS $$
  WITH grants AS (
    SELECT g.scope_type, g.scope_id
      FROM (
        SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM access_permission_grants
        UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM workforce_permission_grants
        UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM workflow_permission_grants
        UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM evidence_permission_grants
        UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM finance_permission_grants
        UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM procurement_permission_grants
        UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM inventory_permission_grants
        UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM asset_permission_grants
        UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM fb_permission_grants
        UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM hospitality_permission_grants
        UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM construction_permission_grants
        UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM reporting_permission_grants
        UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM ai_permission_grants
        UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM recruitment_permission_grants
        UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM apps_permission_grants
      ) AS g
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
          SELECT 1
            FROM (
              SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM access_permission_grants
              UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM workforce_permission_grants
              UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM workflow_permission_grants
              UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM evidence_permission_grants
              UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM finance_permission_grants
              UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM procurement_permission_grants
              UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM inventory_permission_grants
              UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM asset_permission_grants
              UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM fb_permission_grants
              UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM hospitality_permission_grants
              UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM construction_permission_grants
              UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM reporting_permission_grants
              UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM ai_permission_grants
              UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM recruitment_permission_grants
              UNION ALL SELECT tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status FROM apps_permission_grants
            ) AS g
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

REVOKE ALL ON FUNCTION bomi.actor_has_operational_grant_for_business(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.actor_has_operational_grant_for_business(uuid) TO bomi_app;
REVOKE ALL ON FUNCTION bomi.authorised_operating_contexts(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.authorised_operating_contexts(uuid) TO bomi_app;
