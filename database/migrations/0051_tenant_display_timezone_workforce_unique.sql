-- Tenant display timezone + scoped unique names for workforce structure.

ALTER TABLE tenants
  ADD COLUMN IF NOT EXISTS display_time_zone text NOT NULL DEFAULT 'Africa/Lagos',
  ADD COLUMN IF NOT EXISTS display_time_zone_label text NOT NULL DEFAULT 'Nigeria';

COMMENT ON COLUMN tenants.display_time_zone IS
  'IANA timezone for operational timestamps shown in the UI for this tenant.';
COMMENT ON COLUMN tenants.display_time_zone_label IS
  'Short human label appended to formatted timestamps (e.g. Nigeria).';

CREATE UNIQUE INDEX IF NOT EXISTS departments_name_active_per_scope
  ON departments (tenant_id, scope_type, scope_id, lower(btrim(name)))
  WHERE status = 'active';

CREATE UNIQUE INDEX IF NOT EXISTS teams_name_active_per_department
  ON teams (tenant_id, department_id, lower(btrim(name)))
  WHERE status = 'active';

CREATE UNIQUE INDEX IF NOT EXISTS positions_name_active_per_scope
  ON positions (tenant_id, scope_type, scope_id, lower(btrim(name)))
  WHERE status = 'active';