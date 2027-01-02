-- BOMI App Hub WP01 — Integration ecosystem foundation.
-- Additive. Not applied to any hosted database by this file.
-- Reuses existing tenants, businesses, permissions, audit and FORCE RLS conventions.
-- Application installations are deliberately separate from industry_module_activations.
-- Application catalogue rows are BOMI-owned seed data: bomi_app receives SELECT only.

INSERT INTO permissions (id, code, name, duty_scope, description) VALUES
  ('11111111-1111-4111-8111-111111111206', 'apps.catalogue.read', 'Read application catalogue', 'shared', 'Read available BOMI applications and their published versions at one organisational node.'),
  ('11111111-1111-4111-8111-111111111207', 'apps.install', 'Install application', 'shared', 'Install an available BOMI application for one business. Installation does not publish it or grant other permissions.'),
  ('11111111-1111-4111-8111-111111111208', 'apps.manage', 'Manage application installations', 'shared', 'View installations, activate, suspend, reactivate or read installation history at one organisational node.'),
  ('11111111-1111-4111-8111-111111111209', 'apps.configure', 'Configure application installation', 'shared', 'Update validated versioned configuration or upgrade an installed application at one organisational node.'),
  ('11111111-1111-4111-8111-111111111210', 'apps.placements.manage', 'Manage application placements', 'shared', 'Create and configure application website placements at one organisational node.'),
  ('11111111-1111-4111-8111-111111111211', 'apps.publish', 'Publish application placement', 'shared', 'Publish, suspend or unpublish an approved application placement at one organisational node.'),
  ('11111111-1111-4111-8111-111111111212', 'apps.uninstall', 'Uninstall application', 'shared', 'Uninstall an installed application without silently destroying retained business data.');

CREATE TABLE app_catalogue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  app_key text NOT NULL UNIQUE CHECK (app_key ~ '^[a-z0-9][a-z0-9._-]{1,99}$'),
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  description text NOT NULL CHECK (length(btrim(description)) > 0),
  icon_asset text,
  publisher text NOT NULL CHECK (length(btrim(publisher)) > 0),
  origin text NOT NULL CHECK (origin IN ('bomi_native', 'approved_third_party', 'business_specific')),
  category text NOT NULL CHECK (length(btrim(category)) > 0),
  availability_status text NOT NULL DEFAULT 'available' CHECK (availability_status IN ('available', 'restricted', 'retired')),
  lifecycle_status text NOT NULL DEFAULT 'draft' CHECK (lifecycle_status IN ('draft', 'published', 'suspended', 'retired')),
  installation_eligibility jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(installation_eligibility) = 'object'),
  supported_channels text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE app_catalogue IS
  'BOMI-owned application registry seeded by reviewed migrations. Ordinary application users cannot write catalogue rows.';

CREATE TABLE app_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  app_id uuid NOT NULL REFERENCES app_catalogue (id),
  version text NOT NULL CHECK (version ~ '^[0-9]+(\.[0-9]+){0,3}$'),
  lifecycle_status text NOT NULL DEFAULT 'draft' CHECK (lifecycle_status IN ('draft', 'published', 'retired')),
  is_current boolean NOT NULL DEFAULT false,
  config_schema_ref text NOT NULL CHECK (length(btrim(config_schema_ref)) > 0),
  config_schema_version integer NOT NULL CHECK (config_schema_version >= 1),
  required_permissions text[] NOT NULL DEFAULT '{}',
  supported_placement_types text[] NOT NULL DEFAULT '{}',
  contract_version text NOT NULL DEFAULT 'v1' CHECK (length(btrim(contract_version)) > 0),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (app_id, id),
  UNIQUE (app_id, version),
  CHECK (
    supported_placement_types <@ ARRAY[
      'dedicated_page', 'page_section', 'navigation_item', 'embedded_component', 'contextual_action'
    ]::text[]
  )
);

COMMENT ON TABLE app_versions IS
  'Published application version metadata and declared configuration schema references. Runtime validation is typed Zod code resolved by config_schema_ref.';

CREATE UNIQUE INDEX app_versions_one_current ON app_versions (app_id) WHERE is_current;

CREATE TABLE apps_permission_grants (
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

COMMENT ON TABLE apps_permission_grants IS
  'One App Hub permission for one actor at one exact node. App Hub authority does not grant commerce, workforce, evidence or industry-module authority.';

CREATE UNIQUE INDEX apps_permission_grants_one_active
  ON apps_permission_grants (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id)
  WHERE status = 'active';

CREATE INDEX apps_permission_grants_tenant_idx
  ON apps_permission_grants (tenant_id, actor_user_account_id);

CREATE TABLE app_installations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  business_id uuid NOT NULL,
  app_id uuid NOT NULL REFERENCES app_catalogue (id),
  app_version_id uuid NOT NULL,
  installed_version text NOT NULL CHECK (length(btrim(installed_version)) > 0),
  status text NOT NULL DEFAULT 'installed' CHECK (status IN ('installed', 'configured', 'active', 'suspended', 'uninstalled')),
  installed_by uuid NOT NULL REFERENCES user_accounts (id),
  installed_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  suspended_at timestamptz,
  suspended_by uuid REFERENCES user_accounts (id),
  uninstalled_at timestamptz,
  uninstalled_by uuid REFERENCES user_accounts (id),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, business_id, id),
  FOREIGN KEY (tenant_id, business_id) REFERENCES businesses (tenant_id, id),
  FOREIGN KEY (app_id, app_version_id) REFERENCES app_versions (app_id, id)
);

COMMENT ON TABLE app_installations IS
  'Business-scoped installation of a catalogue application. Installation is independent from placement publication. Uninstall retains configuration history and application data.';

CREATE UNIQUE INDEX app_installations_one_live
  ON app_installations (tenant_id, business_id, app_id)
  WHERE status <> 'uninstalled';

CREATE INDEX app_installations_tenant_business_idx
  ON app_installations (tenant_id, business_id, status);

CREATE TABLE app_installation_config_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  business_id uuid NOT NULL,
  installation_id uuid NOT NULL,
  version integer NOT NULL CHECK (version >= 1),
  schema_ref text NOT NULL CHECK (length(btrim(schema_ref)) > 0),
  schema_version integer NOT NULL CHECK (schema_version >= 1),
  config jsonb NOT NULL CHECK (jsonb_typeof(config) = 'object'),
  change_reason text,
  created_by uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, installation_id, version),
  FOREIGN KEY (tenant_id, business_id) REFERENCES businesses (tenant_id, id),
  FOREIGN KEY (tenant_id, business_id, installation_id) REFERENCES app_installations (tenant_id, business_id, id)
);

COMMENT ON TABLE app_installation_config_versions IS
  'Immutable validated configuration history for one installation. No secrets belong in ordinary application configuration.';

CREATE TABLE app_installation_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  business_id uuid NOT NULL,
  installation_id uuid NOT NULL,
  event_type text NOT NULL CHECK (event_type IN ('installed', 'configured', 'version_changed', 'activated', 'suspended', 'reactivated', 'uninstalled')),
  actor_user_account_id uuid REFERENCES user_accounts (id),
  detail jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(detail) = 'object'),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, business_id) REFERENCES businesses (tenant_id, id),
  FOREIGN KEY (tenant_id, business_id, installation_id) REFERENCES app_installations (tenant_id, business_id, id)
);

COMMENT ON TABLE app_installation_events IS
  'Append-only installation lifecycle and configuration history. Superseded configuration remains immutable in app_installation_config_versions.';

CREATE INDEX app_installation_events_installation_idx
  ON app_installation_events (tenant_id, installation_id, occurred_at, id);

CREATE OR REPLACE FUNCTION bomi.enforce_apps_grant_administration()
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
  IF permission_code IS NULL OR permission_code NOT LIKE 'apps.%' THEN
    RAISE EXCEPTION 'permission is outside the app hub catalogue' USING ERRCODE = '23514';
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
      RAISE EXCEPTION 'an app hub grant cannot be widened' USING ERRCODE = '42501';
    END IF;
  END IF;
  IF NOT bomi.grant_write_allowed(NEW.scope_type, NEW.scope_id, NEW.actor_user_account_id, false) THEN
    RAISE EXCEPTION 'grant administration is not granted' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$$;

REVOKE ALL ON FUNCTION bomi.enforce_apps_grant_administration() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.enforce_apps_grant_administration() TO bomi_app;

CREATE TRIGGER apps_permission_grants_administration
  BEFORE INSERT OR UPDATE ON apps_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_apps_grant_administration();
CREATE TRIGGER apps_permission_grants_owner
  BEFORE INSERT OR UPDATE ON apps_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER apps_permission_grants_scope
  BEFORE INSERT OR UPDATE ON apps_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER apps_permission_grants_audit
  AFTER INSERT OR UPDATE ON apps_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE OR REPLACE FUNCTION bomi.enforce_app_installation_integrity()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
       OR NEW.business_id IS DISTINCT FROM OLD.business_id
       OR NEW.app_id IS DISTINCT FROM OLD.app_id
       OR NEW.installed_by IS DISTINCT FROM OLD.installed_by
       OR NEW.installed_at IS DISTINCT FROM OLD.installed_at
    THEN
      RAISE EXCEPTION 'installation identity is immutable' USING ERRCODE = '42501';
    END IF;
    IF OLD.status = 'uninstalled' THEN
      RAISE EXCEPTION 'an uninstalled application installation is terminal' USING ERRCODE = '42501';
    END IF;
    IF NEW.status IS DISTINCT FROM OLD.status AND NOT (
      (OLD.status = 'installed' AND NEW.status IN ('configured', 'uninstalled'))
      OR (OLD.status = 'configured' AND NEW.status IN ('active', 'suspended', 'uninstalled'))
      OR (OLD.status = 'active' AND NEW.status IN ('suspended', 'uninstalled'))
      OR (OLD.status = 'suspended' AND NEW.status IN ('active', 'uninstalled'))
    ) THEN
      RAISE EXCEPTION 'invalid application installation state transition' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END
$$;

REVOKE ALL ON FUNCTION bomi.enforce_app_installation_integrity() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.enforce_app_installation_integrity() TO bomi_app;

CREATE TRIGGER app_installations_integrity
  BEFORE INSERT OR UPDATE ON app_installations
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_app_installation_integrity();

-- First BOMI-native application registry entry.
INSERT INTO app_catalogue (
  id, app_key, name, description, icon_asset, publisher, origin, category,
  availability_status, lifecycle_status, installation_eligibility, supported_channels
) VALUES (
  'b0a00000-0000-4000-8000-000000000001',
  'bomi.moments',
  'BOMI Moments',
  'Event photography, QR guest uploads, moderation and shared event galleries.',
  NULL,
  'BOMI',
  'bomi_native',
  'Events and media',
  'available',
  'published',
  '{"businessRequired": true}'::jsonb,
  ARRAY['storefront']
);

INSERT INTO app_versions (
  id, app_id, version, lifecycle_status, is_current, config_schema_ref,
  config_schema_version, required_permissions, supported_placement_types, contract_version, metadata
) VALUES (
  'b0a00000-0000-4000-8000-000000000011',
  'b0a00000-0000-4000-8000-000000000001',
  '1.0.0',
  'published',
  true,
  'bomi.moments.config.v1',
  1,
  ARRAY[]::text[],
  ARRAY['dedicated_page', 'navigation_item', 'contextual_action'],
  'v1',
  '{"firstApplication": true}'::jsonb
);
