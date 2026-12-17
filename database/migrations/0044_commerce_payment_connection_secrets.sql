-- SC-PAY INT-01a: encrypted per-connection credential storage (no direct app SELECT).

CREATE TABLE IF NOT EXISTS commerce_business_payment_connection_secret (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  connection_id uuid NOT NULL,
  slot text NOT NULL CHECK (slot IN ('api_secret', 'webhook_secret', 'subscription_secret')),
  key_version integer NOT NULL CHECK (key_version > 0),
  encrypted_payload jsonb NOT NULL CHECK (jsonb_typeof(encrypted_payload) = 'object'),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  UNIQUE (tenant_id, id),
  UNIQUE (connection_id, slot, key_version),
  FOREIGN KEY (tenant_id, connection_id)
    REFERENCES commerce_business_payment_connection (tenant_id, id)
);

CREATE UNIQUE INDEX IF NOT EXISTS commerce_business_payment_connection_secret_active_slot_idx
  ON commerce_business_payment_connection_secret (connection_id, slot)
  WHERE active = true;

ALTER TABLE commerce_business_payment_connection_secret OWNER TO bomi_payment_owner;