/**
 * Dedicated disposable schema bundle for BOMI App Hub WP02.
 * Extends the WP01 schema bundle with the additive channel/placement migration,
 * helper functions and RLS policies.
 */
import { APP_HUB_WP01_SCHEMA_FILES } from "./app-hub-wp01-disposable-schema.mjs";

export const APP_HUB_WP02_SCHEMA_FILES = [
  ...APP_HUB_WP01_SCHEMA_FILES,
  "database/migrations/0031_storefront_registry_operational_hardening.sql",
  "database/functions/005_storefront_registry_operations.sql",
  "database/policies/028_storefront_registry_operations_rls.sql",
  "database/migrations/0100_app_placements.sql",
  "database/functions/011_app_placements.sql",
  "database/policies/041_app_placements_rls.sql",
];
