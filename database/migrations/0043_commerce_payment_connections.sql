-- SC-PAY INT-01a: business-owned payment provider connections (additive).

CREATE TABLE IF NOT EXISTS commerce_business_payment_connection (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  business_id uuid NOT NULL,
  provider text NOT NULL REFERENCES commerce_payment_provider_registry (provider_key),
  display_name text NOT NULL CHECK (length(btrim(display_name)) > 0),
  environment text NOT NULL DEFAULT 'test' CHECK (environment IN ('test', 'live')),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN (
    'draft', 'pending_verification', 'active', 'degraded', 'revoked', 'expired'
  )),
  merchant_id text,
  merchant_metadata jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(merchant_metadata) = 'object'),
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, business_id) REFERENCES businesses (tenant_id, id)
);

COMMENT ON TABLE commerce_business_payment_connection IS
  'Business-owned merchant connection to a payment provider. Credentials live in commerce_business_payment_connection_secret.';

CREATE INDEX IF NOT EXISTS commerce_business_payment_connection_business_idx
  ON commerce_business_payment_connection (tenant_id, business_id, provider, status);

CREATE INDEX IF NOT EXISTS commerce_business_payment_connection_business_created_idx
  ON commerce_business_payment_connection (tenant_id, business_id, created_at DESC);

CREATE TABLE IF NOT EXISTS commerce_business_payment_connection_event (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  connection_id uuid NOT NULL,
  event_type text NOT NULL CHECK (length(btrim(event_type)) BETWEEN 3 AND 64),
  actor_user_account_id uuid REFERENCES user_accounts (id),
  payload jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(payload) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, connection_id)
    REFERENCES commerce_business_payment_connection (tenant_id, id)
);

CREATE INDEX IF NOT EXISTS commerce_business_payment_connection_event_conn_idx
  ON commerce_business_payment_connection_event (tenant_id, connection_id, created_at DESC);

-- Public commerce tables remain owned by the migration role (postgres on hosted Supabase).
-- DML for SECURITY DEFINER paths is granted to bomi_payment_owner in 008_payment_connections.sql.