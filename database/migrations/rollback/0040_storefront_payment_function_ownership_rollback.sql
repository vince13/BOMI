-- Rollback for 0040_storefront_payment_function_ownership.sql (local rehearsal only).
-- Ownership revert to the applying role is environment-specific; prefer restoring from pre-0040 backup on hosted.
-- EXECUTE grants below match the pre-0040 WP1 state (unchanged privileges; only owner differed on apply).

-- On disposable rehearsal only, you may re-apply 0039 function bodies to reset owners to the migration role.
-- Do not run this on hosted staging without an explicit recovery decision.

COMMENT ON SCHEMA bomi IS
  '0040 rollback: no automatic OWNER revert — restore from backup or re-create 0038/0039 functions if required.';