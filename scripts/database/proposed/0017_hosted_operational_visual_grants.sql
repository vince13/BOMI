-- OWNER-EXECUTED PROPOSAL (not applied by agents).
-- Grants broad operational permissions to hosted assurance ADMIN user account
-- 55555555-5555-4555-8555-555555555555 on tenant aaaaaaaa-… for staging visual QA.
-- Requires organisation nodes / module activation to exist for target scopes.

-- Example pattern only: owner must adapt node IDs from hosted seed legal_entities/businesses.
-- SELECT bomi.bootstrap_grant_administrator('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid,
--   '55555555-5555-4555-8555-555555555555'::uuid, 'tenant', NULL);

-- Finance / procurement write visibility (exact-node grants) — replace :business_id with live UUID:
-- INSERT INTO finance_permission_grants (...) VALUES (...);
-- INSERT INTO procurement_permission_grants (...) VALUES (...);

-- After grants: mint JWT for supabase subject 66666666-6666-4666-8666-666666666666 and re-capture PWA forms.