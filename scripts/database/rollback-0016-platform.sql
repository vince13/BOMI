-- BOMI-IMPL-017 verification-only inverse of 0016 platform DDL (not onboarding table drops).
-- Run only on disposable DB after removing tenant-scope grant rows that require nullable scope_id.
-- Helper/function bodies restored separately from 0005 / 0015 sources in verification harness.

DROP INDEX IF EXISTS public.workflow_permission_grants_tenant_workflow_approve_one_active;
DROP INDEX IF EXISTS public.onboarding_reviews_one_decision_per_revision_reviewer;

DELETE FROM public.workflow_permission_grants WHERE scope_type = 'tenant';

ALTER TABLE public.workflow_permission_grants DROP CONSTRAINT IF EXISTS workflow_permission_grants_scope_type_check;

ALTER TABLE public.workflow_permission_grants ALTER COLUMN scope_id SET NOT NULL;

ALTER TABLE public.workflow_permission_grants
  ADD CONSTRAINT workflow_permission_grants_scope_type_check
  CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location'));