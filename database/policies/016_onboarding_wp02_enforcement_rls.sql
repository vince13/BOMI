-- BOMI-IMPL-017 WP02 additive RLS. after 0016. no PUBLIC. no BYPASSRLS. no access.manage_grants substitute. append-only. no automatic activation.
ALTER TABLE workflow_permission_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE workflow_permission_grants FORCE ROW LEVEL SECURITY;
ALTER TABLE onboarding_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE onboarding_reviews FORCE ROW LEVEL SECURITY;
ALTER TABLE onboarding_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE onboarding_revisions FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE workflow_permission_grants, onboarding_reviews, onboarding_revisions FROM PUBLIC;
GRANT SELECT ON workflow_permission_grants TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON workflow_permission_grants TO bomi_app;
