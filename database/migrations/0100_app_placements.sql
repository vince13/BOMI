-- BOMI App Hub WP02 — deployment and placement framework.
-- Additive. Not applied to any hosted database by this file.
-- Reuses the existing commerce storefront registry as channel identity/authentication.
-- Does not alter commerce_storefront_capabilities; app placement capabilities live here.

CREATE TABLE app_channel_adapters (
  code text PRIMARY KEY CHECK (code ~ '^[a-z0-9][a-z0-9_-]{1,60}$'),
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  description text NOT NULL CHECK (length(btrim(description)) > 0),
  lifecycle_status text NOT NULL DEFAULT 'active' CHECK (lifecycle_status IN ('active', 'retired')),
  supported_placement_types text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    supported_placement_types <@ ARRAY[
      'dedicated_page', 'page_section', 'navigation_item', 'embedded_component', 'contextual_action'
    ]::text[]
  )
);

COMMENT ON TABLE app_channel_adapters IS
  'BOMI-owned approved frontend adapter registry (migration seeded, read-only to bomi_app).';

-- The WP01 foundation seed predates the full placement-type registry. WP02 activates
-- page_section and embedded_component alongside the original three approved types so
-- placement compatibility validation matches the adapter/capability/placement checks.
UPDATE app_versions
   SET supported_placement_types = ARRAY[
     'dedicated_page', 'page_section', 'navigation_item', 'embedded_component', 'contextual_action'
   ]::text[]
 WHERE app_id = 'b0a00000-0000-4000-8000-000000000001'
   AND version = '1.0.0';

INSERT INTO app_channel_adapters (code, name, description, lifecycle_status, supported_placement_types) VALUES
  (
    'dsams_nextjs',
    'D Sams Next.js BFF adapter',
    'Independent D Sams Next.js frontend consuming the signed BOMI deployment contract through its server-side BFF.',
    'active',
    ARRAY['dedicated_page', 'page_section', 'navigation_item', 'embedded_component', 'contextual_action']
  ),
  (
    'bomi_shared_storefront',
    'BOMI shared storefront template',
    'BOMI-hosted shared storefront template approved for controlled application placements.',
    'active',
    ARRAY['dedicated_page', 'page_section', 'navigation_item', 'embedded_component', 'contextual_action']
  );

CREATE TABLE app_channels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  business_id uuid NOT NULL,
  storefront_id uuid NOT NULL,
  channel_type text NOT NULL DEFAULT 'storefront' CHECK (channel_type IN ('storefront')),
  adapter_code text NOT NULL REFERENCES app_channel_adapters (code),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'retired')),
  registered_by uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, business_id, id),
  UNIQUE (storefront_id),
  FOREIGN KEY (tenant_id, business_id) REFERENCES businesses (tenant_id, id),
  FOREIGN KEY (tenant_id, storefront_id) REFERENCES commerce_storefronts (tenant_id, id)
);

COMMENT ON TABLE app_channels IS
  'App Hub channel metadata reusing one commerce_storefronts row as channel identity and signed authentication foundation. It does not replace storefront commerce capabilities or credentials.';

CREATE INDEX app_channels_tenant_business_idx ON app_channels (tenant_id, business_id, status);

CREATE TABLE app_channel_placement_capabilities (
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  business_id uuid NOT NULL,
  channel_id uuid NOT NULL,
  placement_type text NOT NULL CHECK (
    placement_type IN ('dedicated_page', 'page_section', 'navigation_item', 'embedded_component', 'contextual_action')
  ),
  enabled boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (channel_id, placement_type),
  FOREIGN KEY (tenant_id, business_id, channel_id)
    REFERENCES app_channels (tenant_id, business_id, id)
);

COMMENT ON TABLE app_channel_placement_capabilities IS
  'Placement types a registered channel declares it can render. It is separate from commerce_storefront_capabilities.';

CREATE TABLE app_placements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  business_id uuid NOT NULL,
  installation_id uuid NOT NULL,
  channel_id uuid NOT NULL,
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  placement_type text NOT NULL CHECK (
    placement_type IN ('dedicated_page', 'page_section', 'navigation_item', 'embedded_component', 'contextual_action')
  ),
  status text NOT NULL DEFAULT 'draft' CHECK (
    status IN ('draft', 'configured', 'ready_for_publication', 'published', 'suspended', 'unpublished')
  ),
  version integer NOT NULL DEFAULT 0 CHECK (version >= 0),
  public_config jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(public_config) = 'object'),
  internal_config jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(internal_config) = 'object'),
  created_by uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz,
  published_by uuid REFERENCES user_accounts (id),
  suspended_at timestamptz,
  suspended_by uuid REFERENCES user_accounts (id),
  unpublished_at timestamptz,
  unpublished_by uuid REFERENCES user_accounts (id),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, business_id, id),
  FOREIGN KEY (tenant_id, business_id) REFERENCES businesses (tenant_id, id),
  FOREIGN KEY (tenant_id, business_id, installation_id)
    REFERENCES app_installations (tenant_id, business_id, id),
  FOREIGN KEY (tenant_id, business_id, channel_id)
    REFERENCES app_channels (tenant_id, business_id, id)
);

COMMENT ON TABLE app_placements IS
  'Business-scoped application placement. Installation, configuration and publication remain independent. public_config is the only configuration exposed through the deployment API; internal_config is operator-only.';

CREATE INDEX app_placements_tenant_business_idx
  ON app_placements (tenant_id, business_id, status);
CREATE INDEX app_placements_channel_status_idx
  ON app_placements (tenant_id, channel_id, status);
CREATE INDEX app_placements_installation_idx
  ON app_placements (tenant_id, installation_id);

CREATE TABLE app_placement_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  business_id uuid NOT NULL,
  placement_id uuid NOT NULL,
  version integer NOT NULL CHECK (version >= 1),
  placement_type text NOT NULL CHECK (
    placement_type IN ('dedicated_page', 'page_section', 'navigation_item', 'embedded_component', 'contextual_action')
  ),
  public_config jsonb NOT NULL CHECK (jsonb_typeof(public_config) = 'object'),
  internal_config jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(internal_config) = 'object'),
  change_reason text,
  created_by uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, placement_id, version),
  FOREIGN KEY (tenant_id, business_id) REFERENCES businesses (tenant_id, id),
  FOREIGN KEY (tenant_id, business_id, placement_id)
    REFERENCES app_placements (tenant_id, business_id, id)
);

COMMENT ON TABLE app_placement_versions IS
  'Immutable validated placement configuration history.';

CREATE TABLE app_placement_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  business_id uuid NOT NULL,
  placement_id uuid NOT NULL,
  event_type text NOT NULL CHECK (
    event_type IN ('created', 'configured', 'ready', 'published', 'suspended', 'unpublished')
  ),
  actor_user_account_id uuid REFERENCES user_accounts (id),
  detail jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(detail) = 'object'),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, business_id) REFERENCES businesses (tenant_id, id),
  FOREIGN KEY (tenant_id, business_id, placement_id)
    REFERENCES app_placements (tenant_id, business_id, id)
);

COMMENT ON TABLE app_placement_events IS
  'Append-only placement lifecycle and publication history.';

CREATE INDEX app_placement_events_placement_idx
  ON app_placement_events (tenant_id, placement_id, occurred_at, id);

CREATE OR REPLACE FUNCTION bomi.enforce_app_channel_integrity()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
DECLARE
  storefront_business uuid;
  storefront_status text;
BEGIN
  SELECT storefront.business_id, storefront.status
    INTO storefront_business, storefront_status
    FROM public.commerce_storefronts AS storefront
   WHERE storefront.id = NEW.storefront_id
     AND storefront.tenant_id = NEW.tenant_id;
  IF storefront_business IS NULL THEN
    RAISE EXCEPTION 'channel storefront is not visible in this tenant' USING ERRCODE = '42501';
  END IF;
  IF storefront_business <> NEW.business_id THEN
    RAISE EXCEPTION 'channel storefront belongs to another business' USING ERRCODE = '23514';
  END IF;
  IF storefront_status = 'archived' THEN
    RAISE EXCEPTION 'an archived storefront cannot be registered as an app channel' USING ERRCODE = '23514';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
       OR NEW.business_id IS DISTINCT FROM OLD.business_id
       OR NEW.storefront_id IS DISTINCT FROM OLD.storefront_id
       OR NEW.channel_type IS DISTINCT FROM OLD.channel_type
       OR NEW.adapter_code IS DISTINCT FROM OLD.adapter_code
       OR NEW.registered_by IS DISTINCT FROM OLD.registered_by
       OR NEW.created_at IS DISTINCT FROM OLD.created_at
    THEN
      RAISE EXCEPTION 'app channel identity is immutable' USING ERRCODE = '42501';
    END IF;
    IF OLD.status = 'retired' AND NEW.status IS DISTINCT FROM 'retired' THEN
      RAISE EXCEPTION 'a retired app channel is terminal' USING ERRCODE = '42501';
    END IF;
    IF NEW.status IS DISTINCT FROM OLD.status AND NOT (
      (OLD.status = 'active' AND NEW.status IN ('suspended', 'retired'))
      OR (OLD.status = 'suspended' AND NEW.status IN ('active', 'retired'))
    ) THEN
      RAISE EXCEPTION 'invalid app channel state transition' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END
$$;

REVOKE ALL ON FUNCTION bomi.enforce_app_channel_integrity() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.enforce_app_channel_integrity() TO bomi_app;

CREATE TRIGGER app_channels_integrity
  BEFORE INSERT OR UPDATE ON app_channels
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_app_channel_integrity();

CREATE OR REPLACE FUNCTION bomi.enforce_app_channel_capability()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
DECLARE
  channel_tenant uuid;
  channel_business uuid;
  adapter_code_value text;
  adapter_supported text[];
BEGIN
  SELECT channel.tenant_id, channel.business_id, channel.adapter_code
    INTO channel_tenant, channel_business, adapter_code_value
    FROM public.app_channels AS channel
   WHERE channel.id = NEW.channel_id;
  IF channel_tenant IS NULL OR channel_tenant <> NEW.tenant_id OR channel_business <> NEW.business_id THEN
    RAISE EXCEPTION 'channel capability does not match the channel business' USING ERRCODE = '42501';
  END IF;
  SELECT adapter.supported_placement_types
    INTO adapter_supported
    FROM public.app_channel_adapters AS adapter
   WHERE adapter.code = adapter_code_value
     AND adapter.lifecycle_status = 'active';
  IF adapter_supported IS NULL OR NOT (NEW.placement_type = ANY(adapter_supported)) THEN
    RAISE EXCEPTION 'placement type is not supported by the channel adapter' USING ERRCODE = '23514';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
       OR NEW.business_id IS DISTINCT FROM OLD.business_id
       OR NEW.channel_id IS DISTINCT FROM OLD.channel_id
       OR NEW.placement_type IS DISTINCT FROM OLD.placement_type
    THEN
      RAISE EXCEPTION 'channel capability identity is immutable' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END
$$;

REVOKE ALL ON FUNCTION bomi.enforce_app_channel_capability() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.enforce_app_channel_capability() TO bomi_app;

CREATE TRIGGER app_channel_placement_capabilities_integrity
  BEFORE INSERT OR UPDATE ON app_channel_placement_capabilities
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_app_channel_capability();

CREATE OR REPLACE FUNCTION bomi.enforce_app_placement_integrity()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
DECLARE
  installation_status_value text;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status NOT IN ('draft', 'configured') THEN
      RAISE EXCEPTION 'a placement starts as draft or configured' USING ERRCODE = '23514';
    END IF;
    IF NEW.status = 'draft' AND NEW.version <> 0 THEN
      RAISE EXCEPTION 'an unconfigured draft placement has version 0' USING ERRCODE = '23514';
    END IF;
    IF NEW.status = 'configured' AND NEW.version < 1 THEN
      RAISE EXCEPTION 'a configured placement requires a configuration version' USING ERRCODE = '23514';
    END IF;
    IF NOT bomi.app_placement_compatible(NEW.installation_id, NEW.channel_id, NEW.placement_type) THEN
      RAISE EXCEPTION 'application placement is not compatible with the installation, channel or version' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
       OR NEW.business_id IS DISTINCT FROM OLD.business_id
       OR NEW.installation_id IS DISTINCT FROM OLD.installation_id
       OR NEW.channel_id IS DISTINCT FROM OLD.channel_id
       OR NEW.placement_type IS DISTINCT FROM OLD.placement_type
       OR NEW.created_by IS DISTINCT FROM OLD.created_by
       OR NEW.created_at IS DISTINCT FROM OLD.created_at
    THEN
      RAISE EXCEPTION 'placement identity is immutable' USING ERRCODE = '42501';
    END IF;
    IF NEW.version < OLD.version THEN
      RAISE EXCEPTION 'placement version cannot decrease' USING ERRCODE = '42501';
    END IF;
    IF NEW.status IS DISTINCT FROM OLD.status AND NOT (
      (OLD.status = 'draft' AND NEW.status IN ('configured', 'unpublished'))
      OR (OLD.status = 'configured' AND NEW.status IN ('configured', 'ready_for_publication', 'unpublished'))
      OR (OLD.status = 'ready_for_publication' AND NEW.status IN ('configured', 'published', 'unpublished'))
      OR (OLD.status = 'published' AND NEW.status IN ('suspended', 'unpublished'))
      OR (OLD.status = 'suspended' AND NEW.status IN ('published', 'unpublished'))
      OR (OLD.status = 'unpublished' AND NEW.status IN ('configured', 'ready_for_publication'))
    ) THEN
      RAISE EXCEPTION 'invalid application placement state transition' USING ERRCODE = '23514';
    END IF;
    IF NEW.status = 'configured' AND NEW.version < 1 THEN
      RAISE EXCEPTION 'a configured placement requires a configuration version' USING ERRCODE = '23514';
    END IF;
    IF NEW.status = 'published' THEN
      SELECT installation.status INTO installation_status_value
        FROM public.app_installations AS installation
       WHERE installation.id = NEW.installation_id
         AND installation.tenant_id = NEW.tenant_id
         AND installation.business_id = NEW.business_id;
      IF installation_status_value IS DISTINCT FROM 'active' THEN
        RAISE EXCEPTION 'placement publication requires an active application installation' USING ERRCODE = '23514';
      END IF;
      IF NOT bomi.app_placement_compatible(NEW.installation_id, NEW.channel_id, NEW.placement_type) THEN
        RAISE EXCEPTION 'application placement is not compatible with the installation, channel or version' USING ERRCODE = '23514';
      END IF;
    ELSIF NEW.version <> OLD.version OR NEW.status = 'ready_for_publication' THEN
      IF NOT bomi.app_placement_compatible(NEW.installation_id, NEW.channel_id, NEW.placement_type) THEN
        RAISE EXCEPTION 'application placement is not compatible with the installation, channel or version' USING ERRCODE = '23514';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END
$$;

REVOKE ALL ON FUNCTION bomi.enforce_app_placement_integrity() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.enforce_app_placement_integrity() TO bomi_app;

CREATE TRIGGER app_placements_integrity
  BEFORE INSERT OR UPDATE ON app_placements
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_app_placement_integrity();
