-- BOMI App Hub WP04 — signed storefront Moments integration support.
-- Additive. Not applied to any hosted database by this file.
-- Reuses existing signed storefront ingress and App Hub placement publication.

-- Channel-issued guest upload credentials (website upload entry) have no BOMI user actor.
ALTER TABLE moments_upload_grants ALTER COLUMN created_by DROP NOT NULL;

COMMENT ON COLUMN moments_upload_grants.created_by IS
  'Operator who issued the guest upload credential, or NULL when issued by a signed storefront website entry.';
