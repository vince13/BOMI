/**
 * Dedicated disposable schema bundle for BOMI App Hub WP01.
 * Extends the core HTTP schema through migration 0098 with the additive App Hub
 * migration, helper functions and RLS policies.
 */
import { CORE_API_HTTP_SCHEMA_FILES } from "./core-api-http-disposable-schema.mjs";

export const APP_HUB_WP01_SCHEMA_FILES = [
  ...CORE_API_HTTP_SCHEMA_FILES,
  "database/migrations/0099_app_hub_foundation.sql",
  "database/functions/010_app_hub.sql",
  "database/policies/040_app_hub_rls.sql",
];
