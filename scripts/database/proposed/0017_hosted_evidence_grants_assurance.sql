-- OWNER-EXECUTED PROPOSAL (not applied by agents).
-- Grants evidence.capture + evidence.read (+ optional audit.read) for hosted assurance visual/E2E.
-- Run only after confirming business node exists (verification queries below).
--
-- Catalogue permission IDs (0003_evidence_audit_foundation.sql):
--   evidence.capture  11111111-1111-4111-8111-111111111109
--   evidence.read     11111111-1111-4111-8111-111111111110
--   audit.read        11111111-1111-4111-8111-111111111112
--
-- Seed references (hosted-staging-seed.mjs):
--   Tenant A   aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa
--   Admin UA   55555555-5555-4555-8555-555555555555  (JWT sub 66666666-6666-4666-8666-666666666666)
--   Business   aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab   (disposable/core-api fixture; confirm on hosted)

-- === 1. Pre-flight (read-only) ===
-- SELECT id, legal_name FROM tenants WHERE id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid;
-- SELECT id, name FROM businesses WHERE tenant_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid;
-- SELECT id, supabase_user_id FROM user_accounts WHERE id = '55555555-5555-4555-8555-555555555555'::uuid;

-- === 2. Grants (execute as database owner / reviewed admin session) ===
-- Grantor MUST hold access.manage_grants at this scope (bootstrap admin at tenant root qualifies via administration rules).
-- Replace business UUID if pre-flight shows a different active business id.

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
  '55555555-5555-4555-8555-555555555555'::uuid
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

-- Optional: audit panel on /evidence (separate catalogue permission)
-- INSERT INTO evidence_permission_grants (...) audit.read 11111111-1111-4111-8111-111111111112
-- OR grant audit.read via reporting module table if your deployment uses split audit grants — verify catalogue.

-- === 3. Post-flight verification ===
-- SELECT p.code, g.scope_type, g.scope_id, g.status
-- FROM evidence_permission_grants g
-- JOIN permissions p ON p.id = g.permission_id
-- WHERE g.tenant_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid
--   AND g.actor_user_account_id = '55555555-5555-4555-8555-555555555555'::uuid
--   AND p.code IN ('evidence.capture', 'evidence.read')
--   AND g.status = 'active';

-- API check after grants (operator JWT for sub 66666666-…, X-Tenant-Id / session tenant aaaaaaaa-…):
-- POST /api/v1/evidence/upload-intents with scopeType business + scopeId above → expect 201 when R2 write works.