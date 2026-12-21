-- Rollback for 0060 / 63843 consent and test-intake columns.
-- Does not drop recruitment tables or published vacancies.

BEGIN;

ALTER TABLE recruitment_applications
  DROP CONSTRAINT IF EXISTS recruitment_applications_consent_evidence_object;

ALTER TABLE recruitment_applications
  DROP COLUMN IF EXISTS is_test,
  DROP COLUMN IF EXISTS consent_evidence,
  DROP COLUMN IF EXISTS consent_recorded_at;

COMMIT;
