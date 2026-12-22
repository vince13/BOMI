-- Operator archive for closed or inactive applications (register cleanup).

ALTER TABLE recruitment_applications
  ADD COLUMN IF NOT EXISTS archived_at timestamptz,
  ADD COLUMN IF NOT EXISTS archived_by uuid REFERENCES user_accounts (id);

CREATE INDEX IF NOT EXISTS recruitment_applications_archive_idx
  ON recruitment_applications (tenant_id, business_id, archived_at)
  WHERE archived_at IS NOT NULL;

COMMENT ON COLUMN recruitment_applications.archived_at IS
  'When set, the application is hidden from the active register and shown only in the archive view.';