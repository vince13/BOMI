-- BOMI-IMPL-005 workflow, decisions, escalation, delegation, and separation of duties.
-- A decision is a separate row. Escalation does not decide the task.
-- authority_limits.enforcement stays not_enforced. This file does not change that column.
-- This file does not create a second audit or evidence store.

INSERT INTO permissions (id, code, name, duty_scope, description) VALUES
  ('11111111-1111-4111-8111-111111111116', 'workflow.read', 'Read workflow', 'shared', 'Read tasks, decisions, escalations, and delegations at one organisational node.'),
  ('11111111-1111-4111-8111-111111111117', 'workflow.submit', 'Submit workflow', 'shared', 'Submit a task at one organisational node.'),
  ('11111111-1111-4111-8111-111111111118', 'workflow.approve', 'Decide workflow', 'shared', 'Record an explicit decision on a submitted task at one organisational node.'),
  ('11111111-1111-4111-8111-111111111119', 'workflow.escalate', 'Escalate workflow', 'shared', 'Name who should act next. Escalation does not decide the task.'),
  ('11111111-1111-4111-8111-111111111120', 'workflow.delegate', 'Delegate workflow', 'shared', 'Record that one person may be named for a duty at one node. Delegation does not decide a task.');

CREATE TABLE workflow_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  title text NOT NULL,
  status text NOT NULL CHECK (status IN ('submitted', 'approved', 'rejected')),
  submitted_by uuid NOT NULL REFERENCES user_accounts (id),
  assignee_user_account_id uuid REFERENCES user_accounts (id),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id)
);

COMMENT ON TABLE workflow_tasks IS
  'One task at one organisational node. Status changes only through a decision or stays put during escalation.';

CREATE TABLE workflow_decisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  task_id uuid NOT NULL,
  decision text NOT NULL CHECK (decision IN ('approved', 'rejected')),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, task_id) REFERENCES workflow_tasks (tenant_id, id)
);

COMMENT ON TABLE workflow_decisions IS
  'An explicit decision by the session actor. The submitter cannot decide their own task.';

CREATE TABLE workflow_escalations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  task_id uuid NOT NULL,
  assignee_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, task_id) REFERENCES workflow_tasks (tenant_id, id)
);

COMMENT ON TABLE workflow_escalations IS
  'Names the next actor. It does not approve or reject the task.';

CREATE TABLE workflow_delegations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  delegate_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  principal_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  permission_id uuid NOT NULL REFERENCES permissions (id),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  status text NOT NULL CHECK (status IN ('active', 'revoked')),
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (delegate_user_account_id <> principal_user_account_id)
);

COMMENT ON TABLE workflow_delegations IS
  'Records a delegation at one node. It does not copy the duty into a grant and does not decide a task.';

CREATE TABLE workflow_permission_grants (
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

COMMENT ON TABLE workflow_permission_grants IS
  'One workflow permission for one actor at one exact node. A node does not cover its children.';

CREATE UNIQUE INDEX workflow_permission_grants_one_active
  ON workflow_permission_grants (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id)
  WHERE status = 'active';

CREATE INDEX workflow_tasks_tenant_idx ON workflow_tasks (tenant_id, scope_id);
CREATE INDEX workflow_decisions_tenant_idx ON workflow_decisions (tenant_id, task_id);
CREATE INDEX workflow_escalations_tenant_idx ON workflow_escalations (tenant_id, task_id);
CREATE INDEX workflow_delegations_tenant_idx ON workflow_delegations (tenant_id, delegate_user_account_id);
CREATE INDEX workflow_permission_grants_tenant_idx ON workflow_permission_grants (tenant_id, actor_user_account_id);

CREATE OR REPLACE FUNCTION bomi.current_actor_holds_workflow_permission(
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
    FROM public.workflow_permission_grants AS access_grant
    JOIN public.permissions AS permission ON permission.id = access_grant.permission_id
    WHERE access_grant.tenant_id = bomi.current_tenant_id()
      AND access_grant.actor_user_account_id = bomi.current_user_account_id()
      AND permission.code = current_actor_holds_workflow_permission.permission_code
      AND access_grant.scope_type = current_actor_holds_workflow_permission.scope_type
      AND access_grant.scope_id = current_actor_holds_workflow_permission.scope_id
      AND access_grant.status = 'active'
  )
$$;

CREATE OR REPLACE FUNCTION bomi.workflow_task_state(target_tenant uuid, task_id uuid)
RETURNS TABLE (status text, submitted_by uuid, scope_type text, scope_id uuid)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
BEGIN
  IF pg_catalog.pg_trigger_depth() < 1 THEN
    RAISE EXCEPTION 'workflow task state is read by the change trigger' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  SELECT task.status, task.submitted_by, task.scope_type, task.scope_id
  FROM public.workflow_tasks AS task
  WHERE task.tenant_id = target_tenant
    AND task.id = workflow_task_state.task_id
    AND task.tenant_id = bomi.current_tenant_id();
END
$$;

CREATE OR REPLACE FUNCTION bomi.effect_workflow_task_change(
  target_tenant uuid,
  task_id uuid,
  next_status text,
  next_assignee uuid,
  change_assignee boolean
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
BEGIN
  IF pg_catalog.pg_trigger_depth() < 1 THEN
    RAISE EXCEPTION 'a workflow task is changed by its trigger' USING ERRCODE = '42501';
  END IF;
  IF change_assignee THEN
    UPDATE public.workflow_tasks AS task
    SET assignee_user_account_id = next_assignee,
        updated_at = pg_catalog.now()
    WHERE task.id = effect_workflow_task_change.task_id
      AND task.tenant_id = target_tenant
      AND task.tenant_id = bomi.current_tenant_id()
      AND task.status = 'submitted';
  ELSE
    UPDATE public.workflow_tasks AS task
    SET status = next_status,
        updated_at = pg_catalog.now()
    WHERE task.id = effect_workflow_task_change.task_id
      AND task.tenant_id = target_tenant
      AND task.tenant_id = bomi.current_tenant_id()
      AND task.status = 'submitted';
  END IF;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'workflow task cannot be changed' USING ERRCODE = '42501';
  END IF;
END
$$;

CREATE OR REPLACE FUNCTION bomi.reject_conflicting_duty()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  IF TG_TABLE_NAME = 'role_permissions' THEN
    IF NEW.status = 'active' AND EXISTS (
      SELECT 1
      FROM public.role_permissions AS held
      JOIN public.permission_conflicts AS conflict
        ON (
          conflict.permission_id = NEW.permission_id
          AND conflict.conflicts_with_permission_id = held.permission_id
        ) OR (
          conflict.permission_id = held.permission_id
          AND conflict.conflicts_with_permission_id = NEW.permission_id
        )
      WHERE held.tenant_id = NEW.tenant_id
        AND held.role_id = NEW.role_id
        AND held.status = 'active'
        AND held.id IS DISTINCT FROM NEW.id
    ) THEN
      RAISE EXCEPTION 'conflicting duties cannot be held together' USING ERRCODE = '23514';
    END IF;
  END IF;
  IF TG_TABLE_NAME = 'workflow_delegations' THEN
    IF NEW.status = 'active' AND EXISTS (
      SELECT 1
      FROM public.workflow_delegations AS held
      JOIN public.permission_conflicts AS conflict
        ON (
          conflict.permission_id = NEW.permission_id
          AND conflict.conflicts_with_permission_id = held.permission_id
        ) OR (
          conflict.permission_id = held.permission_id
          AND conflict.conflicts_with_permission_id = NEW.permission_id
        )
      WHERE held.tenant_id = NEW.tenant_id
        AND held.delegate_user_account_id = NEW.delegate_user_account_id
        AND held.scope_type = NEW.scope_type
        AND held.scope_id = NEW.scope_id
        AND held.status = 'active'
        AND held.id IS DISTINCT FROM NEW.id
    ) THEN
      RAISE EXCEPTION 'conflicting duties cannot be held together' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION bomi.reject_invalid_workflow_permission()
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
    'workflow.read',
    'workflow.submit',
    'workflow.approve',
    'workflow.escalate',
    'workflow.delegate'
  ) THEN
    RAISE EXCEPTION 'permission is outside workflow access' USING ERRCODE = '23514';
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
      RAISE EXCEPTION 'a workflow permission grant cannot be widened' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION bomi.enforce_workflow_write()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
DECLARE
  required_permission text;
  task_status text;
  task_submitted_by uuid;
  task_scope_type text;
  task_scope_id uuid;
  task_visible boolean;
BEGIN
  IF TG_OP = 'INSERT' AND CURRENT_USER = 'bomi_app' THEN
    NEW.tenant_id := bomi.current_tenant_id();
    NEW.owner_user_account_id := bomi.current_user_account_id();
    IF TG_TABLE_NAME = 'workflow_tasks' THEN
      NEW.status := 'submitted';
      NEW.submitted_by := bomi.current_user_account_id();
      NEW.assignee_user_account_id := NULL;
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'workflow_tasks' THEN
    required_permission := 'workflow.submit';
  ELSIF TG_TABLE_NAME = 'workflow_decisions' THEN
    required_permission := 'workflow.approve';
  ELSIF TG_TABLE_NAME = 'workflow_escalations' THEN
    required_permission := 'workflow.escalate';
  ELSIF TG_TABLE_NAME = 'workflow_delegations' THEN
    required_permission := 'workflow.delegate';
  ELSE
    RAISE EXCEPTION 'workflow table is not recognised' USING ERRCODE = '23514';
  END IF;

  IF CURRENT_USER = 'bomi_app' THEN
    IF NOT bomi.organisation_scope_exists(NEW.tenant_id, NEW.scope_type, NEW.scope_id) THEN
      RAISE EXCEPTION 'organisation scope is not visible in this tenant' USING ERRCODE = '23514';
    END IF;
    IF NOT bomi.current_actor_holds_workflow_permission(required_permission, NEW.scope_type, NEW.scope_id) THEN
      RAISE EXCEPTION 'workflow access is not granted' USING ERRCODE = '42501';
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'workflow_decisions' OR TG_TABLE_NAME = 'workflow_escalations' THEN
    SELECT task.status, task.submitted_by, task.scope_type, task.scope_id
    INTO task_status, task_submitted_by, task_scope_type, task_scope_id
    FROM bomi.workflow_task_state(NEW.tenant_id, NEW.task_id) AS task;
    task_visible := FOUND
      AND bomi.current_actor_holds_workflow_permission('workflow.read', task_scope_type, task_scope_id);
    IF NOT FOUND THEN
      RAISE EXCEPTION 'workflow access is not granted' USING ERRCODE = '42501';
    END IF;
    IF TG_TABLE_NAME = 'workflow_decisions' THEN
      IF task_status IS DISTINCT FROM 'submitted'
         OR task_scope_type IS DISTINCT FROM NEW.scope_type
         OR task_scope_id IS DISTINCT FROM NEW.scope_id
         OR task_submitted_by = bomi.current_user_account_id()
      THEN
        IF NOT task_visible THEN
          RAISE EXCEPTION 'workflow access is not granted' USING ERRCODE = '42501';
        END IF;
        IF task_submitted_by = bomi.current_user_account_id() THEN
          RAISE EXCEPTION 'the submitter cannot decide the task' USING ERRCODE = '42501';
        END IF;
        RAISE EXCEPTION 'workflow task is not open for this node' USING ERRCODE = '42501';
      END IF;
    END IF;
    IF TG_TABLE_NAME = 'workflow_escalations' THEN
      IF task_status IS DISTINCT FROM 'submitted'
         OR task_scope_type IS DISTINCT FROM NEW.scope_type
         OR task_scope_id IS DISTINCT FROM NEW.scope_id
         OR NOT bomi.account_is_active_member(NEW.tenant_id, NEW.assignee_user_account_id)
      THEN
        IF NOT task_visible THEN
          RAISE EXCEPTION 'workflow access is not granted' USING ERRCODE = '42501';
        END IF;
        IF NOT bomi.account_is_active_member(NEW.tenant_id, NEW.assignee_user_account_id) THEN
          RAISE EXCEPTION 'escalation assignee is not an active member' USING ERRCODE = '23514';
        END IF;
        RAISE EXCEPTION 'workflow task is not open for this node' USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'workflow_delegations' THEN
    IF NOT bomi.account_is_active_member(NEW.tenant_id, NEW.delegate_user_account_id) THEN
      RAISE EXCEPTION 'delegate is not an active member' USING ERRCODE = '23514';
    END IF;
    IF TG_OP = 'UPDATE' THEN
      IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
         OR NEW.delegate_user_account_id IS DISTINCT FROM OLD.delegate_user_account_id
         OR NEW.principal_user_account_id IS DISTINCT FROM OLD.principal_user_account_id
         OR NEW.permission_id IS DISTINCT FROM OLD.permission_id
         OR NEW.scope_type IS DISTINCT FROM OLD.scope_type
         OR NEW.scope_id IS DISTINCT FROM OLD.scope_id
         OR NEW.owner_user_account_id IS DISTINCT FROM OLD.owner_user_account_id
         OR (OLD.status = 'revoked' AND NEW.status IS DISTINCT FROM 'revoked')
      THEN
        RAISE EXCEPTION 'a delegation cannot be widened' USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'workflow_decisions' AND TG_OP = 'INSERT' THEN
    PERFORM bomi.effect_workflow_task_change(NEW.tenant_id, NEW.task_id, NEW.decision, NULL, false);
  END IF;
  IF TG_TABLE_NAME = 'workflow_escalations' AND TG_OP = 'INSERT' THEN
    PERFORM bomi.effect_workflow_task_change(NEW.tenant_id, NEW.task_id, NULL, NEW.assignee_user_account_id, true);
  END IF;
  RETURN NEW;
END
$$;

REVOKE ALL ON FUNCTION bomi.current_actor_holds_workflow_permission(text, text, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.workflow_task_state(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.effect_workflow_task_change(uuid, uuid, text, uuid, boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.reject_conflicting_duty() FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.reject_invalid_workflow_permission() FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.enforce_workflow_write() FROM PUBLIC;

GRANT EXECUTE ON FUNCTION bomi.current_actor_holds_workflow_permission(text, text, uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.workflow_task_state(uuid, uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.effect_workflow_task_change(uuid, uuid, text, uuid, boolean) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.reject_conflicting_duty() TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.reject_invalid_workflow_permission() TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.enforce_workflow_write() TO bomi_app;

CREATE TRIGGER workflow_tasks_enforce BEFORE INSERT ON workflow_tasks
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_workflow_write();
CREATE TRIGGER workflow_tasks_owner BEFORE INSERT ON workflow_tasks
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER workflow_tasks_scope BEFORE INSERT ON workflow_tasks
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER workflow_tasks_audit AFTER INSERT OR UPDATE ON workflow_tasks
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER workflow_decisions_enforce BEFORE INSERT ON workflow_decisions
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_workflow_write();
CREATE TRIGGER workflow_decisions_owner BEFORE INSERT ON workflow_decisions
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER workflow_decisions_scope BEFORE INSERT ON workflow_decisions
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER workflow_decisions_audit AFTER INSERT ON workflow_decisions
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER workflow_escalations_enforce BEFORE INSERT ON workflow_escalations
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_workflow_write();
CREATE TRIGGER workflow_escalations_owner BEFORE INSERT ON workflow_escalations
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER workflow_escalations_scope BEFORE INSERT ON workflow_escalations
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER workflow_escalations_audit AFTER INSERT ON workflow_escalations
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER workflow_delegations_enforce BEFORE INSERT OR UPDATE ON workflow_delegations
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_workflow_write();
CREATE TRIGGER workflow_delegations_conflict BEFORE INSERT OR UPDATE ON workflow_delegations
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_conflicting_duty();
CREATE TRIGGER workflow_delegations_owner BEFORE INSERT OR UPDATE ON workflow_delegations
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER workflow_delegations_scope BEFORE INSERT OR UPDATE ON workflow_delegations
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER workflow_delegations_audit AFTER INSERT OR UPDATE ON workflow_delegations
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER workflow_permission_grants_owner BEFORE INSERT OR UPDATE ON workflow_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER workflow_permission_grants_scope BEFORE INSERT OR UPDATE ON workflow_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER workflow_permission_grants_permission BEFORE INSERT OR UPDATE ON workflow_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_invalid_workflow_permission();
CREATE TRIGGER workflow_permission_grants_audit AFTER INSERT OR UPDATE ON workflow_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER role_permissions_conflict BEFORE INSERT OR UPDATE ON role_permissions
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_conflicting_duty();
