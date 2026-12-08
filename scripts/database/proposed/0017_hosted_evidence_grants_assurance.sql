-- OWNER-EXECUTED PROPOSAL (not applied by agents).
-- Grants evidence.capture + evidence.read for hosted assurance / E2E.
--
-- WHY plain INSERT fails in Supabase SQL Editor:
--   Sessions run as `postgres`, not `bomi_app`. `bomi.enforce_grant_administration()`
--   rejects non-bomi_app grant writes unless `access_permission_grants` bootstrap flag is set.
--   Error: 42501 grant administration is not granted
--
-- Fix: (1) bootstrap `access.manage_grants` as postgres, then (2) INSERT as `bomi_app`
-- with transaction-local `bomi.tenant_id` + `bomi.user_account_id` set to the grantor admin.
--
-- Business-scope evidence grants require grant administration at that **business** scope
-- (tenant-root manage_grants alone is not enough).

-- Constants (hosted-staging-seed.mjs)
--   Tenant   aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa
--   Admin UA 55555555-5555-4555-8555-555555555555  (JWT sub 66666666-6666-4666-8666-666666666666)
--   Business aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab   (core-api / PWA fixture; created in step 1b if missing)
--   Legal    aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaac   (parent of fixture business)
--
-- Error 23514 "bootstrap scope is outside the tenant" means the business UUID is not in `businesses`
-- for that tenant. `hosted-staging-seed.mjs` does not create org nodes — run step 1b first, OR
-- replace the business UUID below with an id from your pre-flight query.

-- === 1. Pre-flight (read-only) ===
-- SELECT id, legal_name FROM tenants WHERE id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid;
-- SELECT id, name FROM businesses WHERE tenant_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid;
-- SELECT id, supabase_user_id FROM user_accounts WHERE id = '55555555-5555-4555-8555-555555555555'::uuid;

-- === 1b. Provision assurance org nodes (skip if pre-flight already shows the fixture business) ===
-- Postgres provisioning only. Creates the same business id used in core-api tests / PWA scope.

BEGIN;

SET LOCAL session_replication_role = replica;
SELECT set_config('bomi.tenant_id', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', true);

INSERT INTO legal_entities (id, tenant_id, name, status, owner_user_account_id)
VALUES (
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaac'::uuid,
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid,
  'Hosted Assurance Legal',
  'active',
  '55555555-5555-4555-8555-555555555555'::uuid
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO businesses (id, tenant_id, legal_entity_id, name, status, owner_user_account_id)
VALUES (
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab'::uuid,
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid,
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaac'::uuid,
  'Hosted Assurance Business',
  'active',
  '55555555-5555-4555-8555-555555555555'::uuid
)
ON CONFLICT (id) DO NOTHING;

SET LOCAL session_replication_role = DEFAULT;
COMMIT;

-- === 2. Bootstrap grant administration (postgres session — do NOT SET ROLE bomi_app here) ===

SELECT bomi.bootstrap_grant_administrator(
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid,
  '55555555-5555-4555-8555-555555555555'::uuid,
  'tenant',
  NULL
)
WHERE NOT EXISTS (
  SELECT 1
  FROM access_permission_grants AS g
  JOIN permissions AS p ON p.id = g.permission_id
  WHERE g.tenant_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid
    AND g.actor_user_account_id = '55555555-5555-4555-8555-555555555555'::uuid
    AND p.code = 'access.manage_grants'
    AND g.scope_type = 'tenant'
    AND g.scope_id IS NULL
    AND g.status = 'active'
);

SELECT bomi.bootstrap_grant_administrator(
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid,
  '55555555-5555-4555-8555-555555555555'::uuid,
  'business',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab'::uuid
)
WHERE NOT EXISTS (
  SELECT 1
  FROM access_permission_grants AS g
  JOIN permissions AS p ON p.id = g.permission_id
  WHERE g.tenant_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid
    AND g.actor_user_account_id = '55555555-5555-4555-8555-555555555555'::uuid
    AND p.code = 'access.manage_grants'
    AND g.scope_type = 'business'
    AND g.scope_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab'::uuid
    AND g.status = 'active'
);

-- === 3. Evidence grants (must run as bomi_app with actor + tenant context) ===
--
-- Supabase SQL Editor runs as `postgres`, which is NOT granted `bomi_app` (only `bomi_login` is).
-- Error: 42501 permission denied to set role "bomi_app"
--
-- Self-grant: the admin CANNOT insert evidence grants for themselves (enforce_grant_administration).
-- Use scripts/database/hosted-evidence-grants-assurance.mjs (submitter appoints grants to admin).
--
-- **Option A (recommended):** From repo root, after steps 1b–2 succeed:
--   export DATABASE_ADMIN_URL='…'   # or BOMI_LOGIN_POOLER_PASSWORD + pooler vars
--   node scripts/database/hosted-evidence-grants-assurance.mjs
--
-- **Option B (SQL Editor one-off):** Grant membership, run block below, then optionally revoke:
--   GRANT bomi_app TO postgres;
--   -- … BEGIN / SET LOCAL ROLE / INSERT …
--   REVOKE bomi_app FROM postgres;

BEGIN;

SET LOCAL ROLE bomi_app;

SELECT set_config('bomi.tenant_id', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', true);
SELECT set_config('bomi.user_account_id', '55555555-5555-4555-8555-555555555555', true);

-- Grantee = admin; session actor must be a different user with business access.manage_grants (e.g. submitter).
-- SELECT set_config('bomi.user_account_id', '11111111-1111-4111-8111-111111111111', true);

INSERT INTO evidence_permission_grants (
  tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id
)
SELECT
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid,
  '55555555-5555-4555-8555-555555555555'::uuid,
  perm.id,
  'business',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab'::uuid,
  'active',
  '11111111-1111-4111-8111-111111111111'::uuid
FROM permissions AS perm
WHERE perm.code IN ('evidence.capture', 'evidence.read')
  AND NOT EXISTS (
    SELECT 1 FROM evidence_permission_grants AS g
    WHERE g.tenant_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid
      AND g.actor_user_account_id = '55555555-5555-4555-8555-555555555555'::uuid
      AND g.permission_id = perm.id
      AND g.scope_type = 'business'
      AND g.scope_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab'::uuid
      AND g.status = 'active'
  );

COMMIT;

-- === 4. Post-flight verification (read-only) ===
-- SELECT p.code, g.scope_type, g.scope_id, g.status
-- FROM evidence_permission_grants g
-- JOIN permissions p ON p.id = g.permission_id
-- WHERE g.tenant_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid
--   AND g.actor_user_account_id = '55555555-5555-4555-8555-555555555555'::uuid
--   AND p.code IN ('evidence.capture', 'evidence.read')
--   AND g.status = 'active';

-- API: POST /api/v1/evidence/upload-intents (admin JWT sub 66666666-…, tenant aaaaaaaa-…) → expect 201 when R2 write is configured.