-- BOMI-IMPL-004 workforce, departments, and teams.
-- Employment is not an organisational membership and not a login.
-- A grant at one node does not cover another node.
-- Changes are audited by the existing evidence-package trigger.
-- This file does not approve work and does not store an industry on a person.

INSERT INTO permissions (id, code, name, duty_scope, description) VALUES
  ('11111111-1111-4111-8111-111111111113', 'workforce.read', 'Read workforce', 'shared', 'Read workforce records at one organisational node.'),
  ('11111111-1111-4111-8111-111111111114', 'workforce.manage_structure', 'Manage workforce structure', 'shared', 'Maintain departments, teams, and positions at one organisational node.'),
  ('11111111-1111-4111-8111-111111111115', 'workforce.manage_employment', 'Manage employment', 'shared', 'Record a person, an employment, and an assignment at one organisational node.');

CREATE TABLE departments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  parent_department_id uuid,
  name text NOT NULL,
  status text NOT NULL CHECK (status IN ('active', 'archived')),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, parent_department_id) REFERENCES departments (tenant_id, id)
);

COMMENT ON TABLE departments IS
  'A department tree at one organisational node. It is not an employment record.';

CREATE TABLE teams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  department_id uuid NOT NULL,
  name text NOT NULL,
  status text NOT NULL CHECK (status IN ('active', 'archived')),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, department_id) REFERENCES departments (tenant_id, id)
);

COMMENT ON TABLE teams IS
  'A team belongs to one department and that department''s node. Membership is an assignment, not a login.';

CREATE TABLE positions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  department_id uuid,
  name text NOT NULL,
  responsibility text NOT NULL,
  status text NOT NULL CHECK (status IN ('active', 'archived')),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, department_id) REFERENCES departments (tenant_id, id)
);

COMMENT ON TABLE positions IS
  'A position names a responsibility. It does not approve work.';

CREATE TABLE workforce_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  legal_name text NOT NULL,
  user_account_id uuid REFERENCES user_accounts (id),
  status text NOT NULL CHECK (status IN ('active', 'archived')),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, user_account_id)
);

COMMENT ON TABLE workforce_members IS
  'A person. user_account_id is an optional login. It is not employment and not an organisational membership.';

CREATE TABLE employments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  workforce_member_id uuid NOT NULL,
  status text NOT NULL CHECK (status IN ('active', 'suspended', 'ended')),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  evidence_object_id uuid,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, workforce_member_id) REFERENCES workforce_members (tenant_id, id),
  FOREIGN KEY (tenant_id, evidence_object_id) REFERENCES evidence_objects (tenant_id, id)
);

COMMENT ON TABLE employments IS
  'An employment record. evidence_object_id points at an IMPL-006 original and does not copy its key or checksum.';

CREATE TABLE assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  employment_id uuid NOT NULL,
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  department_id uuid,
  team_id uuid,
  position_id uuid,
  status text NOT NULL CHECK (status IN ('active', 'ended')),
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (department_id IS NOT NULL OR team_id IS NOT NULL OR position_id IS NOT NULL),
  FOREIGN KEY (tenant_id, employment_id) REFERENCES employments (tenant_id, id),
  FOREIGN KEY (tenant_id, department_id) REFERENCES departments (tenant_id, id),
  FOREIGN KEY (tenant_id, team_id) REFERENCES teams (tenant_id, id),
  FOREIGN KEY (tenant_id, position_id) REFERENCES positions (tenant_id, id)
);

COMMENT ON TABLE assignments IS
  'Assigns one employment to one node and to a department, team, or position at that same node. A team assignment is team membership.';

CREATE TABLE workforce_permission_grants (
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

COMMENT ON TABLE workforce_permission_grants IS
  'One catalogue permission for one actor at one exact node. A node does not cover its children. This table does not approve work.';

CREATE UNIQUE INDEX workforce_permission_grants_one_active
  ON workforce_permission_grants (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id)
  WHERE status = 'active';

CREATE INDEX departments_tenant_idx ON departments (tenant_id, scope_id);
CREATE INDEX teams_tenant_idx ON teams (tenant_id, department_id);
CREATE INDEX positions_tenant_idx ON positions (tenant_id, scope_id);
CREATE INDEX workforce_members_tenant_idx ON workforce_members (tenant_id, scope_id);
CREATE INDEX employments_tenant_idx ON employments (tenant_id, workforce_member_id);
CREATE INDEX assignments_tenant_idx ON assignments (tenant_id, employment_id);
CREATE INDEX workforce_permission_grants_tenant_idx ON workforce_permission_grants (tenant_id, actor_user_account_id);

CREATE OR REPLACE FUNCTION bomi.current_actor_holds_workforce_permission(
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
    FROM public.workforce_permission_grants AS access_grant
    JOIN public.permissions AS permission ON permission.id = access_grant.permission_id
    WHERE access_grant.tenant_id = bomi.current_tenant_id()
      AND access_grant.actor_user_account_id = bomi.current_user_account_id()
      AND permission.code = current_actor_holds_workforce_permission.permission_code
      AND access_grant.scope_type = current_actor_holds_workforce_permission.scope_type
      AND access_grant.scope_id = current_actor_holds_workforce_permission.scope_id
      AND access_grant.status = 'active'
  )
$$;

CREATE OR REPLACE FUNCTION bomi.department_scope(target_tenant uuid, department_id uuid)
RETURNS TABLE (scope_type text, scope_id uuid)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT department.scope_type, department.scope_id
  FROM public.departments AS department
  WHERE department.tenant_id = target_tenant
    AND department.id = department_scope.department_id
    AND department.tenant_id = bomi.current_tenant_id()
$$;

CREATE OR REPLACE FUNCTION bomi.team_scope(target_tenant uuid, team_id uuid)
RETURNS TABLE (scope_type text, scope_id uuid)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT team.scope_type, team.scope_id
  FROM public.teams AS team
  WHERE team.tenant_id = target_tenant
    AND team.id = team_scope.team_id
    AND team.tenant_id = bomi.current_tenant_id()
$$;

CREATE OR REPLACE FUNCTION bomi.position_scope(target_tenant uuid, position_id uuid)
RETURNS TABLE (scope_type text, scope_id uuid)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT position.scope_type, position.scope_id
  FROM public.positions AS position
  WHERE position.tenant_id = target_tenant
    AND position.id = position_scope.position_id
    AND position.tenant_id = bomi.current_tenant_id()
$$;

CREATE OR REPLACE FUNCTION bomi.department_parent_is_safe(
  target_tenant uuid,
  department_id uuid,
  parent_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  seen uuid := parent_id;
  depth integer := 0;
BEGIN
  IF parent_id IS NULL THEN
    RETURN true;
  END IF;
  WHILE seen IS NOT NULL AND depth < 20 LOOP
    IF department_id IS NOT NULL AND seen = department_id THEN
      RETURN false;
    END IF;
    SELECT department.parent_department_id
    INTO seen
    FROM public.departments AS department
    WHERE department.id = seen
      AND department.tenant_id = target_tenant;
    IF NOT FOUND THEN
      RETURN false;
    END IF;
    depth := depth + 1;
  END LOOP;
  RETURN seen IS NULL;
END
$$;

CREATE OR REPLACE FUNCTION bomi.reject_invalid_workforce_permission()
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
  IF permission_code NOT IN ('workforce.read', 'workforce.manage_structure', 'workforce.manage_employment') THEN
    RAISE EXCEPTION 'permission is outside workforce access' USING ERRCODE = '23514';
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
      RAISE EXCEPTION 'a workforce permission grant cannot be widened' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION bomi.enforce_workforce_write()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
DECLARE
  required_permission text;
  parent_scope_type text;
  parent_scope_id uuid;
  linked_scope_type text;
  linked_scope_id uuid;
BEGIN
  IF TG_OP = 'INSERT' AND CURRENT_USER = 'bomi_app' THEN
    NEW.tenant_id := bomi.current_tenant_id();
    NEW.owner_user_account_id := bomi.current_user_account_id();
  END IF;
  IF TG_TABLE_NAME IN ('departments', 'positions') THEN
    required_permission := 'workforce.manage_structure';
  ELSIF TG_TABLE_NAME = 'teams' THEN
    required_permission := 'workforce.manage_structure';
    SELECT scope.scope_type, scope.scope_id
    INTO linked_scope_type, linked_scope_id
    FROM bomi.department_scope(NEW.tenant_id, NEW.department_id) AS scope;
    IF NOT FOUND
       OR NEW.scope_type IS DISTINCT FROM linked_scope_type
       OR NEW.scope_id IS DISTINCT FROM linked_scope_id
    THEN
      RAISE EXCEPTION 'workforce structure is not granted' USING ERRCODE = '42501';
    END IF;
  ELSIF TG_TABLE_NAME IN ('workforce_members', 'employments', 'assignments') THEN
    required_permission := 'workforce.manage_employment';
  ELSE
    RAISE EXCEPTION 'workforce table is not recognised' USING ERRCODE = '23514';
  END IF;
  IF TG_TABLE_NAME = 'departments' THEN
    IF NEW.parent_department_id IS NOT NULL THEN
      SELECT scope.scope_type, scope.scope_id
      INTO parent_scope_type, parent_scope_id
      FROM bomi.department_scope(NEW.tenant_id, NEW.parent_department_id) AS scope;
      IF NOT FOUND
         OR parent_scope_type IS DISTINCT FROM NEW.scope_type
         OR parent_scope_id IS DISTINCT FROM NEW.scope_id
         OR NOT bomi.department_parent_is_safe(NEW.tenant_id, NEW.id, NEW.parent_department_id)
      THEN
        RAISE EXCEPTION 'department hierarchy is invalid' USING ERRCODE = '23514';
      END IF;
    END IF;
  END IF;
  IF TG_TABLE_NAME = 'positions' THEN
    IF NEW.department_id IS NOT NULL THEN
      SELECT scope.scope_type, scope.scope_id
      INTO linked_scope_type, linked_scope_id
      FROM bomi.department_scope(NEW.tenant_id, NEW.department_id) AS scope;
      IF NOT FOUND
         OR linked_scope_type IS DISTINCT FROM NEW.scope_type
         OR linked_scope_id IS DISTINCT FROM NEW.scope_id
      THEN
        RAISE EXCEPTION 'workforce structure is not granted' USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;
  IF TG_TABLE_NAME = 'assignments' THEN
    IF NEW.department_id IS NOT NULL THEN
      SELECT scope.scope_type, scope.scope_id
      INTO linked_scope_type, linked_scope_id
      FROM bomi.department_scope(NEW.tenant_id, NEW.department_id) AS scope;
      IF NOT FOUND
         OR linked_scope_type IS DISTINCT FROM NEW.scope_type
         OR linked_scope_id IS DISTINCT FROM NEW.scope_id
      THEN
        RAISE EXCEPTION 'workforce assignment is outside its node' USING ERRCODE = '23514';
      END IF;
    END IF;
    IF NEW.team_id IS NOT NULL THEN
      SELECT scope.scope_type, scope.scope_id
      INTO linked_scope_type, linked_scope_id
      FROM bomi.team_scope(NEW.tenant_id, NEW.team_id) AS scope;
      IF NOT FOUND
         OR linked_scope_type IS DISTINCT FROM NEW.scope_type
         OR linked_scope_id IS DISTINCT FROM NEW.scope_id
      THEN
        RAISE EXCEPTION 'workforce assignment is outside its node' USING ERRCODE = '23514';
      END IF;
    END IF;
    IF NEW.position_id IS NOT NULL THEN
      SELECT scope.scope_type, scope.scope_id
      INTO linked_scope_type, linked_scope_id
      FROM bomi.position_scope(NEW.tenant_id, NEW.position_id) AS scope;
      IF NOT FOUND
         OR linked_scope_type IS DISTINCT FROM NEW.scope_type
         OR linked_scope_id IS DISTINCT FROM NEW.scope_id
      THEN
        RAISE EXCEPTION 'workforce assignment is outside its node' USING ERRCODE = '23514';
      END IF;
    END IF;
  END IF;
  IF TG_TABLE_NAME = 'workforce_members' THEN
    IF NEW.user_account_id IS NOT NULL THEN
      IF NOT bomi.account_is_active_member(NEW.tenant_id, NEW.user_account_id) THEN
        RAISE EXCEPTION 'linked login is not an active member of the tenant' USING ERRCODE = '23514';
      END IF;
    END IF;
  END IF;
  IF CURRENT_USER = 'bomi_app' THEN
    IF NOT bomi.organisation_scope_exists(NEW.tenant_id, NEW.scope_type, NEW.scope_id) THEN
      RAISE EXCEPTION 'organisation scope is not visible in this tenant' USING ERRCODE = '23514';
    END IF;
    IF NOT bomi.current_actor_holds_workforce_permission(required_permission, NEW.scope_type, NEW.scope_id) THEN
      RAISE EXCEPTION 'workforce access is not granted' USING ERRCODE = '42501';
    END IF;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
       OR NEW.scope_type IS DISTINCT FROM OLD.scope_type
       OR NEW.scope_id IS DISTINCT FROM OLD.scope_id
       OR NEW.owner_user_account_id IS DISTINCT FROM OLD.owner_user_account_id
    THEN
      RAISE EXCEPTION 'a workforce record cannot be moved' USING ERRCODE = '42501';
    END IF;
    IF TG_TABLE_NAME = 'workforce_members' THEN
      IF NEW.user_account_id IS DISTINCT FROM OLD.user_account_id AND OLD.user_account_id IS NOT NULL THEN
        RAISE EXCEPTION 'a workforce record cannot be moved' USING ERRCODE = '42501';
      END IF;
    END IF;
    IF TG_TABLE_NAME = 'employments' THEN
      IF NEW.workforce_member_id IS DISTINCT FROM OLD.workforce_member_id THEN
        RAISE EXCEPTION 'a workforce record cannot be moved' USING ERRCODE = '42501';
      END IF;
    END IF;
    IF TG_TABLE_NAME = 'assignments' THEN
      IF NEW.employment_id IS DISTINCT FROM OLD.employment_id THEN
        RAISE EXCEPTION 'a workforce record cannot be moved' USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END
$$;

REVOKE ALL ON FUNCTION bomi.current_actor_holds_workforce_permission(text, text, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.department_scope(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.team_scope(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.position_scope(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.department_parent_is_safe(uuid, uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.reject_invalid_workforce_permission() FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.enforce_workforce_write() FROM PUBLIC;

GRANT EXECUTE ON FUNCTION bomi.current_actor_holds_workforce_permission(text, text, uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.department_scope(uuid, uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.team_scope(uuid, uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.position_scope(uuid, uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.department_parent_is_safe(uuid, uuid, uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.reject_invalid_workforce_permission() TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.enforce_workforce_write() TO bomi_app;

CREATE TRIGGER departments_enforce BEFORE INSERT OR UPDATE ON departments
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_workforce_write();
CREATE TRIGGER departments_owner BEFORE INSERT OR UPDATE ON departments
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER departments_scope BEFORE INSERT OR UPDATE ON departments
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER departments_audit AFTER INSERT OR UPDATE ON departments
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER teams_enforce BEFORE INSERT OR UPDATE ON teams
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_workforce_write();
CREATE TRIGGER teams_owner BEFORE INSERT OR UPDATE ON teams
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER teams_scope BEFORE INSERT OR UPDATE ON teams
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER teams_audit AFTER INSERT OR UPDATE ON teams
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER positions_enforce BEFORE INSERT OR UPDATE ON positions
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_workforce_write();
CREATE TRIGGER positions_owner BEFORE INSERT OR UPDATE ON positions
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER positions_scope BEFORE INSERT OR UPDATE ON positions
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER positions_audit AFTER INSERT OR UPDATE ON positions
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER workforce_members_enforce BEFORE INSERT OR UPDATE ON workforce_members
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_workforce_write();
CREATE TRIGGER workforce_members_owner BEFORE INSERT OR UPDATE ON workforce_members
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER workforce_members_scope BEFORE INSERT OR UPDATE ON workforce_members
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER workforce_members_audit AFTER INSERT OR UPDATE ON workforce_members
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER employments_enforce BEFORE INSERT OR UPDATE ON employments
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_workforce_write();
CREATE TRIGGER employments_owner BEFORE INSERT OR UPDATE ON employments
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER employments_scope BEFORE INSERT OR UPDATE ON employments
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER employments_audit AFTER INSERT OR UPDATE ON employments
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER assignments_enforce BEFORE INSERT OR UPDATE ON assignments
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_workforce_write();
CREATE TRIGGER assignments_owner BEFORE INSERT OR UPDATE ON assignments
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER assignments_scope BEFORE INSERT OR UPDATE ON assignments
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER assignments_audit AFTER INSERT OR UPDATE ON assignments
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER workforce_permission_grants_owner BEFORE INSERT OR UPDATE ON workforce_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER workforce_permission_grants_scope BEFORE INSERT OR UPDATE ON workforce_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER workforce_permission_grants_permission BEFORE INSERT OR UPDATE ON workforce_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_invalid_workforce_permission();
CREATE TRIGGER workforce_permission_grants_audit AFTER INSERT OR UPDATE ON workforce_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();
