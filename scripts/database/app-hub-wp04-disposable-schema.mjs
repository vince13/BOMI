/**
 * Dedicated disposable schema bundle for BOMI App Hub WP04.
 * Extends the WP03 schema bundle with the additive signed storefront Moments functions.
 */
import { APP_HUB_WP03_SCHEMA_FILES } from "./app-hub-wp03-disposable-schema.mjs";

export const APP_HUB_WP04_SCHEMA_FILES = [
  ...APP_HUB_WP03_SCHEMA_FILES,
  "database/migrations/0102_moments_storefront_api.sql",
  "database/functions/013_moments_storefront.sql",
];
