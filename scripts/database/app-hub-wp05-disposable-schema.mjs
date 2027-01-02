/**
 * Dedicated disposable schema bundle for BOMI App Hub WP05 (sharing, governance, retention).
 * Extends the WP04 schema bundle with the additive governance migration, functions and RLS.
 */
import { APP_HUB_WP04_SCHEMA_FILES } from "./app-hub-wp04-disposable-schema.mjs";

export const APP_HUB_WP05_SCHEMA_FILES = [
  ...APP_HUB_WP04_SCHEMA_FILES,
  "database/migrations/0103_moments_governance.sql",
  "database/migrations/0104_moments_consent_session_fk_fix.sql",
  "database/functions/014_moments_governance.sql",
  "database/policies/043_moments_governance_rls.sql",
];
