-- OWNER-EXECUTED PROPOSAL (G-C4) — not applied by agents.
-- Grants finance + procurement operational write permissions for hosted assurance tenant.
-- Pattern mirrors 0017_hosted_evidence_grants_assurance.sql (bootstrap + bomi_app session).
--
-- Tenant / business / admin UA: same fixtures as 0017 (core-api / PWA assurance).
-- Permissions granted at business scope:
--   finance.read, finance.manage_accounts, finance.post, finance.record_invoice
--   procurement.manage_suppliers, procurement.request, procurement.order, procurement.receive
--   inventory.read, inventory.manage, inventory.move (requisitions / receipts)
--
-- === Owner request (consolidated) ===
-- Execute this script in Supabase SQL Editor (or equivalent) after 0017 org nodes exist.
-- Confirm post-flight with operational effective-permissions for the assurance JWT actor.

-- Pre-flight:
-- SELECT code FROM permissions WHERE code LIKE 'finance.%' OR code LIKE 'procurement.%' ORDER BY code;
-- SELECT * FROM businesses WHERE tenant_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid;

-- (Grant INSERT blocks omitted — copy structure from 0017 sections 2–3, substituting grant tables:
--  finance_permission_grants, procurement_permission_grants, inventory_permission_grants.)