-- Hosted recruitment rollback for mandate 63840.
-- Do not run without explicit owner approval.
-- Default path refuses rollback when any recruitment application exists.
-- After an approved export, set bomi.recruitment_rollback_allow_data=EXPORT_CONFIRMED.
--
-- After approval, as database owner:
--   SELECT set_config('bomi.recruitment_rollback_authorized', '63840', false);
--   then execute this file with ON_ERROR_STOP.

SELECT set_config('bomi.recruitment_rollback_authorized', current_setting('bomi.recruitment_rollback_authorized', true), false);

DO $auth$
BEGIN
  IF current_setting('bomi.recruitment_rollback_authorized', true) IS DISTINCT FROM '63840' THEN
    RAISE EXCEPTION 'Refusing hosted recruitment rollback. Set bomi.recruitment_rollback_authorized=63840 only after explicit owner approval.';
  END IF;
  IF to_regclass('public.recruitment_applications') IS NOT NULL
     AND EXISTS (SELECT 1 FROM recruitment_applications)
     AND current_setting('bomi.recruitment_rollback_allow_data', true) IS DISTINCT FROM 'EXPORT_CONFIRMED' THEN
    RAISE EXCEPTION 'Recruitment applications exist. Export them and set bomi.recruitment_rollback_allow_data=EXPORT_CONFIRMED before rollback.';
  END IF;
END
$auth$;

-- >>> BEGIN database/rollback/recruitment_63839_rollback.sql
BEGIN;

DROP POLICY IF EXISTS recruitment_application_events_insert ON recruitment_application_events;
DROP POLICY IF EXISTS recruitment_application_events_select ON recruitment_application_events;
DROP POLICY IF EXISTS recruitment_application_documents_insert ON recruitment_application_documents;
DROP POLICY IF EXISTS recruitment_application_documents_delete ON recruitment_application_documents;
DROP POLICY IF EXISTS recruitment_application_documents_select ON recruitment_application_documents;
DROP POLICY IF EXISTS recruitment_application_notes_insert ON recruitment_application_notes;
DROP POLICY IF EXISTS recruitment_application_notes_select ON recruitment_application_notes;
DROP POLICY IF EXISTS recruitment_applications_update ON recruitment_applications;
DROP POLICY IF EXISTS recruitment_applications_insert ON recruitment_applications;
DROP POLICY IF EXISTS recruitment_applications_select ON recruitment_applications;
DROP POLICY IF EXISTS recruitment_openings_update ON recruitment_openings;
DROP POLICY IF EXISTS recruitment_openings_insert ON recruitment_openings;
DROP POLICY IF EXISTS recruitment_openings_select ON recruitment_openings;
DROP POLICY IF EXISTS recruitment_permission_grants_update ON recruitment_permission_grants;
DROP POLICY IF EXISTS recruitment_permission_grants_insert ON recruitment_permission_grants;
DROP POLICY IF EXISTS recruitment_permission_grants_select ON recruitment_permission_grants;

DROP TABLE IF EXISTS recruitment_application_events;
DROP TABLE IF EXISTS recruitment_application_documents;
DROP TABLE IF EXISTS recruitment_application_notes;
DROP TABLE IF EXISTS recruitment_applications;
DROP TABLE IF EXISTS recruitment_openings;
DROP TABLE IF EXISTS recruitment_permission_grants;

DROP FUNCTION IF EXISTS bomi.enforce_recruitment_grant_administration();
DROP FUNCTION IF EXISTS bomi.current_actor_holds_recruitment_permission(text, text, uuid);

DELETE FROM permissions
 WHERE id IN (
   '11111111-1111-4111-8111-111111111196',
   '11111111-1111-4111-8111-111111111197',
   '11111111-1111-4111-8111-111111111198'
 )
   AND code IN ('recruitment.read', 'recruitment.manage', 'recruitment.hire');

COMMIT;
-- <<< END database/rollback/recruitment_63839_rollback.sql

DO $postflight$
BEGIN
  IF to_regclass('public.recruitment_openings') IS NOT NULL THEN
    RAISE EXCEPTION 'Rollback left recruitment_openings in place.';
  END IF;
  IF to_regclass('public.workforce_members') IS NULL THEN
    RAISE EXCEPTION 'Rollback removed workforce_members.';
  END IF;
END
$postflight$;
