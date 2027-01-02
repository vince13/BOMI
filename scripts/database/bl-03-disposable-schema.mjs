/**
 * Dedicated disposable schema bundle for BL-03 (Business & Tenant Lifecycle).
 *
 * The core HTTP bundle is extended with the optional storefront notification,
 * recruitment business-settings, and AI provider infrastructure objects that
 * depend on 0098 lifecycle gating for their background workers. Migration
 * 0098 is applied last so its guarded worker-function redefinitions and
 * privilege reconciliation run against the complete schema.
 */
import { CORE_API_HTTP_SCHEMA_FILES } from "./core-api-http-disposable-schema.mjs";

const BL_03_MIGRATION = "database/migrations/0098_bl_03_business_and_tenant_lifecycle.sql";

export const BL_03_SCHEMA_FILES = [
  ...CORE_API_HTTP_SCHEMA_FILES.filter((file) => file !== BL_03_MIGRATION),
  "database/migrations/0031_storefront_registry_operational_hardening.sql",
  "database/functions/005_storefront_registry_operations.sql",
  "database/policies/028_storefront_registry_operations_rls.sql",
  "database/migrations/0032_storefront_service_periods.sql",
  "database/policies/029_storefront_service_periods_rls.sql",
  "database/migrations/0033_storefront_order_operations.sql",
  "database/migrations/0034_storefront_geography_provenance.sql",
  "database/policies/030_storefront_geography_provenance_rls.sql",
  "database/migrations/0035_storefront_media_quarantine_cleanup.sql",
  "database/migrations/0036_storefront_notifications.sql",
  "database/functions/006_storefront_notifications.sql",
  "database/policies/031_storefront_notifications_rls.sql",
  "database/migrations/0057_commerce_limited_availability.sql",
  "database/migrations/0061_storefront_public_site_content.sql",
  "database/migrations/0062_storefront_public_policy_reviews.sql",
  "database/migrations/0063_storefront_customer_enquiries.sql",
  "database/policies/035_storefront_enquiries_rls.sql",
  "database/migrations/0064_recruitment_business_settings.sql",
  "database/policies/036_recruitment_business_settings_rls.sql",
  "database/migrations/0065_recruitment_optional_applicant_consent.sql",
  "database/migrations/0074_ai_provider_infrastructure.sql",
  "database/policies/038_ai_provider_infrastructure_rls.sql",
  BL_03_MIGRATION,
];

export const BL_03_SCHEMA_FILES_WITHOUT_0098 = BL_03_SCHEMA_FILES.filter(
  (file) => file !== BL_03_MIGRATION,
);

export { BL_03_MIGRATION };
