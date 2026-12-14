-- BOMI Workstream G Phase 1 (SC-FND): storefront commerce foundation.
-- Additive. Not applied to any hosted database by this file.
-- Reuses tenants, organisation hierarchy, permissions, audit and the bomi_app RLS model.
-- Customer identity is separate from operator/workforce identity. No auth.users foreign key.
-- F&B kitchen/service records are not customer commerce orders. fb_product_id is an explicit optional link only.
-- Geography is source-independent. Only the Nigeria country row is seeded; states/LGAs/localities are pending a licensed dataset.

INSERT INTO permissions (id, code, name, duty_scope, description) VALUES
  ('11111111-1111-4111-8111-111111111179', 'commerce.catalogue.read', 'Read commerce catalogue', 'shared', 'Read storefront commerce categories, products, variants, prices and availability at one organisational node.'),
  ('11111111-1111-4111-8111-111111111180', 'commerce.catalogue.write', 'Write commerce catalogue', 'shared', 'Create and edit commerce categories, products and variants at one organisational node.'),
  ('11111111-1111-4111-8111-111111111181', 'commerce.catalogue.publish', 'Publish commerce catalogue', 'shared', 'Publish or withdraw a commerce product on one storefront. Publication does not grant catalogue edit rights.'),
  ('11111111-1111-4111-8111-111111111182', 'commerce.price.write', 'Write commerce prices', 'shared', 'Create and change price lists and variant prices at one organisational node.'),
  ('11111111-1111-4111-8111-111111111183', 'commerce.availability.write', 'Write commerce availability', 'shared', 'Record customer-facing availability and lead time at one organisational node.'),
  ('11111111-1111-4111-8111-111111111184', 'commerce.media.write', 'Write commerce media', 'shared', 'Record and approve customer-facing product media metadata at one organisational node.'),
  ('11111111-1111-4111-8111-111111111185', 'commerce.delivery.write', 'Write commerce delivery', 'shared', 'Configure delivery zones, fees, slots and collection points at one organisational node.'),
  ('11111111-1111-4111-8111-111111111186', 'commerce.storefront.write', 'Write storefront configuration', 'shared', 'Create and configure storefronts, domains, capabilities, credentials and policy versions at one organisational node.'),
  ('11111111-1111-4111-8111-111111111187', 'commerce.order.read', 'Read commerce orders', 'shared', 'Read customer commerce customers, quotes and orders at one organisational node.'),
  ('11111111-1111-4111-8111-111111111188', 'commerce.order.manage', 'Manage commerce orders', 'shared', 'Move a customer commerce order through its permitted status lifecycle at one organisational node.');

CREATE TABLE commerce_permission_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  actor_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  permission_id uuid NOT NULL REFERENCES permissions (id),
  scope_type text NOT NULL CHECK (scope_type IN ('tenant', 'legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid,
  status text NOT NULL CHECK (status IN ('active', 'revoked')),
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((scope_type = 'tenant' AND scope_id IS NULL) OR (scope_type <> 'tenant' AND scope_id IS NOT NULL))
);

COMMENT ON TABLE commerce_permission_grants IS
  'One commerce permission for one actor at one exact node. A node does not cover its children. Commerce permissions never grant operator, workforce or industry-module authority.';

CREATE UNIQUE INDEX commerce_permission_grants_one_active
  ON commerce_permission_grants (
    tenant_id,
    actor_user_account_id,
    permission_id,
    scope_type,
    (COALESCE(scope_id, '00000000-0000-0000-0000-000000000000'::uuid))
  )
  WHERE status = 'active';

CREATE INDEX commerce_permission_grants_tenant_idx
  ON commerce_permission_grants (tenant_id, actor_user_account_id);

CREATE TABLE commerce_storefronts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  business_id uuid NOT NULL,
  branch_id uuid,
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  slug text NOT NULL CHECK (slug ~ '^[a-z0-9][a-z0-9-]{1,62}$'),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'suspended', 'archived')),
  publication_state text NOT NULL DEFAULT 'unpublished' CHECK (publication_state IN ('unpublished', 'published', 'withdrawn')),
  default_currency char(3) NOT NULL DEFAULT 'NGN' CHECK (default_currency = upper(default_currency)),
  time_zone text NOT NULL DEFAULT 'Africa/Lagos' CHECK (length(btrim(time_zone)) > 0),
  public_config jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(public_config) = 'object'),
  created_by uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, slug),
  FOREIGN KEY (tenant_id, business_id) REFERENCES businesses (tenant_id, id),
  FOREIGN KEY (tenant_id, branch_id) REFERENCES branches (tenant_id, id)
);

COMMENT ON TABLE commerce_storefronts IS
  'An independent customer-facing storefront. It is not a BOMI module, not apps/web and not the D Sams application. Several storefronts may belong to one business.';

CREATE TABLE commerce_storefront_domains (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  storefront_id uuid NOT NULL,
  hostname text NOT NULL CHECK (hostname = lower(hostname) AND hostname <> ''),
  is_primary boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'retired')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (hostname),
  FOREIGN KEY (tenant_id, storefront_id) REFERENCES commerce_storefronts (tenant_id, id)
);

CREATE UNIQUE INDEX commerce_storefront_domains_one_primary
  ON commerce_storefront_domains (storefront_id)
  WHERE is_primary AND status = 'active';

CREATE TABLE commerce_storefront_capabilities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  storefront_id uuid NOT NULL,
  capability text NOT NULL CHECK (capability IN ('catalogue', 'delivery', 'collection', 'guest_checkout', 'registered_accounts', 'online_payment', 'order_tracking', 'consent')),
  enabled boolean NOT NULL DEFAULT false,
  config jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(config) = 'object'),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (storefront_id, capability),
  FOREIGN KEY (tenant_id, storefront_id) REFERENCES commerce_storefronts (tenant_id, id),
  CHECK (capability NOT IN ('registered_accounts', 'online_payment') OR enabled = false)
);

COMMENT ON TABLE commerce_storefront_capabilities IS
  'Customer-facing capability switches. registered_accounts and online_payment are fixed off in Phase 1 until separately authorised.';

CREATE TABLE commerce_storefront_credentials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  storefront_id uuid NOT NULL,
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  key_prefix text NOT NULL UNIQUE CHECK (key_prefix ~ '^sf_[a-f0-9]{16}$'),
  secret_hash text NOT NULL CHECK (secret_hash ~ '^[a-f0-9]{64}$'),
  signing_ciphertext text NOT NULL,
  signing_iv text NOT NULL,
  signing_tag text NOT NULL,
  key_version integer NOT NULL DEFAULT 1 CHECK (key_version >= 1),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
  expires_at timestamptz,
  last_used_at timestamptz,
  revoked_at timestamptz,
  revoked_by uuid REFERENCES user_accounts (id),
  created_by uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, storefront_id) REFERENCES commerce_storefronts (tenant_id, id)
);

COMMENT ON TABLE commerce_storefront_credentials IS
  'Server-to-server storefront credential metadata. The plaintext signing secret is returned once at issue time and never stored. Operator JWTs and Supabase service-role keys are not storefront credentials.';

CREATE TABLE commerce_storefront_request_nonces (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  credential_id uuid NOT NULL REFERENCES commerce_storefront_credentials (id),
  nonce text NOT NULL CHECK (length(nonce) BETWEEN 16 AND 128),
  seen_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  UNIQUE (credential_id, nonce)
);

CREATE INDEX commerce_storefront_request_nonces_expiry_idx
  ON commerce_storefront_request_nonces (expires_at);

CREATE TABLE commerce_rate_limit_counters (
  bucket_key text NOT NULL,
  window_start timestamptz NOT NULL,
  hit_count integer NOT NULL CHECK (hit_count >= 0),
  PRIMARY KEY (bucket_key, window_start)
);

CREATE TABLE geo_countries (
  code char(2) PRIMARY KEY CHECK (code = upper(code)),
  name text NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'retired'))
);

CREATE TABLE geo_states (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  country_code char(2) NOT NULL REFERENCES geo_countries (code),
  code text NOT NULL,
  name text NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'retired')),
  UNIQUE (country_code, code)
);

CREATE TABLE geo_lgas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  state_id uuid NOT NULL REFERENCES geo_states (id),
  code text NOT NULL,
  name text NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'retired')),
  UNIQUE (state_id, code)
);

CREATE TABLE geo_localities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lga_id uuid NOT NULL REFERENCES geo_lgas (id),
  parent_id uuid REFERENCES geo_localities (id),
  level text NOT NULL CHECK (level IN ('town', 'community', 'area', 'neighbourhood')),
  name text NOT NULL,
  aliases text[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'retired')),
  CHECK (parent_id IS NULL OR parent_id <> id)
);

CREATE UNIQUE INDEX geo_localities_name_idx
  ON geo_localities (
    lga_id,
    (COALESCE(parent_id, '00000000-0000-0000-0000-000000000000'::uuid)),
    name
  );

INSERT INTO geo_countries (code, name, status) VALUES ('NG', 'Nigeria', 'active')
ON CONFLICT (code) DO NOTHING;

COMMENT ON TABLE geo_countries IS
  'Canonical reference geography. Only the Nigeria country row is seeded. State, LGA, town and area data remains pending a licensed/authoritative dataset; business configuration must not fabricate coverage.';

CREATE TABLE commerce_geography_aliases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  business_id uuid NOT NULL,
  locality_id uuid NOT NULL REFERENCES geo_localities (id),
  alias text NOT NULL CHECK (length(btrim(alias)) > 0),
  created_by uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, business_id) REFERENCES businesses (tenant_id, id)
);

CREATE UNIQUE INDEX commerce_geography_aliases_one
  ON commerce_geography_aliases (tenant_id, business_id, locality_id, lower(alias));

CREATE TABLE commerce_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  business_id uuid NOT NULL,
  parent_id uuid,
  slug text NOT NULL CHECK (slug ~ '^[a-z0-9][a-z0-9-]{0,62}$'),
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  description text,
  position integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('draft', 'active', 'archived')),
  created_by uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, business_id, slug),
  FOREIGN KEY (tenant_id, business_id) REFERENCES businesses (tenant_id, id),
  FOREIGN KEY (tenant_id, parent_id) REFERENCES commerce_categories (tenant_id, id),
  CHECK (parent_id IS NULL OR parent_id <> id)
);

CREATE TABLE commerce_products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  business_id uuid NOT NULL,
  category_id uuid,
  fb_product_id uuid,
  slug text NOT NULL CHECK (slug ~ '^[a-z0-9][a-z0-9-]{0,62}$'),
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  description text,
  product_type text NOT NULL DEFAULT 'goods' CHECK (product_type IN ('goods', 'service', 'menu_item')),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'archived')),
  attributes jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(attributes) = 'object'),
  created_by uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, business_id, slug),
  FOREIGN KEY (tenant_id, business_id) REFERENCES businesses (tenant_id, id),
  FOREIGN KEY (tenant_id, category_id) REFERENCES commerce_categories (tenant_id, id),
  FOREIGN KEY (tenant_id, fb_product_id) REFERENCES fb_products (tenant_id, id)
);

COMMENT ON TABLE commerce_products IS
  'Customer-facing commercial catalogue entry. It is distinct from an F&B kitchen product, inventory item and stock availability. fb_product_id is an optional explicit link, never an implicit conversion.';

CREATE TABLE commerce_product_variants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  product_id uuid NOT NULL,
  sku text NOT NULL CHECK (length(btrim(sku)) > 0),
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  option_values jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(option_values) = 'object'),
  position integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('draft', 'active', 'archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, product_id, sku),
  FOREIGN KEY (tenant_id, product_id) REFERENCES commerce_products (tenant_id, id)
);

CREATE TABLE commerce_media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  business_id uuid NOT NULL,
  bucket text NOT NULL CHECK (length(btrim(bucket)) > 0),
  object_key text NOT NULL CHECK (length(btrim(object_key)) > 0),
  public_path text NOT NULL CHECK (length(btrim(public_path)) > 0),
  content_type text NOT NULL CHECK (content_type ~ '^image/'),
  byte_size bigint CHECK (byte_size IS NULL OR byte_size >= 0),
  alt_text text,
  rights_note text,
  visibility text NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'private')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'withdrawn')),
  created_by uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (bucket, object_key),
  FOREIGN KEY (tenant_id, business_id) REFERENCES businesses (tenant_id, id)
);

COMMENT ON TABLE commerce_media IS
  'Customer product-media metadata. It is a separate bucket/prefix from private evidence and never exposes evidence objects.';

CREATE TABLE commerce_product_media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  product_id uuid NOT NULL,
  variant_id uuid,
  media_id uuid NOT NULL,
  position integer NOT NULL DEFAULT 0,
  FOREIGN KEY (tenant_id, product_id) REFERENCES commerce_products (tenant_id, id),
  FOREIGN KEY (tenant_id, variant_id) REFERENCES commerce_product_variants (tenant_id, id),
  FOREIGN KEY (tenant_id, media_id) REFERENCES commerce_media (tenant_id, id)
);

CREATE UNIQUE INDEX commerce_product_media_one
  ON commerce_product_media (
    product_id,
    media_id,
    (COALESCE(variant_id, '00000000-0000-0000-0000-000000000000'::uuid))
  );

CREATE TABLE commerce_price_lists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  business_id uuid NOT NULL,
  code text NOT NULL CHECK (code ~ '^[a-z0-9][a-z0-9-]{0,62}$'),
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  currency_code char(3) NOT NULL DEFAULT 'NGN' CHECK (currency_code = upper(currency_code)),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('draft', 'active', 'archived')),
  is_default boolean NOT NULL DEFAULT false,
  created_by uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, business_id, code),
  FOREIGN KEY (tenant_id, business_id) REFERENCES businesses (tenant_id, id)
);

CREATE UNIQUE INDEX commerce_price_lists_one_default
  ON commerce_price_lists (tenant_id, business_id)
  WHERE is_default AND status = 'active';

CREATE TABLE commerce_prices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  price_list_id uuid NOT NULL,
  variant_id uuid NOT NULL,
  amount_minor integer NOT NULL CHECK (amount_minor >= 0),
  compare_at_minor integer CHECK (compare_at_minor IS NULL OR compare_at_minor >= amount_minor),
  tax_behavior text NOT NULL DEFAULT 'unspecified' CHECK (tax_behavior IN ('unspecified', 'inclusive', 'exclusive')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (price_list_id, variant_id),
  FOREIGN KEY (tenant_id, price_list_id) REFERENCES commerce_price_lists (tenant_id, id),
  FOREIGN KEY (tenant_id, variant_id) REFERENCES commerce_product_variants (tenant_id, id)
);

CREATE TABLE commerce_availability (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  variant_id uuid NOT NULL,
  location_id uuid,
  availability_status text NOT NULL DEFAULT 'in_stock' CHECK (availability_status IN ('in_stock', 'out_of_stock', 'preorder', 'made_to_order')),
  quantity integer CHECK (quantity IS NULL OR quantity >= 0),
  lead_time_minutes integer CHECK (lead_time_minutes IS NULL OR lead_time_minutes >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, variant_id) REFERENCES commerce_product_variants (tenant_id, id),
  FOREIGN KEY (tenant_id, location_id) REFERENCES locations (tenant_id, id)
);

CREATE UNIQUE INDEX commerce_availability_one
  ON commerce_availability (
    variant_id,
    (COALESCE(location_id, '00000000-0000-0000-0000-000000000000'::uuid))
  );

CREATE TABLE commerce_storefront_catalogue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  storefront_id uuid NOT NULL,
  product_id uuid NOT NULL,
  price_list_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'withdrawn')),
  position integer NOT NULL DEFAULT 0,
  published_at timestamptz,
  withdrawn_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (storefront_id, product_id),
  FOREIGN KEY (tenant_id, storefront_id) REFERENCES commerce_storefronts (tenant_id, id),
  FOREIGN KEY (tenant_id, product_id) REFERENCES commerce_products (tenant_id, id),
  FOREIGN KEY (tenant_id, price_list_id) REFERENCES commerce_price_lists (tenant_id, id),
  CHECK (status <> 'published' OR published_at IS NOT NULL)
);

CREATE TABLE commerce_delivery_zones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  storefront_id uuid NOT NULL,
  branch_id uuid,
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'withdrawn')),
  currency_code char(3) NOT NULL DEFAULT 'NGN' CHECK (currency_code = upper(currency_code)),
  delivery_enabled boolean NOT NULL DEFAULT true,
  collection_enabled boolean NOT NULL DEFAULT false,
  delivery_fee_minor integer NOT NULL DEFAULT 0 CHECK (delivery_fee_minor >= 0),
  minimum_order_minor integer NOT NULL DEFAULT 0 CHECK (minimum_order_minor >= 0),
  free_delivery_threshold_minor integer CHECK (free_delivery_threshold_minor IS NULL OR free_delivery_threshold_minor >= 0),
  lead_time_minutes integer NOT NULL DEFAULT 0 CHECK (lead_time_minutes >= 0),
  capacity_per_slot integer CHECK (capacity_per_slot IS NULL OR capacity_per_slot > 0),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(metadata) = 'object'),
  created_by uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, storefront_id) REFERENCES commerce_storefronts (tenant_id, id),
  FOREIGN KEY (tenant_id, branch_id) REFERENCES branches (tenant_id, id)
);

CREATE TABLE commerce_delivery_zone_areas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  zone_id uuid NOT NULL,
  country_code char(2) NOT NULL DEFAULT 'NG' REFERENCES geo_countries (code),
  coverage_level text NOT NULL CHECK (coverage_level IN ('state', 'lga', 'locality')),
  state_id uuid REFERENCES geo_states (id),
  lga_id uuid REFERENCES geo_lgas (id),
  locality_id uuid REFERENCES geo_localities (id),
  FOREIGN KEY (tenant_id, zone_id) REFERENCES commerce_delivery_zones (tenant_id, id),
  CHECK (
    (coverage_level = 'state' AND state_id IS NOT NULL AND lga_id IS NULL AND locality_id IS NULL)
    OR (coverage_level = 'lga' AND lga_id IS NOT NULL AND locality_id IS NULL)
    OR (coverage_level = 'locality' AND locality_id IS NOT NULL)
  )
);

CREATE UNIQUE INDEX commerce_delivery_zone_areas_one
  ON commerce_delivery_zone_areas (
    zone_id,
    coverage_level,
    (COALESCE(state_id, '00000000-0000-0000-0000-000000000000'::uuid)),
    (COALESCE(lga_id, '00000000-0000-0000-0000-000000000000'::uuid)),
    (COALESCE(locality_id, '00000000-0000-0000-0000-000000000000'::uuid))
  );

CREATE TABLE commerce_delivery_slots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  zone_id uuid NOT NULL,
  day_of_week integer NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  start_time time NOT NULL,
  end_time time NOT NULL,
  cutoff_minutes integer NOT NULL DEFAULT 0 CHECK (cutoff_minutes BETWEEN 0 AND 1440),
  capacity integer CHECK (capacity IS NULL OR capacity > 0),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'withdrawn')),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, zone_id) REFERENCES commerce_delivery_zones (tenant_id, id),
  CHECK (start_time < end_time)
);

CREATE UNIQUE INDEX commerce_delivery_slots_one
  ON commerce_delivery_slots (zone_id, day_of_week, start_time, end_time)
  WHERE status = 'active';

CREATE TABLE commerce_collection_points (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  storefront_id uuid NOT NULL,
  branch_id uuid,
  location_id uuid,
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  address_line text NOT NULL CHECK (length(btrim(address_line)) > 0),
  instructions text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'withdrawn')),
  created_by uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, storefront_id) REFERENCES commerce_storefronts (tenant_id, id),
  FOREIGN KEY (tenant_id, branch_id) REFERENCES branches (tenant_id, id),
  FOREIGN KEY (tenant_id, location_id) REFERENCES locations (tenant_id, id)
);

CREATE TABLE commerce_customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  business_id uuid NOT NULL,
  full_name text NOT NULL CHECK (length(btrim(full_name)) > 0),
  email text,
  phone text,
  supabase_user_id uuid UNIQUE,
  status text NOT NULL DEFAULT 'guest' CHECK (status IN ('guest', 'registered', 'disabled', 'anonymised')),
  anonymised_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, business_id) REFERENCES businesses (tenant_id, id),
  CHECK (email IS NOT NULL OR phone IS NOT NULL)
);

COMMENT ON TABLE commerce_customers IS
  'Customer identity is separate from user_accounts, tenant_memberships and workforce identity. supabase_user_id is populated only by a later authorised registration package.';

CREATE INDEX commerce_customers_email_idx ON commerce_customers (tenant_id, lower(email));
CREATE INDEX commerce_customers_phone_idx ON commerce_customers (tenant_id, phone);

CREATE TABLE commerce_customer_storefronts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  customer_id uuid NOT NULL,
  storefront_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'blocked')),
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_order_at timestamptz,
  UNIQUE (customer_id, storefront_id),
  FOREIGN KEY (tenant_id, customer_id) REFERENCES commerce_customers (tenant_id, id),
  FOREIGN KEY (tenant_id, storefront_id) REFERENCES commerce_storefronts (tenant_id, id)
);

CREATE TABLE commerce_policy_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  business_id uuid,
  policy_type text NOT NULL CHECK (policy_type IN ('privacy', 'terms', 'marketing', 'cookies', 'returns')),
  version text NOT NULL CHECK (length(btrim(version)) > 0),
  effective_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'retired')),
  content_hash text NOT NULL CHECK (length(btrim(content_hash)) > 0),
  document_url text NOT NULL CHECK (length(btrim(document_url)) > 0),
  created_by uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, business_id) REFERENCES businesses (tenant_id, id)
);

CREATE UNIQUE INDEX commerce_policy_versions_one
  ON commerce_policy_versions (
    tenant_id,
    (COALESCE(business_id, '00000000-0000-0000-0000-000000000000'::uuid)),
    policy_type,
    version
  );

CREATE TABLE commerce_consents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  customer_id uuid NOT NULL,
  storefront_id uuid NOT NULL,
  policy_version_id uuid NOT NULL,
  consent_type text NOT NULL CHECK (consent_type IN ('privacy', 'terms', 'marketing', 'cookies')),
  granted boolean NOT NULL,
  evidence jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(evidence) = 'object'),
  accepted_at timestamptz NOT NULL DEFAULT now(),
  withdrawn_at timestamptz,
  FOREIGN KEY (tenant_id, customer_id) REFERENCES commerce_customers (tenant_id, id),
  FOREIGN KEY (tenant_id, storefront_id) REFERENCES commerce_storefronts (tenant_id, id),
  FOREIGN KEY (tenant_id, policy_version_id) REFERENCES commerce_policy_versions (tenant_id, id),
  CHECK (withdrawn_at IS NULL OR withdrawn_at >= accepted_at)
);

CREATE INDEX commerce_consents_customer_idx ON commerce_consents (tenant_id, customer_id, consent_type);

CREATE TABLE commerce_quotes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  storefront_id uuid NOT NULL,
  business_id uuid NOT NULL,
  customer_id uuid,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'expired', 'converted', 'cancelled')),
  currency_code char(3) NOT NULL CHECK (currency_code = upper(currency_code)),
  subtotal_minor integer NOT NULL CHECK (subtotal_minor >= 0),
  delivery_fee_minor integer NOT NULL DEFAULT 0 CHECK (delivery_fee_minor >= 0),
  discount_minor integer NOT NULL DEFAULT 0 CHECK (discount_minor >= 0),
  tax_minor integer NOT NULL DEFAULT 0 CHECK (tax_minor >= 0),
  total_minor integer NOT NULL CHECK (total_minor >= 0),
  fulfilment_method text NOT NULL CHECK (fulfilment_method IN ('delivery', 'collection')),
  delivery_zone_id uuid,
  delivery_slot_id uuid,
  collection_point_id uuid,
  delivery_address jsonb,
  requested_for timestamptz,
  time_zone text NOT NULL DEFAULT 'Africa/Lagos',
  request_fingerprint text NOT NULL,
  requested_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, storefront_id) REFERENCES commerce_storefronts (tenant_id, id),
  FOREIGN KEY (tenant_id, business_id) REFERENCES businesses (tenant_id, id),
  FOREIGN KEY (tenant_id, customer_id) REFERENCES commerce_customers (tenant_id, id),
  FOREIGN KEY (tenant_id, delivery_zone_id) REFERENCES commerce_delivery_zones (tenant_id, id),
  FOREIGN KEY (tenant_id, delivery_slot_id) REFERENCES commerce_delivery_slots (tenant_id, id),
  FOREIGN KEY (tenant_id, collection_point_id) REFERENCES commerce_collection_points (tenant_id, id),
  CHECK (total_minor = subtotal_minor + delivery_fee_minor - discount_minor + tax_minor)
);

CREATE TABLE commerce_quote_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  quote_id uuid NOT NULL,
  product_id uuid NOT NULL,
  variant_id uuid NOT NULL,
  quantity integer NOT NULL CHECK (quantity > 0 AND quantity <= 100),
  unit_price_minor integer NOT NULL CHECK (unit_price_minor >= 0),
  line_total_minor integer NOT NULL CHECK (line_total_minor >= 0),
  product_name text NOT NULL,
  variant_name text NOT NULL,
  option_values jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(option_values) = 'object'),
  position integer NOT NULL DEFAULT 0,
  FOREIGN KEY (tenant_id, quote_id) REFERENCES commerce_quotes (tenant_id, id),
  FOREIGN KEY (tenant_id, product_id) REFERENCES commerce_products (tenant_id, id),
  FOREIGN KEY (tenant_id, variant_id) REFERENCES commerce_product_variants (tenant_id, id),
  CHECK (line_total_minor = unit_price_minor * quantity)
);

CREATE TABLE commerce_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  storefront_id uuid NOT NULL,
  business_id uuid NOT NULL,
  branch_id uuid,
  customer_id uuid NOT NULL,
  quote_id uuid,
  public_reference text NOT NULL CHECK (public_reference ~ '^ORD-[A-F0-9]{8,16}$'),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'preparing', 'ready', 'out_for_delivery', 'completed', 'cancelled', 'rejected')),
  payment_status text NOT NULL DEFAULT 'not_required' CHECK (payment_status IN ('not_required', 'pending', 'paid', 'refunded', 'failed')),
  currency_code char(3) NOT NULL CHECK (currency_code = upper(currency_code)),
  subtotal_minor integer NOT NULL CHECK (subtotal_minor >= 0),
  delivery_fee_minor integer NOT NULL DEFAULT 0 CHECK (delivery_fee_minor >= 0),
  discount_minor integer NOT NULL DEFAULT 0 CHECK (discount_minor >= 0),
  tax_minor integer NOT NULL DEFAULT 0 CHECK (tax_minor >= 0),
  total_minor integer NOT NULL CHECK (total_minor >= 0),
  fulfilment_method text NOT NULL CHECK (fulfilment_method IN ('delivery', 'collection')),
  delivery_zone_id uuid,
  delivery_slot_id uuid,
  collection_point_id uuid,
  delivery_address jsonb,
  requested_for timestamptz,
  time_zone text NOT NULL DEFAULT 'Africa/Lagos',
  contact_name text NOT NULL CHECK (length(btrim(contact_name)) > 0),
  contact_email text,
  contact_phone text,
  guest_access_token_hash text NOT NULL CHECK (guest_access_token_hash ~ '^[a-f0-9]{64}$'),
  guest_access_token_expires_at timestamptz NOT NULL,
  idempotency_key text CHECK (idempotency_key IS NULL OR length(idempotency_key) BETWEEN 8 AND 128),
  request_fingerprint text NOT NULL,
  placed_at timestamptz NOT NULL DEFAULT now(),
  cancelled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (storefront_id, public_reference),
  FOREIGN KEY (tenant_id, storefront_id) REFERENCES commerce_storefronts (tenant_id, id),
  FOREIGN KEY (tenant_id, business_id) REFERENCES businesses (tenant_id, id),
  FOREIGN KEY (tenant_id, branch_id) REFERENCES branches (tenant_id, id),
  FOREIGN KEY (tenant_id, customer_id) REFERENCES commerce_customers (tenant_id, id),
  FOREIGN KEY (tenant_id, quote_id) REFERENCES commerce_quotes (tenant_id, id),
  FOREIGN KEY (tenant_id, delivery_zone_id) REFERENCES commerce_delivery_zones (tenant_id, id),
  FOREIGN KEY (tenant_id, delivery_slot_id) REFERENCES commerce_delivery_slots (tenant_id, id),
  FOREIGN KEY (tenant_id, collection_point_id) REFERENCES commerce_collection_points (tenant_id, id),
  CHECK (total_minor = subtotal_minor + delivery_fee_minor - discount_minor + tax_minor),
  CHECK (contact_email IS NOT NULL OR contact_phone IS NOT NULL)
);

CREATE UNIQUE INDEX commerce_orders_idempotency
  ON commerce_orders (storefront_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE UNIQUE INDEX commerce_orders_one_per_quote
  ON commerce_orders (quote_id)
  WHERE quote_id IS NOT NULL;

CREATE INDEX commerce_orders_storefront_idx ON commerce_orders (storefront_id, placed_at DESC);
CREATE INDEX commerce_orders_customer_idx ON commerce_orders (tenant_id, customer_id);
CREATE INDEX commerce_orders_slot_idx ON commerce_orders (delivery_slot_id, requested_for);

CREATE TABLE commerce_order_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  order_id uuid NOT NULL,
  product_id uuid NOT NULL,
  variant_id uuid NOT NULL,
  sku text NOT NULL,
  quantity integer NOT NULL CHECK (quantity > 0 AND quantity <= 100),
  unit_price_minor integer NOT NULL CHECK (unit_price_minor >= 0),
  line_total_minor integer NOT NULL CHECK (line_total_minor >= 0),
  product_name text NOT NULL,
  variant_name text NOT NULL,
  option_values jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(option_values) = 'object'),
  position integer NOT NULL DEFAULT 0,
  FOREIGN KEY (tenant_id, order_id) REFERENCES commerce_orders (tenant_id, id),
  FOREIGN KEY (tenant_id, product_id) REFERENCES commerce_products (tenant_id, id),
  FOREIGN KEY (tenant_id, variant_id) REFERENCES commerce_product_variants (tenant_id, id),
  CHECK (line_total_minor = unit_price_minor * quantity)
);

CREATE TABLE commerce_order_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  order_id uuid NOT NULL,
  event_type text NOT NULL CHECK (length(btrim(event_type)) > 0),
  actor_type text NOT NULL CHECK (actor_type IN ('customer', 'operator', 'system', 'storefront')),
  actor_id uuid,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(payload) = 'object'),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, order_id) REFERENCES commerce_orders (tenant_id, id)
);

CREATE INDEX commerce_order_events_order_idx ON commerce_order_events (tenant_id, order_id, occurred_at);

CREATE OR REPLACE FUNCTION bomi.enforce_commerce_grant_administration()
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
  IF permission_code IS NULL OR permission_code NOT LIKE 'commerce.%' THEN
    RAISE EXCEPTION 'permission is outside the commerce catalogue' USING ERRCODE = '23514';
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
      RAISE EXCEPTION 'a commerce grant cannot be widened' USING ERRCODE = '42501';
    END IF;
  END IF;

  IF NOT bomi.grant_write_allowed(NEW.scope_type, NEW.scope_id, NEW.actor_user_account_id, false) THEN
    RAISE EXCEPTION 'grant administration is not granted' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER commerce_permission_grants_administration
  BEFORE INSERT OR UPDATE ON commerce_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_commerce_grant_administration();

CREATE TRIGGER commerce_permission_grants_owner
  BEFORE INSERT OR UPDATE ON commerce_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();

CREATE TRIGGER commerce_permission_grants_scope
  BEFORE INSERT OR UPDATE ON commerce_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();

CREATE OR REPLACE FUNCTION bomi.enforce_storefront_credential_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
       OR NEW.storefront_id IS DISTINCT FROM OLD.storefront_id
       OR NEW.key_prefix IS DISTINCT FROM OLD.key_prefix
       OR NEW.secret_hash IS DISTINCT FROM OLD.secret_hash
       OR NEW.signing_ciphertext IS DISTINCT FROM OLD.signing_ciphertext
       OR NEW.signing_iv IS DISTINCT FROM OLD.signing_iv
       OR NEW.signing_tag IS DISTINCT FROM OLD.signing_tag
       OR NEW.created_by IS DISTINCT FROM OLD.created_by
       OR (OLD.status = 'revoked' AND NEW.status IS DISTINCT FROM 'revoked')
    THEN
      RAISE EXCEPTION 'a storefront credential cannot be widened or reactivated' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER commerce_storefront_credentials_immutable
  BEFORE INSERT OR UPDATE ON commerce_storefront_credentials
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_storefront_credential_update();

REVOKE ALL ON FUNCTION bomi.enforce_commerce_grant_administration() FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.enforce_storefront_credential_update() FROM PUBLIC;
