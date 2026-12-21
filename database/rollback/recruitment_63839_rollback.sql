-- Local/recovery rollback for recruitment objects created by 0058, 009 and 034.
-- Do not run on hosted Supabase without explicit owner approval.
-- Safe only when recruitment tables contain no production applicant records,
-- or after an approved export.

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
