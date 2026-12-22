-- Allow applications when optional applicant consent checkbox is unchecked.

ALTER TABLE recruitment_applications
  DROP CONSTRAINT IF EXISTS recruitment_applications_consent_recorded_check;

COMMENT ON COLUMN recruitment_applications.consent_recorded IS
  'True when the applicant opted in via the optional consent checkbox. False when they applied without checking it; the notice remains available on the careers site.';