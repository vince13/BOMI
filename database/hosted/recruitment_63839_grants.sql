-- Hosted recruitment grants. Do not apply without explicit owner approval.
-- Superseded for execution by database/hosted/recruitment_63840_grants.sql.
-- Replace the administrator user-account UUID after the owner names the D Sams administrators.
-- Recruitment grants do not confer workforce employment authority.

-- Example, not executable until the owner supplies the administrator account:
-- INSERT INTO recruitment_permission_grants (
--   tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id
-- )
-- SELECT
--   'b98b020f-3696-4309-bf8d-30870d0890fa'::uuid,
--   '<DSAMS_ADMIN_USER_ACCOUNT_ID>'::uuid,
--   permission.id,
--   'business',
--   '4f7342ef-3379-48dc-94df-ec7c6329c752'::uuid,
--   'active',
--   '<GRANT_OWNER_USER_ACCOUNT_ID>'::uuid
-- FROM permissions AS permission
-- WHERE permission.code IN ('recruitment.read', 'recruitment.manage', 'recruitment.hire');

SELECT
  'b98b020f-3696-4309-bf8d-30870d0890fa'::uuid AS tenant_id,
  '4f7342ef-3379-48dc-94df-ec7c6329c752'::uuid AS business_id,
  '127c440f-a853-4794-a00b-53dacaed8564'::uuid AS storefront_id,
  'Grant recruitment.read, recruitment.manage and recruitment.hire only after owner approval.' AS instruction;
