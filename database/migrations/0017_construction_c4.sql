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

CREATE OR REPLACE FUNCTION bomi.reject_invalid_construction_permission()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
DECLARE
  permission_code text;
BEGIN
  SELECT permission.code INTO permission_code
  FROM public.permissions AS permission
  WHERE permission.id = NEW.permission_id;
  IF permission_code NOT IN (
    'construction.read',
    'construction.manage_projects',
    'construction.manage_sites',
    'construction.manage_scope',
    'construction.manage_schedule',
    'construction.record_progress',
    'construction.verify_progress',
    'construction.record_delay',
    'construction.manage_boq',
    'construction.manage_budget'
  ) THEN
    RAISE EXCEPTION 'permission is outside construction access' USING ERRCODE = '23514';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
       OR NEW.actor_user_account_id IS DISTINCT FROM OLD.actor_user_account_id
       OR NEW.permission_id IS DISTINCT FROM OLD.permission_id
       OR NEW.scope_type IS DISTINCT FROM OLD.scope_type
       OR NEW.scope_id IS DISTINCT FROM OLD.scope_id
       OR NEW.owner_user_account_id IS DISTINCT FROM OLD.owner_user_account_id
       OR (OLD.status = 'revoked' AND NEW.status IS DISTINCT FROM 'revoked')
    THEN
      RAISE EXCEPTION 'a construction permission grant cannot be widened' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION bomi.enforce_construction_write()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
DECLARE
  required_permission text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'a construction record cannot be removed' USING ERRCODE = '42501';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'a construction record cannot be changed' USING ERRCODE = '42501';
  END IF;

  -- No helper marker is used. A direct request-role write takes the full
  -- sequence below, and a write by any other effective role is refused. The
  -- application functions are SECURITY INVOKER, so they take the same path.
  IF current_user <> 'bomi_app' THEN
    RAISE EXCEPTION 'construction access is not granted' USING ERRCODE = '42501';
  END IF;

  NEW.tenant_id := bomi.current_tenant_id();
  NEW.owner_user_account_id := bomi.current_user_account_id();
  IF NEW.tenant_id IS NULL OR NEW.owner_user_account_id IS NULL THEN
    RAISE EXCEPTION 'construction access is not granted' USING ERRCODE = '42501';
  END IF;
  IF NOT bomi.account_is_active_member(NEW.tenant_id, NEW.owner_user_account_id) THEN
    RAISE EXCEPTION 'construction access is not granted' USING ERRCODE = '42501';
  END IF;
  IF NOT bomi.organisation_scope_exists(NEW.tenant_id, NEW.scope_type, NEW.scope_id) THEN
    RAISE EXCEPTION 'construction access is not granted' USING ERRCODE = '42501';
  END IF;
  IF NOT bomi.module_is_active('construction', NEW.scope_type, NEW.scope_id) THEN
    RAISE EXCEPTION 'construction is not active at this node' USING ERRCODE = '42501';
  END IF;

  IF TG_TABLE_NAME IN ('construction_projects', 'construction_project_authorisations') THEN
    required_permission := 'construction.manage_projects';
  ELSIF TG_TABLE_NAME = 'construction_sites' THEN
    required_permission := 'construction.manage_sites';
  ELSIF TG_TABLE_NAME IN ('construction_scope_versions', 'construction_wbs_nodes', 'construction_work_packages', 'construction_activities') THEN
    required_permission := 'construction.manage_scope';
  ELSIF TG_TABLE_NAME IN ('construction_activity_dependencies', 'construction_schedule_baselines', 'construction_schedule_entries') THEN
    required_permission := 'construction.manage_schedule';
  ELSIF TG_TABLE_NAME = 'construction_progress_reports' THEN
    required_permission := 'construction.record_progress';
  ELSIF TG_TABLE_NAME = 'construction_progress_verifications' THEN
    required_permission := 'construction.verify_progress';
  ELSIF TG_TABLE_NAME = 'construction_delays' THEN
    required_permission := 'construction.record_delay';
  ELSIF TG_TABLE_NAME IN (
    'construction_boq_versions',
    'construction_boq_lines',
    'construction_rate_buildups',
    'construction_rate_line_items',
    'construction_estimates',
    'construction_estimate_lines'
  ) THEN
    required_permission := 'construction.manage_boq';
  ELSIF TG_TABLE_NAME IN (
    'construction_project_budgets',
    'construction_project_budget_lines'
  ) THEN
    required_permission := 'construction.manage_budget';
  ELSE
    RAISE EXCEPTION 'construction record is not recognised' USING ERRCODE = '23514';
  END IF;
  IF NOT bomi.current_actor_holds_construction_permission(required_permission, NEW.scope_type, NEW.scope_id) THEN
    RAISE EXCEPTION 'construction access is not granted' USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION bomi.construction_reference(kind text, reference_id uuid)
RETURNS TABLE (
  scope_type text,
  scope_id uuid,
  project_id uuid,
  work_package_id uuid,
  activity_id uuid,
  owner_user_account_id uuid,
  version_number integer,
  supersedes_id uuid,
  progress_method text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
BEGIN
  IF pg_catalog.pg_trigger_depth() < 1 THEN
    RAISE EXCEPTION 'a construction reference is checked by its record' USING ERRCODE = '42501';
  END IF;
  IF kind = 'project' THEN
    RETURN QUERY
    SELECT project.scope_type, project.scope_id, project.id, NULL::uuid, NULL::uuid,
      project.owner_user_account_id, NULL::integer, NULL::uuid, NULL::text
    FROM public.construction_projects AS project
    WHERE project.tenant_id = bomi.current_tenant_id() AND project.id = reference_id;
  ELSIF kind = 'site' THEN
    RETURN QUERY
    SELECT site.scope_type, site.scope_id, site.project_id, NULL::uuid, NULL::uuid,
      site.owner_user_account_id, NULL::integer, NULL::uuid, NULL::text
    FROM public.construction_sites AS site
    WHERE site.tenant_id = bomi.current_tenant_id() AND site.id = reference_id;
  ELSIF kind = 'scope_version' THEN
    RETURN QUERY
    SELECT version.scope_type, version.scope_id, version.project_id, NULL::uuid, NULL::uuid,
      version.owner_user_account_id, version.version_number, version.supersedes_id, NULL::text
    FROM public.construction_scope_versions AS version
    WHERE version.tenant_id = bomi.current_tenant_id() AND version.id = reference_id;
  ELSIF kind = 'wbs_node' THEN
    RETURN QUERY
    SELECT node.scope_type, node.scope_id, node.project_id, NULL::uuid, NULL::uuid,
      node.owner_user_account_id, NULL::integer, NULL::uuid, NULL::text
    FROM public.construction_wbs_nodes AS node
    WHERE node.tenant_id = bomi.current_tenant_id() AND node.id = reference_id;
  ELSIF kind = 'work_package' THEN
    RETURN QUERY
    SELECT package.scope_type, package.scope_id, package.project_id, package.id, NULL::uuid,
      package.owner_user_account_id, NULL::integer, NULL::uuid, NULL::text
    FROM public.construction_work_packages AS package
    WHERE package.tenant_id = bomi.current_tenant_id() AND package.id = reference_id;
  ELSIF kind = 'activity' THEN
    RETURN QUERY
    SELECT activity.scope_type, activity.scope_id, package.project_id, package.id, activity.id,
      activity.owner_user_account_id, NULL::integer, NULL::uuid, activity.progress_method
    FROM public.construction_activities AS activity
    JOIN public.construction_work_packages AS package
      ON package.tenant_id = activity.tenant_id AND package.id = activity.work_package_id
    WHERE activity.tenant_id = bomi.current_tenant_id() AND activity.id = reference_id;
  ELSIF kind = 'baseline' THEN
    RETURN QUERY
    SELECT baseline.scope_type, baseline.scope_id, baseline.project_id, NULL::uuid, NULL::uuid,
      baseline.owner_user_account_id, baseline.version_number, baseline.supersedes_id, NULL::text
    FROM public.construction_schedule_baselines AS baseline
    WHERE baseline.tenant_id = bomi.current_tenant_id() AND baseline.id = reference_id;
  ELSIF kind = 'entry' THEN
    RETURN QUERY
    SELECT entry.scope_type, entry.scope_id, baseline.project_id, NULL::uuid, entry.activity_id,
      entry.owner_user_account_id, baseline.version_number, baseline.supersedes_id, NULL::text
    FROM public.construction_schedule_entries AS entry
    JOIN public.construction_schedule_baselines AS baseline
      ON baseline.tenant_id = entry.tenant_id AND baseline.id = entry.baseline_id
    WHERE entry.tenant_id = bomi.current_tenant_id() AND entry.id = reference_id;
  ELSIF kind = 'progress_report' THEN
    RETURN QUERY
    SELECT report.scope_type, report.scope_id, package.project_id, package.id, report.activity_id,
      report.owner_user_account_id, NULL::integer, NULL::uuid, report.progress_method
    FROM public.construction_progress_reports AS report
    JOIN public.construction_activities AS activity
      ON activity.tenant_id = report.tenant_id AND activity.id = report.activity_id
    JOIN public.construction_work_packages AS package
      ON package.tenant_id = activity.tenant_id AND package.id = activity.work_package_id
    WHERE report.tenant_id = bomi.current_tenant_id() AND report.id = reference_id;
  ELSIF kind = 'progress_verification' THEN
    RETURN QUERY
    SELECT verification.scope_type, verification.scope_id, package.project_id, package.id, report.activity_id,
      verification.owner_user_account_id, NULL::integer, NULL::uuid, report.progress_method
    FROM public.construction_progress_verifications AS verification
    JOIN public.construction_progress_reports AS report
      ON report.tenant_id = verification.tenant_id AND report.id = verification.report_id
    JOIN public.construction_activities AS activity
      ON activity.tenant_id = report.tenant_id AND activity.id = report.activity_id
    JOIN public.construction_work_packages AS package
      ON package.tenant_id = activity.tenant_id AND package.id = activity.work_package_id
    WHERE verification.tenant_id = bomi.current_tenant_id() AND verification.id = reference_id;
  ELSIF kind = 'delay' THEN
    RETURN QUERY
    SELECT delay.scope_type, delay.scope_id, package.project_id, package.id, delay.activity_id,
      delay.owner_user_account_id, NULL::integer, NULL::uuid, NULL::text
    FROM public.construction_delays AS delay
    JOIN public.construction_activities AS activity
      ON activity.tenant_id = delay.tenant_id AND activity.id = delay.activity_id
    JOIN public.construction_work_packages AS package
      ON package.tenant_id = activity.tenant_id AND package.id = activity.work_package_id
    WHERE delay.tenant_id = bomi.current_tenant_id() AND delay.id = reference_id;
  ELSIF kind = 'workforce_member' THEN
    RETURN QUERY
    SELECT member.scope_type, member.scope_id, NULL::uuid, NULL::uuid, NULL::uuid,
      member.owner_user_account_id, NULL::integer, NULL::uuid, NULL::text
    FROM public.workforce_members AS member
    WHERE member.tenant_id = bomi.current_tenant_id() AND member.id = reference_id;
  ELSIF kind = 'evidence_object' THEN
    RETURN QUERY
    SELECT original.scope_type, original.scope_id, NULL::uuid, NULL::uuid, NULL::uuid,
      original.created_by, NULL::integer, NULL::uuid, NULL::text
    FROM public.evidence_objects AS original
    WHERE original.tenant_id = bomi.current_tenant_id() AND original.id = reference_id;

  ELSIF kind = 'boq_version' THEN
    RETURN QUERY
    SELECT version.scope_type, version.scope_id, version.project_id, NULL::uuid, NULL::uuid,
      version.owner_user_account_id, version.version_number, version.supersedes_id, NULL::text
    FROM public.construction_boq_versions AS version
    WHERE version.tenant_id = bomi.current_tenant_id() AND version.id = reference_id;
  ELSIF kind = 'boq_line' THEN
    RETURN QUERY
    SELECT line.scope_type, line.scope_id, version.project_id, NULL::uuid, line.activity_id,
      line.owner_user_account_id, NULL::integer, NULL::uuid, NULL::text
    FROM public.construction_boq_lines AS line
    JOIN public.construction_boq_versions AS version
      ON version.tenant_id = line.tenant_id AND version.id = line.boq_version_id
    WHERE line.tenant_id = bomi.current_tenant_id() AND line.id = reference_id;
  ELSIF kind = 'rate_buildup' THEN
    RETURN QUERY
    SELECT buildup.scope_type, buildup.scope_id, version.project_id,
      NULL::uuid, NULL::uuid,
      buildup.owner_user_account_id, NULL::integer, buildup.supersedes_id, NULL::text
    FROM public.construction_rate_buildups AS buildup
    LEFT JOIN public.construction_boq_lines AS line
      ON line.tenant_id = buildup.tenant_id AND line.id = buildup.boq_line_id
    LEFT JOIN public.construction_boq_versions AS version
      ON version.tenant_id = line.tenant_id AND version.id = line.boq_version_id
    WHERE buildup.tenant_id = bomi.current_tenant_id() AND buildup.id = reference_id;
  ELSIF kind = 'estimate' THEN
    RETURN QUERY
    SELECT estimate.scope_type, estimate.scope_id, estimate.project_id, NULL::uuid, NULL::uuid,
      estimate.owner_user_account_id, estimate.version_number, NULL::uuid, NULL::text
    FROM public.construction_estimates AS estimate
    WHERE estimate.tenant_id = bomi.current_tenant_id() AND estimate.id = reference_id;
  ELSIF kind = 'project_budget' THEN
    RETURN QUERY
    SELECT budget.scope_type, budget.scope_id, budget.project_id, NULL::uuid, NULL::uuid,
      budget.owner_user_account_id, budget.version_number, budget.supersedes_id, NULL::text
    FROM public.construction_project_budgets AS budget
    WHERE budget.tenant_id = bomi.current_tenant_id() AND budget.id = reference_id;
  END IF;
END
$$;

CREATE OR REPLACE FUNCTION bomi.enforce_construction_references()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  reference_scope_type text;
  reference_scope_id uuid;
  reference_project uuid;
  reference_work_package uuid;
  reference_activity uuid;
  reference_owner uuid;
  reference_version integer;
  reference_supersedes uuid;
  reference_method text;
  predecessor_project uuid;
BEGIN
  IF pg_catalog.pg_trigger_depth() < 1 THEN
    RAISE EXCEPTION 'a construction reference is checked by its record' USING ERRCODE = '42501';
  END IF;

  IF TG_TABLE_NAME = 'construction_projects' THEN
    IF NEW.project_manager_workforce_member_id IS NOT NULL THEN
      SELECT reference.scope_type, reference.scope_id
      INTO reference_scope_type, reference_scope_id
      FROM bomi.construction_reference('workforce_member', NEW.project_manager_workforce_member_id) AS reference;
      IF reference_scope_type IS NULL
         OR reference_scope_type IS DISTINCT FROM NEW.scope_type
         OR reference_scope_id IS DISTINCT FROM NEW.scope_id
      THEN
        RAISE EXCEPTION 'the project manager is not at this node' USING ERRCODE = '23514';
      END IF;
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'construction_project_authorisations' THEN
    SELECT reference.scope_type, reference.scope_id, reference.project_id
    INTO reference_scope_type, reference_scope_id, reference_project
    FROM bomi.construction_reference('project', NEW.project_id) AS reference;
    IF reference_scope_type IS NULL
       OR reference_scope_type IS DISTINCT FROM NEW.scope_type
       OR reference_scope_id IS DISTINCT FROM NEW.scope_id
       OR reference_project IS DISTINCT FROM NEW.project_id
    THEN
      RAISE EXCEPTION 'the project is not at this node' USING ERRCODE = '23514';
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'construction_scope_versions' THEN
    SELECT reference.scope_type, reference.scope_id, reference.project_id
    INTO reference_scope_type, reference_scope_id, reference_project
    FROM bomi.construction_reference('project', NEW.project_id) AS reference;
    IF reference_scope_type IS NULL
       OR reference_scope_type IS DISTINCT FROM NEW.scope_type
       OR reference_scope_id IS DISTINCT FROM NEW.scope_id
       OR reference_project IS DISTINCT FROM NEW.project_id
    THEN
      RAISE EXCEPTION 'the project is not at this node' USING ERRCODE = '23514';
    END IF;
    IF NEW.supersedes_id IS NOT NULL THEN
      SELECT reference.scope_type, reference.scope_id, reference.project_id, reference.version_number
      INTO reference_scope_type, reference_scope_id, reference_project, reference_version
      FROM bomi.construction_reference('scope_version', NEW.supersedes_id) AS reference;
      IF reference_scope_type IS NULL
         OR reference_scope_type IS DISTINCT FROM NEW.scope_type
         OR reference_scope_id IS DISTINCT FROM NEW.scope_id
         OR reference_project IS DISTINCT FROM NEW.project_id
         OR reference_version >= NEW.version_number
      THEN
        RAISE EXCEPTION 'a scope revision must follow an earlier version of the same project' USING ERRCODE = '23514';
      END IF;
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'construction_sites' THEN
    SELECT reference.scope_type, reference.scope_id, reference.project_id
    INTO reference_scope_type, reference_scope_id, reference_project
    FROM bomi.construction_reference('project', NEW.project_id) AS reference;
    IF reference_scope_type IS NULL
       OR reference_scope_type IS DISTINCT FROM NEW.scope_type
       OR reference_scope_id IS DISTINCT FROM NEW.scope_id
       OR reference_project IS DISTINCT FROM NEW.project_id
    THEN
      RAISE EXCEPTION 'the project is not at this node' USING ERRCODE = '23514';
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'construction_wbs_nodes' THEN
    SELECT reference.scope_type, reference.scope_id, reference.project_id
    INTO reference_scope_type, reference_scope_id, reference_project
    FROM bomi.construction_reference('project', NEW.project_id) AS reference;
    IF reference_scope_type IS NULL
       OR reference_scope_type IS DISTINCT FROM NEW.scope_type
       OR reference_scope_id IS DISTINCT FROM NEW.scope_id
       OR reference_project IS DISTINCT FROM NEW.project_id
    THEN
      RAISE EXCEPTION 'the project is not at this node' USING ERRCODE = '23514';
    END IF;
    IF NEW.parent_id IS NOT NULL THEN
      SELECT reference.scope_type, reference.scope_id, reference.project_id
      INTO reference_scope_type, reference_scope_id, reference_project
      FROM bomi.construction_reference('wbs_node', NEW.parent_id) AS reference;
      IF reference_scope_type IS NULL
         OR reference_scope_type IS DISTINCT FROM NEW.scope_type
         OR reference_scope_id IS DISTINCT FROM NEW.scope_id
         OR reference_project IS DISTINCT FROM NEW.project_id
      THEN
        RAISE EXCEPTION 'the parent is not in this project' USING ERRCODE = '23514';
      END IF;
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'construction_work_packages' THEN
    SELECT reference.scope_type, reference.scope_id, reference.project_id
    INTO reference_scope_type, reference_scope_id, reference_project
    FROM bomi.construction_reference('project', NEW.project_id) AS reference;
    IF reference_scope_type IS NULL
       OR reference_scope_type IS DISTINCT FROM NEW.scope_type
       OR reference_scope_id IS DISTINCT FROM NEW.scope_id
       OR reference_project IS DISTINCT FROM NEW.project_id
    THEN
      RAISE EXCEPTION 'the project is not at this node' USING ERRCODE = '23514';
    END IF;
    SELECT reference.scope_type, reference.scope_id, reference.project_id
    INTO reference_scope_type, reference_scope_id, reference_project
    FROM bomi.construction_reference('wbs_node', NEW.wbs_node_id) AS reference;
    IF reference_scope_type IS NULL
       OR reference_scope_type IS DISTINCT FROM NEW.scope_type
       OR reference_scope_id IS DISTINCT FROM NEW.scope_id
       OR reference_project IS DISTINCT FROM NEW.project_id
    THEN
      RAISE EXCEPTION 'the WBS node is not in this project' USING ERRCODE = '23514';
    END IF;
    IF NEW.responsible_workforce_member_id IS NOT NULL THEN
      SELECT reference.scope_type, reference.scope_id
      INTO reference_scope_type, reference_scope_id
      FROM bomi.construction_reference('workforce_member', NEW.responsible_workforce_member_id) AS reference;
      IF reference_scope_type IS NULL
         OR reference_scope_type IS DISTINCT FROM NEW.scope_type
         OR reference_scope_id IS DISTINCT FROM NEW.scope_id
      THEN
        RAISE EXCEPTION 'the responsible party is not at this node' USING ERRCODE = '23514';
      END IF;
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'construction_activities' THEN
    SELECT reference.scope_type, reference.scope_id, reference.project_id, reference.work_package_id
    INTO reference_scope_type, reference_scope_id, reference_project, reference_work_package
    FROM bomi.construction_reference('work_package', NEW.work_package_id) AS reference;
    IF reference_scope_type IS NULL
       OR reference_scope_type IS DISTINCT FROM NEW.scope_type
       OR reference_scope_id IS DISTINCT FROM NEW.scope_id
       OR reference_work_package IS DISTINCT FROM NEW.work_package_id
    THEN
      RAISE EXCEPTION 'the work package is not at this node' USING ERRCODE = '23514';
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'construction_activity_dependencies' THEN
    SELECT reference.scope_type, reference.scope_id, reference.project_id, reference.activity_id
    INTO reference_scope_type, reference_scope_id, predecessor_project, reference_activity
    FROM bomi.construction_reference('activity', NEW.predecessor_activity_id) AS reference;
    IF reference_scope_type IS NULL
       OR reference_scope_type IS DISTINCT FROM NEW.scope_type
       OR reference_scope_id IS DISTINCT FROM NEW.scope_id
       OR reference_activity IS DISTINCT FROM NEW.predecessor_activity_id
    THEN
      RAISE EXCEPTION 'the predecessor is not at this node' USING ERRCODE = '23514';
    END IF;
    SELECT reference.scope_type, reference.scope_id, reference.project_id
    INTO reference_scope_type, reference_scope_id, reference_project
    FROM bomi.construction_reference('activity', NEW.successor_activity_id) AS reference;
    IF reference_scope_type IS NULL
       OR reference_scope_type IS DISTINCT FROM NEW.scope_type
       OR reference_scope_id IS DISTINCT FROM NEW.scope_id
    THEN
      RAISE EXCEPTION 'the successor is not at this node' USING ERRCODE = '23514';
    END IF;
    IF reference_project IS DISTINCT FROM predecessor_project THEN
      RAISE EXCEPTION 'a dependency connects activities in one project' USING ERRCODE = '23514';
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'construction_schedule_baselines' THEN
    SELECT reference.scope_type, reference.scope_id, reference.project_id
    INTO reference_scope_type, reference_scope_id, reference_project
    FROM bomi.construction_reference('project', NEW.project_id) AS reference;
    IF reference_scope_type IS NULL
       OR reference_scope_type IS DISTINCT FROM NEW.scope_type
       OR reference_scope_id IS DISTINCT FROM NEW.scope_id
       OR reference_project IS DISTINCT FROM NEW.project_id
    THEN
      RAISE EXCEPTION 'the project is not at this node' USING ERRCODE = '23514';
    END IF;
    IF NEW.supersedes_id IS NOT NULL THEN
      SELECT reference.scope_type, reference.scope_id, reference.project_id, reference.version_number
      INTO reference_scope_type, reference_scope_id, reference_project, reference_version
      FROM bomi.construction_reference('baseline', NEW.supersedes_id) AS reference;
      IF reference_scope_type IS NULL
         OR reference_scope_type IS DISTINCT FROM NEW.scope_type
         OR reference_scope_id IS DISTINCT FROM NEW.scope_id
         OR reference_project IS DISTINCT FROM NEW.project_id
         OR reference_version >= NEW.version_number
      THEN
        RAISE EXCEPTION 'a baseline revision must follow an earlier baseline of the same project' USING ERRCODE = '23514';
      END IF;
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'construction_schedule_entries' THEN
    SELECT reference.scope_type, reference.scope_id, reference.project_id, reference.version_number, reference.supersedes_id
    INTO reference_scope_type, reference_scope_id, reference_project, reference_version, reference_supersedes
    FROM bomi.construction_reference('baseline', NEW.baseline_id) AS reference;
    IF reference_scope_type IS NULL
       OR reference_scope_type IS DISTINCT FROM NEW.scope_type
       OR reference_scope_id IS DISTINCT FROM NEW.scope_id
    THEN
      RAISE EXCEPTION 'the baseline is not at this node' USING ERRCODE = '23514';
    END IF;
    SELECT reference.scope_type, reference.scope_id, reference.project_id, reference.activity_id
    INTO reference_scope_type, reference_scope_id, reference_project, reference_activity
    FROM bomi.construction_reference('activity', NEW.activity_id) AS reference;
    IF reference_scope_type IS NULL
       OR reference_scope_type IS DISTINCT FROM NEW.scope_type
       OR reference_scope_id IS DISTINCT FROM NEW.scope_id
       OR reference_activity IS DISTINCT FROM NEW.activity_id
    THEN
      RAISE EXCEPTION 'the activity is not at this node' USING ERRCODE = '23514';
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'construction_progress_reports' THEN
    SELECT reference.scope_type, reference.scope_id, reference.project_id, reference.activity_id, reference.progress_method
    INTO reference_scope_type, reference_scope_id, reference_project, reference_activity, reference_method
    FROM bomi.construction_reference('activity', NEW.activity_id) AS reference;
    IF reference_scope_type IS NULL
       OR reference_scope_type IS DISTINCT FROM NEW.scope_type
       OR reference_scope_id IS DISTINCT FROM NEW.scope_id
       OR reference_activity IS DISTINCT FROM NEW.activity_id
    THEN
      RAISE EXCEPTION 'the activity is not at this node' USING ERRCODE = '23514';
    END IF;
    IF reference_method IS DISTINCT FROM NEW.progress_method THEN
      RAISE EXCEPTION 'progress must use the activity method' USING ERRCODE = '23514';
    END IF;
    IF NEW.evidence_object_id IS NOT NULL THEN
      SELECT reference.scope_type, reference.scope_id
      INTO reference_scope_type, reference_scope_id
      FROM bomi.construction_reference('evidence_object', NEW.evidence_object_id) AS reference;
      IF reference_scope_type IS NULL
         OR reference_scope_type IS DISTINCT FROM NEW.scope_type
         OR reference_scope_id IS DISTINCT FROM NEW.scope_id
      THEN
        RAISE EXCEPTION 'the evidence is not at this node' USING ERRCODE = '23514';
      END IF;
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'construction_progress_verifications' THEN
    SELECT reference.scope_type, reference.scope_id, reference.project_id, reference.activity_id, reference.owner_user_account_id
    INTO reference_scope_type, reference_scope_id, reference_project, reference_activity, reference_owner
    FROM bomi.construction_reference('progress_report', NEW.report_id) AS reference;
    IF reference_scope_type IS NULL
       OR reference_scope_type IS DISTINCT FROM NEW.scope_type
       OR reference_scope_id IS DISTINCT FROM NEW.scope_id
    THEN
      RAISE EXCEPTION 'the progress report is not at this node' USING ERRCODE = '23514';
    END IF;
    IF reference_owner IS NOT DISTINCT FROM bomi.current_user_account_id() THEN
      RAISE EXCEPTION 'the reporter cannot verify their own progress' USING ERRCODE = '42501';
    END IF;
    IF NEW.evidence_object_id IS NOT NULL THEN
      SELECT reference.scope_type, reference.scope_id
      INTO reference_scope_type, reference_scope_id
      FROM bomi.construction_reference('evidence_object', NEW.evidence_object_id) AS reference;
      IF reference_scope_type IS NULL
         OR reference_scope_type IS DISTINCT FROM NEW.scope_type
         OR reference_scope_id IS DISTINCT FROM NEW.scope_id
      THEN
        RAISE EXCEPTION 'the evidence is not at this node' USING ERRCODE = '23514';
      END IF;
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'construction_delays' THEN
    SELECT reference.scope_type, reference.scope_id, reference.project_id, reference.activity_id
    INTO reference_scope_type, reference_scope_id, reference_project, reference_activity
    FROM bomi.construction_reference('activity', NEW.activity_id) AS reference;
    IF reference_scope_type IS NULL
       OR reference_scope_type IS DISTINCT FROM NEW.scope_type
       OR reference_scope_id IS DISTINCT FROM NEW.scope_id
       OR reference_activity IS DISTINCT FROM NEW.activity_id
    THEN
      RAISE EXCEPTION 'the activity is not at this node' USING ERRCODE = '23514';
    END IF;
    IF NEW.evidence_object_id IS NOT NULL THEN
      SELECT reference.scope_type, reference.scope_id
      INTO reference_scope_type, reference_scope_id
      FROM bomi.construction_reference('evidence_object', NEW.evidence_object_id) AS reference;
      IF reference_scope_type IS NULL
         OR reference_scope_type IS DISTINCT FROM NEW.scope_type
         OR reference_scope_id IS DISTINCT FROM NEW.scope_id
      THEN
        RAISE EXCEPTION 'the evidence is not at this node' USING ERRCODE = '23514';
      END IF;
    END IF;
  END IF;


  IF TG_TABLE_NAME = 'construction_boq_versions' THEN
    SELECT reference.scope_type, reference.scope_id, reference.project_id
    INTO reference_scope_type, reference_scope_id, reference_project
    FROM bomi.construction_reference('project', NEW.project_id) AS reference;
    IF reference_scope_type IS NULL
       OR reference_scope_type IS DISTINCT FROM NEW.scope_type
       OR reference_scope_id IS DISTINCT FROM NEW.scope_id
       OR reference_project IS DISTINCT FROM NEW.project_id
    THEN
      RAISE EXCEPTION 'the project is not at this node' USING ERRCODE = '23514';
    END IF;
    IF NEW.supersedes_id IS NOT NULL THEN
      SELECT reference.scope_type, reference.scope_id, reference.project_id, reference.version_number
      INTO reference_scope_type, reference_scope_id, reference_project, reference_version
      FROM bomi.construction_reference('boq_version', NEW.supersedes_id) AS reference;
      IF reference_scope_type IS NULL
         OR reference_scope_type IS DISTINCT FROM NEW.scope_type
         OR reference_scope_id IS DISTINCT FROM NEW.scope_id
         OR reference_project IS DISTINCT FROM NEW.project_id
         OR reference_version >= NEW.version_number
      THEN
        RAISE EXCEPTION 'a boq revision must follow an earlier version of the same project' USING ERRCODE = '23514';
      END IF;
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'construction_boq_lines' THEN
    SELECT reference.scope_type, reference.scope_id
    INTO reference_scope_type, reference_scope_id
    FROM bomi.construction_reference('boq_version', NEW.boq_version_id) AS reference;
    IF reference_scope_type IS NULL
       OR reference_scope_type IS DISTINCT FROM NEW.scope_type
       OR reference_scope_id IS DISTINCT FROM NEW.scope_id
    THEN
      RAISE EXCEPTION 'the boq version is not at this node' USING ERRCODE = '23514';
    END IF;
    IF NEW.wbs_node_id IS NOT NULL THEN
      SELECT reference.scope_type, reference.scope_id, reference.project_id
      INTO reference_scope_type, reference_scope_id, reference_project
      FROM bomi.construction_reference('wbs_node', NEW.wbs_node_id) AS reference;
      IF reference_scope_type IS NULL
         OR reference_scope_type IS DISTINCT FROM NEW.scope_type
         OR reference_scope_id IS DISTINCT FROM NEW.scope_id
      THEN
        RAISE EXCEPTION 'the wbs node is not at this node' USING ERRCODE = '23514';
      END IF;
    END IF;
    IF NEW.activity_id IS NOT NULL THEN
      SELECT reference.scope_type, reference.scope_id, reference.activity_id
      INTO reference_scope_type, reference_scope_id, reference_activity
      FROM bomi.construction_reference('activity', NEW.activity_id) AS reference;
      IF reference_scope_type IS NULL
         OR reference_scope_type IS DISTINCT FROM NEW.scope_type
         OR reference_scope_id IS DISTINCT FROM NEW.scope_id
         OR reference_activity IS DISTINCT FROM NEW.activity_id
      THEN
        RAISE EXCEPTION 'the activity is not at this node' USING ERRCODE = '23514';
      END IF;
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'construction_rate_buildups' THEN
    IF NEW.boq_line_id IS NOT NULL THEN
      SELECT reference.scope_type, reference.scope_id
      INTO reference_scope_type, reference_scope_id
      FROM bomi.construction_reference('boq_line', NEW.boq_line_id) AS reference;
      IF reference_scope_type IS NULL
         OR reference_scope_type IS DISTINCT FROM NEW.scope_type
         OR reference_scope_id IS DISTINCT FROM NEW.scope_id
      THEN
        RAISE EXCEPTION 'the boq line is not at this node' USING ERRCODE = '23514';
      END IF;
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'construction_rate_line_items' THEN
    SELECT reference.scope_type, reference.scope_id
    INTO reference_scope_type, reference_scope_id
    FROM bomi.construction_reference('rate_buildup', NEW.buildup_id) AS reference;
    IF reference_scope_type IS NULL
       OR reference_scope_type IS DISTINCT FROM NEW.scope_type
       OR reference_scope_id IS DISTINCT FROM NEW.scope_id
    THEN
      RAISE EXCEPTION 'the rate buildup is not at this node' USING ERRCODE = '23514';
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'construction_estimates' THEN
    SELECT reference.scope_type, reference.scope_id, reference.project_id
    INTO reference_scope_type, reference_scope_id, reference_project
    FROM bomi.construction_reference('project', NEW.project_id) AS reference;
    IF reference_scope_type IS NULL
       OR reference_scope_type IS DISTINCT FROM NEW.scope_type
       OR reference_scope_id IS DISTINCT FROM NEW.scope_id
       OR reference_project IS DISTINCT FROM NEW.project_id
    THEN
      RAISE EXCEPTION 'the project is not at this node' USING ERRCODE = '23514';
    END IF;
    IF NEW.boq_version_id IS NOT NULL THEN
      SELECT reference.scope_type, reference.scope_id, reference.project_id
      INTO reference_scope_type, reference_scope_id, reference_project
      FROM bomi.construction_reference('boq_version', NEW.boq_version_id) AS reference;
      IF reference_scope_type IS NULL
         OR reference_scope_type IS DISTINCT FROM NEW.scope_type
         OR reference_scope_id IS DISTINCT FROM NEW.scope_id
         OR reference_project IS DISTINCT FROM NEW.project_id
      THEN
        RAISE EXCEPTION 'the boq version is not of this project' USING ERRCODE = '23514';
      END IF;
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'construction_estimate_lines' THEN
    SELECT reference.scope_type, reference.scope_id
    INTO reference_scope_type, reference_scope_id
    FROM bomi.construction_reference('estimate', NEW.estimate_id) AS reference;
    IF reference_scope_type IS NULL
       OR reference_scope_type IS DISTINCT FROM NEW.scope_type
       OR reference_scope_id IS DISTINCT FROM NEW.scope_id
    THEN
      RAISE EXCEPTION 'the estimate is not at this node' USING ERRCODE = '23514';
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'construction_project_budgets' THEN
    SELECT reference.scope_type, reference.scope_id, reference.project_id
    INTO reference_scope_type, reference_scope_id, reference_project
    FROM bomi.construction_reference('project', NEW.project_id) AS reference;
    IF reference_scope_type IS NULL
       OR reference_scope_type IS DISTINCT FROM NEW.scope_type
       OR reference_scope_id IS DISTINCT FROM NEW.scope_id
       OR reference_project IS DISTINCT FROM NEW.project_id
    THEN
      RAISE EXCEPTION 'the project is not at this node' USING ERRCODE = '23514';
    END IF;
    IF NEW.supersedes_id IS NOT NULL THEN
      SELECT reference.scope_type, reference.scope_id, reference.project_id, reference.version_number
      INTO reference_scope_type, reference_scope_id, reference_project, reference_version
      FROM bomi.construction_reference('project_budget', NEW.supersedes_id) AS reference;
      IF reference_scope_type IS NULL
         OR reference_scope_type IS DISTINCT FROM NEW.scope_type
         OR reference_scope_id IS DISTINCT FROM NEW.scope_id
         OR reference_project IS DISTINCT FROM NEW.project_id
         OR reference_version >= NEW.version_number
      THEN
        RAISE EXCEPTION 'a budget revision must follow an earlier version of the same project' USING ERRCODE = '23514';
      END IF;
    END IF;
    IF NEW.finance_budget_id IS NOT NULL THEN
      SELECT budget.scope_type, budget.scope_id
      INTO reference_scope_type, reference_scope_id
      FROM public.finance_budgets AS budget
      WHERE budget.tenant_id = bomi.current_tenant_id() AND budget.id = NEW.finance_budget_id;
      IF reference_scope_type IS NULL
         OR reference_scope_type IS DISTINCT FROM NEW.scope_type
         OR reference_scope_id IS DISTINCT FROM NEW.scope_id
      THEN
        RAISE EXCEPTION 'the finance budget is not at this node' USING ERRCODE = '23514';
      END IF;
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'construction_project_budget_lines' THEN
    SELECT reference.scope_type, reference.scope_id
    INTO reference_scope_type, reference_scope_id
    FROM bomi.construction_reference('project_budget', NEW.project_budget_id) AS reference;
    IF reference_scope_type IS NULL
       OR reference_scope_type IS DISTINCT FROM NEW.scope_type
       OR reference_scope_id IS DISTINCT FROM NEW.scope_id
    THEN
      RAISE EXCEPTION 'the project budget is not at this node' USING ERRCODE = '23514';
    END IF;
    IF NEW.boq_line_id IS NOT NULL THEN
      SELECT reference.scope_type, reference.scope_id
      INTO reference_scope_type, reference_scope_id
      FROM bomi.construction_reference('boq_line', NEW.boq_line_id) AS reference;
      IF reference_scope_type IS NULL
         OR reference_scope_type IS DISTINCT FROM NEW.scope_type
         OR reference_scope_id IS DISTINCT FROM NEW.scope_id
      THEN
        RAISE EXCEPTION 'the boq line is not at this node' USING ERRCODE = '23514';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER construction_boq_versions_enforce BEFORE INSERT OR UPDATE OR DELETE ON construction_boq_versions
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_write();
CREATE TRIGGER construction_boq_versions_owner BEFORE INSERT ON construction_boq_versions
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER construction_boq_versions_references BEFORE INSERT ON construction_boq_versions
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_references();
CREATE TRIGGER construction_boq_versions_scope BEFORE INSERT ON construction_boq_versions
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER construction_boq_versions_audit AFTER INSERT OR UPDATE ON construction_boq_versions
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER construction_boq_lines_enforce BEFORE INSERT OR UPDATE OR DELETE ON construction_boq_lines
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_write();
CREATE TRIGGER construction_boq_lines_owner BEFORE INSERT ON construction_boq_lines
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER construction_boq_lines_references BEFORE INSERT ON construction_boq_lines
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_references();
CREATE TRIGGER construction_boq_lines_scope BEFORE INSERT ON construction_boq_lines
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER construction_boq_lines_audit AFTER INSERT OR UPDATE ON construction_boq_lines
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER construction_rate_buildups_enforce BEFORE INSERT OR UPDATE OR DELETE ON construction_rate_buildups
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_write();
CREATE TRIGGER construction_rate_buildups_owner BEFORE INSERT ON construction_rate_buildups
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER construction_rate_buildups_references BEFORE INSERT ON construction_rate_buildups
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_references();
CREATE TRIGGER construction_rate_buildups_scope BEFORE INSERT ON construction_rate_buildups
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER construction_rate_buildups_audit AFTER INSERT OR UPDATE ON construction_rate_buildups
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER construction_rate_line_items_enforce BEFORE INSERT OR UPDATE OR DELETE ON construction_rate_line_items
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_write();
CREATE TRIGGER construction_rate_line_items_owner BEFORE INSERT ON construction_rate_line_items
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER construction_rate_line_items_references BEFORE INSERT ON construction_rate_line_items
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_references();
CREATE TRIGGER construction_rate_line_items_scope BEFORE INSERT ON construction_rate_line_items
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER construction_rate_line_items_audit AFTER INSERT OR UPDATE ON construction_rate_line_items
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER construction_estimates_enforce BEFORE INSERT OR UPDATE OR DELETE ON construction_estimates
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_write();
CREATE TRIGGER construction_estimates_owner BEFORE INSERT ON construction_estimates
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER construction_estimates_references BEFORE INSERT ON construction_estimates
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_references();
CREATE TRIGGER construction_estimates_scope BEFORE INSERT ON construction_estimates
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER construction_estimates_audit AFTER INSERT OR UPDATE ON construction_estimates
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER construction_estimate_lines_enforce BEFORE INSERT OR UPDATE OR DELETE ON construction_estimate_lines
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_write();
CREATE TRIGGER construction_estimate_lines_owner BEFORE INSERT ON construction_estimate_lines
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER construction_estimate_lines_references BEFORE INSERT ON construction_estimate_lines
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_references();
CREATE TRIGGER construction_estimate_lines_scope BEFORE INSERT ON construction_estimate_lines
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER construction_estimate_lines_audit AFTER INSERT OR UPDATE ON construction_estimate_lines
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER construction_project_budgets_enforce BEFORE INSERT OR UPDATE OR DELETE ON construction_project_budgets
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_write();
CREATE TRIGGER construction_project_budgets_owner BEFORE INSERT ON construction_project_budgets
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER construction_project_budgets_references BEFORE INSERT ON construction_project_budgets
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_references();
CREATE TRIGGER construction_project_budgets_scope BEFORE INSERT ON construction_project_budgets
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER construction_project_budgets_audit AFTER INSERT OR UPDATE ON construction_project_budgets
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER construction_project_budget_lines_enforce BEFORE INSERT OR UPDATE OR DELETE ON construction_project_budget_lines
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_write();
CREATE TRIGGER construction_project_budget_lines_owner BEFORE INSERT ON construction_project_budget_lines
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER construction_project_budget_lines_references BEFORE INSERT ON construction_project_budget_lines
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_references();
CREATE TRIGGER construction_project_budget_lines_scope BEFORE INSERT ON construction_project_budget_lines
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER construction_project_budget_lines_audit AFTER INSERT OR UPDATE ON construction_project_budget_lines
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();
