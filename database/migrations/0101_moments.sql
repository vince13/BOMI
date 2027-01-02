-- BOMI Moments WP03 — events, guest upload authorization, upload sessions, media and moderation.
-- Additive. Not applied to any hosted database by this file.
-- Reuses app installations, App Hub permissions/audit helpers, exact-node grants and FORCE RLS.

INSERT INTO permissions (id, code, name, duty_scope, description) VALUES
  ('11111111-1111-4111-8111-111111111213', 'moments.events.manage', 'Manage Moments events', 'shared', 'Create, edit, suspend, archive and configure BOMI Moments events, categories and guest upload access at one business.'),
  ('11111111-1111-4111-8111-111111111214', 'moments.media.moderate', 'Moderate Moments media', 'shared', 'Review, approve, reject, hide or remove uploaded event media at one business.'),
  ('11111111-1111-4111-8111-111111111215', 'moments.gallery.manage', 'Manage Moments galleries', 'shared', 'Publish, suspend, unpublish and configure access visibility for event galleries at one business.'),
  ('11111111-1111-4111-8111-111111111216', 'moments.media.download', 'Access Moments media', 'shared', 'Access authorised Moments media originals and derivatives at one business.');

UPDATE app_versions
   SET required_permissions = ARRAY[
     'moments.events.manage', 'moments.media.moderate', 'moments.gallery.manage', 'moments.media.download'
   ]::text[]
 WHERE app_id = 'b0a00000-0000-4000-8000-000000000001'
   AND version = '1.0.0';

CREATE TABLE moments_permission_grants (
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

COMMENT ON TABLE moments_permission_grants IS
  'One BOMI Moments permission for one actor at one exact node. Moments authority does not grant App Hub, commerce or other module authority.';

CREATE UNIQUE INDEX moments_permission_grants_one_active
  ON moments_permission_grants (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id)
  WHERE status = 'active';

CREATE INDEX moments_permission_grants_tenant_idx
  ON moments_permission_grants (tenant_id, actor_user_account_id);

CREATE TABLE moments_event_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  business_id uuid NOT NULL,
  installation_id uuid NOT NULL,
  code text NOT NULL CHECK (code ~ '^[a-z0-9][a-z0-9-]{1,40}$'),
  label text NOT NULL CHECK (length(btrim(label)) > 0),
  position integer NOT NULL DEFAULT 100 CHECK (position >= 0),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  created_by uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, business_id, installation_id, id),
  UNIQUE (tenant_id, installation_id, code),
  FOREIGN KEY (tenant_id, business_id) REFERENCES businesses (tenant_id, id),
  FOREIGN KEY (tenant_id, business_id, installation_id)
    REFERENCES app_installations (tenant_id, business_id, id)
);

COMMENT ON TABLE moments_event_categories IS
  'Configurable per-installation event categories. Defaults are seeded lazily for the installation; codes are immutable and labels/status/position are editable.';

CREATE INDEX moments_event_categories_installation_idx
  ON moments_event_categories (tenant_id, installation_id, status, position);

CREATE TABLE moments_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  business_id uuid NOT NULL,
  installation_id uuid NOT NULL,
  category_id uuid NOT NULL,
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  celebrant_or_organizer text NOT NULL CHECK (length(btrim(celebrant_or_organizer)) > 0),
  event_date date NOT NULL,
  start_time time,
  end_time time,
  description text,
  public_slug text NOT NULL UNIQUE CHECK (public_slug ~ '^[a-z0-9][a-z0-9-]{1,80}$'),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'archived')),
  upload_status text NOT NULL DEFAULT 'open' CHECK (upload_status IN ('open', 'closed')),
  gallery_status text NOT NULL DEFAULT 'draft' CHECK (gallery_status IN ('draft', 'published', 'unpublished', 'suspended')),
  gallery_visibility text NOT NULL DEFAULT 'private' CHECK (gallery_visibility IN ('private', 'restricted', 'public')),
  created_by uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  suspended_at timestamptz,
  suspended_by uuid REFERENCES user_accounts (id),
  archived_at timestamptz,
  archived_by uuid REFERENCES user_accounts (id),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, business_id, id),
  FOREIGN KEY (tenant_id, business_id) REFERENCES businesses (tenant_id, id),
  FOREIGN KEY (tenant_id, business_id, installation_id)
    REFERENCES app_installations (tenant_id, business_id, id),
  FOREIGN KEY (tenant_id, business_id, installation_id, category_id)
    REFERENCES moments_event_categories (tenant_id, business_id, installation_id, id)
);

COMMENT ON TABLE moments_events IS
  'Business-scoped BOMI Moments event linked to one installation. Guest QR routes use event-specific tokens, never this slug or internal id.';

CREATE INDEX moments_events_installation_idx
  ON moments_events (tenant_id, installation_id, status);
CREATE INDEX moments_events_business_idx
  ON moments_events (tenant_id, business_id, status);

CREATE TABLE moments_upload_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  business_id uuid NOT NULL,
  installation_id uuid NOT NULL,
  event_id uuid NOT NULL,
  label text,
  token_hash text NOT NULL UNIQUE CHECK (token_hash ~ '^[a-f0-9]{64}$'),
  purpose text NOT NULL DEFAULT 'upload' CHECK (purpose IN ('upload')),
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

COMMENT ON TABLE moments_upload_grants IS
  'Event-specific guest upload credential metadata. Only the SHA-256 token hash is stored; the plaintext token is returned once at issue time for QR/upload route use.';

CREATE INDEX moments_upload_grants_event_idx
  ON moments_upload_grants (tenant_id, event_id, status);

CREATE TABLE moments_upload_sessions (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  business_id uuid NOT NULL,
  installation_id uuid NOT NULL,
  event_id uuid NOT NULL,
  upload_grant_id uuid NOT NULL,
  idempotency_key text NOT NULL CHECK (idempotency_key ~ '^[A-Za-z0-9._:-]{16,128}$'),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'failed', 'expired')),
  expected_content_type text NOT NULL CHECK (expected_content_type IN ('image/jpeg', 'image/png', 'image/webp')),
  expected_byte_size bigint NOT NULL CHECK (expected_byte_size > 0),
  bucket text NOT NULL CHECK (length(btrim(bucket)) > 0),
  object_key text NOT NULL UNIQUE,
  original_filename text,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  failed_reason text,
  UNIQUE (tenant_id, id),
  UNIQUE (upload_grant_id, idempotency_key),
  FOREIGN KEY (tenant_id, business_id) REFERENCES businesses (tenant_id, id),
  FOREIGN KEY (tenant_id, event_id, upload_grant_id)
    REFERENCES moments_upload_grants (tenant_id, event_id, id),
  FOREIGN KEY (tenant_id, business_id, event_id)
    REFERENCES moments_events (tenant_id, business_id, id)
);

COMMENT ON TABLE moments_upload_sessions IS
  'Short-lived guest upload session bound to one event upload grant and one private object key. Completed sessions link one-to-one to media.';

CREATE INDEX moments_upload_sessions_grant_idx
  ON moments_upload_sessions (upload_grant_id, status, expires_at);

CREATE TABLE moments_media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  public_reference text NOT NULL UNIQUE CHECK (public_reference ~ '^MOM-[A-F0-9]{10}$'),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  business_id uuid NOT NULL,
  installation_id uuid NOT NULL,
  event_id uuid NOT NULL,
  upload_grant_id uuid NOT NULL,
  upload_session_id uuid NOT NULL UNIQUE REFERENCES moments_upload_sessions (id),
  bucket text NOT NULL CHECK (length(btrim(bucket)) > 0),
  object_key text NOT NULL,
  original_filename text,
  content_type text NOT NULL CHECK (content_type IN ('image/jpeg', 'image/png', 'image/webp')),
  byte_size bigint NOT NULL CHECK (byte_size > 0),
  checksum_sha256 text CHECK (checksum_sha256 IS NULL OR checksum_sha256 ~ '^[a-f0-9]{64}$'),
  width integer CHECK (width IS NULL OR width > 0),
  height integer CHECK (height IS NULL OR height > 0),
  moderation_status text NOT NULL DEFAULT 'pending' CHECK (moderation_status IN ('pending', 'approved', 'rejected', 'hidden', 'removed')),
  processing_status text NOT NULL DEFAULT 'ready' CHECK (processing_status IN ('pending', 'processing', 'ready', 'failed')),
  moderated_at timestamptz,
  moderated_by uuid REFERENCES user_accounts (id),
  moderation_reason text,
  retention_until timestamptz NOT NULL,
  uploaded_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, business_id, id),
  UNIQUE (bucket, object_key),
  FOREIGN KEY (tenant_id, business_id) REFERENCES businesses (tenant_id, id),
  FOREIGN KEY (tenant_id, event_id, upload_grant_id)
    REFERENCES moments_upload_grants (tenant_id, event_id, id),
  FOREIGN KEY (tenant_id, business_id, event_id)
    REFERENCES moments_events (tenant_id, business_id, id)
);

COMMENT ON TABLE moments_media IS
  'Private R2 media metadata. Binaries never live in Postgres. Only approved and processing-ready media may appear in galleries.';

CREATE INDEX moments_media_event_idx
  ON moments_media (tenant_id, event_id, moderation_status, processing_status, uploaded_at);
CREATE INDEX moments_media_business_idx
  ON moments_media (tenant_id, business_id, moderation_status);

CREATE TABLE moments_media_derivatives (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  business_id uuid NOT NULL,
  media_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('thumbnail')),
  bucket text NOT NULL CHECK (length(btrim(bucket)) > 0),
  object_key text NOT NULL CHECK (length(btrim(object_key)) > 0),
  content_type text NOT NULL CHECK (content_type IN ('image/jpeg')),
  byte_size bigint NOT NULL CHECK (byte_size > 0),
  width integer CHECK (width IS NULL OR width > 0),
  height integer CHECK (height IS NULL OR height > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (media_id, kind),
  UNIQUE (bucket, object_key),
  FOREIGN KEY (tenant_id, business_id, media_id)
    REFERENCES moments_media (tenant_id, business_id, id)
);

COMMENT ON TABLE moments_media_derivatives IS
  'Private derived media objects (thumbnail) linked to an original media record.';

CREATE TABLE moments_rate_limit_counters (
  bucket_key text NOT NULL CHECK (length(bucket_key) > 0),
  window_start timestamptz NOT NULL,
  hit_count integer NOT NULL CHECK (hit_count >= 0),
  PRIMARY KEY (bucket_key, window_start)
);

COMMENT ON TABLE moments_rate_limit_counters IS
  'Function-only counters for guest upload rate limits. No direct request-role privileges.';

CREATE OR REPLACE FUNCTION bomi.enforce_moments_grant_administration()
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
  IF permission_code IS NULL OR permission_code NOT LIKE 'moments.%' THEN
    RAISE EXCEPTION 'permission is outside the moments catalogue' USING ERRCODE = '23514';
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
      RAISE EXCEPTION 'a moments grant cannot be widened' USING ERRCODE = '42501';
    END IF;
  END IF;
  IF NOT bomi.grant_write_allowed(NEW.scope_type, NEW.scope_id, NEW.actor_user_account_id, false) THEN
    RAISE EXCEPTION 'grant administration is not granted' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$$;

REVOKE ALL ON FUNCTION bomi.enforce_moments_grant_administration() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.enforce_moments_grant_administration() TO bomi_app;

CREATE TRIGGER moments_permission_grants_administration
  BEFORE INSERT OR UPDATE ON moments_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_moments_grant_administration();
CREATE TRIGGER moments_permission_grants_owner
  BEFORE INSERT OR UPDATE ON moments_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER moments_permission_grants_scope
  BEFORE INSERT OR UPDATE ON moments_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER moments_permission_grants_audit
  AFTER INSERT OR UPDATE ON moments_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE OR REPLACE FUNCTION bomi.enforce_moments_category_integrity()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
       OR NEW.business_id IS DISTINCT FROM OLD.business_id
       OR NEW.installation_id IS DISTINCT FROM OLD.installation_id
       OR NEW.code IS DISTINCT FROM OLD.code
       OR NEW.created_by IS DISTINCT FROM OLD.created_by
       OR NEW.created_at IS DISTINCT FROM OLD.created_at
    THEN
      RAISE EXCEPTION 'moments category identity is immutable' USING ERRCODE = '42501';
    END IF;
    IF OLD.status = 'archived' AND NEW.status IS DISTINCT FROM 'archived' THEN
      RAISE EXCEPTION 'an archived moments category is terminal' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END
$$;

REVOKE ALL ON FUNCTION bomi.enforce_moments_category_integrity() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.enforce_moments_category_integrity() TO bomi_app;

CREATE TRIGGER moments_event_categories_integrity
  BEFORE INSERT OR UPDATE ON moments_event_categories
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_moments_category_integrity();

CREATE OR REPLACE FUNCTION bomi.enforce_moments_event_integrity()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
       OR NEW.business_id IS DISTINCT FROM OLD.business_id
       OR NEW.installation_id IS DISTINCT FROM OLD.installation_id
       OR NEW.created_by IS DISTINCT FROM OLD.created_by
       OR NEW.created_at IS DISTINCT FROM OLD.created_at
    THEN
      RAISE EXCEPTION 'moments event identity is immutable' USING ERRCODE = '42501';
    END IF;
    IF OLD.status = 'archived' THEN
      RAISE EXCEPTION 'an archived moments event is terminal' USING ERRCODE = '42501';
    END IF;
    IF NEW.status IS DISTINCT FROM OLD.status AND NOT (
      (OLD.status = 'active' AND NEW.status IN ('suspended', 'archived'))
      OR (OLD.status = 'suspended' AND NEW.status IN ('active', 'archived'))
    ) THEN
      RAISE EXCEPTION 'invalid moments event state transition' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END
$$;

REVOKE ALL ON FUNCTION bomi.enforce_moments_event_integrity() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.enforce_moments_event_integrity() TO bomi_app;

CREATE TRIGGER moments_events_integrity
  BEFORE INSERT OR UPDATE ON moments_events
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_moments_event_integrity();

CREATE OR REPLACE FUNCTION bomi.enforce_moments_upload_grant_integrity()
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
       OR NEW.token_hash IS DISTINCT FROM OLD.token_hash
       OR NEW.purpose IS DISTINCT FROM OLD.purpose
       OR NEW.expires_at IS DISTINCT FROM OLD.expires_at
       OR NEW.created_by IS DISTINCT FROM OLD.created_by
       OR NEW.created_at IS DISTINCT FROM OLD.created_at
    THEN
      RAISE EXCEPTION 'moments upload grant identity is immutable' USING ERRCODE = '42501';
    END IF;
    IF OLD.status = 'revoked' AND NEW.status IS DISTINCT FROM 'revoked' THEN
      RAISE EXCEPTION 'a revoked moments upload grant is terminal' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END
$$;

REVOKE ALL ON FUNCTION bomi.enforce_moments_upload_grant_integrity() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.enforce_moments_upload_grant_integrity() TO bomi_app;

CREATE TRIGGER moments_upload_grants_integrity
  BEFORE INSERT OR UPDATE ON moments_upload_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_moments_upload_grant_integrity();

CREATE OR REPLACE FUNCTION bomi.enforce_moments_upload_session_integrity()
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
       OR NEW.upload_grant_id IS DISTINCT FROM OLD.upload_grant_id
       OR NEW.idempotency_key IS DISTINCT FROM OLD.idempotency_key
       OR NEW.expected_content_type IS DISTINCT FROM OLD.expected_content_type
       OR NEW.expected_byte_size IS DISTINCT FROM OLD.expected_byte_size
       OR NEW.bucket IS DISTINCT FROM OLD.bucket
       OR NEW.object_key IS DISTINCT FROM OLD.object_key
       OR NEW.expires_at IS DISTINCT FROM OLD.expires_at
       OR NEW.created_at IS DISTINCT FROM OLD.created_at
    THEN
      RAISE EXCEPTION 'moments upload session identity is immutable' USING ERRCODE = '42501';
    END IF;
    IF OLD.status IN ('completed', 'failed', 'expired') AND NEW.status IS DISTINCT FROM OLD.status THEN
      RAISE EXCEPTION 'a terminal moments upload session cannot change state' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END
$$;

REVOKE ALL ON FUNCTION bomi.enforce_moments_upload_session_integrity() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.enforce_moments_upload_session_integrity() TO bomi_app;

CREATE TRIGGER moments_upload_sessions_integrity
  BEFORE INSERT OR UPDATE ON moments_upload_sessions
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_moments_upload_session_integrity();

CREATE OR REPLACE FUNCTION bomi.enforce_moments_media_integrity()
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
       OR NEW.upload_grant_id IS DISTINCT FROM OLD.upload_grant_id
       OR NEW.upload_session_id IS DISTINCT FROM OLD.upload_session_id
       OR NEW.public_reference IS DISTINCT FROM OLD.public_reference
       OR NEW.bucket IS DISTINCT FROM OLD.bucket
       OR NEW.object_key IS DISTINCT FROM OLD.object_key
       OR NEW.content_type IS DISTINCT FROM OLD.content_type
       OR NEW.byte_size IS DISTINCT FROM OLD.byte_size
       OR NEW.checksum_sha256 IS DISTINCT FROM OLD.checksum_sha256
       OR NEW.width IS DISTINCT FROM OLD.width
       OR NEW.height IS DISTINCT FROM OLD.height
       OR NEW.processing_status IS DISTINCT FROM OLD.processing_status
       OR NEW.retention_until IS DISTINCT FROM OLD.retention_until
       OR NEW.uploaded_at IS DISTINCT FROM OLD.uploaded_at
       OR NEW.created_at IS DISTINCT FROM OLD.created_at
    THEN
      RAISE EXCEPTION 'moments media identity is immutable' USING ERRCODE = '42501';
    END IF;
    IF NEW.moderation_status IS DISTINCT FROM OLD.moderation_status AND NOT (
      (OLD.moderation_status = 'pending' AND NEW.moderation_status IN ('approved', 'rejected', 'hidden', 'removed'))
      OR (OLD.moderation_status = 'approved' AND NEW.moderation_status IN ('rejected', 'hidden', 'removed'))
      OR (OLD.moderation_status = 'rejected' AND NEW.moderation_status IN ('approved', 'hidden', 'removed'))
      OR (OLD.moderation_status = 'hidden' AND NEW.moderation_status IN ('approved', 'rejected', 'removed'))
    ) THEN
      RAISE EXCEPTION 'invalid moments media moderation transition' USING ERRCODE = '23514';
    END IF;
    IF OLD.moderation_status = 'removed' THEN
      RAISE EXCEPTION 'removed moments media is terminal' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END
$$;

REVOKE ALL ON FUNCTION bomi.enforce_moments_media_integrity() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.enforce_moments_media_integrity() TO bomi_app;

CREATE TRIGGER moments_media_integrity
  BEFORE INSERT OR UPDATE ON moments_media
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_moments_media_integrity();
