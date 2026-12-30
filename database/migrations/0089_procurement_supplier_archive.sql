-- Archive procurement suppliers (hidden from default lists and pickers).

ALTER TABLE procurement_suppliers
  ADD COLUMN IF NOT EXISTS archived_at timestamptz,
  ADD COLUMN IF NOT EXISTS archived_by uuid REFERENCES user_accounts (id);

ALTER TABLE procurement_suppliers
  DROP CONSTRAINT IF EXISTS procurement_suppliers_tenant_id_scope_type_scope_id_name_key;

CREATE UNIQUE INDEX IF NOT EXISTS procurement_suppliers_active_name_uidx
  ON procurement_suppliers (tenant_id, scope_type, scope_id, name)
  WHERE archived_at IS NULL;

CREATE INDEX IF NOT EXISTS procurement_suppliers_archive_idx
  ON procurement_suppliers (tenant_id, archived_at)
  WHERE archived_at IS NOT NULL;

COMMENT ON COLUMN procurement_suppliers.archived_at IS
  'When set, the supplier is hidden from active pickers and the default register view.';