-- Hosted vacancy-management apply for mandate 63842.
-- Adds paused status, publication timestamp, optional employment fields and opening history.
-- Does not publish vacancies or enable public intake.
-- Concatenated so it can run through psql or a node pg client.
--
-- After approval, as database owner:
--   SELECT set_config('bomi.recruitment_vacancy_apply_authorized', '63842', false);
--   then execute this file with ON_ERROR_STOP.

SELECT set_config(
  'bomi.recruitment_vacancy_apply_authorized',
  current_setting('bomi.recruitment_vacancy_apply_authorized', true),
  false
);

DO $auth$
BEGIN
  IF current_setting('bomi.recruitment_vacancy_apply_authorized', true) IS DISTINCT FROM '63842' THEN
    RAISE EXCEPTION 'Refusing hosted vacancy-management apply. Set bomi.recruitment_vacancy_apply_authorized=63842 only after explicit owner approval.';
  END IF;
END
$auth$;

DO $preflight$
BEGIN
  IF to_regclass('public.recruitment_openings') IS NULL THEN
    RAISE EXCEPTION 'Recruitment openings table is missing. Apply 0058 first.';
  END IF;
END
$preflight$;

BEGIN;

ALTER TABLE recruitment_openings
  DROP CONSTRAINT recruitment_openings_status_check;

ALTER TABLE recruitment_openings
  ADD CONSTRAINT recruitment_openings_status_check
  CHECK (status IN ('draft', 'published', 'paused', 'closed', 'archived'));

ALTER TABLE recruitment_openings
  ADD COLUMN IF NOT EXISTS salary_label text,
  ADD COLUMN IF NOT EXISTS skills jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS experience_requirements jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS application_deadline date,
  ADD COLUMN IF NOT EXISTS published_at timestamptz,
  ADD COLUMN IF NOT EXISTS updated_by uuid REFERENCES user_accounts (id);

ALTER TABLE recruitment_openings
  DROP CONSTRAINT IF EXISTS recruitment_openings_skills_check;
ALTER TABLE recruitment_openings
  ADD CONSTRAINT recruitment_openings_skills_check
  CHECK (jsonb_typeof(skills) = 'array');

ALTER TABLE recruitment_openings
  DROP CONSTRAINT IF EXISTS recruitment_openings_experience_requirements_check;
ALTER TABLE recruitment_openings
  ADD CONSTRAINT recruitment_openings_experience_requirements_check
  CHECK (jsonb_typeof(experience_requirements) = 'array');

COMMENT ON COLUMN recruitment_openings.salary_label IS
  'Owner-approved compensation wording. Leave empty until compensation is confirmed.';
COMMENT ON COLUMN recruitment_openings.published_at IS
  'Time the opening first became, or most recently returned to, published.';
COMMENT ON COLUMN recruitment_openings.application_deadline IS
  'Optional public application deadline. A passed deadline hides the opening from public listings.';

CREATE TABLE IF NOT EXISTS recruitment_opening_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  opening_id uuid NOT NULL,
  actor_user_account_id uuid REFERENCES user_accounts (id),
  event_type text NOT NULL CHECK (event_type IN ('created', 'updated', 'published', 'unpublished', 'paused', 'closed', 'reopened', 'archived')),
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, opening_id) REFERENCES recruitment_openings (tenant_id, id)
);

CREATE INDEX IF NOT EXISTS recruitment_opening_events_idx
  ON recruitment_opening_events (tenant_id, opening_id, created_at DESC);

COMMENT ON TABLE recruitment_opening_events IS
  'Operator history for vacancy create, edit and publication changes. Not a public catalogue.';

REVOKE ALL ON TABLE recruitment_opening_events FROM PUBLIC;
GRANT SELECT, INSERT ON recruitment_opening_events TO bomi_app;

ALTER TABLE recruitment_opening_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE recruitment_opening_events FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS recruitment_opening_events_select ON recruitment_opening_events;
CREATE POLICY recruitment_opening_events_select ON recruitment_opening_events
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND EXISTS (
      SELECT 1
        FROM recruitment_openings AS opening
       WHERE opening.tenant_id = recruitment_opening_events.tenant_id
         AND opening.id = recruitment_opening_events.opening_id
         AND bomi.current_actor_holds_recruitment_permission(
           'recruitment.read',
           opening.scope_type,
           opening.scope_id
         )
    )
  );

DROP POLICY IF EXISTS recruitment_opening_events_insert ON recruitment_opening_events;
CREATE POLICY recruitment_opening_events_insert ON recruitment_opening_events
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND actor_user_account_id = bomi.current_user_account_id()
    AND EXISTS (
      SELECT 1
        FROM recruitment_openings AS opening
       WHERE opening.tenant_id = recruitment_opening_events.tenant_id
         AND opening.id = recruitment_opening_events.opening_id
         AND bomi.current_actor_holds_recruitment_permission(
           'recruitment.manage',
           opening.scope_type,
           opening.scope_id
         )
    )
  );

DO $postflight$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_name = 'recruitment_openings' AND column_name = 'published_at'
  ) THEN
    RAISE EXCEPTION 'published_at missing after vacancy-management apply.';
  END IF;
  IF to_regclass('public.recruitment_opening_events') IS NULL THEN
    RAISE EXCEPTION 'recruitment_opening_events missing after apply.';
  END IF;
END
$postflight$;

COMMIT;
