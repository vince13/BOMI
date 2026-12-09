-- RLS for onboarding_activation_outcomes (0019). Apply after 0019_onboarding_activation.sql.

REVOKE ALL ON TABLE onboarding_activation_outcomes FROM PUBLIC;
GRANT SELECT, INSERT ON onboarding_activation_outcomes TO bomi_app;

ALTER TABLE onboarding_activation_outcomes ENABLE ROW LEVEL SECURITY;
ALTER TABLE onboarding_activation_outcomes FORCE ROW LEVEL SECURITY;

CREATE POLICY onboarding_activation_outcomes_select ON onboarding_activation_outcomes
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
  );

CREATE POLICY onboarding_activation_outcomes_insert ON onboarding_activation_outcomes
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
  );