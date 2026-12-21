-- Vacancy management fields for owner-operated recruitment editing.
-- Apply after 0058. Does not publish vacancies or enable public intake.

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
