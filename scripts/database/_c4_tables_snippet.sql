-- BOMI P10-C4 commercial structure (BOQ, rates, estimates, project budgets).
-- No journal posting. authority_limits.enforcement stays not_enforced.

INSERT INTO permissions (id, code, name, duty_scope, description) VALUES
  ('11111111-1111-4111-8111-111111111177', 'construction.manage_boq', 'Manage construction BOQ', 'construction', 'Record a bill of quantities version, its lines, rate build-ups, and estimates. It does not post a journal.'),
  ('11111111-1111-4111-8111-111111111178', 'construction.manage_budget', 'Manage construction project budgets', 'construction', 'Record a project budget version and its lines. It is distinct from finance account budgets and does not post a journal.');

CREATE TABLE construction_boq_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  project_id uuid NOT NULL,
  version_number integer NOT NULL CHECK (version_number > 0),
  title text NOT NULL CHECK (length(btrim(title)) > 0),
  supersedes_id uuid,
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, project_id, version_number),
  UNIQUE (tenant_id, supersedes_id),
  FOREIGN KEY (tenant_id, project_id) REFERENCES construction_projects (tenant_id, id),
  FOREIGN KEY (tenant_id, supersedes_id) REFERENCES construction_boq_versions (tenant_id, id),
  CHECK (supersedes_id IS NULL OR supersedes_id <> id)
);

CREATE UNIQUE INDEX construction_boq_versions_one_original
  ON construction_boq_versions (tenant_id, project_id)
  WHERE supersedes_id IS NULL;

CREATE TABLE construction_boq_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  boq_version_id uuid NOT NULL,
  line_number integer NOT NULL CHECK (line_number > 0),
  description text NOT NULL CHECK (length(btrim(description)) > 0),
  unit text NOT NULL CHECK (length(btrim(unit)) > 0),
  quantity numeric(20, 4) NOT NULL CHECK (quantity > 0),
  unit_rate numeric(20, 4) NOT NULL CHECK (unit_rate >= 0),
  wbs_node_id uuid,
  activity_id uuid,
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, boq_version_id, line_number),
  FOREIGN KEY (tenant_id, boq_version_id) REFERENCES construction_boq_versions (tenant_id, id),
  FOREIGN KEY (tenant_id, wbs_node_id) REFERENCES construction_wbs_nodes (tenant_id, id),
  FOREIGN KEY (tenant_id, activity_id) REFERENCES construction_activities (tenant_id, id)
);

CREATE TABLE construction_rate_buildups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  boq_line_id uuid,
  code text NOT NULL CHECK (length(btrim(code)) > 0),
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  supersedes_id uuid,
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, supersedes_id),
  FOREIGN KEY (tenant_id, boq_line_id) REFERENCES construction_boq_lines (tenant_id, id),
  FOREIGN KEY (tenant_id, supersedes_id) REFERENCES construction_rate_buildups (tenant_id, id),
  CHECK (supersedes_id IS NULL OR supersedes_id <> id)
);

CREATE TABLE construction_rate_line_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  buildup_id uuid NOT NULL,
  description text NOT NULL CHECK (length(btrim(description)) > 0),
  quantity numeric(20, 4) NOT NULL CHECK (quantity > 0),
  unit text NOT NULL CHECK (length(btrim(unit)) > 0),
  unit_rate numeric(20, 4) NOT NULL CHECK (unit_rate >= 0),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, buildup_id) REFERENCES construction_rate_buildups (tenant_id, id)
);

CREATE TABLE construction_estimates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  project_id uuid NOT NULL,
  boq_version_id uuid,
  version_number integer NOT NULL CHECK (version_number > 0),
  title text NOT NULL CHECK (length(btrim(title)) > 0),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, project_id, version_number),
  FOREIGN KEY (tenant_id, project_id) REFERENCES construction_projects (tenant_id, id),
  FOREIGN KEY (tenant_id, boq_version_id) REFERENCES construction_boq_versions (tenant_id, id)
);

CREATE TABLE construction_estimate_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  estimate_id uuid NOT NULL,
  line_number integer NOT NULL CHECK (line_number > 0),
  description text NOT NULL CHECK (length(btrim(description)) > 0),
  amount numeric(20, 4) NOT NULL CHECK (amount >= 0),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, estimate_id, line_number),
  FOREIGN KEY (tenant_id, estimate_id) REFERENCES construction_estimates (tenant_id, id)
);

CREATE TABLE construction_project_budgets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  project_id uuid NOT NULL,
  version_number integer NOT NULL CHECK (version_number > 0),
  currency_code text NOT NULL CHECK (currency_code ~ '^[A-Z]{3}$'),
  finance_budget_id uuid,
  supersedes_id uuid,
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, project_id, version_number),
  UNIQUE (tenant_id, supersedes_id),
  FOREIGN KEY (tenant_id, project_id) REFERENCES construction_projects (tenant_id, id),
  FOREIGN KEY (tenant_id, supersedes_id) REFERENCES construction_project_budgets (tenant_id, id),
  CHECK (supersedes_id IS NULL OR supersedes_id <> id)
);

CREATE UNIQUE INDEX construction_project_budgets_one_original
  ON construction_project_budgets (tenant_id, project_id)
  WHERE supersedes_id IS NULL;

CREATE TABLE construction_project_budget_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  project_budget_id uuid NOT NULL,
  line_number integer NOT NULL CHECK (line_number > 0),
  description text NOT NULL CHECK (length(btrim(description)) > 0),
  amount numeric(20, 4) NOT NULL CHECK (amount >= 0),
  boq_line_id uuid,
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, project_budget_id, line_number),
  FOREIGN KEY (tenant_id, project_budget_id) REFERENCES construction_project_budgets (tenant_id, id),
  FOREIGN KEY (tenant_id, boq_line_id) REFERENCES construction_boq_lines (tenant_id, id)
);

CREATE INDEX construction_boq_versions_tenant_idx ON construction_boq_versions (tenant_id, project_id);
CREATE INDEX construction_boq_lines_tenant_idx ON construction_boq_lines (tenant_id, boq_version_id);
CREATE INDEX construction_rate_buildups_tenant_idx ON construction_rate_buildups (tenant_id, boq_line_id);
CREATE INDEX construction_rate_line_items_tenant_idx ON construction_rate_line_items (tenant_id, buildup_id);
CREATE INDEX construction_estimates_tenant_idx ON construction_estimates (tenant_id, project_id);
CREATE INDEX construction_estimate_lines_tenant_idx ON construction_estimate_lines (tenant_id, estimate_id);
CREATE INDEX construction_project_budgets_tenant_idx ON construction_project_budgets (tenant_id, project_id);
CREATE INDEX construction_project_budget_lines_tenant_idx ON construction_project_budget_lines (tenant_id, project_budget_id);