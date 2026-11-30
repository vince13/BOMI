-- BOMI-IMPL-003 organisation hierarchy and delegated authority.
-- Tables, catalogue seed, and triggers. Row-level security is applied afterwards.
-- A business has no industry column. Module use is an activation row.
-- A cross-module grant is a separate row. Activation does not grant access.
-- Conflicts between duties are named here. The workflow engine that enforces them is a later package.
-- Keep database/prisma/schema.prisma in the same change as this file.

CREATE SCHEMA IF NOT EXISTS bomi;

CREATE TABLE legal_entities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  name text NOT NULL,
  status text NOT NULL CHECK (status IN ('active', 'archived')),
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id)
);

CREATE TABLE businesses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  legal_entity_id uuid NOT NULL,
  name text NOT NULL,
  status text NOT NULL CHECK (status IN ('active', 'archived')),
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, legal_entity_id) REFERENCES legal_entities (tenant_id, id)
);

CREATE TABLE brands (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  business_id uuid NOT NULL,
  name text NOT NULL,
  status text NOT NULL CHECK (status IN ('active', 'archived')),
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, business_id, id),
  FOREIGN KEY (tenant_id, business_id) REFERENCES businesses (tenant_id, id)
);

CREATE TABLE branches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  business_id uuid NOT NULL,
  brand_id uuid,
  name text NOT NULL,
  status text NOT NULL CHECK (status IN ('active', 'archived')),
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, business_id) REFERENCES businesses (tenant_id, id),
  FOREIGN KEY (tenant_id, business_id, brand_id) REFERENCES brands (tenant_id, business_id, id)
);

CREATE TABLE locations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  branch_id uuid NOT NULL,
  name text NOT NULL,
  status text NOT NULL CHECK (status IN ('active', 'archived')),
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, branch_id) REFERENCES branches (tenant_id, id)
);

COMMENT ON TABLE businesses IS
  'A business is not one industry. Industry use is recorded only in industry_module_activations.';

CREATE TABLE permissions (
  id uuid PRIMARY KEY,
  code text NOT NULL UNIQUE,
  name text NOT NULL,
  duty_scope text NOT NULL CHECK (duty_scope IN ('shared', 'food_and_beverage', 'hospitality', 'construction')),
  description text NOT NULL
);

COMMENT ON TABLE permissions IS
  'BOMI-owned catalogue. Tenants assign these duties. They do not insert new catalogue rows through the request role.';

CREATE TABLE permission_conflicts (
  permission_id uuid NOT NULL REFERENCES permissions (id),
  conflicts_with_permission_id uuid NOT NULL REFERENCES permissions (id),
  PRIMARY KEY (permission_id, conflicts_with_permission_id),
  CHECK (permission_id <> conflicts_with_permission_id)
);

COMMENT ON TABLE permission_conflicts IS
  'Names duties that conflict. This table does not approve, reject, or route work.';

CREATE TABLE roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  code text NOT NULL,
  name text NOT NULL,
  status text NOT NULL CHECK (status IN ('active', 'archived')),
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, code)
);

CREATE TABLE role_permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  role_id uuid NOT NULL,
  permission_id uuid NOT NULL REFERENCES permissions (id),
  status text NOT NULL CHECK (status IN ('active', 'withdrawn')),
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (role_id, permission_id),
  FOREIGN KEY (tenant_id, role_id) REFERENCES roles (tenant_id, id)
);

CREATE TABLE industry_module_activations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  module_code text NOT NULL CHECK (module_code IN ('food_and_beverage', 'hospitality', 'construction')),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  status text NOT NULL CHECK (status IN ('active', 'withdrawn')),
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX industry_module_activations_one_active
  ON industry_module_activations (tenant_id, module_code, scope_type, scope_id)
  WHERE status = 'active';

COMMENT ON TABLE industry_module_activations IS
  'Absence of an active row means the module is off for that node. Naming a module here does not build it.';

CREATE TABLE authority_limits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  role_id uuid NOT NULL,
  scope_type text NOT NULL CHECK (scope_type IN ('tenant', 'legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid,
  permission_id uuid NOT NULL REFERENCES permissions (id),
  limit_amount numeric CHECK (limit_amount IS NULL OR limit_amount >= 0),
  currency_code text,
  enforcement text NOT NULL DEFAULT 'not_enforced' CHECK (enforcement = 'not_enforced'),
  status text NOT NULL CHECK (status IN ('active', 'withdrawn')),
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((scope_type = 'tenant' AND scope_id IS NULL) OR (scope_type <> 'tenant' AND scope_id IS NOT NULL)),
  CHECK (limit_amount IS NULL OR currency_code IS NOT NULL),
  FOREIGN KEY (tenant_id, role_id) REFERENCES roles (tenant_id, id)
);

COMMENT ON TABLE authority_limits IS
  'Records a decision limit. enforcement is fixed as not_enforced. IMPL-005 owns approval enforcement.';

CREATE TABLE module_access_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  actor_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  source_module text NOT NULL CHECK (source_module IN ('food_and_beverage', 'hospitality', 'construction')),
  target_module text NOT NULL CHECK (target_module IN ('food_and_beverage', 'hospitality', 'construction')),
  action text NOT NULL CHECK (action IN ('read', 'write')),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  status text NOT NULL CHECK (status IN ('active', 'revoked')),
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (source_module <> target_module)
);

COMMENT ON TABLE module_access_grants IS
  'An explicit grant for one actor, action, and organisational node. It does not cover a child node or a different action.';

CREATE TABLE cross_module_operations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  source_module text NOT NULL CHECK (source_module IN ('food_and_beverage', 'hospitality', 'construction')),
  target_module text NOT NULL CHECK (target_module IN ('food_and_beverage', 'hospitality', 'construction')),
  action text NOT NULL CHECK (action IN ('read', 'write')),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (source_module <> target_module)
);

COMMENT ON TABLE cross_module_operations IS
  'A protected cross-module operation. The database rejects the insert unless the session actor holds a matching grant. The row has no actor column.';

CREATE INDEX cross_module_operations_tenant_idx ON cross_module_operations (tenant_id, scope_id);

CREATE TABLE organisational_memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  status text NOT NULL CHECK (status IN ('active', 'suspended', 'revoked')),
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, user_account_id, scope_type, scope_id)
);

COMMENT ON TABLE organisational_memberships IS
  'Links a login to an organisational node. It is not an employment record.';

CREATE INDEX legal_entities_tenant_idx ON legal_entities (tenant_id);
CREATE INDEX businesses_tenant_idx ON businesses (tenant_id);
CREATE INDEX brands_tenant_idx ON brands (tenant_id);
CREATE INDEX branches_tenant_idx ON branches (tenant_id);
CREATE INDEX locations_tenant_idx ON locations (tenant_id);
CREATE INDEX roles_tenant_idx ON roles (tenant_id);
CREATE INDEX role_permissions_tenant_idx ON role_permissions (tenant_id);
CREATE INDEX industry_module_activations_tenant_idx ON industry_module_activations (tenant_id, scope_type, scope_id);
CREATE INDEX authority_limits_tenant_idx ON authority_limits (tenant_id);
CREATE INDEX module_access_grants_tenant_idx ON module_access_grants (tenant_id, actor_user_account_id);
CREATE INDEX organisational_memberships_tenant_idx ON organisational_memberships (tenant_id, user_account_id);

INSERT INTO permissions (id, code, name, duty_scope, description) VALUES
  ('11111111-1111-4111-8111-111111111101', 'shared.manage_organisation', 'Manage organisation', 'shared', 'Maintain legal entities, businesses, brands, branches, and locations.'),
  ('11111111-1111-4111-8111-111111111102', 'shared.grant_module_access', 'Grant module access', 'shared', 'Grant one module the right to read or write another.'),
  ('11111111-1111-4111-8111-111111111103', 'shared.delegate_authority', 'Delegate authority', 'shared', 'Record a decision limit for a role.'),
  ('11111111-1111-4111-8111-111111111104', 'shared.record_receipt', 'Record receipt', 'shared', 'Record that goods or money were received.'),
  ('11111111-1111-4111-8111-111111111105', 'shared.approve_payment', 'Approve payment', 'shared', 'Approve a payment. Conflicts with recording the receipt.'),
  ('11111111-1111-4111-8111-111111111106', 'food_and_beverage.manage_production', 'Manage food production', 'food_and_beverage', 'Named for a later Food & Beverage module. This package does not implement production.'),
  ('11111111-1111-4111-8111-111111111107', 'hospitality.manage_accommodation', 'Manage accommodation', 'hospitality', 'Named for a later Hospitality module. This package does not implement rooms or reservations.'),
  ('11111111-1111-4111-8111-111111111108', 'construction.manage_site_records', 'Manage site records', 'construction', 'Named for a later Construction module. This package does not implement projects.');

INSERT INTO permission_conflicts (permission_id, conflicts_with_permission_id) VALUES
  ('11111111-1111-4111-8111-111111111104', '11111111-1111-4111-8111-111111111105'),
  ('11111111-1111-4111-8111-111111111105', '11111111-1111-4111-8111-111111111104');

CREATE OR REPLACE FUNCTION bomi.account_is_active_member(target_tenant uuid, account_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.tenant_memberships AS membership
    WHERE membership.tenant_id = target_tenant
      AND membership.user_account_id = account_id
      AND membership.status = 'active'
  )
$$;

CREATE OR REPLACE FUNCTION bomi.organisation_scope_exists(target_tenant uuid, scope_type text, scope_id uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SET search_path = pg_catalog
AS $$
BEGIN
  IF scope_type = 'tenant' THEN
    RETURN scope_id IS NULL AND target_tenant = bomi.current_tenant_id();
  END IF;
  IF scope_id IS NULL OR target_tenant IS DISTINCT FROM bomi.current_tenant_id() THEN
    RETURN false;
  END IF;
  IF scope_type = 'legal_entity' THEN
    RETURN EXISTS (
      SELECT 1 FROM public.legal_entities AS node
      WHERE node.id = scope_id AND node.tenant_id = target_tenant
    );
  END IF;
  IF scope_type = 'business' THEN
    RETURN EXISTS (
      SELECT 1 FROM public.businesses AS node
      WHERE node.id = scope_id AND node.tenant_id = target_tenant
    );
  END IF;
  IF scope_type = 'brand' THEN
    RETURN EXISTS (
      SELECT 1 FROM public.brands AS node
      WHERE node.id = scope_id AND node.tenant_id = target_tenant
    );
  END IF;
  IF scope_type = 'branch' THEN
    RETURN EXISTS (
      SELECT 1 FROM public.branches AS node
      WHERE node.id = scope_id AND node.tenant_id = target_tenant
    );
  END IF;
  IF scope_type = 'location' THEN
    RETURN EXISTS (
      SELECT 1 FROM public.locations AS node
      WHERE node.id = scope_id AND node.tenant_id = target_tenant
    );
  END IF;
  RETURN false;
END
$$;

CREATE OR REPLACE FUNCTION bomi.reject_inactive_owner()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  IF NOT bomi.account_is_active_member(NEW.tenant_id, NEW.owner_user_account_id) THEN
    RAISE EXCEPTION 'owner is not an active member of the tenant' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION bomi.reject_unknown_organisation_scope()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  IF NOT bomi.organisation_scope_exists(NEW.tenant_id, NEW.scope_type, NEW.scope_id) THEN
    RAISE EXCEPTION 'organisation scope is not visible in this tenant' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION bomi.record_organisation_change()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  INSERT INTO public.audit_events (tenant_id, actor_user_account_id, action, object_type, object_id, payload)
  VALUES (
    NEW.tenant_id,
    bomi.current_user_account_id(),
    lower(TG_OP),
    TG_TABLE_NAME,
    NEW.id,
    pg_catalog.to_jsonb(NEW)
  );
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION bomi.module_is_active(module_code text, scope_type text, scope_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = pg_catalog
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.industry_module_activations AS activation
    WHERE activation.tenant_id = bomi.current_tenant_id()
      AND activation.module_code = module_is_active.module_code
      AND activation.scope_type = module_is_active.scope_type
      AND activation.scope_id = module_is_active.scope_id
      AND activation.status = 'active'
  )
$$;

CREATE OR REPLACE FUNCTION bomi.current_actor_may_cross_module(
  source_module text,
  target_module text,
  action text,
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
    FROM public.module_access_grants AS access_grant
    WHERE access_grant.tenant_id = bomi.current_tenant_id()
      AND access_grant.actor_user_account_id = bomi.current_user_account_id()
      AND access_grant.source_module = current_actor_may_cross_module.source_module
      AND access_grant.target_module = current_actor_may_cross_module.target_module
      AND access_grant.action = current_actor_may_cross_module.action
      AND access_grant.scope_type = current_actor_may_cross_module.scope_type
      AND access_grant.scope_id = current_actor_may_cross_module.scope_id
      AND access_grant.status = 'active'
  )
$$;

COMMENT ON FUNCTION bomi.current_actor_may_cross_module(text, text, text, text, uuid) IS
  'True only for an active grant that matches the session actor, modules, action, and the same scope node. A parent grant does not cover a child node. Active modules are not consulted.';

CREATE OR REPLACE FUNCTION bomi.reject_ungranted_cross_module_operation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  IF NOT bomi.current_actor_may_cross_module(
    NEW.source_module,
    NEW.target_module,
    NEW.action,
    NEW.scope_type,
    NEW.scope_id
  ) THEN
    RAISE EXCEPTION 'module access is not granted' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$$;

REVOKE ALL ON FUNCTION bomi.account_is_active_member(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.organisation_scope_exists(uuid, text, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.reject_inactive_owner() FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.reject_unknown_organisation_scope() FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.record_organisation_change() FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.module_is_active(text, text, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.current_actor_may_cross_module(text, text, text, text, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.reject_ungranted_cross_module_operation() FROM PUBLIC;

GRANT EXECUTE ON FUNCTION bomi.account_is_active_member(uuid, uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.organisation_scope_exists(uuid, text, uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.reject_inactive_owner() TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.reject_unknown_organisation_scope() TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.record_organisation_change() TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.module_is_active(text, text, uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.current_actor_may_cross_module(text, text, text, text, uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.reject_ungranted_cross_module_operation() TO bomi_app;

CREATE TRIGGER legal_entities_owner BEFORE INSERT OR UPDATE ON legal_entities
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER legal_entities_audit AFTER INSERT OR UPDATE ON legal_entities
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER businesses_owner BEFORE INSERT OR UPDATE ON businesses
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER businesses_audit AFTER INSERT OR UPDATE ON businesses
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER brands_owner BEFORE INSERT OR UPDATE ON brands
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER brands_audit AFTER INSERT OR UPDATE ON brands
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER branches_owner BEFORE INSERT OR UPDATE ON branches
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER branches_audit AFTER INSERT OR UPDATE ON branches
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER locations_owner BEFORE INSERT OR UPDATE ON locations
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER locations_audit AFTER INSERT OR UPDATE ON locations
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER roles_owner BEFORE INSERT OR UPDATE ON roles
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER roles_audit AFTER INSERT OR UPDATE ON roles
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER role_permissions_owner BEFORE INSERT OR UPDATE ON role_permissions
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER role_permissions_audit AFTER INSERT OR UPDATE ON role_permissions
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER industry_module_activations_owner BEFORE INSERT OR UPDATE ON industry_module_activations
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER industry_module_activations_scope BEFORE INSERT OR UPDATE ON industry_module_activations
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER industry_module_activations_audit AFTER INSERT OR UPDATE ON industry_module_activations
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER authority_limits_owner BEFORE INSERT OR UPDATE ON authority_limits
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER authority_limits_scope BEFORE INSERT OR UPDATE ON authority_limits
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER authority_limits_audit AFTER INSERT OR UPDATE ON authority_limits
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER module_access_grants_owner BEFORE INSERT OR UPDATE ON module_access_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER module_access_grants_scope BEFORE INSERT OR UPDATE ON module_access_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER module_access_grants_audit AFTER INSERT OR UPDATE ON module_access_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER cross_module_operations_scope BEFORE INSERT OR UPDATE ON cross_module_operations
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER cross_module_operations_grant BEFORE INSERT OR UPDATE ON cross_module_operations
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_ungranted_cross_module_operation();
CREATE TRIGGER cross_module_operations_audit AFTER INSERT OR UPDATE ON cross_module_operations
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER organisational_memberships_owner BEFORE INSERT OR UPDATE ON organisational_memberships
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER organisational_memberships_scope BEFORE INSERT OR UPDATE ON organisational_memberships
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER organisational_memberships_audit AFTER INSERT OR UPDATE ON organisational_memberships
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();
