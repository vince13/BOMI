-- 0104: Fix moments consent record FK so purging an upload session clears only
-- upload_session_id while retaining the append-only consent audit row and its
-- NOT NULL tenant_id. The original composite FK ON DELETE SET NULL cleared both
-- tenant_id and upload_session_id, causing session/media retention finalization
-- to fail with a not-null violation on moments_consent_records.tenant_id.
--
-- PostgreSQL 15+ supports column-scoped SET NULL for composite foreign keys.
ALTER TABLE moments_consent_records
  DROP CONSTRAINT IF EXISTS moments_consent_records_tenant_id_upload_session_id_fkey;

ALTER TABLE moments_consent_records
  ADD CONSTRAINT moments_consent_records_tenant_id_upload_session_id_fkey
  FOREIGN KEY (tenant_id, upload_session_id)
  REFERENCES moments_upload_sessions (tenant_id, id)
  ON DELETE SET NULL (upload_session_id);
