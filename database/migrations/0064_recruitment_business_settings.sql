-- Per-business recruitment controls for careers website intake.
-- Does not publish vacancies or create workforce records.

CREATE TABLE IF NOT EXISTS recruitment_business_settings (
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  business_id uuid NOT NULL,
  public_intake_enabled boolean NOT NULL DEFAULT false,
  test_intake_enabled boolean NOT NULL DEFAULT false,
  privacy_notice_version text NOT NULL DEFAULT '1.0'
    CHECK (length(btrim(privacy_notice_version)) > 0 AND length(privacy_notice_version) <= 80),
  updated_by uuid REFERENCES user_accounts (id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, business_id),
  FOREIGN KEY (tenant_id, business_id) REFERENCES businesses (tenant_id, id)
);

COMMENT ON TABLE recruitment_business_settings IS
  'Owner-controlled careers website intake for one business. Published vacancies may be visible while application intake stays off.';

COMMENT ON COLUMN recruitment_business_settings.public_intake_enabled IS
  'When true, the careers website may submit genuine applications for published vacancies.';

COMMENT ON COLUMN recruitment_business_settings.test_intake_enabled IS
  'When true and public intake is off, the controlled owner-test application path may be used.';