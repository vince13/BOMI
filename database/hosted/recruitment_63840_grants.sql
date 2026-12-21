-- Hosted recruitment grants for mandate 63840.
-- Do not run without explicit owner approval.
-- Recruitment grants do not confer workforce employment authority.
-- Candidate administrator is D Sams Administrator, pending owner confirmation.
--
-- After approval, as database owner:
--   SELECT set_config('bomi.recruitment_grants_authorized', '63840', false);
--   SELECT set_config('bomi.tenant_id', 'b98b020f-3696-4309-bf8d-30870d0890fa', false);
--   SELECT set_config('bomi.user_account_id', '62caf84d-a558-4e02-bf41-23776f8e1ea0', false);
--   then execute this file with ON_ERROR_STOP.
-- Tenant session context is required because organisation-scope triggers compare
-- against bomi.current_tenant_id().

SELECT set_config('bomi.recruitment_grants_authorized', current_setting('bomi.recruitment_grants_authorized', true), false);
SELECT set_config(
  'bomi.tenant_id',
  COALESCE(NULLIF(current_setting('bomi.tenant_id', true), ''), 'b98b020f-3696-4309-bf8d-30870d0890fa'),
  false
);
SELECT set_config(
  'bomi.user_account_id',
  COALESCE(NULLIF(current_setting('bomi.user_account_id', true), ''), '62caf84d-a558-4e02-bf41-23776f8e1ea0'),
  false
);

DO $auth$
BEGIN
  IF current_setting('bomi.recruitment_grants_authorized', true) IS DISTINCT FROM '63840' THEN
    RAISE EXCEPTION 'Refusing hosted recruitment grants. Set bomi.recruitment_grants_authorized=63840 only after explicit owner approval.';
  END IF;
END
$auth$;

DO $preflight$
DECLARE
  candidate uuid := '652180de-295c-4157-9c27-dcd343494a07';
  grant_owner uuid := '62caf84d-a558-4e02-bf41-23776f8e1ea0';
  tenant uuid := 'b98b020f-3696-4309-bf8d-30870d0890fa';
  business uuid := '4f7342ef-3379-48dc-94df-ec7c6329c752';
BEGIN
  IF to_regclass('public.recruitment_permission_grants') IS NULL THEN
    RAISE EXCEPTION 'Recruitment schema is missing. Apply 63840 SQL first.';
  END IF;
  IF (SELECT count(*) FROM permissions WHERE code IN ('recruitment.read','recruitment.manage','recruitment.hire')) <> 3 THEN
    RAISE EXCEPTION 'Recruitment permissions are missing.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM businesses
     WHERE id = business AND tenant_id = tenant AND status = 'active'
  ) THEN
    RAISE EXCEPTION 'D Sams business scope is missing or inactive.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM user_accounts WHERE id = candidate AND status = 'active'
  ) THEN
    RAISE EXCEPTION 'Candidate recruitment administrator account is missing or inactive.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM user_accounts WHERE id = grant_owner AND status = 'active'
  ) THEN
    RAISE EXCEPTION 'Grant owner account is missing or inactive.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM tenant_memberships
     WHERE tenant_id = tenant
       AND user_account_id = candidate
       AND status = 'active'
  ) THEN
    RAISE EXCEPTION 'Candidate administrator is not an active D Sams tenant member.';
  END IF;
END
$preflight$;

BEGIN;

INSERT INTO recruitment_permission_grants (
  tenant_id,
  actor_user_account_id,
  permission_id,
  scope_type,
  scope_id,
  status,
  owner_user_account_id
)
SELECT
  'b98b020f-3696-4309-bf8d-30870d0890fa'::uuid,
  '652180de-295c-4157-9c27-dcd343494a07'::uuid,
  permission.id,
  'business',
  '4f7342ef-3379-48dc-94df-ec7c6329c752'::uuid,
  'active',
  '62caf84d-a558-4e02-bf41-23776f8e1ea0'::uuid
FROM permissions AS permission
WHERE permission.code IN ('recruitment.read', 'recruitment.manage', 'recruitment.hire')
  AND NOT EXISTS (
    SELECT 1
      FROM recruitment_permission_grants AS existing
     WHERE existing.tenant_id = 'b98b020f-3696-4309-bf8d-30870d0890fa'
       AND existing.actor_user_account_id = '652180de-295c-4157-9c27-dcd343494a07'
       AND existing.permission_id = permission.id
       AND existing.scope_type = 'business'
       AND existing.scope_id = '4f7342ef-3379-48dc-94df-ec7c6329c752'
       AND existing.status = 'active'
  );

DO $postflight$
BEGIN
  IF (
    SELECT count(*)
      FROM recruitment_permission_grants AS grant_row
      JOIN permissions AS permission ON permission.id = grant_row.permission_id
     WHERE grant_row.tenant_id = 'b98b020f-3696-4309-bf8d-30870d0890fa'
       AND grant_row.actor_user_account_id = '652180de-295c-4157-9c27-dcd343494a07'
       AND grant_row.scope_type = 'business'
       AND grant_row.scope_id = '4f7342ef-3379-48dc-94df-ec7c6329c752'
       AND grant_row.status = 'active'
       AND permission.code IN ('recruitment.read', 'recruitment.manage', 'recruitment.hire')
  ) <> 3 THEN
    RAISE EXCEPTION 'Candidate administrator does not hold all three recruitment grants.';
  END IF;
END
$postflight$;

COMMIT;

-- Additional administrators, if later named by the owner, must receive the same
-- three business-scoped grants. Do not grant tenant-wide recruitment authority.
-- Hire confirmation still separately requires workforce.manage_employment and
-- tenant membership invitation authority.
