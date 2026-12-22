-- Archive stock registers; optional SKU for active items.

ALTER TABLE inventory_items
  ADD COLUMN IF NOT EXISTS archived_at timestamptz,
  ADD COLUMN IF NOT EXISTS archived_by uuid REFERENCES user_accounts (id),
  ADD COLUMN IF NOT EXISTS sku text CHECK (sku IS NULL OR length(btrim(sku)) > 0);

ALTER TABLE inventory_locations
  ADD COLUMN IF NOT EXISTS archived_at timestamptz,
  ADD COLUMN IF NOT EXISTS archived_by uuid REFERENCES user_accounts (id);

ALTER TABLE inventory_items
  DROP CONSTRAINT IF EXISTS inventory_items_tenant_id_scope_type_scope_id_name_key;

CREATE UNIQUE INDEX IF NOT EXISTS inventory_items_active_name_uidx
  ON inventory_items (tenant_id, scope_type, scope_id, name)
  WHERE archived_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS inventory_items_active_sku_uidx
  ON inventory_items (tenant_id, scope_type, scope_id, sku)
  WHERE archived_at IS NULL AND sku IS NOT NULL;

ALTER TABLE inventory_locations
  DROP CONSTRAINT IF EXISTS inventory_locations_tenant_id_scope_type_scope_id_name_key;

CREATE UNIQUE INDEX IF NOT EXISTS inventory_locations_active_name_uidx
  ON inventory_locations (tenant_id, scope_type, scope_id, name)
  WHERE archived_at IS NULL;

CREATE INDEX IF NOT EXISTS inventory_items_archive_idx
  ON inventory_items (tenant_id, archived_at)
  WHERE archived_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS inventory_locations_archive_idx
  ON inventory_locations (tenant_id, archived_at)
  WHERE archived_at IS NOT NULL;

COMMENT ON COLUMN inventory_items.archived_at IS
  'When set, the item is hidden from active pickers and the default register view.';
COMMENT ON COLUMN inventory_items.sku IS
  'Optional short code for labels and search; unique among active items at the same scope.';