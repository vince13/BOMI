-- MB-WP11 hosted read-only business activity audit (no DML).
-- Run against staging/production Postgres with a read-only role or psql as authorised observer.
-- Tenant: D Sams group (Model A) — adjust IDs if your environment differs.

-- Documented IDs (cross-business investigation):
--   tenant_id:  b98b020f-3696-4309-bf8d-30870d0890fa
--   D Sams business: 4f7342ef-3379-48dc-94df-ec7c6329c752
--   Acme business:  283da677-d491-4140-895e-de6eee730f46

\set tenant_id 'b98b020f-3696-4309-bf8d-30870d0890fa'
\set dsams_business '4f7342ef-3379-48dc-94df-ec7c6329c752'
\set acme_business '283da677-d491-4140-895e-de6eee730f46'

SELECT b.id, b.name, b.status, b.owner_user_account_id
  FROM businesses b
 WHERE b.tenant_id = :'tenant_id'::uuid
   AND b.id IN (:'dsams_business'::uuid, :'acme_business'::uuid)
 ORDER BY b.name;

SELECT a.module_code,
       a.scope_type,
       a.scope_id,
       a.status,
       a.activated_at,
       a.owner_user_account_id
  FROM industry_module_activations a
 WHERE a.tenant_id = :'tenant_id'::uuid
   AND a.scope_type = 'business'
   AND a.scope_id IN (:'dsams_business'::uuid, :'acme_business'::uuid)
 ORDER BY a.scope_id, a.module_code;

-- Hospitality/F&B/construction permission grants at each business (sample namespaces)
SELECT b.name AS business_name,
       p.code AS permission_code,
       g.status,
       g.scope_type,
       g.scope_id
  FROM hospitality_permission_grants g
  JOIN permissions p ON p.id = g.permission_id
  JOIN businesses b ON b.tenant_id = g.tenant_id AND b.id = g.scope_id
 WHERE g.tenant_id = :'tenant_id'::uuid
   AND g.scope_type = 'business'
   AND g.scope_id IN (:'dsams_business'::uuid, :'acme_business'::uuid)
   AND g.status = 'active'
UNION ALL
SELECT b.name, p.code, g.status, g.scope_type, g.scope_id
  FROM fb_permission_grants g
  JOIN permissions p ON p.id = g.permission_id
  JOIN businesses b ON b.tenant_id = g.tenant_id AND b.id = g.scope_id
 WHERE g.tenant_id = :'tenant_id'::uuid
   AND g.scope_type = 'business'
   AND g.scope_id IN (:'dsams_business'::uuid, :'acme_business'::uuid)
   AND g.status = 'active'
UNION ALL
SELECT b.name, p.code, g.status, g.scope_type, g.scope_id
  FROM construction_permission_grants g
  JOIN permissions p ON p.id = g.permission_id
  JOIN businesses b ON b.tenant_id = g.tenant_id AND b.id = g.scope_id
 WHERE g.tenant_id = :'tenant_id'::uuid
   AND g.scope_type = 'business'
   AND g.scope_id IN (:'dsams_business'::uuid, :'acme_business'::uuid)
   AND g.status = 'active'
 ORDER BY business_name, permission_code;

SELECT s.id AS storefront_id,
       s.business_id,
       b.name AS business_name,
       s.name,
       s.slug,
       s.status,
       s.publication_state
  FROM commerce_storefronts s
  JOIN businesses b ON b.tenant_id = s.tenant_id AND b.id = s.business_id
 WHERE s.tenant_id = :'tenant_id'::uuid
   AND s.business_id IN (:'dsams_business'::uuid, :'acme_business'::uuid)
 ORDER BY b.name, s.name;

SELECT o.id AS order_id,
       o.business_id,
       b.name AS business_name,
       o.public_reference,
       o.status,
       o.placed_at
  FROM commerce_orders o
  JOIN businesses b ON b.tenant_id = o.tenant_id AND b.id = o.business_id
 WHERE o.tenant_id = :'tenant_id'::uuid
   AND o.business_id IN (:'dsams_business'::uuid, :'acme_business'::uuid)
 ORDER BY o.placed_at DESC
 LIMIT 20;