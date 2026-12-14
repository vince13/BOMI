-- Workstream G — SC-REG storefront registry operational hardening.
-- Additive. Not applied to hosted. Adds authentication-event monitoring only.
-- No existing commerce table is altered; credential re-encryption is handled by a controlled function.

CREATE TABLE commerce_storefront_auth_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid REFERENCES tenants (id),
  storefront_id uuid,
  credential_id uuid REFERENCES commerce_storefront_credentials (id),
  outcome text NOT NULL CHECK (outcome IN ('allowed', 'denied', 'rate_limited')),
  reason text NOT NULL CHECK (reason ~ '^[a-z0-9_]{1,64}$'),
  ip text NOT NULL CHECK (length(ip) BETWEEN 1 AND 64),
  path text NOT NULL CHECK (length(path) BETWEEN 1 AND 512),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, storefront_id) REFERENCES commerce_storefronts (tenant_id, id)
);

CREATE INDEX commerce_storefront_auth_events_tenant_idx
  ON commerce_storefront_auth_events (tenant_id, occurred_at DESC);

CREATE INDEX commerce_storefront_auth_events_outcome_idx
  ON commerce_storefront_auth_events (outcome, reason, occurred_at DESC);

CREATE INDEX commerce_storefront_auth_events_retention_idx
  ON commerce_storefront_auth_events (occurred_at);

COMMENT ON TABLE commerce_storefront_auth_events IS
  'Server-side storefront authentication outcomes for monitoring. No request body, signature, token or secret is stored. Function-only writes; no direct bomi_app grants.';
