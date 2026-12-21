-- Hosted recruitment intake apply for mandate 63843.
-- Adds consent timestamp/evidence and a controlled test-application marker.
-- Does not publish vacancies, enable unrestricted public intake, or create workforce records.
--
-- After approval, as database owner:
--   SELECT set_config('bomi.recruitment_intake_apply_authorized', '63843', false);
--   then execute this file with ON_ERROR_STOP.

SELECT set_config(
  'bomi.recruitment_intake_apply_authorized',
  current_setting('bomi.recruitment_intake_apply_authorized', true),
  false
);

DO $auth$
BEGIN
  IF current_setting('bomi.recruitment_intake_apply_authorized', true) IS DISTINCT FROM '63843' THEN
    RAISE EXCEPTION 'Refusing hosted recruitment intake apply. Set bomi.recruitment_intake_apply_authorized=63843 only after explicit owner approval.';
  END IF;
END
$auth$;

DO $preflight$
BEGIN
  IF to_regclass('public.recruitment_applications') IS NULL THEN
    RAISE EXCEPTION 'Recruitment applications table is missing. Apply 0058 first.';
  END IF;
END
$preflight$;

BEGIN;

ALTER TABLE recruitment_applications
  ADD COLUMN IF NOT EXISTS consent_recorded_at timestamptz,
  ADD COLUMN IF NOT EXISTS consent_evidence jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS is_test boolean NOT NULL DEFAULT false;

UPDATE recruitment_applications
   SET consent_recorded_at = submitted_at
 WHERE consent_recorded_at IS NULL
   AND consent_recorded = true;

ALTER TABLE recruitment_applications
  ALTER COLUMN consent_recorded_at SET NOT NULL;

ALTER TABLE recruitment_applications
  DROP CONSTRAINT IF EXISTS recruitment_applications_consent_evidence_object;

ALTER TABLE recruitment_applications
  ADD CONSTRAINT recruitment_applications_consent_evidence_object
  CHECK (jsonb_typeof(consent_evidence) = 'object');

COMMENT ON COLUMN recruitment_applications.consent_recorded_at IS
  'Timestamp when the applicant consent checkbox was accepted for the recorded privacy-notice version.';

COMMENT ON COLUMN recruitment_applications.consent_evidence IS
  'Non-secret consent evidence: notice version, source and whether the submission used the controlled test path.';

COMMENT ON COLUMN recruitment_applications.is_test IS
  'True when the application was submitted through the controlled owner-test intake path. Test applications are not workforce records.';

COMMIT;
