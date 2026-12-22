-- Customer website enquiries (custom cakes, catering, general). Not catalogue orders.

CREATE TABLE storefront_customer_enquiries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  business_id uuid NOT NULL,
  storefront_id uuid NOT NULL,
  public_reference text NOT NULL CHECK (public_reference ~ '^ENQ-[A-F0-9]{10,16}$'),
  stage text NOT NULL DEFAULT 'new' CHECK (stage IN ('new', 'in_progress', 'closed')),
  enquiry_type text NOT NULL CHECK (enquiry_type IN ('custom-cake', 'bulk-bread', 'catering', 'restaurant', 'events', 'general')),
  full_name text NOT NULL CHECK (length(btrim(full_name)) > 0),
  phone text NOT NULL,
  email text,
  email_normalized text,
  product_slug text,
  options_text text,
  event_date date,
  servings integer CHECK (servings IS NULL OR servings BETWEEN 1 AND 100000),
  occasion text,
  budget text,
  message text NOT NULL CHECK (length(btrim(message)) >= 10),
  consent_recorded boolean NOT NULL DEFAULT true,
  privacy_notice_version text NOT NULL,
  idempotency_key text NOT NULL CHECK (char_length(idempotency_key) BETWEEN 8 AND 128),
  request_fingerprint text NOT NULL,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  scope_type text NOT NULL DEFAULT 'business' CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, public_reference),
  FOREIGN KEY (tenant_id, business_id) REFERENCES businesses (tenant_id, id)
);

COMMENT ON TABLE storefront_customer_enquiries IS
  'Public website enquiry submissions bound to one storefront. Distinct from quotes/orders.';

CREATE UNIQUE INDEX storefront_customer_enquiries_idempotency
  ON storefront_customer_enquiries (tenant_id, storefront_id, idempotency_key);

CREATE INDEX storefront_customer_enquiries_storefront_idx
  ON storefront_customer_enquiries (tenant_id, storefront_id, stage, submitted_at DESC);