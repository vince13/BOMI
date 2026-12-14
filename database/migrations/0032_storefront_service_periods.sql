-- Workstream G — SC-CAT service periods and catalogue operations.
-- Additive; not hosted. Reuses storefront/publication and existing commerce authority.

CREATE TABLE commerce_service_periods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  storefront_id uuid NOT NULL,
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 80),
  day_of_week integer NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  start_time time NOT NULL,
  end_time time NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'withdrawn')),
  position integer NOT NULL DEFAULT 0,
  created_by uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, storefront_id) REFERENCES commerce_storefronts (tenant_id, id),
  CHECK (start_time < end_time)
);

CREATE UNIQUE INDEX commerce_service_periods_one_active
  ON commerce_service_periods (storefront_id, day_of_week, start_time, end_time)
  WHERE status = 'active';

COMMENT ON TABLE commerce_service_periods IS
  'Named customer-facing service windows. They describe availability, not a new price or order model.';
