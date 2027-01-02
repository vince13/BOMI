/**
 * Dedicated disposable schema bundle for BOMI App Hub WP03 (BOMI Moments).
 * Extends the WP02 schema bundle with the additive Moments migration, helper
 * functions and RLS policies.
 */
import { APP_HUB_WP02_SCHEMA_FILES } from "./app-hub-wp02-disposable-schema.mjs";

export const APP_HUB_WP03_SCHEMA_FILES = [
  ...APP_HUB_WP02_SCHEMA_FILES,
  "database/migrations/0101_moments.sql",
  "database/functions/012_moments.sql",
  "database/policies/042_moments_rls.sql",
];
