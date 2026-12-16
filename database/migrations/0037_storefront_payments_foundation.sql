-- SC-PAY WP1: storefront payment intents and provider events (additive).
-- Does not modify accepted SC-ORD/SC-NOT objects except payment_status mutation guard on commerce_orders.
-- RLS and function ACLs: database/policies/032 and database/functions/007.

INSERT INTO permissions (id, code, name, duty_scope, description) VALUES
  (
    '11111111-1111-4111-8111-111111111191',
    'commerce.payment.read',
    'Read commerce payments',
    'shared',
    'Read payment intents, provider events and storefront payment settings at one organisational node.'
  ),
  (
    '11111111-1111-4111-8111-111111111192',
    'commerce.payment.configure',
    'Configure commerce payments',
    'shared',
    'Enable storefront payment settings and provider metadata at one organisational node.'
  ),
  (
    '11111111-1111-4111-8111-111111111193',
    'commerce.payment.operate',
    'Operate commerce payments',
    'shared',
    'Ingest sandbox or operational payment events and reconcile payment intents at one organisational node.'
  )
ON CONFLICT DO NOTHING;

DO $roles$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'bomi_payment_owner') THEN
    CREATE ROLE bomi_payment_owner
      NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT BYPASSRLS;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'bomi_payment_webhook') THEN
    CREATE ROLE bomi_payment_webhook
      NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
  END IF;
END
$roles$;

DO $validate_role_attributes$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_roles
     WHERE rolname = 'bomi_payment_owner'
       AND NOT (
         rolcanlogin = false AND rolsuper = false AND rolcreatedb = false
         AND rolcreaterole = false AND rolinherit = false AND rolbypassrls = true
       )
  ) THEN
    RAISE EXCEPTION 'bomi_payment_owner must be NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT BYPASSRLS'
      USING ERRCODE = '42501';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_roles
     WHERE rolname = 'bomi_payment_webhook'
       AND NOT (
         rolcanlogin = false AND rolsuper = false AND rolcreatedb = false
         AND rolcreaterole = false AND rolinherit = false AND rolbypassrls = false
       )
  ) THEN
    RAISE EXCEPTION 'bomi_payment_webhook must be NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS'
      USING ERRCODE = '42501';
  END IF;
END
$validate_role_attributes$;

DO $revoke_memberships$
DECLARE
  role_name text;
BEGIN
  FOREACH role_name IN ARRAY ARRAY[
    'bomi_app', 'bomi_login', 'anon', 'authenticated', 'service_role', 'authenticator'
  ] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = role_name) THEN
      EXECUTE pg_catalog.format('REVOKE bomi_payment_webhook FROM %I', role_name);
      EXECUTE pg_catalog.format('REVOKE bomi_payment_owner FROM %I', role_name);
    END IF;
  END LOOP;
END
$revoke_memberships$;

REVOKE bomi_payment_owner FROM bomi_payment_webhook;
REVOKE ALL ON SCHEMA bomi FROM bomi_payment_owner, bomi_payment_webhook;
REVOKE ALL ON SCHEMA public FROM bomi_payment_owner, bomi_payment_webhook;
GRANT USAGE, CREATE ON SCHEMA bomi TO bomi_payment_owner;
GRANT USAGE ON SCHEMA bomi TO bomi_payment_webhook;
GRANT USAGE ON SCHEMA public TO bomi_payment_owner;

CREATE TABLE IF NOT EXISTS commerce_storefront_payment_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  business_id uuid NOT NULL,
  storefront_id uuid NOT NULL,
  enabled boolean NOT NULL DEFAULT false,
  provider text NOT NULL DEFAULT 'mock' CHECK (provider IN ('mock', 'paystack', 'flutterwave')),
  config jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(config) = 'object'),
  updated_by uuid REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, storefront_id),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, storefront_id) REFERENCES commerce_storefronts (tenant_id, id),
  FOREIGN KEY (tenant_id, business_id) REFERENCES businesses (tenant_id, id)
);

COMMENT ON TABLE commerce_storefront_payment_settings IS
  'Per-storefront payment configuration. WP1 seeds mock-only defaults; live provider secrets remain server-side outside this table.';

CREATE TABLE IF NOT EXISTS commerce_payment_intents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  business_id uuid NOT NULL,
  storefront_id uuid NOT NULL,
  order_id uuid NOT NULL,
  order_public_reference text NOT NULL CHECK (order_public_reference ~ '^ORD-[A-F0-9]{8,16}$'),
  provider text NOT NULL CHECK (provider IN ('mock', 'paystack', 'flutterwave')),
  provider_reference text NOT NULL CHECK (length(btrim(provider_reference)) BETWEEN 8 AND 200),
  status text NOT NULL DEFAULT 'created' CHECK (status IN (
    'created', 'requires_action', 'processing', 'succeeded', 'failed',
    'abandoned', 'refund_pending', 'refunded_partial', 'refunded_full'
  )),
  currency_code char(3) NOT NULL CHECK (currency_code = upper(currency_code)),
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  idempotency_key text CHECK (idempotency_key IS NULL OR length(idempotency_key) BETWEEN 8 AND 128),
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (provider, provider_reference),
  UNIQUE (storefront_id, idempotency_key),
  FOREIGN KEY (tenant_id, storefront_id) REFERENCES commerce_storefronts (tenant_id, id),
  FOREIGN KEY (tenant_id, business_id) REFERENCES businesses (tenant_id, id),
  FOREIGN KEY (tenant_id, order_id) REFERENCES commerce_orders (tenant_id, id)
);

COMMENT ON TABLE commerce_payment_intents IS
  'Authoritative commerce payment intent bound to a single order. Amount and currency are copied from the order at creation and never accept client overrides.';

CREATE INDEX IF NOT EXISTS commerce_payment_intents_order_idx
  ON commerce_payment_intents (tenant_id, order_id, created_at DESC);

CREATE INDEX IF NOT EXISTS commerce_payment_intents_storefront_status_idx
  ON commerce_payment_intents (tenant_id, storefront_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS commerce_payment_provider_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  payment_intent_id uuid NOT NULL,
  provider text NOT NULL CHECK (provider IN ('mock', 'paystack', 'flutterwave')),
  provider_event_id text NOT NULL CHECK (length(btrim(provider_event_id)) BETWEEN 8 AND 200),
  event_type text NOT NULL CHECK (event_type IN (
    'payment_initiated', 'payment_requires_action', 'payment_processing',
    'payment_succeeded', 'payment_failed', 'payment_abandoned',
    'refund_pending', 'refund_succeeded', 'refund_failed'
  )),
  normalized_status text NOT NULL CHECK (normalized_status IN (
    'created', 'requires_action', 'processing', 'succeeded', 'failed',
    'abandoned', 'refund_pending', 'refunded_partial', 'refunded_full'
  )),
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  currency_code char(3) NOT NULL CHECK (currency_code = upper(currency_code)),
  payload_digest text NOT NULL CHECK (payload_digest ~ '^[a-f0-9]{64}$'),
  apply_result text NOT NULL DEFAULT 'pending' CHECK (apply_result IN (
    'pending', 'applied', 'duplicate_ignored', 'rejected_amount',
    'rejected_currency', 'rejected_transition', 'rejected_terminal_conflict'
  )),
  received_at timestamptz NOT NULL DEFAULT now(),
  applied_at timestamptz,
  UNIQUE (tenant_id, id),
  UNIQUE (provider, provider_event_id),
  FOREIGN KEY (tenant_id, payment_intent_id) REFERENCES commerce_payment_intents (tenant_id, id)
);

COMMENT ON TABLE commerce_payment_provider_events IS
  'Append-only provider webhook/event log. provider_event_id is globally idempotent per provider.';

CREATE INDEX IF NOT EXISTS commerce_payment_provider_events_intent_idx
  ON commerce_payment_provider_events (tenant_id, payment_intent_id, received_at DESC);

CREATE OR REPLACE FUNCTION bomi.enforce_commerce_order_payment_status_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  IF NEW.payment_status IS DISTINCT FROM OLD.payment_status THEN
    IF pg_catalog.current_setting('bomi.payment_status_mutation', true) IS DISTINCT FROM 'authorized' THEN
      RAISE EXCEPTION 'payment_status is server-controlled'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS commerce_orders_payment_status_guard ON commerce_orders;
CREATE TRIGGER commerce_orders_payment_status_guard
  BEFORE UPDATE OF payment_status ON commerce_orders
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_commerce_order_payment_status_guard();

COMMENT ON FUNCTION bomi.enforce_commerce_order_payment_status_guard IS
  'Blocks direct payment_status updates unless set by bomi.commerce_apply_payment_provider_event.';