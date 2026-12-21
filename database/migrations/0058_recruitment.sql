-- Prepared for owner authorization. Do not apply to the hosted database until approved.
-- Reusable recruitment foundation. A job opening is not a workforce position.
-- An application is not an employment record. A hired candidate is not yet a workforce member.
-- Public catalogue and storefront commerce APIs must not read these tables.

INSERT INTO permissions (id, code, name, duty_scope, description) VALUES
  ('11111111-1111-4111-8111-111111111196', 'recruitment.read', 'Read recruitment', 'shared', 'Read job openings and applications at one organisational node. This does not grant workforce employment authority.'),
  ('11111111-1111-4111-8111-111111111197', 'recruitment.manage', 'Manage recruitment', 'shared', 'Create openings and move applications through recruitment stages at one organisational node. Hiring does not create a staff record.'),
  ('11111111-1111-4111-8111-111111111198', 'recruitment.hire', 'Confirm recruitment hire', 'shared', 'Prepare and confirm workforce onboarding from a hired application. Confirmation still requires workforce employment authority.')
ON CONFLICT DO NOTHING;

CREATE TABLE recruitment_permission_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  actor_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  permission_id uuid NOT NULL REFERENCES permissions (id),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  status text NOT NULL CHECK (status IN ('active', 'revoked')),
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id)
);

COMMENT ON TABLE recruitment_permission_grants IS
  'One recruitment permission for one actor at one exact node. Recruitment authority does not grant workforce, evidence or commerce authority.';

CREATE UNIQUE INDEX recruitment_permission_grants_one_active
  ON recruitment_permission_grants (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id)
  WHERE status = 'active';

CREATE TABLE recruitment_openings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  business_id uuid NOT NULL,
  storefront_id uuid,
  slug text NOT NULL CHECK (slug ~ '^[a-z0-9][a-z0-9-]{1,78}$'),
  title text NOT NULL CHECK (length(btrim(title)) > 0),
  department_label text NOT NULL CHECK (length(btrim(department_label)) > 0),
  employment_type text,
  work_pattern text,
  location_label text,
  summary text NOT NULL CHECK (length(btrim(summary)) > 0),
  description text,
  about_role text,
  responsibilities jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(responsibilities) = 'array'),
  requirements jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(requirements) = 'array'),
  nice_to_have jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(nice_to_have) = 'array'),
  reports_to text,
  openings_count integer NOT NULL DEFAULT 1 CHECK (openings_count BETWEEN 1 AND 50),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'closed', 'archived')),
  workforce_position_id uuid,
  scope_type text NOT NULL DEFAULT 'business' CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  created_by uuid REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, business_id, slug),
  FOREIGN KEY (tenant_id, business_id) REFERENCES businesses (tenant_id, id),
  FOREIGN KEY (tenant_id, workforce_position_id) REFERENCES positions (tenant_id, id)
);

COMMENT ON TABLE recruitment_openings IS
  'A published or draft recruitment opening. It is not an approved organisational position and does not create employment.';

CREATE TABLE recruitment_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  business_id uuid NOT NULL,
  storefront_id uuid,
  opening_id uuid NOT NULL,
  public_reference text NOT NULL CHECK (public_reference ~ '^APP-[A-F0-9]{10,16}$'),
  stage text NOT NULL DEFAULT 'new' CHECK (stage IN ('new', 'under_review', 'shortlisted', 'interview', 'offer', 'hired', 'rejected', 'withdrawn')),
  full_name text NOT NULL CHECK (length(btrim(full_name)) > 0),
  email text NOT NULL CHECK (length(btrim(email)) > 0),
  email_normalized text NOT NULL CHECK (email_normalized = lower(email_normalized)),
  phone text NOT NULL,
  location text NOT NULL,
  experience text NOT NULL,
  availability text NOT NULL,
  "current_role" text,
  portfolio_url text,
  message text NOT NULL,
  consent_recorded boolean NOT NULL CHECK (consent_recorded = true),
  privacy_notice_version text NOT NULL,
  fingerprint text NOT NULL,
  idempotency_key text,
  request_fingerprint text,
  reviewer_user_account_id uuid REFERENCES user_accounts (id),
  decision_reason text,
  hired_workforce_member_id uuid,
  hired_employment_id uuid,
  onboarding_confirmed_at timestamptz,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  scope_type text NOT NULL DEFAULT 'business' CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, public_reference),
  FOREIGN KEY (tenant_id, business_id) REFERENCES businesses (tenant_id, id),
  FOREIGN KEY (tenant_id, opening_id) REFERENCES recruitment_openings (tenant_id, id),
  FOREIGN KEY (tenant_id, hired_workforce_member_id) REFERENCES workforce_members (tenant_id, id),
  FOREIGN KEY (tenant_id, hired_employment_id) REFERENCES employments (tenant_id, id)
);

COMMENT ON TABLE recruitment_applications IS
  'A candidate application. It is not a workforce member, login, employment or team assignment.';

CREATE UNIQUE INDEX recruitment_applications_active_fingerprint
  ON recruitment_applications (tenant_id, fingerprint)
  WHERE stage NOT IN ('rejected', 'withdrawn');

CREATE UNIQUE INDEX recruitment_applications_idempotency
  ON recruitment_applications (tenant_id, storefront_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE TABLE recruitment_application_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  application_id uuid NOT NULL,
  note text NOT NULL CHECK (length(btrim(note)) > 0),
  interview_outcome text,
  offer_decision text,
  created_by uuid REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, application_id) REFERENCES recruitment_applications (tenant_id, id)
);

COMMENT ON TABLE recruitment_application_notes IS
  'Internal assessment notes. Candidates and public storefront clients cannot read these rows.';

CREATE TABLE recruitment_application_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  application_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('cv', 'supporting')),
  file_name text NOT NULL,
  content_type text NOT NULL,
  byte_size bigint NOT NULL CHECK (byte_size > 0 AND byte_size <= 5242880),
  checksum_sha256 text,
  storage_provider text NOT NULL DEFAULT 'r2-private',
  bucket text NOT NULL,
  object_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, object_key),
  FOREIGN KEY (tenant_id, application_id) REFERENCES recruitment_applications (tenant_id, id),
  CHECK (object_key ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/recruitment/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[A-Za-z0-9._-]+$'),
  CHECK (bucket <> 'public')
);

COMMENT ON TABLE recruitment_application_documents IS
  'Private CV and supporting-document metadata. Object keys must stay in the private recruitment prefix and never a public commerce bucket.';

CREATE TABLE recruitment_application_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  application_id uuid NOT NULL,
  event_type text NOT NULL,
  from_stage text,
  to_stage text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(payload) = 'object'),
  actor_user_account_id uuid REFERENCES user_accounts (id),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, application_id) REFERENCES recruitment_applications (tenant_id, id)
);

COMMENT ON TABLE recruitment_application_events IS
  'Append-only application history. Public ingress records submission without creating workforce audit authority.';

CREATE INDEX recruitment_openings_business_idx ON recruitment_openings (tenant_id, business_id, status);
CREATE INDEX recruitment_applications_opening_idx ON recruitment_applications (tenant_id, opening_id, stage, submitted_at);
CREATE INDEX recruitment_application_notes_idx ON recruitment_application_notes (tenant_id, application_id, created_at);
CREATE INDEX recruitment_application_events_idx ON recruitment_application_events (tenant_id, application_id, occurred_at);
CREATE UNIQUE INDEX recruitment_application_documents_one_cv
  ON recruitment_application_documents (tenant_id, application_id)
  WHERE kind = 'cv';

CREATE OR REPLACE FUNCTION bomi.enforce_recruitment_grant_administration()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
DECLARE
  permission_code text;
BEGIN
  SELECT permission.code INTO permission_code
  FROM public.permissions AS permission
  WHERE permission.id = NEW.permission_id;
  IF permission_code IS NULL OR permission_code NOT LIKE 'recruitment.%' THEN
    RAISE EXCEPTION 'permission is outside the recruitment catalogue' USING ERRCODE = '23514';
  END IF;
  IF CURRENT_USER <> 'bomi_app' THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
       OR NEW.actor_user_account_id IS DISTINCT FROM OLD.actor_user_account_id
       OR NEW.permission_id IS DISTINCT FROM OLD.permission_id
       OR NEW.scope_type IS DISTINCT FROM OLD.scope_type
       OR NEW.scope_id IS DISTINCT FROM OLD.scope_id
       OR NEW.owner_user_account_id IS DISTINCT FROM OLD.owner_user_account_id
       OR (OLD.status = 'revoked' AND NEW.status IS DISTINCT FROM 'revoked')
    THEN
      RAISE EXCEPTION 'a recruitment grant cannot be widened' USING ERRCODE = '42501';
    END IF;
  END IF;
  IF NOT bomi.grant_write_allowed(NEW.scope_type, NEW.scope_id, NEW.actor_user_account_id, false) THEN
    RAISE EXCEPTION 'grant administration is not granted' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$$;

REVOKE ALL ON FUNCTION bomi.enforce_recruitment_grant_administration() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.enforce_recruitment_grant_administration() TO bomi_app;

CREATE TRIGGER recruitment_permission_grants_administration
  BEFORE INSERT OR UPDATE ON recruitment_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_recruitment_grant_administration();
CREATE TRIGGER recruitment_permission_grants_owner
  BEFORE INSERT OR UPDATE ON recruitment_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER recruitment_permission_grants_scope
  BEFORE INSERT OR UPDATE ON recruitment_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER recruitment_permission_grants_audit
  AFTER INSERT OR UPDATE ON recruitment_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();
