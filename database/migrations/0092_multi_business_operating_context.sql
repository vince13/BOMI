-- Multi-business enablement: operating context discovery and owner-controlled activation duties.

INSERT INTO permissions (id, code, name, duty_scope, description)
VALUES
  (
    '22222222-2222-4222-8222-222222220901',
    'shared.initiate_business_activation',
    'Initiate business activation',
    'shared',
    'Start owner-controlled activation of an additional business under a group tenant or request an independent tenant. Does not grant operational access to other businesses.'
  ),
  (
    '22222222-2222-4222-8222-222222220902',
    'shared.view_group_reporting',
    'View group reporting',
    'shared',
    'Read consolidated reporting across businesses in one tenant when explicitly authorised. Does not grant operational access to every business.'
  )
ON CONFLICT (code) DO NOTHING;

CREATE OR REPLACE FUNCTION bomi.actor_may_operate_business(p_business_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = pg_catalog, public
AS $$
  SELECT EXISTS (
    SELECT 1
      FROM businesses AS b
     WHERE b.id = p_business_id
       AND b.tenant_id = bomi.current_tenant_id()
       AND b.status = 'active'
       AND (
         b.owner_user_account_id = bomi.current_user_account_id()
         OR EXISTS (
           SELECT 1
             FROM access_permission_grants AS g
            WHERE g.tenant_id = b.tenant_id
              AND g.actor_user_account_id = bomi.current_user_account_id()
              AND g.status = 'active'
              AND g.scope_type = 'business'
              AND g.scope_id = b.id
         )
       )
  );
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
  accessible AS (
    SELECT b.tenant_id, b.id AS business_id, b.name AS business_name,
           (b.owner_user_account_id = p_user_account_id) AS is_business_owner
      FROM businesses AS b
      JOIN member_tenants AS mt ON mt.tenant_id = b.tenant_id
     WHERE b.status = 'active'
       AND (
         b.owner_user_account_id = p_user_account_id
         OR EXISTS (
           SELECT 1
             FROM access_permission_grants AS g
            WHERE g.tenant_id = b.tenant_id
              AND g.actor_user_account_id = p_user_account_id
              AND g.status = 'active'
              AND g.scope_type = 'business'
              AND g.scope_id = b.id
         )
       )
  ),
  tenant_business_counts AS (
    SELECT tenant_id, COUNT(*)::int AS cnt
      FROM accessible
     GROUP BY tenant_id
  )
  SELECT a.tenant_id,
         mt.tenant_legal_name,
         a.business_id,
         a.business_name,
         CASE WHEN tbc.cnt > 1 THEN 'model_a' ELSE 'model_b' END AS arrangement,
         a.is_business_owner
    FROM accessible AS a
    JOIN member_tenants AS mt ON mt.tenant_id = a.tenant_id
    JOIN tenant_business_counts AS tbc ON tbc.tenant_id = a.tenant_id
   ORDER BY mt.tenant_legal_name, a.business_name, a.business_id;
$$;

REVOKE ALL ON FUNCTION bomi.actor_may_operate_business(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.actor_may_operate_business(uuid) TO bomi_app;

REVOKE ALL ON FUNCTION bomi.authorised_operating_contexts(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.authorised_operating_contexts(uuid) TO bomi_app;