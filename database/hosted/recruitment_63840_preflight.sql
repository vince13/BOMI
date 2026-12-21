-- Read-only hosted recruitment preflight for mandate 63840.
-- Safe to run without apply authorization. Does not change schema or grants.

SELECT
  to_regclass('public.recruitment_openings') IS NOT NULL AS recruitment_openings_present,
  to_regclass('public.recruitment_applications') IS NOT NULL AS recruitment_applications_present,
  to_regclass('public.recruitment_permission_grants') IS NOT NULL AS recruitment_grants_present,
  to_regclass('public.workforce_members') IS NOT NULL AS workforce_members_present,
  to_regclass('public.employments') IS NOT NULL AS employments_present,
  to_regclass('public.positions') IS NOT NULL AS positions_present,
  to_regclass('public.commerce_storefronts') IS NOT NULL AS commerce_storefronts_present,
  (SELECT count(*) FROM permissions WHERE code LIKE 'recruitment.%') AS recruitment_permission_count;

SELECT publication_state, status, slug, tenant_id, business_id
  FROM commerce_storefronts
 WHERE id = '127c440f-a853-4794-a00b-53dacaed8564';

SELECT right(key_prefix, 4) AS prefix_last4,
       key_version,
       revoked_at IS NOT NULL AS revoked,
       expires_at IS NOT NULL AS has_expiry
  FROM commerce_storefront_credentials
 WHERE storefront_id = '127c440f-a853-4794-a00b-53dacaed8564'
 ORDER BY created_at;

SELECT name, status, owner_user_account_id
  FROM businesses
 WHERE id = '4f7342ef-3379-48dc-94df-ec7c6329c752';

SELECT user_account_id, status
  FROM tenant_memberships
 WHERE tenant_id = 'b98b020f-3696-4309-bf8d-30870d0890fa'
   AND user_account_id = '652180de-295c-4157-9c27-dcd343494a07';
