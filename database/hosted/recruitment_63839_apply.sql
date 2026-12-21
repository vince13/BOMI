-- Exact hosted recruitment apply sequence for mandate 63839.
-- Superseded for execution by database/hosted/recruitment_63840_apply.sql.
-- Do not run without explicit owner approval.
-- Apply in this order, once, as a database owner. These files are not idempotent
-- CREATE TABLE scripts.

-- 1. database/migrations/0058_recruitment.sql
-- 2. database/functions/009_recruitment.sql
-- 3. database/policies/034_recruitment_rls.sql
-- 4. database/hosted/recruitment_63839_grants.sql  -- only after the owner names administrators

-- Pre-checks (read-only):
--   SELECT to_regclass('public.recruitment_openings');
--   SELECT code FROM permissions WHERE code LIKE 'recruitment.%';
--   SELECT to_regclass('public.workforce_members'), to_regclass('public.employments'), to_regclass('public.positions');
-- Expected before first apply: recruitment_openings is null; workforce tables exist.

-- Post-checks:
--   SELECT to_regclass('public.recruitment_openings') IS NOT NULL;
--   SELECT count(*) FROM permissions WHERE code IN ('recruitment.read','recruitment.manage','recruitment.hire');
--   SELECT relrowsecurity AND relforcerowsecurity FROM pg_class WHERE relname = 'recruitment_applications';

SELECT
  'Apply 0058, then 009, then 034. Do not apply 0057 as part of recruitment. Keep public intake disabled.' AS instruction;
