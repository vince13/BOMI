/** Fixed UUIDs for disposable M0 launch-spine stack (v4 shape). */
export const M0_IDS = {
  tenantId: "a0aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  submitterUserId: "a0bbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  submitterSubject: "a0cccccc-cccc-4ccc-8ccc-cccccccccccc",
  operatorUserId: "a0dddddd-dddd-4ddd-8ddd-dddddddddddd",
  operatorSubject: "a0eeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
  staffUserId: "a0f00001-0000-4000-8000-000000000001",
  staffSubject: "a0f00002-0000-4000-8000-000000000002",
};

export const M0_IMPL018_SQL = [
  "database/migrations/0015_onboarding_foundation.sql",
  "database/policies/015_onboarding_rls.sql",
  "database/migrations/0016_onboarding_wp02_enforcement.sql",
  "database/policies/016_onboarding_wp02_enforcement_rls.sql",
  "database/migrations/0019_onboarding_activation.sql",
  "database/policies/019_onboarding_activation_rls.sql",
  "database/migrations/0020_tenant_member_provision.sql",
  "database/migrations/0021_onboarding_activation_grants.sql",
];