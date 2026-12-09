-- BOMI-IMPL-018 onboarding activation outcome (idempotent activation record).
-- Apply after 0015_onboarding_foundation.sql and 015_onboarding_rls.sql on hosted when authorised.

CREATE TABLE onboarding_activation_outcomes (
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  session_id uuid NOT NULL,
  legal_entity_id uuid NOT NULL,
  business_id uuid NOT NULL,
  brand_id uuid NOT NULL,
  branch_id uuid NOT NULL,
  location_id uuid NOT NULL,
  bootstrap_actor_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  activated_by uuid NOT NULL REFERENCES user_accounts (id),
  activated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, session_id),
  FOREIGN KEY (tenant_id, session_id) REFERENCES onboarding_sessions (tenant_id, id),
  FOREIGN KEY (tenant_id, legal_entity_id) REFERENCES legal_entities (tenant_id, id),
  FOREIGN KEY (tenant_id, business_id) REFERENCES businesses (tenant_id, id),
  FOREIGN KEY (tenant_id, brand_id) REFERENCES brands (tenant_id, id),
  FOREIGN KEY (tenant_id, branch_id) REFERENCES branches (tenant_id, id),
  FOREIGN KEY (tenant_id, location_id) REFERENCES locations (tenant_id, id)
);

COMMENT ON TABLE onboarding_activation_outcomes IS
  'One row per activated onboarding session. Enables idempotent activate; approval ≠ activation.';

CREATE INDEX onboarding_activation_outcomes_business_idx
  ON onboarding_activation_outcomes (tenant_id, business_id);