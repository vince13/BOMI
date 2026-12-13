-- BOMI forms follow-up. Additive; prepared for review, not applied to hosted here.
-- Scope-aware visibility, read-only member sharing, and the daily expense form.
-- Paid daily-expense rows are locked by trigger, not only by the interface.

-- Any active grant at the exact node proves the actor works in that scope.
-- Parent grants do not widen a child scope; this matches the rest of BOMI.
CREATE OR REPLACE FUNCTION bomi.actor_has_any_grant_at(scope_type text, scope_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.access_permission_grants AS grant_row
      WHERE grant_row.tenant_id = bomi.current_tenant_id()
        AND grant_row.actor_user_account_id = bomi.current_user_account_id()
        AND grant_row.scope_type = actor_has_any_grant_at.scope_type
        AND grant_row.scope_id IS NOT DISTINCT FROM actor_has_any_grant_at.scope_id
        AND grant_row.status = 'active'
    UNION ALL
    SELECT 1 FROM public.workforce_permission_grants AS grant_row
      WHERE grant_row.tenant_id = bomi.current_tenant_id()
        AND grant_row.actor_user_account_id = bomi.current_user_account_id()
        AND grant_row.scope_type = actor_has_any_grant_at.scope_type
        AND grant_row.scope_id IS NOT DISTINCT FROM actor_has_any_grant_at.scope_id
        AND grant_row.status = 'active'
    UNION ALL
    SELECT 1 FROM public.workflow_permission_grants AS grant_row
      WHERE grant_row.tenant_id = bomi.current_tenant_id()
        AND grant_row.actor_user_account_id = bomi.current_user_account_id()
        AND grant_row.scope_type = actor_has_any_grant_at.scope_type
        AND grant_row.scope_id IS NOT DISTINCT FROM actor_has_any_grant_at.scope_id
        AND grant_row.status = 'active'
    UNION ALL
    SELECT 1 FROM public.evidence_permission_grants AS grant_row
      WHERE grant_row.tenant_id = bomi.current_tenant_id()
        AND grant_row.actor_user_account_id = bomi.current_user_account_id()
        AND grant_row.scope_type = actor_has_any_grant_at.scope_type
        AND grant_row.scope_id IS NOT DISTINCT FROM actor_has_any_grant_at.scope_id
        AND grant_row.status = 'active'
    UNION ALL
    SELECT 1 FROM public.finance_permission_grants AS grant_row
      WHERE grant_row.tenant_id = bomi.current_tenant_id()
        AND grant_row.actor_user_account_id = bomi.current_user_account_id()
        AND grant_row.scope_type = actor_has_any_grant_at.scope_type
        AND grant_row.scope_id IS NOT DISTINCT FROM actor_has_any_grant_at.scope_id
        AND grant_row.status = 'active'
    UNION ALL
    SELECT 1 FROM public.procurement_permission_grants AS grant_row
      WHERE grant_row.tenant_id = bomi.current_tenant_id()
        AND grant_row.actor_user_account_id = bomi.current_user_account_id()
        AND grant_row.scope_type = actor_has_any_grant_at.scope_type
        AND grant_row.scope_id IS NOT DISTINCT FROM actor_has_any_grant_at.scope_id
        AND grant_row.status = 'active'
    UNION ALL
    SELECT 1 FROM public.inventory_permission_grants AS grant_row
      WHERE grant_row.tenant_id = bomi.current_tenant_id()
        AND grant_row.actor_user_account_id = bomi.current_user_account_id()
        AND grant_row.scope_type = actor_has_any_grant_at.scope_type
        AND grant_row.scope_id IS NOT DISTINCT FROM actor_has_any_grant_at.scope_id
        AND grant_row.status = 'active'
    UNION ALL
    SELECT 1 FROM public.asset_permission_grants AS grant_row
      WHERE grant_row.tenant_id = bomi.current_tenant_id()
        AND grant_row.actor_user_account_id = bomi.current_user_account_id()
        AND grant_row.scope_type = actor_has_any_grant_at.scope_type
        AND grant_row.scope_id IS NOT DISTINCT FROM actor_has_any_grant_at.scope_id
        AND grant_row.status = 'active'
    UNION ALL
    SELECT 1 FROM public.fb_permission_grants AS grant_row
      WHERE grant_row.tenant_id = bomi.current_tenant_id()
        AND grant_row.actor_user_account_id = bomi.current_user_account_id()
        AND grant_row.scope_type = actor_has_any_grant_at.scope_type
        AND grant_row.scope_id IS NOT DISTINCT FROM actor_has_any_grant_at.scope_id
        AND grant_row.status = 'active'
    UNION ALL
    SELECT 1 FROM public.hospitality_permission_grants AS grant_row
      WHERE grant_row.tenant_id = bomi.current_tenant_id()
        AND grant_row.actor_user_account_id = bomi.current_user_account_id()
        AND grant_row.scope_type = actor_has_any_grant_at.scope_type
        AND grant_row.scope_id IS NOT DISTINCT FROM actor_has_any_grant_at.scope_id
        AND grant_row.status = 'active'
    UNION ALL
    SELECT 1 FROM public.construction_permission_grants AS grant_row
      WHERE grant_row.tenant_id = bomi.current_tenant_id()
        AND grant_row.actor_user_account_id = bomi.current_user_account_id()
        AND grant_row.scope_type = actor_has_any_grant_at.scope_type
        AND grant_row.scope_id IS NOT DISTINCT FROM actor_has_any_grant_at.scope_id
        AND grant_row.status = 'active'
    UNION ALL
    SELECT 1 FROM public.ai_permission_grants AS grant_row
      WHERE grant_row.tenant_id = bomi.current_tenant_id()
        AND grant_row.actor_user_account_id = bomi.current_user_account_id()
        AND grant_row.scope_type = actor_has_any_grant_at.scope_type
        AND grant_row.scope_id IS NOT DISTINCT FROM actor_has_any_grant_at.scope_id
        AND grant_row.status = 'active'
    UNION ALL
    SELECT 1 FROM public.reporting_permission_grants AS grant_row
      WHERE grant_row.tenant_id = bomi.current_tenant_id()
        AND grant_row.actor_user_account_id = bomi.current_user_account_id()
        AND grant_row.scope_type = actor_has_any_grant_at.scope_type
        AND grant_row.scope_id IS NOT DISTINCT FROM actor_has_any_grant_at.scope_id
        AND grant_row.status = 'active'
  )
$$;

COMMENT ON FUNCTION bomi.actor_has_any_grant_at(text, uuid) IS
  'True only when the session actor holds at least one active grant at this exact node. It does not inherit from parents.';

CREATE OR REPLACE FUNCTION bomi.actor_holds_workflow_permission(
  permission_code text,
  scope_type text,
  scope_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.workflow_permission_grants AS access_grant
    JOIN public.permissions AS permission ON permission.id = access_grant.permission_id
    WHERE access_grant.tenant_id = bomi.current_tenant_id()
      AND access_grant.actor_user_account_id = bomi.current_user_account_id()
      AND permission.code = actor_holds_workflow_permission.permission_code
      AND access_grant.scope_type = actor_holds_workflow_permission.scope_type
      AND access_grant.scope_id IS NOT DISTINCT FROM actor_holds_workflow_permission.scope_id
      AND access_grant.status = 'active'
  )
$$;

-- Internal, read-only sharing. Public token links stay separate.
CREATE TABLE form_instance_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  instance_id uuid NOT NULL,
  user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  access text NOT NULL DEFAULT 'read' CHECK (access = 'read'),
  created_by uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, instance_id, user_account_id),
  FOREIGN KEY (tenant_id, instance_id) REFERENCES form_instances (tenant_id, id)
);

COMMENT ON TABLE form_instance_members IS
  'One read-only internal viewer on one form. A viewer cannot edit, submit, review, or approve.';

CREATE INDEX form_instance_members_user_idx
  ON form_instance_members (tenant_id, user_account_id, instance_id);

CREATE OR REPLACE FUNCTION bomi.actor_is_shared_on_form(instance_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.form_instance_members AS member
    WHERE member.tenant_id = bomi.current_tenant_id()
      AND member.instance_id = actor_is_shared_on_form.instance_id
      AND member.user_account_id = bomi.current_user_account_id()
      AND member.access = 'read'
  )
$$;

COMMENT ON FUNCTION bomi.actor_is_shared_on_form(uuid) IS
  'Read-only internal sharing. Sharing never grants edit, submit, review, or approval.';


CREATE OR REPLACE FUNCTION bomi.enforce_form_instance_member()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  IF CURRENT_USER = 'bomi_app' THEN
    NEW.tenant_id := bomi.current_tenant_id();
    NEW.created_by := bomi.current_user_account_id();
    NEW.access := 'read';
    NEW.created_at := pg_catalog.now();
    IF NEW.user_account_id = bomi.current_user_account_id() THEN
      RAISE EXCEPTION 'a form cannot be shared with its own creator' USING ERRCODE = '23514';
    END IF;
    IF NOT bomi.account_is_active_member(NEW.tenant_id, NEW.user_account_id) THEN
      RAISE EXCEPTION 'shared viewer is not an active tenant member' USING ERRCODE = '23514';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM public.form_instances AS instance
      WHERE instance.id = NEW.instance_id
        AND instance.tenant_id = NEW.tenant_id
        AND instance.created_by = bomi.current_user_account_id()
    ) THEN
      RAISE EXCEPTION 'only the form creator can share it' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER form_instance_members_enforce
  BEFORE INSERT ON form_instance_members
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_form_instance_member();
CREATE TRIGGER form_instance_members_audit
  AFTER INSERT ON form_instance_members
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

-- Daily expense: paid rows freeze, the serial and purchase date are stable,
-- and the form is for one day only. Existing form transitions still apply.
CREATE OR REPLACE FUNCTION bomi.enforce_daily_expense_lock()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
DECLARE
  old_row jsonb;
  new_row jsonb;
BEGIN
  IF NEW.template_code <> 'daily_expense' OR TG_OP <> 'UPDATE' THEN
    RETURN NEW;
  END IF;

  IF OLD.data ->> 'serial' IS DISTINCT FROM NEW.data ->> 'serial' THEN
    RAISE EXCEPTION 'daily expense serial number cannot change' USING ERRCODE = '42501';
  END IF;
  IF OLD.data ->> 'purchaseDate' IS DISTINCT FROM NEW.data ->> 'purchaseDate' THEN
    RAISE EXCEPTION 'daily expense purchase date cannot change' USING ERRCODE = '42501';
  END IF;

  FOR old_row IN
    SELECT value FROM pg_catalog.jsonb_array_elements(
      COALESCE(OLD.data -> 'items', '[]'::jsonb)
    )
  LOOP
    IF COALESCE((old_row ->> 'paid')::boolean, false) THEN
      SELECT value INTO new_row
      FROM pg_catalog.jsonb_array_elements(COALESCE(NEW.data -> 'items', '[]'::jsonb))
      WHERE value ->> 'id' IS NOT DISTINCT FROM old_row ->> 'id'
      LIMIT 1;
      IF new_row IS NULL OR new_row IS DISTINCT FROM old_row THEN
        RAISE EXCEPTION 'a paid daily expense row is locked and cannot be changed or removed'
          USING ERRCODE = '42501';
      END IF;
    END IF;
  END LOOP;

  RETURN NEW;
END
$$;

CREATE TRIGGER form_instances_daily_expense_lock
  BEFORE UPDATE ON form_instances
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_daily_expense_lock();

REVOKE ALL ON FUNCTION bomi.actor_has_any_grant_at(text, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.actor_holds_workflow_permission(text, text, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.actor_is_shared_on_form(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.enforce_form_instance_member() FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.enforce_daily_expense_lock() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.actor_has_any_grant_at(text, uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.actor_holds_workflow_permission(text, text, uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.actor_is_shared_on_form(uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.enforce_form_instance_member() TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.enforce_daily_expense_lock() TO bomi_app;

INSERT INTO form_templates (code, version, title, industry, schema, status) VALUES
  ('daily_expense', 1, 'Daily expenses and purchases', NULL,
   $schema${
     "sections": [
       {
         "key": "header",
         "title": "Daily purchase",
         "fields": [
           {"key": "serial", "label": "Serial number", "type": "text"},
           {"key": "purchaseDate", "label": "Purchase date", "type": "date", "required": true, "help": "Today only. The form closes at the end of the purchase date."},
           {"key": "shopName", "label": "Shop name", "type": "text", "required": true},
           {"key": "shopAddress", "label": "Shop address", "type": "textarea"},
           {"key": "vendorPhone", "label": "Vendor phone", "type": "text"},
           {"key": "currency", "label": "Currency", "type": "text"},
           {"key": "notes", "label": "Notes", "type": "textarea"}
         ]
       },
       {
         "key": "items",
         "title": "Items purchased",
         "type": "line_items",
         "columns": [
           {"key": "description", "label": "Item description", "type": "text", "required": true},
           {"key": "unitPrice", "label": "Unit price", "type": "money", "required": true},
           {"key": "quantity", "label": "Quantity purchased", "type": "number", "required": true},
           {"key": "lineTotal", "label": "Sub total", "type": "money"},
           {"key": "paid", "label": "Paid", "type": "text"}
         ]
       },
       {
         "key": "summary",
         "title": "Total",
         "fields": [
           {"key": "total", "label": "Total", "type": "money", "required": true}
         ]
       }
     ]
   }$schema$::jsonb, 'active');
