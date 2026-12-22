-- Reviewers and observers for recruitment application follow-up.

CREATE TABLE IF NOT EXISTS recruitment_application_participants (
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  application_id uuid NOT NULL,
  user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  participant_role text NOT NULL CHECK (participant_role IN ('reviewer', 'observer')),
  assigned_by uuid REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, application_id, user_account_id),
  FOREIGN KEY (tenant_id, application_id)
    REFERENCES recruitment_applications (tenant_id, id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS recruitment_application_participants_application_idx
  ON recruitment_application_participants (tenant_id, application_id, participant_role);

COMMENT ON TABLE recruitment_application_participants IS
  'People following or working an application. Reviewers may manage the case; observers may read the hiring process.';

COMMENT ON COLUMN recruitment_application_participants.participant_role IS
  'reviewer: recruitment.manage or recruitment.hire at the application scope. observer: recruitment.read (view only).';

INSERT INTO recruitment_application_participants (
  tenant_id, application_id, user_account_id, participant_role, assigned_by
)
SELECT tenant_id, id, reviewer_user_account_id, 'reviewer', reviewer_user_account_id
  FROM recruitment_applications
 WHERE reviewer_user_account_id IS NOT NULL
ON CONFLICT (tenant_id, application_id, user_account_id) DO NOTHING;