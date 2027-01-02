-- BOMI Moments WP05 — restricted sharing, consent, removal requests, downloads, retention holds.
-- Additive. Not applied to any hosted database by this file.

-- Reuse the dedicated BYPASSRLS maintenance owner and NOBYPASSRLS caller roles
-- introduced by 0035, creating them if this migration is applied to an environment
-- where 0035 is not yet present. The caller group has no table privileges.
DO $moments_roles$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'bomi_media_maintenance_owner') THEN
    CREATE ROLE bomi_media_maintenance_owner
      NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT BYPASSRLS;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'bomi_media_maintenance') THEN
    CREATE ROLE bomi_media_maintenance
      NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
  END IF;
END
$moments_roles$;

DO $moments_role_validation$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_roles
     WHERE rolname = 'bomi_media_maintenance_owner'
       AND NOT (
         rolcanlogin = false AND rolsuper = false AND rolcreatedb = false
         AND rolcreaterole = false AND rolinherit = false AND rolbypassrls = true
       )
  ) THEN
    RAISE EXCEPTION 'bomi_media_maintenance_owner must be NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT BYPASSRLS'
      USING ERRCODE = '42501';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_roles
     WHERE rolname = 'bomi_media_maintenance'
       AND NOT (
         rolcanlogin = false AND rolsuper = false AND rolcreatedb = false
         AND rolcreaterole = false AND rolinherit = false AND rolbypassrls = false
       )
  ) THEN
    RAISE EXCEPTION 'bomi_media_maintenance must be NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS'
      USING ERRCODE = '42501';
  END IF;
END
$moments_role_validation$;

REVOKE bomi_media_maintenance_owner FROM bomi_media_maintenance;
DO $moments_revoke_memberships$
DECLARE
  role_name text;
BEGIN
  FOREACH role_name IN ARRAY ARRAY[
    'bomi_app', 'bomi_login', 'anon', 'authenticated', 'service_role', 'authenticator'
  ] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = role_name) THEN
      EXECUTE pg_catalog.format('REVOKE bomi_media_maintenance FROM %I', role_name);
      EXECUTE pg_catalog.format('REVOKE bomi_media_maintenance_owner FROM %I', role_name);
    END IF;
  END LOOP;
END
$moments_revoke_memberships$;

GRANT USAGE ON SCHEMA bomi TO bomi_media_maintenance_owner, bomi_media_maintenance;
GRANT USAGE ON SCHEMA public TO bomi_media_maintenance_owner;

ALTER TABLE moments_events
  ADD COLUMN retention_hold boolean NOT NULL DEFAULT false,
  ADD COLUMN retention_hold_reason text,
  ADD COLUMN retention_hold_set_at timestamptz,
  ADD COLUMN retention_hold_set_by uuid REFERENCES user_accounts (id);

ALTER TABLE moments_media
  ADD COLUMN retention_hold boolean NOT NULL DEFAULT false,
  ADD COLUMN retention_hold_reason text,
  ADD COLUMN retention_hold_set_at timestamptz,
  ADD COLUMN retention_hold_set_by uuid REFERENCES user_accounts (id);

COMMENT ON COLUMN moments_events.retention_hold IS
  'Operational/legal retention hold set by an authorised Moments events manager; prevents retention purge for every media item in the event.';
COMMENT ON COLUMN moments_media.retention_hold IS
  'Operational/legal retention hold on a single media item; prevents retention purge for that item.';

CREATE TABLE moments_share_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  business_id uuid NOT NULL,
  installation_id uuid NOT NULL,
  event_id uuid NOT NULL,
  label text,
  token_hash text NOT NULL UNIQUE CHECK (token_hash ~ '^[a-f0-9]{64}$'),
  purpose text NOT NULL CHECK (purpose IN ('gallery_view', 'gallery_download')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  revoked_by uuid REFERENCES user_accounts (id),
  created_by uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, event_id, id),
  FOREIGN KEY (tenant_id, business_id) REFERENCES businesses (tenant_id, id),
  FOREIGN KEY (tenant_id, business_id, installation_id)
    REFERENCES app_installations (tenant_id, business_id, id),
  FOREIGN KEY (tenant_id, business_id, event_id)
    REFERENCES moments_events (tenant_id, business_id, id)
);

COMMENT ON TABLE moments_share_grants IS
  'Restricted gallery sharing credentials. Only the SHA-256 token hash is stored; the plaintext token is returned once at issue. Purpose is gallery_view (view only) or gallery_download (view and download).';

CREATE INDEX moments_share_grants_event_idx
  ON moments_share_grants (tenant_id, event_id, status, expires_at);

CREATE TABLE moments_consent_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  business_id uuid NOT NULL,
  installation_id uuid NOT NULL,
  event_id uuid NOT NULL,
  upload_grant_id uuid NOT NULL,
  upload_session_id uuid,
  media_id uuid REFERENCES moments_media (id) ON DELETE SET NULL,
  notice_version text NOT NULL CHECK (length(btrim(notice_version)) > 0 AND length(notice_version) <= 80),
  consent_granted boolean NOT NULL DEFAULT true CHECK (consent_granted = true),
  captured_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, upload_session_id),
  FOREIGN KEY (tenant_id, business_id) REFERENCES businesses (tenant_id, id),
  FOREIGN KEY (tenant_id, business_id, installation_id)
    REFERENCES app_installations (tenant_id, business_id, id),
  FOREIGN KEY (tenant_id, business_id, event_id)
    REFERENCES moments_events (tenant_id, business_id, id),
  FOREIGN KEY (tenant_id, event_id, upload_grant_id)
    REFERENCES moments_upload_grants (tenant_id, event_id, id),
  FOREIGN KEY (tenant_id, upload_session_id)
    REFERENCES moments_upload_sessions (tenant_id, id) ON DELETE SET NULL
);

COMMENT ON TABLE moments_consent_records IS
  'Versioned guest-upload consent records (notice version, timestamp, event/upload context). Append-only; retained as audit evidence.';

CREATE INDEX moments_consent_records_event_idx
  ON moments_consent_records (tenant_id, event_id, captured_at DESC);

CREATE TABLE moments_removal_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  public_reference text NOT NULL UNIQUE CHECK (public_reference ~ '^REM-[A-F0-9]{10}$'),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  business_id uuid NOT NULL,
  installation_id uuid NOT NULL,
  event_id uuid NOT NULL,
  media_id uuid REFERENCES moments_media (id) ON DELETE SET NULL,
  media_reference text CHECK (media_reference IS NULL OR media_reference ~ '^MOM-[A-F0-9]{10}$'),
  reason text NOT NULL CHECK (reason IN ('privacy', 'consent', 'incorrect', 'other')),
  details text NOT NULL CHECK (length(details) <= 2000),
  requester_name text CHECK (requester_name IS NULL OR length(requester_name) <= 120),
  requester_contact text CHECK (requester_contact IS NULL OR length(requester_contact) <= 200),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_review', 'resolved', 'declined')),
  resolution_action text CHECK (
    resolution_action IS NULL OR resolution_action IN (
      'remove_media', 'hide_media', 'reject_media', 'decline', 'resolve_no_action'
    )
  ),
  resolution_note text CHECK (resolution_note IS NULL OR length(resolution_note) <= 1000),
  resolved_by uuid REFERENCES user_accounts (id),
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, business_id, id),
  FOREIGN KEY (tenant_id, business_id) REFERENCES businesses (tenant_id, id),
  FOREIGN KEY (tenant_id, business_id, installation_id)
    REFERENCES app_installations (tenant_id, business_id, id),
  FOREIGN KEY (tenant_id, business_id, event_id)
    REFERENCES moments_events (tenant_id, business_id, id)
);

COMMENT ON TABLE moments_removal_requests IS
  'Guest/subject privacy or photo removal requests. Public submission exposes only a REM reference; operators review and resolve with an auditable decision.';

CREATE INDEX moments_removal_requests_event_idx
  ON moments_removal_requests (tenant_id, event_id, status, created_at DESC);
CREATE INDEX moments_removal_requests_business_idx
  ON moments_removal_requests (tenant_id, business_id, status);

CREATE TABLE moments_download_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  business_id uuid NOT NULL,
  event_id uuid NOT NULL,
  media_id uuid REFERENCES moments_media (id) ON DELETE SET NULL,
  share_grant_id uuid REFERENCES moments_share_grants (id) ON DELETE SET NULL,
  actor_user_account_id uuid REFERENCES user_accounts (id) ON DELETE SET NULL,
  context text NOT NULL CHECK (context IN ('operator', 'public_gallery', 'share')),
  kind text NOT NULL CHECK (kind IN ('individual', 'bulk')),
  outcome text NOT NULL CHECK (outcome IN ('allowed', 'denied')),
  media_count integer NOT NULL DEFAULT 0 CHECK (media_count >= 0),
  byte_size bigint NOT NULL DEFAULT 0 CHECK (byte_size >= 0),
  media_reference text CHECK (media_reference IS NULL OR media_reference ~ '^MOM-[A-F0-9]{10}$'),
  reason text CHECK (reason IS NULL OR length(reason) <= 120),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, business_id) REFERENCES businesses (tenant_id, id),
  FOREIGN KEY (tenant_id, business_id, event_id)
    REFERENCES moments_events (tenant_id, business_id, id)
);

COMMENT ON TABLE moments_download_events IS
  'Append-only download activity and authorisation outcome audit trail (operator, public gallery or restricted share context).';

CREATE INDEX moments_download_events_business_idx
  ON moments_download_events (tenant_id, business_id, created_at DESC);
CREATE INDEX moments_download_events_event_idx
  ON moments_download_events (tenant_id, event_id, created_at DESC);

CREATE OR REPLACE FUNCTION bomi.enforce_moments_share_grant_integrity()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
       OR NEW.business_id IS DISTINCT FROM OLD.business_id
       OR NEW.installation_id IS DISTINCT FROM OLD.installation_id
       OR NEW.event_id IS DISTINCT FROM OLD.event_id
       OR NEW.label IS DISTINCT FROM OLD.label
       OR NEW.token_hash IS DISTINCT FROM OLD.token_hash
       OR NEW.purpose IS DISTINCT FROM OLD.purpose
       OR NEW.expires_at IS DISTINCT FROM OLD.expires_at
       OR NEW.created_by IS DISTINCT FROM OLD.created_by
       OR NEW.created_at IS DISTINCT FROM OLD.created_at
    THEN
      RAISE EXCEPTION 'moments share grant identity is immutable' USING ERRCODE = '42501';
    END IF;
    IF OLD.status = 'revoked' AND NEW.status IS DISTINCT FROM 'revoked' THEN
      RAISE EXCEPTION 'a revoked moments share grant is terminal' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END
$$;

REVOKE ALL ON FUNCTION bomi.enforce_moments_share_grant_integrity() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.enforce_moments_share_grant_integrity() TO bomi_app;

CREATE TRIGGER moments_share_grants_integrity
  BEFORE INSERT OR UPDATE ON moments_share_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_moments_share_grant_integrity();

CREATE OR REPLACE FUNCTION bomi.enforce_moments_removal_request_integrity()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
       OR NEW.business_id IS DISTINCT FROM OLD.business_id
       OR NEW.installation_id IS DISTINCT FROM OLD.installation_id
       OR NEW.event_id IS DISTINCT FROM OLD.event_id
       OR NEW.public_reference IS DISTINCT FROM OLD.public_reference
       OR NEW.media_reference IS DISTINCT FROM OLD.media_reference
       OR NEW.reason IS DISTINCT FROM OLD.reason
       OR NEW.details IS DISTINCT FROM OLD.details
       OR NEW.requester_name IS DISTINCT FROM OLD.requester_name
       OR NEW.requester_contact IS DISTINCT FROM OLD.requester_contact
       OR NEW.created_at IS DISTINCT FROM OLD.created_at
    THEN
      RAISE EXCEPTION 'moments removal request identity is immutable' USING ERRCODE = '42501';
    END IF;
    IF OLD.status IN ('resolved', 'declined') AND NEW.status IS DISTINCT FROM OLD.status THEN
      RAISE EXCEPTION 'a closed moments removal request is terminal' USING ERRCODE = '42501';
    END IF;
    IF NEW.status IS DISTINCT FROM OLD.status AND NOT (
      (OLD.status = 'open' AND NEW.status IN ('in_review', 'resolved', 'declined'))
      OR (OLD.status = 'in_review' AND NEW.status IN ('resolved', 'declined'))
    ) THEN
      RAISE EXCEPTION 'invalid moments removal request state transition' USING ERRCODE = '23514';
    END IF;
    IF NEW.status IN ('resolved', 'declined')
       AND NEW.resolution_action IS NULL
    THEN
      RAISE EXCEPTION 'a closed moments removal request requires a resolution action' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END
$$;

REVOKE ALL ON FUNCTION bomi.enforce_moments_removal_request_integrity() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.enforce_moments_removal_request_integrity() TO bomi_app;

CREATE TRIGGER moments_removal_requests_integrity
  BEFORE INSERT OR UPDATE ON moments_removal_requests
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_moments_removal_request_integrity();

-- Link a newly finalised media row to its consent record without granting bomi_app UPDATE on consent history.
CREATE OR REPLACE FUNCTION bomi.moments_link_media_consent()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
BEGIN
  UPDATE public.moments_consent_records
     SET media_id = NEW.id
   WHERE tenant_id = NEW.tenant_id
     AND upload_session_id = NEW.upload_session_id
     AND media_id IS NULL;
  RETURN NEW;
END
$$;

REVOKE ALL ON FUNCTION bomi.moments_link_media_consent() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.moments_link_media_consent() TO bomi_app;

CREATE TRIGGER moments_media_consent_link
  AFTER INSERT ON moments_media
  FOR EACH ROW EXECUTE FUNCTION bomi.moments_link_media_consent();
