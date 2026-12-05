-- BOMI-IMPL-013 Construction project and site control.
-- Release 1 records a project, its scope, sites, WBS, work packages, activities,
-- schedule baselines, reported and verified progress, and delays.
-- It does not record cost, procurement, stock, contracts, quality, HSE, or handover.
-- It does not create a second ledger, stock book, asset register, workflow engine,
-- evidence store, reporting store, or AI store. It does not add a screen.
-- authority_limits.enforcement stays not_enforced.

INSERT INTO permissions (id, code, name, duty_scope, description) VALUES
  ('11111111-1111-4111-8111-111111111169', 'construction.read', 'Read construction', 'construction', 'Read projects, sites, scope, WBS, work packages, activities, baselines, progress, and delays at one node. It does not grant finance, stock, procurement, workflow, or evidence authority.'),
  ('11111111-1111-4111-8111-111111111170', 'construction.manage_projects', 'Manage construction projects', 'construction', 'Record a proposed project and its authorisation. A project is proposed until an authorisation cites an approved workflow decision.'),
  ('11111111-1111-4111-8111-111111111171', 'construction.manage_sites', 'Manage construction sites', 'construction', 'Record a site or work area of one project. A site is not a legal entity.'),
  ('11111111-1111-4111-8111-111111111172', 'construction.manage_scope', 'Manage construction scope', 'construction', 'Record a controlled scope version, a WBS node, a work package, or an activity. It does not approve a schedule.'),
  ('11111111-1111-4111-8111-111111111173', 'construction.manage_schedule', 'Manage construction schedule', 'construction', 'Record an activity dependency, an approved schedule baseline, and its entries. It does not post progress.'),
  ('11111111-1111-4111-8111-111111111174', 'construction.record_progress', 'Record construction progress', 'construction', 'Report progress by the executing party. Reported progress is not verified progress.'),
  ('11111111-1111-4111-8111-111111111175', 'construction.verify_progress', 'Verify construction progress', 'construction', 'Record a review or verification of reported progress. The verifier is not the reporter.'),
  ('11111111-1111-4111-8111-111111111176', 'construction.record_delay', 'Record a construction delay', 'construction', 'Record a delay event, its cause, duration, and schedule impact. It does not make a contractual or legal determination.');

CREATE TABLE construction_projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  project_code text NOT NULL CHECK (length(btrim(project_code)) > 0),
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  client_label text NOT NULL CHECK (length(btrim(client_label)) > 0),
  project_type text NOT NULL CHECK (length(btrim(project_type)) > 0),
  contract_type text,
  location_note text,
  description text,
  proposed_start_on date,
  proposed_end_on date,
  project_manager_workforce_member_id uuid,
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, scope_type, scope_id, project_code),
  FOREIGN KEY (tenant_id, project_manager_workforce_member_id) REFERENCES workforce_members (tenant_id, id),
  CHECK (proposed_end_on IS NULL OR proposed_start_on IS NULL OR proposed_end_on >= proposed_start_on)
);

COMMENT ON TABLE construction_projects IS
  'One project at one organisational node. A project exists as proposed. Authorisation is a separate append-only row. The client is a label, not a party register.';

CREATE TABLE construction_project_authorisations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  project_id uuid NOT NULL,
  workflow_task_id uuid NOT NULL,
  workflow_decision_id uuid NOT NULL,
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, project_id),
  UNIQUE (tenant_id, workflow_decision_id),
  FOREIGN KEY (tenant_id, project_id) REFERENCES construction_projects (tenant_id, id),
  FOREIGN KEY (workflow_task_id) REFERENCES workflow_tasks (id),
  FOREIGN KEY (workflow_decision_id) REFERENCES workflow_decisions (id)
);

COMMENT ON TABLE construction_project_authorisations IS
  'Makes a proposed project authorised. It cites one approved workflow decision at the same node. The project owner cannot decide their own authorisation.';

CREATE TABLE construction_scope_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  project_id uuid NOT NULL,
  version_number integer NOT NULL CHECK (version_number > 0),
  scope_text text NOT NULL CHECK (length(btrim(scope_text)) > 0),
  supersedes_id uuid,
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, project_id, version_number),
  UNIQUE (tenant_id, supersedes_id),
  FOREIGN KEY (tenant_id, project_id) REFERENCES construction_projects (tenant_id, id),
  FOREIGN KEY (tenant_id, supersedes_id) REFERENCES construction_scope_versions (tenant_id, id),
  CHECK (supersedes_id IS NULL OR supersedes_id <> id)
);

COMMENT ON TABLE construction_scope_versions IS
  'Controlled scope. A revision is a new row that points at the version it supersedes. The original and every revision remain.';

CREATE UNIQUE INDEX construction_scope_versions_one_original
  ON construction_scope_versions (tenant_id, project_id)
  WHERE supersedes_id IS NULL;

CREATE TABLE construction_sites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  project_id uuid NOT NULL,
  site_code text NOT NULL CHECK (length(btrim(site_code)) > 0),
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  access_note text,
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, project_id, site_code),
  FOREIGN KEY (tenant_id, project_id) REFERENCES construction_projects (tenant_id, id)
);

COMMENT ON TABLE construction_sites IS
  'One site or work area of one project. A project may have several sites. A site is not a legal entity.';

CREATE TABLE construction_wbs_nodes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  project_id uuid NOT NULL,
  parent_id uuid,
  code text NOT NULL CHECK (length(btrim(code)) > 0),
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, project_id, code),
  FOREIGN KEY (tenant_id, project_id) REFERENCES construction_projects (tenant_id, id),
  FOREIGN KEY (tenant_id, parent_id) REFERENCES construction_wbs_nodes (tenant_id, id),
  CHECK (parent_id IS NULL OR parent_id <> id)
);

COMMENT ON TABLE construction_wbs_nodes IS
  'One configurable work breakdown element. The hierarchy is project-specific. A self-parent and a cycle are refused.';

CREATE TABLE construction_work_packages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  project_id uuid NOT NULL,
  wbs_node_id uuid NOT NULL,
  code text NOT NULL CHECK (length(btrim(code)) > 0),
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  responsible_party_label text,
  responsible_workforce_member_id uuid,
  planned_start_on date,
  planned_end_on date,
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, project_id, code),
  FOREIGN KEY (tenant_id, project_id) REFERENCES construction_projects (tenant_id, id),
  FOREIGN KEY (tenant_id, wbs_node_id) REFERENCES construction_wbs_nodes (tenant_id, id),
  FOREIGN KEY (tenant_id, responsible_workforce_member_id) REFERENCES workforce_members (tenant_id, id),
  CHECK (planned_end_on IS NULL OR planned_start_on IS NULL OR planned_end_on >= planned_start_on)
);

COMMENT ON TABLE construction_work_packages IS
  'A manageable unit of project scope. Planned dates are proposed, not a schedule baseline.';

CREATE TABLE construction_activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  work_package_id uuid NOT NULL,
  code text NOT NULL CHECK (length(btrim(code)) > 0),
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  planned_start_on date NOT NULL,
  planned_end_on date NOT NULL,
  duration_days integer NOT NULL CHECK (duration_days > 0),
  progress_method text NOT NULL CHECK (progress_method IN ('quantity', 'percentage', 'milestone')),
  acceptance_criteria text NOT NULL CHECK (length(btrim(acceptance_criteria)) > 0),
  is_milestone boolean NOT NULL DEFAULT false,
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, work_package_id, code),
  FOREIGN KEY (tenant_id, work_package_id) REFERENCES construction_work_packages (tenant_id, id),
  CHECK (planned_end_on >= planned_start_on)
);

COMMENT ON TABLE construction_activities IS
  'One activity under one work package. The progress method is recorded before progress. A milestone is an activity flag, not an approval.';

CREATE TABLE construction_activity_dependencies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  predecessor_activity_id uuid NOT NULL,
  successor_activity_id uuid NOT NULL,
  dependency_type text NOT NULL DEFAULT 'finish_to_start' CHECK (dependency_type = 'finish_to_start'),
  lag_days integer NOT NULL DEFAULT 0 CHECK (lag_days >= 0),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, predecessor_activity_id, successor_activity_id),
  FOREIGN KEY (tenant_id, predecessor_activity_id) REFERENCES construction_activities (tenant_id, id),
  FOREIGN KEY (tenant_id, successor_activity_id) REFERENCES construction_activities (tenant_id, id),
  CHECK (predecessor_activity_id <> successor_activity_id)
);

COMMENT ON TABLE construction_activity_dependencies IS
  'One finish-to-start dependency with an optional non-negative lag. A self-dependency and a cycle are refused.';

CREATE TABLE construction_schedule_baselines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  project_id uuid NOT NULL,
  version_number integer NOT NULL CHECK (version_number > 0),
  supersedes_id uuid,
  authorised_decision_id uuid NOT NULL,
  note text,
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, project_id, version_number),
  UNIQUE (tenant_id, supersedes_id),
  UNIQUE (tenant_id, authorised_decision_id),
  FOREIGN KEY (tenant_id, project_id) REFERENCES construction_projects (tenant_id, id),
  FOREIGN KEY (tenant_id, supersedes_id) REFERENCES construction_schedule_baselines (tenant_id, id),
  FOREIGN KEY (authorised_decision_id) REFERENCES workflow_decisions (id),
  CHECK (supersedes_id IS NULL OR supersedes_id <> id)
);

COMMENT ON TABLE construction_schedule_baselines IS
  'An approved schedule baseline. A revision is a new row that points at the earlier baseline. The earlier baseline is not overwritten.';

CREATE UNIQUE INDEX construction_schedule_baselines_one_original
  ON construction_schedule_baselines (tenant_id, project_id)
  WHERE supersedes_id IS NULL;

CREATE TABLE construction_schedule_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  baseline_id uuid NOT NULL,
  activity_id uuid NOT NULL,
  planned_start_on date NOT NULL,
  planned_end_on date NOT NULL,
  planned_quantity numeric(20, 4) NOT NULL CHECK (planned_quantity >= 0),
  quantity_unit text NOT NULL CHECK (length(btrim(quantity_unit)) > 0),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, baseline_id, activity_id),
  FOREIGN KEY (tenant_id, baseline_id) REFERENCES construction_schedule_baselines (tenant_id, id),
  FOREIGN KEY (tenant_id, activity_id) REFERENCES construction_activities (tenant_id, id),
  CHECK (planned_end_on >= planned_start_on)
);

COMMENT ON TABLE construction_schedule_entries IS
  'One activity planned date and quantity in one baseline. One entry per activity per baseline. The entry is not changed after it is recorded.';

CREATE TABLE construction_progress_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  activity_id uuid NOT NULL,
  reported_on date NOT NULL,
  reported_quantity numeric(20, 4) NOT NULL CHECK (reported_quantity >= 0),
  reported_percentage numeric(5, 2) NOT NULL CHECK (reported_percentage >= 0 AND reported_percentage <= 100),
  progress_method text NOT NULL CHECK (progress_method IN ('quantity', 'percentage', 'milestone')),
  evidence_object_id uuid,
  note text,
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, activity_id) REFERENCES construction_activities (tenant_id, id),
  FOREIGN KEY (tenant_id, evidence_object_id) REFERENCES evidence_objects (tenant_id, id)
);

COMMENT ON TABLE construction_progress_reports IS
  'Progress reported by the executing party. The reporter is the session actor. Evidence is an optional reference. A report is not verified by existing.';

CREATE TABLE construction_progress_verifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  report_id uuid NOT NULL,
  outcome text NOT NULL CHECK (outcome IN ('accepted', 'accepted_with_observations', 'rejected')),
  verified_quantity numeric(20, 4) NOT NULL CHECK (verified_quantity >= 0),
  verified_percentage numeric(5, 2) NOT NULL CHECK (verified_percentage >= 0 AND verified_percentage <= 100),
  evidence_object_id uuid,
  note text,
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, report_id),
  FOREIGN KEY (tenant_id, report_id) REFERENCES construction_progress_reports (tenant_id, id),
  FOREIGN KEY (tenant_id, evidence_object_id) REFERENCES evidence_objects (tenant_id, id)
);

COMMENT ON TABLE construction_progress_verifications IS
  'One authoritative review or verification per progress report by a different actor. It does not change the reported progress. Accepted, accepted with observations, and rejected are separate outcomes.';

CREATE TABLE construction_delays (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  activity_id uuid NOT NULL,
  reported_on date NOT NULL,
  cause text NOT NULL CHECK (length(btrim(cause)) > 0),
  responsible_party_label text,
  duration_days integer NOT NULL CHECK (duration_days > 0),
  schedule_impact_days integer NOT NULL CHECK (schedule_impact_days >= 0),
  mitigation text,
  evidence_object_id uuid,
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, activity_id) REFERENCES construction_activities (tenant_id, id),
  FOREIGN KEY (tenant_id, evidence_object_id) REFERENCES evidence_objects (tenant_id, id)
);

COMMENT ON TABLE construction_delays IS
  'A delay event affecting one activity. It records cause, duration, and schedule impact. It does not decide an entitlement, a claim, or a contractual outcome.';

CREATE TABLE construction_permission_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  actor_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  permission_id uuid NOT NULL REFERENCES permissions (id),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  status text NOT NULL CHECK (status IN ('active', 'revoked')),
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX construction_permission_grants_one_active
  ON construction_permission_grants (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id)
  WHERE status = 'active';

CREATE INDEX construction_projects_tenant_idx ON construction_projects (tenant_id, scope_id);
CREATE INDEX construction_project_authorisations_tenant_idx ON construction_project_authorisations (tenant_id, project_id);
CREATE INDEX construction_scope_versions_tenant_idx ON construction_scope_versions (tenant_id, project_id);
CREATE INDEX construction_sites_tenant_idx ON construction_sites (tenant_id, project_id);
CREATE INDEX construction_wbs_nodes_tenant_idx ON construction_wbs_nodes (tenant_id, project_id);
CREATE INDEX construction_work_packages_tenant_idx ON construction_work_packages (tenant_id, project_id);
CREATE INDEX construction_activities_tenant_idx ON construction_activities (tenant_id, scope_id);
CREATE INDEX construction_activity_dependencies_tenant_idx ON construction_activity_dependencies (tenant_id, predecessor_activity_id);
CREATE INDEX construction_schedule_baselines_tenant_idx ON construction_schedule_baselines (tenant_id, project_id);
CREATE INDEX construction_schedule_entries_tenant_idx ON construction_schedule_entries (tenant_id, baseline_id);
CREATE INDEX construction_progress_reports_tenant_idx ON construction_progress_reports (tenant_id, activity_id);
CREATE INDEX construction_progress_verifications_tenant_idx ON construction_progress_verifications (tenant_id, report_id);
CREATE INDEX construction_delays_tenant_idx ON construction_delays (tenant_id, activity_id);
CREATE INDEX construction_permission_grants_tenant_idx ON construction_permission_grants (tenant_id, actor_user_account_id);

CREATE OR REPLACE FUNCTION bomi.current_actor_holds_construction_permission(
  permission_code text,
  scope_type text,
  scope_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = pg_catalog
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.construction_permission_grants AS access_grant
    JOIN public.permissions AS permission ON permission.id = access_grant.permission_id
    WHERE access_grant.tenant_id = bomi.current_tenant_id()
      AND access_grant.actor_user_account_id = bomi.current_user_account_id()
      AND permission.code = current_actor_holds_construction_permission.permission_code
      AND access_grant.scope_type = current_actor_holds_construction_permission.scope_type
      AND access_grant.scope_id IS NOT DISTINCT FROM current_actor_holds_construction_permission.scope_id
      AND access_grant.status = 'active'
  )
$$;

COMMENT ON FUNCTION bomi.current_actor_holds_construction_permission(text, text, uuid) IS
  'True only for the session actor, the named construction permission, and the same node. A construction permission does not grant finance, stock, procurement, workflow, or evidence authority.';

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
  END IF;
END
$$;

COMMENT ON FUNCTION bomi.construction_reference(text, uuid) IS
  'Resolves a construction, workforce, or evidence reference inside the session tenant. It is called by a construction record trigger, not by the request role directly.';

CREATE OR REPLACE FUNCTION bomi.construction_decision(reference_id uuid)
RETURNS TABLE (
  scope_type text,
  scope_id uuid,
  task_id uuid,
  approved boolean,
  decided_by uuid
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
BEGIN
  IF pg_catalog.pg_trigger_depth() < 1 THEN
    RAISE EXCEPTION 'a construction approval is checked by its record' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  SELECT decision.scope_type, decision.scope_id, decision.task_id,
    (decision.decision = 'approved' AND task.status = 'approved'),
    decision.owner_user_account_id
  FROM public.workflow_decisions AS decision
  JOIN public.workflow_tasks AS task
    ON task.tenant_id = decision.tenant_id AND task.id = decision.task_id
  WHERE decision.tenant_id = bomi.current_tenant_id()
    AND decision.id = reference_id;
END
$$;

COMMENT ON FUNCTION bomi.construction_decision(uuid) IS
  'Resolves one workflow decision and its task for a construction authorisation. It does not decide the task.';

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
    'construction.record_delay'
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
  ELSE
    RAISE EXCEPTION 'construction record is not recognised' USING ERRCODE = '23514';
  END IF;
  IF NOT bomi.current_actor_holds_construction_permission(required_permission, NEW.scope_type, NEW.scope_id) THEN
    RAISE EXCEPTION 'construction access is not granted' USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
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

  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION bomi.enforce_construction_project_authorisation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  project_owner uuid;
  project_scope_type text;
  project_scope_id uuid;
  decision_scope_type text;
  decision_scope_id uuid;
  decision_task uuid;
  decision_owner uuid;
  decision_value text;
  task_status text;
  task_scope_type text;
  task_scope_id uuid;
BEGIN
  IF pg_catalog.pg_trigger_depth() < 1 THEN
    RAISE EXCEPTION 'a project authorisation is checked by its record' USING ERRCODE = '42501';
  END IF;
  SELECT project.owner_user_account_id, project.scope_type, project.scope_id
  INTO project_owner, project_scope_type, project_scope_id
  FROM public.construction_projects AS project
  WHERE project.tenant_id = bomi.current_tenant_id() AND project.id = NEW.project_id;
  IF project_owner IS NULL THEN
    RAISE EXCEPTION 'the project is not at this node' USING ERRCODE = '23514';
  END IF;
  SELECT decision.scope_type, decision.scope_id, decision.task_id, decision.owner_user_account_id, decision.decision,
    task.status, task.scope_type, task.scope_id
  INTO decision_scope_type, decision_scope_id, decision_task, decision_owner, decision_value,
    task_status, task_scope_type, task_scope_id
  FROM public.workflow_decisions AS decision
  JOIN public.workflow_tasks AS task
    ON task.tenant_id = decision.tenant_id AND task.id = decision.task_id
  WHERE decision.tenant_id = bomi.current_tenant_id()
    AND decision.id = NEW.workflow_decision_id;
  IF decision_scope_type IS NULL
     OR decision_scope_type IS DISTINCT FROM project_scope_type
     OR decision_scope_id IS DISTINCT FROM project_scope_id
     OR task_scope_type IS DISTINCT FROM project_scope_type
     OR task_scope_id IS DISTINCT FROM project_scope_id
     OR decision_task IS DISTINCT FROM NEW.workflow_task_id
     OR decision_value IS DISTINCT FROM 'approved'
     OR task_status IS DISTINCT FROM 'approved'
  THEN
    RAISE EXCEPTION 'an authorisation needs an approved decision at this node' USING ERRCODE = '23514';
  END IF;
  IF decision_owner IS NOT DISTINCT FROM project_owner THEN
    RAISE EXCEPTION 'the project owner cannot authorise their own project' USING ERRCODE = '42501';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM public.construction_schedule_baselines AS baseline
    WHERE baseline.tenant_id = bomi.current_tenant_id()
      AND baseline.authorised_decision_id = NEW.workflow_decision_id
  ) THEN
    RAISE EXCEPTION 'that workflow decision is already used for a schedule baseline' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION bomi.enforce_construction_wbs_node()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  parent_project uuid;
BEGIN
  IF pg_catalog.pg_trigger_depth() < 1 THEN
    RAISE EXCEPTION 'a WBS node is checked by its record' USING ERRCODE = '42501';
  END IF;
  IF NEW.parent_id IS NULL THEN
    RETURN NEW;
  END IF;
  IF NEW.parent_id = NEW.id THEN
    RAISE EXCEPTION 'a WBS node cannot be its own parent' USING ERRCODE = '23514';
  END IF;
  SELECT node.project_id INTO parent_project
  FROM public.construction_wbs_nodes AS node
  WHERE node.tenant_id = bomi.current_tenant_id() AND node.id = NEW.parent_id;
  IF parent_project IS NULL OR parent_project IS DISTINCT FROM NEW.project_id THEN
    RAISE EXCEPTION 'the parent is not in this project' USING ERRCODE = '23514';
  END IF;
  IF EXISTS (
    WITH RECURSIVE ancestors AS (
      SELECT node.id, node.parent_id
      FROM public.construction_wbs_nodes AS node
      WHERE node.tenant_id = bomi.current_tenant_id() AND node.id = NEW.parent_id
      UNION ALL
      SELECT node.id, node.parent_id
      FROM public.construction_wbs_nodes AS node
      JOIN ancestors ON ancestors.parent_id = node.id
      WHERE node.tenant_id = bomi.current_tenant_id()
    )
    SELECT 1 FROM ancestors WHERE ancestors.id = NEW.id
  ) THEN
    RAISE EXCEPTION 'a WBS cycle is refused' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION bomi.enforce_construction_dependency()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  predecessor_project uuid;
  successor_project uuid;
BEGIN
  IF pg_catalog.pg_trigger_depth() < 1 THEN
    RAISE EXCEPTION 'a dependency is checked by its record' USING ERRCODE = '42501';
  END IF;
  IF NEW.predecessor_activity_id = NEW.successor_activity_id THEN
    RAISE EXCEPTION 'an activity cannot depend on itself' USING ERRCODE = '23514';
  END IF;
  SELECT package.project_id INTO predecessor_project
  FROM public.construction_activities AS activity
  JOIN public.construction_work_packages AS package
    ON package.tenant_id = activity.tenant_id AND package.id = activity.work_package_id
  WHERE activity.tenant_id = bomi.current_tenant_id() AND activity.id = NEW.predecessor_activity_id;
  SELECT package.project_id INTO successor_project
  FROM public.construction_activities AS activity
  JOIN public.construction_work_packages AS package
    ON package.tenant_id = activity.tenant_id AND package.id = activity.work_package_id
  WHERE activity.tenant_id = bomi.current_tenant_id() AND activity.id = NEW.successor_activity_id;
  IF predecessor_project IS NULL OR successor_project IS NULL OR predecessor_project IS DISTINCT FROM successor_project THEN
    RAISE EXCEPTION 'a dependency connects activities in one project' USING ERRCODE = '23514';
  END IF;
  IF EXISTS (
    WITH RECURSIVE successors AS (
      SELECT dependency.successor_activity_id AS activity_id
      FROM public.construction_activity_dependencies AS dependency
      WHERE dependency.tenant_id = bomi.current_tenant_id()
        AND dependency.predecessor_activity_id = NEW.successor_activity_id
      UNION
      SELECT dependency.successor_activity_id
      FROM public.construction_activity_dependencies AS dependency
      JOIN successors ON dependency.predecessor_activity_id = successors.activity_id
      WHERE dependency.tenant_id = bomi.current_tenant_id()
    )
    SELECT 1 FROM successors WHERE successors.activity_id = NEW.predecessor_activity_id
  ) THEN
    RAISE EXCEPTION 'a dependency cycle is refused' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION bomi.enforce_construction_scope_version()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  previous_version integer;
  previous_project uuid;
  previous_scope_type text;
  previous_scope_id uuid;
BEGIN
  IF pg_catalog.pg_trigger_depth() < 1 THEN
    RAISE EXCEPTION 'a scope version is checked by its record' USING ERRCODE = '42501';
  END IF;
  IF NEW.supersedes_id IS NULL THEN
    IF NEW.version_number <> 1 THEN
      RAISE EXCEPTION 'the original scope is version one' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END IF;
  SELECT version.version_number, version.project_id, version.scope_type, version.scope_id
  INTO previous_version, previous_project, previous_scope_type, previous_scope_id
  FROM public.construction_scope_versions AS version
  WHERE version.tenant_id = bomi.current_tenant_id() AND version.id = NEW.supersedes_id;
  IF previous_version IS NULL
     OR previous_project IS DISTINCT FROM NEW.project_id
     OR previous_scope_type IS DISTINCT FROM NEW.scope_type
     OR previous_scope_id IS DISTINCT FROM NEW.scope_id
     OR NEW.version_number <= previous_version
  THEN
    RAISE EXCEPTION 'a scope revision must follow an earlier version of the same project' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION bomi.enforce_construction_baseline()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  project_owner uuid;
  project_scope_type text;
  project_scope_id uuid;
  previous_version integer;
  previous_project uuid;
  previous_scope_type text;
  previous_scope_id uuid;
  decision_scope_type text;
  decision_scope_id uuid;
  decision_owner uuid;
  decision_value text;
  task_status text;
  task_scope_type text;
  task_scope_id uuid;
BEGIN
  IF pg_catalog.pg_trigger_depth() < 1 THEN
    RAISE EXCEPTION 'a baseline is checked by its record' USING ERRCODE = '42501';
  END IF;
  SELECT project.owner_user_account_id, project.scope_type, project.scope_id
  INTO project_owner, project_scope_type, project_scope_id
  FROM public.construction_projects AS project
  WHERE project.tenant_id = bomi.current_tenant_id() AND project.id = NEW.project_id;
  IF project_owner IS NULL
     OR project_scope_type IS DISTINCT FROM NEW.scope_type
     OR project_scope_id IS DISTINCT FROM NEW.scope_id
  THEN
    RAISE EXCEPTION 'the project is not at this node' USING ERRCODE = '23514';
  END IF;
  SELECT decision.scope_type, decision.scope_id, decision.owner_user_account_id, decision.decision,
    task.status, task.scope_type, task.scope_id
  INTO decision_scope_type, decision_scope_id, decision_owner, decision_value,
    task_status, task_scope_type, task_scope_id
  FROM public.workflow_decisions AS decision
  JOIN public.workflow_tasks AS task
    ON task.tenant_id = decision.tenant_id AND task.id = decision.task_id
  WHERE decision.tenant_id = bomi.current_tenant_id()
    AND decision.id = NEW.authorised_decision_id;
  IF decision_scope_type IS NULL
     OR decision_scope_type IS DISTINCT FROM NEW.scope_type
     OR decision_scope_id IS DISTINCT FROM NEW.scope_id
     OR task_scope_type IS DISTINCT FROM NEW.scope_type
     OR task_scope_id IS DISTINCT FROM NEW.scope_id
     OR decision_value IS DISTINCT FROM 'approved'
     OR task_status IS DISTINCT FROM 'approved'
  THEN
    RAISE EXCEPTION 'a baseline needs an approved decision at this node' USING ERRCODE = '23514';
  END IF;
  IF decision_owner IS NOT DISTINCT FROM project_owner THEN
    RAISE EXCEPTION 'the project owner cannot approve a schedule baseline' USING ERRCODE = '42501';
  END IF;
  IF decision_owner IS NOT DISTINCT FROM NEW.owner_user_account_id THEN
    RAISE EXCEPTION 'the baseline owner cannot approve their own schedule baseline' USING ERRCODE = '42501';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM public.construction_project_authorisations AS auth
    WHERE auth.tenant_id = bomi.current_tenant_id()
      AND auth.workflow_decision_id = NEW.authorised_decision_id
  ) THEN
    RAISE EXCEPTION 'that workflow decision is already used for project authorisation' USING ERRCODE = '23514';
  END IF;
  IF NEW.supersedes_id IS NULL THEN
    IF NEW.version_number <> 1 THEN
      RAISE EXCEPTION 'the original baseline is version one' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END IF;
  SELECT baseline.version_number, baseline.project_id, baseline.scope_type, baseline.scope_id
  INTO previous_version, previous_project, previous_scope_type, previous_scope_id
  FROM public.construction_schedule_baselines AS baseline
  WHERE baseline.tenant_id = bomi.current_tenant_id() AND baseline.id = NEW.supersedes_id;
  IF previous_version IS NULL
     OR previous_project IS DISTINCT FROM NEW.project_id
     OR previous_scope_type IS DISTINCT FROM NEW.scope_type
     OR previous_scope_id IS DISTINCT FROM NEW.scope_id
     OR NEW.version_number <= previous_version
  THEN
    RAISE EXCEPTION 'a baseline revision must follow an earlier baseline of the same project' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION bomi.enforce_construction_schedule_entry()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  baseline_project uuid;
  activity_project uuid;
BEGIN
  IF pg_catalog.pg_trigger_depth() < 1 THEN
    RAISE EXCEPTION 'a schedule entry is checked by its record' USING ERRCODE = '42501';
  END IF;
  SELECT baseline.project_id INTO baseline_project
  FROM public.construction_schedule_baselines AS baseline
  WHERE baseline.tenant_id = bomi.current_tenant_id() AND baseline.id = NEW.baseline_id;
  SELECT package.project_id INTO activity_project
  FROM public.construction_activities AS activity
  JOIN public.construction_work_packages AS package
    ON package.tenant_id = activity.tenant_id AND package.id = activity.work_package_id
  WHERE activity.tenant_id = bomi.current_tenant_id() AND activity.id = NEW.activity_id;
  IF baseline_project IS NULL
     OR activity_project IS NULL
     OR baseline_project IS DISTINCT FROM activity_project
  THEN
    RAISE EXCEPTION 'a schedule entry belongs to the baseline project' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION bomi.enforce_construction_progress_verification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  reporter uuid;
  report_scope_type text;
  report_scope_id uuid;
BEGIN
  IF pg_catalog.pg_trigger_depth() < 1 THEN
    RAISE EXCEPTION 'a progress verification is checked by its record' USING ERRCODE = '42501';
  END IF;
  SELECT report.owner_user_account_id, report.scope_type, report.scope_id
  INTO reporter, report_scope_type, report_scope_id
  FROM public.construction_progress_reports AS report
  WHERE report.tenant_id = bomi.current_tenant_id() AND report.id = NEW.report_id;
  IF reporter IS NULL
     OR report_scope_type IS DISTINCT FROM NEW.scope_type
     OR report_scope_id IS DISTINCT FROM NEW.scope_id
  THEN
    RAISE EXCEPTION 'the progress report is not at this node' USING ERRCODE = '23514';
  END IF;
  IF reporter IS NOT DISTINCT FROM bomi.current_user_account_id() THEN
    RAISE EXCEPTION 'the reporter cannot verify their own progress' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION bomi.record_construction_progress(
  target_activity uuid,
  reported_on date,
  quantity numeric,
  percentage numeric,
  method text,
  evidence uuid,
  progress_note text
)
RETURNS uuid
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
DECLARE
  activity_scope_type text;
  activity_scope_id uuid;
  report_id uuid;
BEGIN
  SELECT activity.scope_type, activity.scope_id
  INTO activity_scope_type, activity_scope_id
  FROM public.construction_activities AS activity
  WHERE activity.tenant_id = bomi.current_tenant_id() AND activity.id = target_activity;
  IF activity_scope_type IS NULL THEN
    RAISE EXCEPTION 'construction access is not granted' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.construction_progress_reports (
    tenant_id, activity_id, reported_on, reported_quantity, reported_percentage,
    progress_method, evidence_object_id, note, scope_type, scope_id, owner_user_account_id
  ) VALUES (
    bomi.current_tenant_id(), target_activity, reported_on, quantity, percentage,
    method, evidence, progress_note, activity_scope_type, activity_scope_id, bomi.current_user_account_id()
  ) RETURNING id INTO report_id;
  RETURN report_id;
END
$$;

COMMENT ON FUNCTION bomi.record_construction_progress(uuid, date, numeric, numeric, text, uuid, text) IS
  'Records reported progress for one activity. The reporter is the session actor. It does not verify the report and does not change the activity.';

CREATE OR REPLACE FUNCTION bomi.verify_construction_progress(
  target_report uuid,
  verification_outcome text,
  quantity numeric,
  percentage numeric,
  evidence uuid,
  verification_note text
)
RETURNS uuid
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
DECLARE
  report_scope_type text;
  report_scope_id uuid;
  reporter uuid;
  verification_id uuid;
BEGIN
  SELECT report.scope_type, report.scope_id, report.owner_user_account_id
  INTO report_scope_type, report_scope_id, reporter
  FROM public.construction_progress_reports AS report
  WHERE report.tenant_id = bomi.current_tenant_id() AND report.id = target_report;
  IF report_scope_type IS NULL THEN
    RAISE EXCEPTION 'construction access is not granted' USING ERRCODE = '42501';
  END IF;
  IF reporter IS NOT DISTINCT FROM bomi.current_user_account_id() THEN
    RAISE EXCEPTION 'the reporter cannot verify their own progress' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.construction_progress_verifications (
    tenant_id, report_id, outcome, verified_quantity, verified_percentage,
    evidence_object_id, note, scope_type, scope_id, owner_user_account_id
  ) VALUES (
    bomi.current_tenant_id(), target_report, verification_outcome, quantity, percentage,
    evidence, verification_note, report_scope_type, report_scope_id, bomi.current_user_account_id()
  ) RETURNING id INTO verification_id;
  RETURN verification_id;
END
$$;

COMMENT ON FUNCTION bomi.verify_construction_progress(uuid, text, numeric, numeric, uuid, text) IS
  'Records a review or verification of one progress report. The verifier is not the reporter. It does not change the report.';

CREATE OR REPLACE FUNCTION bomi.enforce_grant_administration()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
DECLARE
  permission_code text;
  admin_scope_type text;
  admin_scope_id uuid;
  subject_id uuid;
  root_may_appoint boolean := false;
BEGIN
  IF TG_TABLE_NAME = 'access_permission_grants' THEN
    SELECT permission.code INTO permission_code
    FROM public.permissions AS permission
    WHERE permission.id = NEW.permission_id;
    IF permission_code IS DISTINCT FROM 'access.manage_grants' THEN
      RAISE EXCEPTION 'permission is outside grant administration' USING ERRCODE = '23514';
    END IF;
    IF CURRENT_USER = 'bomi_app' THEN
      NEW.provisioned_by := NULL;
    END IF;
    IF TG_OP = 'UPDATE' THEN
      IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
         OR NEW.actor_user_account_id IS DISTINCT FROM OLD.actor_user_account_id
         OR NEW.permission_id IS DISTINCT FROM OLD.permission_id
         OR NEW.scope_type IS DISTINCT FROM OLD.scope_type
         OR NEW.scope_id IS DISTINCT FROM OLD.scope_id
         OR NEW.owner_user_account_id IS DISTINCT FROM OLD.owner_user_account_id
         OR NEW.provisioned_by IS DISTINCT FROM OLD.provisioned_by
         OR (OLD.status = 'revoked' AND NEW.status IS DISTINCT FROM 'revoked')
      THEN
        RAISE EXCEPTION 'an access grant cannot be widened' USING ERRCODE = '42501';
      END IF;
    END IF;
    admin_scope_type := NEW.scope_type;
    admin_scope_id := NEW.scope_id;
    subject_id := NEW.actor_user_account_id;
    root_may_appoint := true;
  ELSIF TG_TABLE_NAME = 'evidence_permission_grants'
     OR TG_TABLE_NAME = 'workforce_permission_grants'
     OR TG_TABLE_NAME = 'workflow_permission_grants'
     OR TG_TABLE_NAME = 'finance_permission_grants'
     OR TG_TABLE_NAME = 'procurement_permission_grants'
     OR TG_TABLE_NAME = 'inventory_permission_grants'
     OR TG_TABLE_NAME = 'asset_permission_grants'
     OR TG_TABLE_NAME = 'fb_permission_grants'
     OR TG_TABLE_NAME = 'reporting_permission_grants'
     OR TG_TABLE_NAME = 'ai_permission_grants'
     OR TG_TABLE_NAME = 'hospitality_permission_grants'
     OR TG_TABLE_NAME = 'construction_permission_grants'
  THEN
    admin_scope_type := NEW.scope_type;
    admin_scope_id := NEW.scope_id;
    subject_id := NEW.actor_user_account_id;
  ELSIF TG_TABLE_NAME = 'module_access_grants' THEN
    admin_scope_type := NEW.scope_type;
    admin_scope_id := NEW.scope_id;
    subject_id := NEW.actor_user_account_id;
  ELSIF TG_TABLE_NAME = 'roles' OR TG_TABLE_NAME = 'role_permissions' THEN
    admin_scope_type := 'tenant';
    admin_scope_id := NULL;
    subject_id := NULL;
  ELSIF TG_TABLE_NAME = 'authority_limits' THEN
    admin_scope_type := NEW.scope_type;
    admin_scope_id := NEW.scope_id;
    subject_id := NULL;
  ELSIF TG_TABLE_NAME = 'organisational_memberships' THEN
    admin_scope_type := NEW.scope_type;
    admin_scope_id := NEW.scope_id;
    subject_id := NULL;
  ELSE
    RAISE EXCEPTION 'grant table is not recognised' USING ERRCODE = '23514';
  END IF;

  IF TG_TABLE_NAME = 'role_permissions' OR TG_TABLE_NAME = 'authority_limits' THEN
    SELECT permission.code INTO permission_code
    FROM public.permissions AS permission
    WHERE permission.id = NEW.permission_id;
    IF permission_code = 'access.manage_grants' THEN
      RAISE EXCEPTION 'administrative authority is stored only as an access grant' USING ERRCODE = '23514';
    END IF;
  END IF;

  IF CURRENT_USER <> 'bomi_app' THEN
    IF TG_TABLE_NAME = 'access_permission_grants'
       AND pg_catalog.current_setting('bomi.grant_bootstrap', true) = 'designated'
    THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'grant administration is not granted' USING ERRCODE = '42501';
  END IF;

  IF NOT bomi.grant_write_allowed(admin_scope_type, admin_scope_id, subject_id, root_may_appoint) THEN
    RAISE EXCEPTION 'grant administration is not granted' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION bomi.reporting_require_source(
  expected_scope_type text,
  expected_scope_id uuid,
  source_module text,
  source_kind text,
  source_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  found_scope_type text;
  found_scope_id uuid;
BEGIN
  IF pg_catalog.pg_trigger_depth() < 1 THEN
    RAISE EXCEPTION 'a report source is checked by its record' USING ERRCODE = '42501';
  END IF;

  found_scope_type := NULL;
  found_scope_id := NULL;
  IF source_module = 'finance' AND source_kind = 'finance_journal' THEN
    SELECT journal.scope_type, journal.scope_id INTO found_scope_type, found_scope_id
    FROM public.finance_journals AS journal
    WHERE journal.tenant_id = bomi.current_tenant_id() AND journal.id = source_id;
  ELSIF source_module = 'finance' AND source_kind = 'finance_invoice' THEN
    SELECT invoice.scope_type, invoice.scope_id INTO found_scope_type, found_scope_id
    FROM public.finance_invoices AS invoice
    WHERE invoice.tenant_id = bomi.current_tenant_id() AND invoice.id = source_id;
  ELSIF source_module = 'finance' AND source_kind = 'finance_payment' THEN
    SELECT payment.scope_type, payment.scope_id INTO found_scope_type, found_scope_id
    FROM public.finance_payments AS payment
    WHERE payment.tenant_id = bomi.current_tenant_id() AND payment.id = source_id;
  ELSIF source_module = 'finance' AND source_kind = 'finance_budget' THEN
    SELECT budget.scope_type, budget.scope_id INTO found_scope_type, found_scope_id
    FROM public.finance_budgets AS budget
    WHERE budget.tenant_id = bomi.current_tenant_id() AND budget.id = source_id;
  ELSIF source_module = 'finance' AND source_kind = 'finance_commitment' THEN
    SELECT commitment.scope_type, commitment.scope_id INTO found_scope_type, found_scope_id
    FROM public.finance_commitments AS commitment
    WHERE commitment.tenant_id = bomi.current_tenant_id() AND commitment.id = source_id;
  ELSIF source_module = 'procurement' AND source_kind = 'procurement_order' THEN
    SELECT purchase_order.scope_type, purchase_order.scope_id INTO found_scope_type, found_scope_id
    FROM public.procurement_orders AS purchase_order
    WHERE purchase_order.tenant_id = bomi.current_tenant_id() AND purchase_order.id = source_id;
  ELSIF source_module = 'procurement' AND source_kind = 'procurement_requisition' THEN
    SELECT requisition.scope_type, requisition.scope_id INTO found_scope_type, found_scope_id
    FROM public.procurement_requisitions AS requisition
    WHERE requisition.tenant_id = bomi.current_tenant_id() AND requisition.id = source_id;
  ELSIF source_module = 'procurement' AND source_kind = 'procurement_receipt' THEN
    SELECT receipt.scope_type, receipt.scope_id INTO found_scope_type, found_scope_id
    FROM public.procurement_receipts AS receipt
    WHERE receipt.tenant_id = bomi.current_tenant_id() AND receipt.id = source_id;
  ELSIF source_module = 'inventory' AND source_kind = 'inventory_movement' THEN
    SELECT movement.scope_type, movement.scope_id INTO found_scope_type, found_scope_id
    FROM public.inventory_movements AS movement
    WHERE movement.tenant_id = bomi.current_tenant_id() AND movement.id = source_id;
  ELSIF source_module = 'inventory' AND source_kind = 'inventory_count' THEN
    SELECT counted.scope_type, counted.scope_id INTO found_scope_type, found_scope_id
    FROM public.inventory_counts AS counted
    WHERE counted.tenant_id = bomi.current_tenant_id() AND counted.id = source_id;
  ELSIF source_module = 'inventory' AND source_kind = 'inventory_item' THEN
    SELECT item.scope_type, item.scope_id INTO found_scope_type, found_scope_id
    FROM public.inventory_items AS item
    WHERE item.tenant_id = bomi.current_tenant_id() AND item.id = source_id;
  ELSIF source_module = 'asset' AND source_kind = 'asset' THEN
    SELECT asset.scope_type, asset.scope_id INTO found_scope_type, found_scope_id
    FROM public.assets AS asset
    WHERE asset.tenant_id = bomi.current_tenant_id() AND asset.id = source_id;
  ELSIF source_module = 'food_and_beverage' AND source_kind = 'fb_production_batch' THEN
    SELECT batch.scope_type, batch.scope_id INTO found_scope_type, found_scope_id
    FROM public.fb_production_batches AS batch
    WHERE batch.tenant_id = bomi.current_tenant_id() AND batch.id = source_id;
  ELSIF source_module = 'food_and_beverage' AND source_kind = 'fb_service_order' THEN
    SELECT service_order.scope_type, service_order.scope_id INTO found_scope_type, found_scope_id
    FROM public.fb_service_orders AS service_order
    WHERE service_order.tenant_id = bomi.current_tenant_id() AND service_order.id = source_id;
  ELSIF source_module = 'food_and_beverage' AND source_kind = 'fb_waste_record' THEN
    SELECT waste.scope_type, waste.scope_id INTO found_scope_type, found_scope_id
    FROM public.fb_waste_records AS waste
    WHERE waste.tenant_id = bomi.current_tenant_id() AND waste.id = source_id;
  ELSIF source_module = 'food_and_beverage' AND source_kind = 'fb_product' THEN
    SELECT product.scope_type, product.scope_id INTO found_scope_type, found_scope_id
    FROM public.fb_products AS product
    WHERE product.tenant_id = bomi.current_tenant_id() AND product.id = source_id;
  ELSIF source_module = 'workforce' AND source_kind = 'department' THEN
    SELECT department.scope_type, department.scope_id INTO found_scope_type, found_scope_id
    FROM public.departments AS department
    WHERE department.tenant_id = bomi.current_tenant_id() AND department.id = source_id;
  ELSIF source_module = 'workforce' AND source_kind = 'employment' THEN
    SELECT employment.scope_type, employment.scope_id INTO found_scope_type, found_scope_id
    FROM public.employments AS employment
    WHERE employment.tenant_id = bomi.current_tenant_id() AND employment.id = source_id;
  ELSIF source_module = 'workforce' AND source_kind = 'assignment' THEN
    SELECT assignment.scope_type, assignment.scope_id INTO found_scope_type, found_scope_id
    FROM public.assignments AS assignment
    WHERE assignment.tenant_id = bomi.current_tenant_id() AND assignment.id = source_id;
  ELSIF source_module = 'workflow' AND source_kind = 'workflow_task' THEN
    SELECT task.scope_type, task.scope_id INTO found_scope_type, found_scope_id
    FROM public.workflow_tasks AS task
    WHERE task.tenant_id = bomi.current_tenant_id() AND task.id = source_id;
  ELSIF source_module = 'evidence' AND source_kind = 'evidence_object' THEN
    SELECT original.scope_type, original.scope_id INTO found_scope_type, found_scope_id
    FROM public.evidence_objects AS original
    WHERE original.tenant_id = bomi.current_tenant_id() AND original.id = source_id;
  ELSIF source_module = 'audit' AND source_kind = 'audit_event' THEN
    SELECT 'tenant'::text, NULL::uuid INTO found_scope_type, found_scope_id
    FROM public.audit_events AS audit_event
    WHERE audit_event.tenant_id = bomi.current_tenant_id() AND audit_event.id = source_id;
  ELSIF source_module = 'reporting' AND source_kind = 'operational_exception' THEN
    SELECT exception_row.scope_type, exception_row.scope_id INTO found_scope_type, found_scope_id
    FROM public.operational_exceptions AS exception_row
    WHERE exception_row.tenant_id = bomi.current_tenant_id() AND exception_row.id = source_id;
  ELSIF source_module = 'hospitality' AND source_kind = 'hospitality_room' THEN
    SELECT room.scope_type, room.scope_id INTO found_scope_type, found_scope_id
    FROM public.hospitality_rooms AS room
    WHERE room.tenant_id = bomi.current_tenant_id() AND room.id = source_id;
  ELSIF source_module = 'hospitality' AND source_kind = 'hospitality_reservation' THEN
    SELECT reservation.scope_type, reservation.scope_id INTO found_scope_type, found_scope_id
    FROM public.hospitality_reservations AS reservation
    WHERE reservation.tenant_id = bomi.current_tenant_id() AND reservation.id = source_id;
  ELSIF source_module = 'hospitality' AND source_kind = 'hospitality_stay' THEN
    SELECT stay.scope_type, stay.scope_id INTO found_scope_type, found_scope_id
    FROM public.hospitality_stays AS stay
    WHERE stay.tenant_id = bomi.current_tenant_id() AND stay.id = source_id;
  ELSIF source_module = 'hospitality' AND source_kind = 'hospitality_maintenance' THEN
    SELECT maintenance.scope_type, maintenance.scope_id INTO found_scope_type, found_scope_id
    FROM public.hospitality_maintenance AS maintenance
    WHERE maintenance.tenant_id = bomi.current_tenant_id() AND maintenance.id = source_id;
  ELSIF source_module = 'construction' AND source_kind = 'construction_project' THEN
    SELECT project.scope_type, project.scope_id INTO found_scope_type, found_scope_id
    FROM public.construction_projects AS project
    WHERE project.tenant_id = bomi.current_tenant_id() AND project.id = source_id;
  ELSIF source_module = 'construction' AND source_kind = 'construction_site' THEN
    SELECT site.scope_type, site.scope_id INTO found_scope_type, found_scope_id
    FROM public.construction_sites AS site
    WHERE site.tenant_id = bomi.current_tenant_id() AND site.id = source_id;
  ELSIF source_module = 'construction' AND source_kind = 'construction_work_package' THEN
    SELECT package.scope_type, package.scope_id INTO found_scope_type, found_scope_id
    FROM public.construction_work_packages AS package
    WHERE package.tenant_id = bomi.current_tenant_id() AND package.id = source_id;
  ELSIF source_module = 'construction' AND source_kind = 'construction_activity' THEN
    SELECT activity.scope_type, activity.scope_id INTO found_scope_type, found_scope_id
    FROM public.construction_activities AS activity
    WHERE activity.tenant_id = bomi.current_tenant_id() AND activity.id = source_id;
  ELSIF source_module = 'construction' AND source_kind = 'construction_progress_report' THEN
    SELECT report.scope_type, report.scope_id INTO found_scope_type, found_scope_id
    FROM public.construction_progress_reports AS report
    WHERE report.tenant_id = bomi.current_tenant_id() AND report.id = source_id;
  ELSIF source_module = 'construction' AND source_kind = 'construction_progress_verification' THEN
    SELECT verification.scope_type, verification.scope_id INTO found_scope_type, found_scope_id
    FROM public.construction_progress_verifications AS verification
    WHERE verification.tenant_id = bomi.current_tenant_id() AND verification.id = source_id;
  ELSIF source_module = 'construction' AND source_kind = 'construction_delay' THEN
    SELECT delay.scope_type, delay.scope_id INTO found_scope_type, found_scope_id
    FROM public.construction_delays AS delay
    WHERE delay.tenant_id = bomi.current_tenant_id() AND delay.id = source_id;
  ELSE
    RAISE EXCEPTION 'a report source is not recognised' USING ERRCODE = '23514';
  END IF;

  IF NOT FOUND OR found_scope_type IS NULL THEN
    RAISE EXCEPTION 'a report source is not at this node' USING ERRCODE = '23514';
  END IF;
  IF found_scope_type = 'tenant' THEN
    IF NOT bomi.current_actor_holds_catalogue_permission('audit.read', 'tenant', NULL) THEN
      RAISE EXCEPTION 'reporting access is not granted' USING ERRCODE = '42501';
    END IF;
    RETURN;
  END IF;
  IF found_scope_type IS DISTINCT FROM expected_scope_type
     OR found_scope_id IS DISTINCT FROM expected_scope_id
  THEN
    RAISE EXCEPTION 'a report source is not at this node' USING ERRCODE = '23514';
  END IF;
  IF source_module = 'finance' THEN
    IF NOT bomi.current_actor_holds_finance_permission('finance.read', found_scope_type, found_scope_id) THEN
      RAISE EXCEPTION 'reporting access is not granted' USING ERRCODE = '42501';
    END IF;
  ELSIF source_module = 'procurement' THEN
    IF NOT bomi.current_actor_holds_supply_permission('procurement.read', found_scope_type, found_scope_id) THEN
      RAISE EXCEPTION 'reporting access is not granted' USING ERRCODE = '42501';
    END IF;
  ELSIF source_module = 'inventory' THEN
    IF NOT bomi.current_actor_holds_supply_permission('inventory.read', found_scope_type, found_scope_id) THEN
      RAISE EXCEPTION 'reporting access is not granted' USING ERRCODE = '42501';
    END IF;
  ELSIF source_module = 'asset' THEN
    IF NOT bomi.current_actor_holds_supply_permission('asset.read', found_scope_type, found_scope_id) THEN
      RAISE EXCEPTION 'reporting access is not granted' USING ERRCODE = '42501';
    END IF;
  ELSIF source_module = 'food_and_beverage' THEN
    IF NOT bomi.current_actor_holds_fb_permission('food_and_beverage.read', found_scope_type, found_scope_id) THEN
      RAISE EXCEPTION 'reporting access is not granted' USING ERRCODE = '42501';
    END IF;
  ELSIF source_module = 'workforce' THEN
    IF NOT bomi.current_actor_holds_workforce_permission('workforce.read', found_scope_type, found_scope_id) THEN
      RAISE EXCEPTION 'reporting access is not granted' USING ERRCODE = '42501';
    END IF;
  ELSIF source_module = 'workflow' THEN
    IF NOT bomi.current_actor_holds_workflow_permission('workflow.read', found_scope_type, found_scope_id) THEN
      RAISE EXCEPTION 'reporting access is not granted' USING ERRCODE = '42501';
    END IF;
  ELSIF source_module = 'evidence' THEN
    IF NOT bomi.current_actor_holds_catalogue_permission('evidence.read', found_scope_type, found_scope_id) THEN
      RAISE EXCEPTION 'reporting access is not granted' USING ERRCODE = '42501';
    END IF;
  ELSIF source_module = 'reporting' THEN
    IF NOT bomi.current_actor_holds_reporting_permission('reporting.read', found_scope_type, found_scope_id) THEN
      RAISE EXCEPTION 'reporting access is not granted' USING ERRCODE = '42501';
    END IF;
  ELSIF source_module = 'hospitality' THEN
    IF NOT bomi.current_actor_holds_hospitality_permission('hospitality.read', found_scope_type, found_scope_id) THEN
      RAISE EXCEPTION 'reporting access is not granted' USING ERRCODE = '42501';
    END IF;
  ELSIF source_module = 'construction' THEN
    IF NOT bomi.current_actor_holds_construction_permission('construction.read', found_scope_type, found_scope_id) THEN
      RAISE EXCEPTION 'reporting access is not granted' USING ERRCODE = '42501';
    END IF;
  ELSE
    RAISE EXCEPTION 'a report source is not recognised' USING ERRCODE = '23514';
  END IF;
END
$$;

COMMENT ON FUNCTION bomi.reporting_require_source(text, uuid, text, text, uuid) IS
  'Proves one cited record exists at the report node and that the session actor can read it. An audit event is tenant scoped and requires audit.read. A caller-supplied id is not authority.';

CREATE OR REPLACE FUNCTION bomi.ai_require_source(
  expected_scope_type text,
  expected_scope_id uuid,
  source_module text,
  source_kind text,
  source_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  found_scope_type text;
  found_scope_id uuid;
BEGIN
  IF pg_catalog.pg_trigger_depth() < 1 THEN
    RAISE EXCEPTION 'an analysis source is checked by its record' USING ERRCODE = '42501';
  END IF;

  found_scope_type := NULL;
  found_scope_id := NULL;
  IF source_module = 'finance' AND source_kind = 'finance_journal' THEN
    SELECT journal.scope_type, journal.scope_id INTO found_scope_type, found_scope_id
    FROM public.finance_journals AS journal
    WHERE journal.tenant_id = bomi.current_tenant_id() AND journal.id = source_id;
  ELSIF source_module = 'finance' AND source_kind = 'finance_invoice' THEN
    SELECT invoice.scope_type, invoice.scope_id INTO found_scope_type, found_scope_id
    FROM public.finance_invoices AS invoice
    WHERE invoice.tenant_id = bomi.current_tenant_id() AND invoice.id = source_id;
  ELSIF source_module = 'finance' AND source_kind = 'finance_payment' THEN
    SELECT payment.scope_type, payment.scope_id INTO found_scope_type, found_scope_id
    FROM public.finance_payments AS payment
    WHERE payment.tenant_id = bomi.current_tenant_id() AND payment.id = source_id;
  ELSIF source_module = 'finance' AND source_kind = 'finance_budget' THEN
    SELECT budget.scope_type, budget.scope_id INTO found_scope_type, found_scope_id
    FROM public.finance_budgets AS budget
    WHERE budget.tenant_id = bomi.current_tenant_id() AND budget.id = source_id;
  ELSIF source_module = 'finance' AND source_kind = 'finance_commitment' THEN
    SELECT commitment.scope_type, commitment.scope_id INTO found_scope_type, found_scope_id
    FROM public.finance_commitments AS commitment
    WHERE commitment.tenant_id = bomi.current_tenant_id() AND commitment.id = source_id;
  ELSIF source_module = 'procurement' AND source_kind = 'procurement_order' THEN
    SELECT purchase_order.scope_type, purchase_order.scope_id INTO found_scope_type, found_scope_id
    FROM public.procurement_orders AS purchase_order
    WHERE purchase_order.tenant_id = bomi.current_tenant_id() AND purchase_order.id = source_id;
  ELSIF source_module = 'procurement' AND source_kind = 'procurement_requisition' THEN
    SELECT requisition.scope_type, requisition.scope_id INTO found_scope_type, found_scope_id
    FROM public.procurement_requisitions AS requisition
    WHERE requisition.tenant_id = bomi.current_tenant_id() AND requisition.id = source_id;
  ELSIF source_module = 'procurement' AND source_kind = 'procurement_receipt' THEN
    SELECT receipt.scope_type, receipt.scope_id INTO found_scope_type, found_scope_id
    FROM public.procurement_receipts AS receipt
    WHERE receipt.tenant_id = bomi.current_tenant_id() AND receipt.id = source_id;
  ELSIF source_module = 'inventory' AND source_kind = 'inventory_movement' THEN
    SELECT movement.scope_type, movement.scope_id INTO found_scope_type, found_scope_id
    FROM public.inventory_movements AS movement
    WHERE movement.tenant_id = bomi.current_tenant_id() AND movement.id = source_id;
  ELSIF source_module = 'inventory' AND source_kind = 'inventory_count' THEN
    SELECT counted.scope_type, counted.scope_id INTO found_scope_type, found_scope_id
    FROM public.inventory_counts AS counted
    WHERE counted.tenant_id = bomi.current_tenant_id() AND counted.id = source_id;
  ELSIF source_module = 'inventory' AND source_kind = 'inventory_item' THEN
    SELECT item.scope_type, item.scope_id INTO found_scope_type, found_scope_id
    FROM public.inventory_items AS item
    WHERE item.tenant_id = bomi.current_tenant_id() AND item.id = source_id;
  ELSIF source_module = 'asset' AND source_kind = 'asset' THEN
    SELECT asset.scope_type, asset.scope_id INTO found_scope_type, found_scope_id
    FROM public.assets AS asset
    WHERE asset.tenant_id = bomi.current_tenant_id() AND asset.id = source_id;
  ELSIF source_module = 'food_and_beverage' AND source_kind = 'fb_production_batch' THEN
    SELECT batch.scope_type, batch.scope_id INTO found_scope_type, found_scope_id
    FROM public.fb_production_batches AS batch
    WHERE batch.tenant_id = bomi.current_tenant_id() AND batch.id = source_id;
  ELSIF source_module = 'food_and_beverage' AND source_kind = 'fb_service_order' THEN
    SELECT service_order.scope_type, service_order.scope_id INTO found_scope_type, found_scope_id
    FROM public.fb_service_orders AS service_order
    WHERE service_order.tenant_id = bomi.current_tenant_id() AND service_order.id = source_id;
  ELSIF source_module = 'food_and_beverage' AND source_kind = 'fb_waste_record' THEN
    SELECT waste.scope_type, waste.scope_id INTO found_scope_type, found_scope_id
    FROM public.fb_waste_records AS waste
    WHERE waste.tenant_id = bomi.current_tenant_id() AND waste.id = source_id;
  ELSIF source_module = 'food_and_beverage' AND source_kind = 'fb_product' THEN
    SELECT product.scope_type, product.scope_id INTO found_scope_type, found_scope_id
    FROM public.fb_products AS product
    WHERE product.tenant_id = bomi.current_tenant_id() AND product.id = source_id;
  ELSIF source_module = 'workforce' AND source_kind = 'department' THEN
    SELECT department.scope_type, department.scope_id INTO found_scope_type, found_scope_id
    FROM public.departments AS department
    WHERE department.tenant_id = bomi.current_tenant_id() AND department.id = source_id;
  ELSIF source_module = 'workforce' AND source_kind = 'employment' THEN
    SELECT employment.scope_type, employment.scope_id INTO found_scope_type, found_scope_id
    FROM public.employments AS employment
    WHERE employment.tenant_id = bomi.current_tenant_id() AND employment.id = source_id;
  ELSIF source_module = 'workforce' AND source_kind = 'assignment' THEN
    SELECT assignment.scope_type, assignment.scope_id INTO found_scope_type, found_scope_id
    FROM public.assignments AS assignment
    WHERE assignment.tenant_id = bomi.current_tenant_id() AND assignment.id = source_id;
  ELSIF source_module = 'workflow' AND source_kind = 'workflow_task' THEN
    SELECT task.scope_type, task.scope_id INTO found_scope_type, found_scope_id
    FROM public.workflow_tasks AS task
    WHERE task.tenant_id = bomi.current_tenant_id() AND task.id = source_id;
  ELSIF source_module = 'evidence' AND source_kind = 'evidence_object' THEN
    SELECT original.scope_type, original.scope_id INTO found_scope_type, found_scope_id
    FROM public.evidence_objects AS original
    WHERE original.tenant_id = bomi.current_tenant_id() AND original.id = source_id;
  ELSIF source_module = 'audit' AND source_kind = 'audit_event' THEN
    SELECT 'tenant'::text, NULL::uuid INTO found_scope_type, found_scope_id
    FROM public.audit_events AS audit_event
    WHERE audit_event.tenant_id = bomi.current_tenant_id() AND audit_event.id = source_id;
  ELSIF source_module = 'reporting' AND source_kind = 'operational_exception' THEN
    SELECT exception_row.scope_type, exception_row.scope_id INTO found_scope_type, found_scope_id
    FROM public.operational_exceptions AS exception_row
    WHERE exception_row.tenant_id = bomi.current_tenant_id() AND exception_row.id = source_id;
  ELSIF source_module = 'hospitality' AND source_kind = 'hospitality_room' THEN
    SELECT room.scope_type, room.scope_id INTO found_scope_type, found_scope_id
    FROM public.hospitality_rooms AS room
    WHERE room.tenant_id = bomi.current_tenant_id() AND room.id = source_id;
  ELSIF source_module = 'hospitality' AND source_kind = 'hospitality_reservation' THEN
    SELECT reservation.scope_type, reservation.scope_id INTO found_scope_type, found_scope_id
    FROM public.hospitality_reservations AS reservation
    WHERE reservation.tenant_id = bomi.current_tenant_id() AND reservation.id = source_id;
  ELSIF source_module = 'hospitality' AND source_kind = 'hospitality_stay' THEN
    SELECT stay.scope_type, stay.scope_id INTO found_scope_type, found_scope_id
    FROM public.hospitality_stays AS stay
    WHERE stay.tenant_id = bomi.current_tenant_id() AND stay.id = source_id;
  ELSIF source_module = 'hospitality' AND source_kind = 'hospitality_maintenance' THEN
    SELECT maintenance.scope_type, maintenance.scope_id INTO found_scope_type, found_scope_id
    FROM public.hospitality_maintenance AS maintenance
    WHERE maintenance.tenant_id = bomi.current_tenant_id() AND maintenance.id = source_id;
  ELSIF source_module = 'construction' AND source_kind = 'construction_project' THEN
    SELECT project.scope_type, project.scope_id INTO found_scope_type, found_scope_id
    FROM public.construction_projects AS project
    WHERE project.tenant_id = bomi.current_tenant_id() AND project.id = source_id;
  ELSIF source_module = 'construction' AND source_kind = 'construction_site' THEN
    SELECT site.scope_type, site.scope_id INTO found_scope_type, found_scope_id
    FROM public.construction_sites AS site
    WHERE site.tenant_id = bomi.current_tenant_id() AND site.id = source_id;
  ELSIF source_module = 'construction' AND source_kind = 'construction_work_package' THEN
    SELECT package.scope_type, package.scope_id INTO found_scope_type, found_scope_id
    FROM public.construction_work_packages AS package
    WHERE package.tenant_id = bomi.current_tenant_id() AND package.id = source_id;
  ELSIF source_module = 'construction' AND source_kind = 'construction_activity' THEN
    SELECT activity.scope_type, activity.scope_id INTO found_scope_type, found_scope_id
    FROM public.construction_activities AS activity
    WHERE activity.tenant_id = bomi.current_tenant_id() AND activity.id = source_id;
  ELSIF source_module = 'construction' AND source_kind = 'construction_progress_report' THEN
    SELECT report.scope_type, report.scope_id INTO found_scope_type, found_scope_id
    FROM public.construction_progress_reports AS report
    WHERE report.tenant_id = bomi.current_tenant_id() AND report.id = source_id;
  ELSIF source_module = 'construction' AND source_kind = 'construction_progress_verification' THEN
    SELECT verification.scope_type, verification.scope_id INTO found_scope_type, found_scope_id
    FROM public.construction_progress_verifications AS verification
    WHERE verification.tenant_id = bomi.current_tenant_id() AND verification.id = source_id;
  ELSIF source_module = 'construction' AND source_kind = 'construction_delay' THEN
    SELECT delay.scope_type, delay.scope_id INTO found_scope_type, found_scope_id
    FROM public.construction_delays AS delay
    WHERE delay.tenant_id = bomi.current_tenant_id() AND delay.id = source_id;
  ELSE
    RAISE EXCEPTION 'an analysis source is not recognised' USING ERRCODE = '23514';
  END IF;

  IF NOT FOUND OR found_scope_type IS NULL THEN
    RAISE EXCEPTION 'an analysis source is not at this node' USING ERRCODE = '23514';
  END IF;
  IF found_scope_type = 'tenant' THEN
    IF NOT bomi.current_actor_holds_catalogue_permission('audit.read', 'tenant', NULL) THEN
      RAISE EXCEPTION 'ai access is not granted' USING ERRCODE = '42501';
    END IF;
    RETURN;
  END IF;
  IF found_scope_type IS DISTINCT FROM expected_scope_type
     OR found_scope_id IS DISTINCT FROM expected_scope_id
  THEN
    RAISE EXCEPTION 'an analysis source is not at this node' USING ERRCODE = '23514';
  END IF;
  IF source_module = 'finance' THEN
    IF NOT bomi.current_actor_holds_finance_permission('finance.read', found_scope_type, found_scope_id) THEN
      RAISE EXCEPTION 'ai access is not granted' USING ERRCODE = '42501';
    END IF;
  ELSIF source_module = 'procurement' THEN
    IF NOT bomi.current_actor_holds_supply_permission('procurement.read', found_scope_type, found_scope_id) THEN
      RAISE EXCEPTION 'ai access is not granted' USING ERRCODE = '42501';
    END IF;
  ELSIF source_module = 'inventory' THEN
    IF NOT bomi.current_actor_holds_supply_permission('inventory.read', found_scope_type, found_scope_id) THEN
      RAISE EXCEPTION 'ai access is not granted' USING ERRCODE = '42501';
    END IF;
  ELSIF source_module = 'asset' THEN
    IF NOT bomi.current_actor_holds_supply_permission('asset.read', found_scope_type, found_scope_id) THEN
      RAISE EXCEPTION 'ai access is not granted' USING ERRCODE = '42501';
    END IF;
  ELSIF source_module = 'food_and_beverage' THEN
    IF NOT bomi.current_actor_holds_fb_permission('food_and_beverage.read', found_scope_type, found_scope_id) THEN
      RAISE EXCEPTION 'ai access is not granted' USING ERRCODE = '42501';
    END IF;
  ELSIF source_module = 'workforce' THEN
    IF NOT bomi.current_actor_holds_workforce_permission('workforce.read', found_scope_type, found_scope_id) THEN
      RAISE EXCEPTION 'ai access is not granted' USING ERRCODE = '42501';
    END IF;
  ELSIF source_module = 'workflow' THEN
    IF NOT bomi.current_actor_holds_workflow_permission('workflow.read', found_scope_type, found_scope_id) THEN
      RAISE EXCEPTION 'ai access is not granted' USING ERRCODE = '42501';
    END IF;
  ELSIF source_module = 'evidence' THEN
    IF NOT bomi.current_actor_holds_catalogue_permission('evidence.read', found_scope_type, found_scope_id) THEN
      RAISE EXCEPTION 'ai access is not granted' USING ERRCODE = '42501';
    END IF;
  ELSIF source_module = 'reporting' THEN
    IF NOT bomi.current_actor_holds_reporting_permission('reporting.read', found_scope_type, found_scope_id) THEN
      RAISE EXCEPTION 'ai access is not granted' USING ERRCODE = '42501';
    END IF;
  ELSIF source_module = 'hospitality' THEN
    IF NOT bomi.current_actor_holds_hospitality_permission('hospitality.read', found_scope_type, found_scope_id) THEN
      RAISE EXCEPTION 'ai access is not granted' USING ERRCODE = '42501';
    END IF;
  ELSIF source_module = 'construction' THEN
    IF NOT bomi.current_actor_holds_construction_permission('construction.read', found_scope_type, found_scope_id) THEN
      RAISE EXCEPTION 'ai access is not granted' USING ERRCODE = '42501';
    END IF;
  ELSE
    RAISE EXCEPTION 'an analysis source is not recognised' USING ERRCODE = '23514';
  END IF;
END
$$;

COMMENT ON FUNCTION bomi.ai_require_source(text, uuid, text, text, uuid) IS
  'Proves one cited record exists at the analysis node and that the session actor can read it. A caller-supplied id is not authority.';

COMMENT ON TABLE management_report_sources IS
  'One cited record. A construction project, site, work package, activity, progress report, progress verification, or delay row can be cited.';

COMMENT ON TABLE ai_analysis_sources IS
  'One cited record. A construction project, site, work package, activity, progress report, progress verification, or delay row can be cited.';

REVOKE ALL ON FUNCTION bomi.current_actor_holds_construction_permission(text, text, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.construction_reference(text, uuid) FROM PUBLIC, bomi_app;
REVOKE ALL ON FUNCTION bomi.construction_decision(uuid) FROM PUBLIC, bomi_app;
REVOKE ALL ON FUNCTION bomi.reject_invalid_construction_permission() FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.enforce_construction_write() FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.enforce_construction_references() FROM PUBLIC, bomi_app;
REVOKE ALL ON FUNCTION bomi.enforce_construction_project_authorisation() FROM PUBLIC, bomi_app;
REVOKE ALL ON FUNCTION bomi.enforce_construction_wbs_node() FROM PUBLIC, bomi_app;
REVOKE ALL ON FUNCTION bomi.enforce_construction_dependency() FROM PUBLIC, bomi_app;
REVOKE ALL ON FUNCTION bomi.enforce_construction_scope_version() FROM PUBLIC, bomi_app;
REVOKE ALL ON FUNCTION bomi.enforce_construction_baseline() FROM PUBLIC, bomi_app;
REVOKE ALL ON FUNCTION bomi.enforce_construction_schedule_entry() FROM PUBLIC, bomi_app;
REVOKE ALL ON FUNCTION bomi.enforce_construction_progress_verification() FROM PUBLIC, bomi_app;
REVOKE ALL ON FUNCTION bomi.record_construction_progress(uuid, date, numeric, numeric, text, uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.verify_construction_progress(uuid, text, numeric, numeric, uuid, text) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION bomi.current_actor_holds_construction_permission(text, text, uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.reject_invalid_construction_permission() TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.enforce_construction_write() TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.record_construction_progress(uuid, date, numeric, numeric, text, uuid, text) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.verify_construction_progress(uuid, text, numeric, numeric, uuid, text) TO bomi_app;

CREATE TRIGGER construction_projects_enforce BEFORE INSERT OR UPDATE OR DELETE ON construction_projects
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_write();
CREATE TRIGGER construction_projects_owner BEFORE INSERT ON construction_projects
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER construction_projects_references BEFORE INSERT ON construction_projects
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_references();
CREATE TRIGGER construction_projects_scope BEFORE INSERT ON construction_projects
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER construction_projects_audit AFTER INSERT OR UPDATE ON construction_projects
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER construction_project_authorisations_enforce BEFORE INSERT OR UPDATE OR DELETE ON construction_project_authorisations
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_write();
CREATE TRIGGER construction_project_authorisations_owner BEFORE INSERT ON construction_project_authorisations
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER construction_project_authorisations_references BEFORE INSERT ON construction_project_authorisations
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_references();
CREATE TRIGGER construction_project_authorisations_scope BEFORE INSERT ON construction_project_authorisations
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER construction_project_authorisations_validate BEFORE INSERT ON construction_project_authorisations
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_project_authorisation();
CREATE TRIGGER construction_project_authorisations_audit AFTER INSERT OR UPDATE ON construction_project_authorisations
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER construction_scope_versions_enforce BEFORE INSERT OR UPDATE OR DELETE ON construction_scope_versions
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_write();
CREATE TRIGGER construction_scope_versions_owner BEFORE INSERT ON construction_scope_versions
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER construction_scope_versions_references BEFORE INSERT ON construction_scope_versions
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_references();
CREATE TRIGGER construction_scope_versions_scope BEFORE INSERT ON construction_scope_versions
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER construction_scope_versions_validate BEFORE INSERT ON construction_scope_versions
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_scope_version();
CREATE TRIGGER construction_scope_versions_audit AFTER INSERT OR UPDATE ON construction_scope_versions
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER construction_sites_enforce BEFORE INSERT OR UPDATE OR DELETE ON construction_sites
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_write();
CREATE TRIGGER construction_sites_owner BEFORE INSERT ON construction_sites
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER construction_sites_references BEFORE INSERT ON construction_sites
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_references();
CREATE TRIGGER construction_sites_scope BEFORE INSERT ON construction_sites
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER construction_sites_audit AFTER INSERT OR UPDATE ON construction_sites
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER construction_wbs_nodes_enforce BEFORE INSERT OR UPDATE OR DELETE ON construction_wbs_nodes
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_write();
CREATE TRIGGER construction_wbs_nodes_owner BEFORE INSERT ON construction_wbs_nodes
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER construction_wbs_nodes_references BEFORE INSERT ON construction_wbs_nodes
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_references();
CREATE TRIGGER construction_wbs_nodes_scope BEFORE INSERT ON construction_wbs_nodes
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER construction_wbs_nodes_validate BEFORE INSERT ON construction_wbs_nodes
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_wbs_node();
CREATE TRIGGER construction_wbs_nodes_audit AFTER INSERT OR UPDATE ON construction_wbs_nodes
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER construction_work_packages_enforce BEFORE INSERT OR UPDATE OR DELETE ON construction_work_packages
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_write();
CREATE TRIGGER construction_work_packages_owner BEFORE INSERT ON construction_work_packages
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER construction_work_packages_references BEFORE INSERT ON construction_work_packages
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_references();
CREATE TRIGGER construction_work_packages_scope BEFORE INSERT ON construction_work_packages
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER construction_work_packages_audit AFTER INSERT OR UPDATE ON construction_work_packages
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER construction_activities_enforce BEFORE INSERT OR UPDATE OR DELETE ON construction_activities
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_write();
CREATE TRIGGER construction_activities_owner BEFORE INSERT ON construction_activities
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER construction_activities_references BEFORE INSERT ON construction_activities
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_references();
CREATE TRIGGER construction_activities_scope BEFORE INSERT ON construction_activities
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER construction_activities_audit AFTER INSERT OR UPDATE ON construction_activities
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER construction_activity_dependencies_enforce BEFORE INSERT OR UPDATE OR DELETE ON construction_activity_dependencies
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_write();
CREATE TRIGGER construction_activity_dependencies_owner BEFORE INSERT ON construction_activity_dependencies
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER construction_activity_dependencies_references BEFORE INSERT ON construction_activity_dependencies
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_references();
CREATE TRIGGER construction_activity_dependencies_scope BEFORE INSERT ON construction_activity_dependencies
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER construction_activity_dependencies_validate BEFORE INSERT ON construction_activity_dependencies
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_dependency();
CREATE TRIGGER construction_activity_dependencies_audit AFTER INSERT OR UPDATE ON construction_activity_dependencies
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER construction_schedule_baselines_enforce BEFORE INSERT OR UPDATE OR DELETE ON construction_schedule_baselines
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_write();
CREATE TRIGGER construction_schedule_baselines_owner BEFORE INSERT ON construction_schedule_baselines
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER construction_schedule_baselines_references BEFORE INSERT ON construction_schedule_baselines
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_references();
CREATE TRIGGER construction_schedule_baselines_scope BEFORE INSERT ON construction_schedule_baselines
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER construction_schedule_baselines_validate BEFORE INSERT ON construction_schedule_baselines
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_baseline();
CREATE TRIGGER construction_schedule_baselines_audit AFTER INSERT OR UPDATE ON construction_schedule_baselines
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER construction_schedule_entries_enforce BEFORE INSERT OR UPDATE OR DELETE ON construction_schedule_entries
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_write();
CREATE TRIGGER construction_schedule_entries_owner BEFORE INSERT ON construction_schedule_entries
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER construction_schedule_entries_references BEFORE INSERT ON construction_schedule_entries
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_references();
CREATE TRIGGER construction_schedule_entries_scope BEFORE INSERT ON construction_schedule_entries
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER construction_schedule_entries_validate BEFORE INSERT ON construction_schedule_entries
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_schedule_entry();
CREATE TRIGGER construction_schedule_entries_audit AFTER INSERT OR UPDATE ON construction_schedule_entries
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER construction_progress_reports_enforce BEFORE INSERT OR UPDATE OR DELETE ON construction_progress_reports
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_write();
CREATE TRIGGER construction_progress_reports_owner BEFORE INSERT ON construction_progress_reports
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER construction_progress_reports_references BEFORE INSERT ON construction_progress_reports
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_references();
CREATE TRIGGER construction_progress_reports_scope BEFORE INSERT ON construction_progress_reports
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER construction_progress_reports_audit AFTER INSERT OR UPDATE ON construction_progress_reports
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER construction_progress_verifications_enforce BEFORE INSERT OR UPDATE OR DELETE ON construction_progress_verifications
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_write();
CREATE TRIGGER construction_progress_verifications_owner BEFORE INSERT ON construction_progress_verifications
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER construction_progress_verifications_references BEFORE INSERT ON construction_progress_verifications
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_references();
CREATE TRIGGER construction_progress_verifications_scope BEFORE INSERT ON construction_progress_verifications
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER construction_progress_verifications_validate BEFORE INSERT ON construction_progress_verifications
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_progress_verification();
CREATE TRIGGER construction_progress_verifications_audit AFTER INSERT OR UPDATE ON construction_progress_verifications
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER construction_delays_enforce BEFORE INSERT OR UPDATE OR DELETE ON construction_delays
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_write();
CREATE TRIGGER construction_delays_owner BEFORE INSERT ON construction_delays
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER construction_delays_references BEFORE INSERT ON construction_delays
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_construction_references();
CREATE TRIGGER construction_delays_scope BEFORE INSERT ON construction_delays
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER construction_delays_audit AFTER INSERT OR UPDATE ON construction_delays
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER construction_permission_grants_administer BEFORE INSERT OR UPDATE ON construction_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_grant_administration();
CREATE TRIGGER construction_permission_grants_owner BEFORE INSERT OR UPDATE ON construction_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER construction_permission_grants_scope BEFORE INSERT OR UPDATE ON construction_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER construction_permission_grants_permission BEFORE INSERT OR UPDATE ON construction_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_invalid_construction_permission();
CREATE TRIGGER construction_permission_grants_audit AFTER INSERT OR UPDATE ON construction_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();
