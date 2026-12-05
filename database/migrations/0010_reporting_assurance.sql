-- BOMI-IMPL-010 reporting and operational assurance.
-- A report cites records. It does not copy a balance, post a journal, or move stock.
-- An exception, an evidence review, and an investigation are separate from the records they cite.
-- Hospitality and Construction can be named as a source module. Those modules are not recorded here.
-- Attendance is not a workforce record in this database. A workforce report cites a department, an employment, or an assignment.
-- This file does not add a screen. authority_limits.enforcement stays not_enforced.

INSERT INTO permissions (id, code, name, duty_scope, description) VALUES
  ('11111111-1111-4111-8111-111111111148', 'reporting.read', 'Read reporting', 'shared', 'Read management reports, exceptions, evidence reviews, and assurance investigations at one organisational node.'),
  ('11111111-1111-4111-8111-111111111149', 'reporting.prepare', 'Prepare a management report', 'shared', 'Prepare a management report that cites existing records at one organisational node. A report does not post a journal and does not move stock.'),
  ('11111111-1111-4111-8111-111111111150', 'reporting.record_exception', 'Record an operational exception', 'shared', 'Record an exception against one existing record. The exception does not change that record.'),
  ('11111111-1111-4111-8111-111111111151', 'reporting.review_exception', 'Review an operational exception', 'shared', 'Record a review of an exception. The reviewer is not the actor who recorded the exception. The review does not change the exception or the cited record.'),
  ('11111111-1111-4111-8111-111111111152', 'reporting.review_evidence', 'Review evidence', 'shared', 'Record a review of one original evidence object. The review does not change the original.'),
  ('11111111-1111-4111-8111-111111111153', 'reporting.open_investigation', 'Open an assurance investigation', 'shared', 'Open an investigation that cites one existing record. An investigation does not decide a task, post a journal, or move stock.'),
  ('11111111-1111-4111-8111-111111111154', 'reporting.record_finding', 'Record an assurance finding', 'shared', 'Record a finding on an open investigation. The finding cites a record and does not change it.');

CREATE TABLE management_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  report_kind text NOT NULL CHECK (
    report_kind IN (
      'owner_executive', 'departmental', 'sales', 'expense', 'inventory',
      'production', 'workforce', 'exception_monitoring', 'performance'
    )
  ),
  title text NOT NULL CHECK (length(btrim(title)) > 0),
  period_start date NOT NULL,
  period_end date NOT NULL CHECK (period_end >= period_start),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id)
);

COMMENT ON TABLE management_reports IS
  'A management report at one node. It cites records and does not store a second balance, a score, or a copy of the source.';

CREATE TABLE management_report_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  report_id uuid NOT NULL,
  source_module text NOT NULL CHECK (
    source_module IN (
      'finance', 'procurement', 'inventory', 'asset', 'food_and_beverage',
      'workforce', 'workflow', 'evidence', 'audit', 'reporting',
      'hospitality', 'construction'
    )
  ),
  source_kind text NOT NULL CHECK (length(btrim(source_kind)) > 0),
  source_id uuid NOT NULL,
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, report_id, source_module, source_kind, source_id),
  FOREIGN KEY (tenant_id, report_id) REFERENCES management_reports (tenant_id, id)
);

COMMENT ON TABLE management_report_sources IS
  'One cited record. A hospitality room, reservation, stay, or maintenance row can be cited. Construction is an accepted name and a citation fails until that module records the row.';

CREATE TABLE operational_exceptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  source_module text NOT NULL,
  source_kind text NOT NULL,
  source_id uuid NOT NULL,
  description text NOT NULL CHECK (length(btrim(description)) > 0),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id)
);

COMMENT ON TABLE operational_exceptions IS
  'An exception against one existing record. Recording it does not change that record.';

CREATE TABLE exception_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  exception_id uuid NOT NULL,
  finding text NOT NULL CHECK (length(btrim(finding)) > 0),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, exception_id) REFERENCES operational_exceptions (tenant_id, id)
);

COMMENT ON TABLE exception_reviews IS
  'A review by a different actor. It does not change the exception or the cited record.';

CREATE TABLE evidence_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  evidence_object_id uuid NOT NULL,
  finding text NOT NULL CHECK (length(btrim(finding)) > 0),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE evidence_reviews IS
  'A review of one original. It is not an annotation and it does not change the original.';

CREATE TABLE assurance_investigations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  title text NOT NULL CHECK (length(btrim(title)) > 0),
  opening_source_module text NOT NULL,
  opening_source_kind text NOT NULL,
  opening_source_id uuid NOT NULL,
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id)
);

COMMENT ON TABLE assurance_investigations IS
  'An assurance investigation. It cites one opening record. It does not decide a task, post a journal, or move stock.';

CREATE TABLE assurance_findings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  investigation_id uuid NOT NULL,
  source_module text NOT NULL,
  source_kind text NOT NULL,
  source_id uuid NOT NULL,
  finding text NOT NULL CHECK (length(btrim(finding)) > 0),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, investigation_id) REFERENCES assurance_investigations (tenant_id, id)
);

COMMENT ON TABLE assurance_findings IS
  'A finding on one investigation. It cites a record and does not change that record or the investigation.';

CREATE TABLE reporting_permission_grants (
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

CREATE UNIQUE INDEX reporting_permission_grants_active_key
  ON reporting_permission_grants (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id)
  WHERE status = 'active';

COMMENT ON TABLE reporting_permission_grants IS
  'One reporting permission at one node. One permission does not imply another. The actor cannot grant themselves.';

CREATE INDEX management_reports_scope_idx ON management_reports (tenant_id, scope_id);
CREATE INDEX management_report_sources_report_idx ON management_report_sources (tenant_id, report_id);
CREATE INDEX operational_exceptions_scope_idx ON operational_exceptions (tenant_id, scope_id);
CREATE INDEX exception_reviews_scope_idx ON exception_reviews (tenant_id, scope_id);
CREATE INDEX evidence_reviews_scope_idx ON evidence_reviews (tenant_id, scope_id);
CREATE INDEX assurance_investigations_scope_idx ON assurance_investigations (tenant_id, scope_id);
CREATE INDEX assurance_findings_scope_idx ON assurance_findings (tenant_id, scope_id);

CREATE OR REPLACE FUNCTION bomi.current_actor_holds_reporting_permission(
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
    FROM public.reporting_permission_grants AS access_grant
    JOIN public.permissions AS permission ON permission.id = access_grant.permission_id
    WHERE access_grant.tenant_id = bomi.current_tenant_id()
      AND access_grant.actor_user_account_id = bomi.current_user_account_id()
      AND permission.code = current_actor_holds_reporting_permission.permission_code
      AND access_grant.scope_type = current_actor_holds_reporting_permission.scope_type
      AND access_grant.scope_id IS NOT DISTINCT FROM current_actor_holds_reporting_permission.scope_id
      AND access_grant.status = 'active'
  )
$$;

COMMENT ON FUNCTION bomi.current_actor_holds_reporting_permission(text, text, uuid) IS
  'True only for the session actor, the named reporting permission, and the same node. A reporting permission does not grant finance, stock, evidence, or workflow authority.';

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
  IF source_module = 'construction' THEN
    RAISE EXCEPTION 'that industry module is not recorded' USING ERRCODE = '23514';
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
  ELSE
    RAISE EXCEPTION 'a report source is not recognised' USING ERRCODE = '23514';
  END IF;
END
$$;

COMMENT ON FUNCTION bomi.reporting_require_source(text, uuid, text, text, uuid) IS
  'Proves one cited record exists at the report node and that the session actor can read it. An audit event is tenant scoped and requires audit.read. A caller-supplied id is not authority.';

CREATE OR REPLACE FUNCTION bomi.reject_invalid_reporting_permission()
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
    'reporting.read',
    'reporting.prepare',
    'reporting.record_exception',
    'reporting.review_exception',
    'reporting.review_evidence',
    'reporting.open_investigation',
    'reporting.record_finding'
  ) THEN
    RAISE EXCEPTION 'permission is outside reporting access' USING ERRCODE = '23514';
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
      RAISE EXCEPTION 'a reporting permission grant cannot be widened' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION bomi.enforce_reporting_write()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
DECLARE
  report_kind text;
  source_module text;
  source_kind text;
  source_id uuid;
  parent_scope_type text;
  parent_scope_id uuid;
  exception_owner uuid;
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'a report record cannot be removed' USING ERRCODE = '42501';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'a report record cannot be changed' USING ERRCODE = '42501';
  END IF;
  IF pg_catalog.current_setting('bomi.reporting_record', true) IS DISTINCT FROM 'open' THEN
    RAISE EXCEPTION 'a report is recorded through the reporting function' USING ERRCODE = '42501';
  END IF;

  NEW.tenant_id := bomi.current_tenant_id();
  NEW.owner_user_account_id := bomi.current_user_account_id();
  IF NEW.tenant_id IS NULL OR NEW.owner_user_account_id IS NULL THEN
    RAISE EXCEPTION 'reporting access is not granted' USING ERRCODE = '42501';
  END IF;
  IF NOT bomi.account_is_active_member(NEW.tenant_id, NEW.owner_user_account_id) THEN
    RAISE EXCEPTION 'reporting access is not granted' USING ERRCODE = '42501';
  END IF;

  IF TG_TABLE_NAME = 'management_reports' THEN
    IF NOT bomi.organisation_scope_exists(NEW.tenant_id, NEW.scope_type, NEW.scope_id) THEN
      RAISE EXCEPTION 'reporting access is not granted' USING ERRCODE = '42501';
    END IF;
    IF NOT bomi.current_actor_holds_reporting_permission('reporting.prepare', NEW.scope_type, NEW.scope_id) THEN
      RAISE EXCEPTION 'reporting access is not granted' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_TABLE_NAME = 'management_report_sources' THEN
    SELECT report.report_kind, report.scope_type, report.scope_id
    INTO report_kind, parent_scope_type, parent_scope_id
    FROM public.management_reports AS report
    WHERE report.tenant_id = NEW.tenant_id AND report.id = NEW.report_id;
    IF report_kind IS NULL THEN
      RAISE EXCEPTION 'a report source is not at this node' USING ERRCODE = '23514';
    END IF;
    NEW.scope_type := parent_scope_type;
    NEW.scope_id := parent_scope_id;
    PERFORM bomi.reporting_require_source(NEW.scope_type, NEW.scope_id, NEW.source_module, NEW.source_kind, NEW.source_id);
    IF report_kind IN ('owner_executive', 'performance', 'departmental') THEN
      RETURN NEW;
    END IF;
    IF report_kind = 'sales' AND NEW.source_kind IN ('finance_journal', 'fb_service_order', 'hospitality_reservation') THEN
      RETURN NEW;
    END IF;
    IF report_kind = 'expense' AND NEW.source_kind IN ('finance_journal', 'finance_payment', 'finance_budget', 'finance_commitment') THEN
      RETURN NEW;
    END IF;
    IF report_kind = 'inventory' AND NEW.source_kind IN ('inventory_movement', 'inventory_count', 'inventory_item', 'procurement_order', 'procurement_receipt') THEN
      RETURN NEW;
    END IF;
    IF report_kind = 'production' AND NEW.source_kind IN ('fb_production_batch', 'fb_waste_record', 'inventory_movement') THEN
      RETURN NEW;
    END IF;
    IF report_kind = 'workforce' AND NEW.source_kind IN ('department', 'employment', 'assignment') THEN
      RETURN NEW;
    END IF;
    IF report_kind = 'exception_monitoring' AND NEW.source_kind IN ('workflow_task', 'operational_exception') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'a report source does not belong to this report' USING ERRCODE = '23514';
  END IF;

  IF TG_TABLE_NAME = 'operational_exceptions' THEN
    IF NOT bomi.current_actor_holds_reporting_permission('reporting.record_exception', NEW.scope_type, NEW.scope_id) THEN
      RAISE EXCEPTION 'reporting access is not granted' USING ERRCODE = '42501';
    END IF;
    PERFORM bomi.reporting_require_source(NEW.scope_type, NEW.scope_id, NEW.source_module, NEW.source_kind, NEW.source_id);
    RETURN NEW;
  END IF;

  IF TG_TABLE_NAME = 'exception_reviews' THEN
    SELECT exception_row.scope_type, exception_row.scope_id, exception_row.owner_user_account_id
    INTO parent_scope_type, parent_scope_id, exception_owner
    FROM public.operational_exceptions AS exception_row
    WHERE exception_row.tenant_id = NEW.tenant_id AND exception_row.id = NEW.exception_id;
    IF parent_scope_type IS NULL THEN
      RAISE EXCEPTION 'a report source is not at this node' USING ERRCODE = '23514';
    END IF;
    NEW.scope_type := parent_scope_type;
    NEW.scope_id := parent_scope_id;
    IF NOT bomi.current_actor_holds_reporting_permission('reporting.review_exception', NEW.scope_type, NEW.scope_id) THEN
      RAISE EXCEPTION 'reporting access is not granted' USING ERRCODE = '42501';
    END IF;
    IF exception_owner = NEW.owner_user_account_id THEN
      RAISE EXCEPTION 'an exception review is a different actor' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_TABLE_NAME = 'evidence_reviews' THEN
    SELECT original.scope_type, original.scope_id INTO parent_scope_type, parent_scope_id
    FROM public.evidence_objects AS original
    WHERE original.tenant_id = NEW.tenant_id AND original.id = NEW.evidence_object_id;
    IF parent_scope_type IS NULL THEN
      RAISE EXCEPTION 'a report source is not at this node' USING ERRCODE = '23514';
    END IF;
    NEW.scope_type := parent_scope_type;
    NEW.scope_id := parent_scope_id;
    IF NOT bomi.current_actor_holds_reporting_permission('reporting.review_evidence', NEW.scope_type, NEW.scope_id) THEN
      RAISE EXCEPTION 'reporting access is not granted' USING ERRCODE = '42501';
    END IF;
    PERFORM bomi.reporting_require_source(NEW.scope_type, NEW.scope_id, 'evidence', 'evidence_object', NEW.evidence_object_id);
    RETURN NEW;
  END IF;

  IF TG_TABLE_NAME = 'assurance_investigations' THEN
    IF NOT bomi.current_actor_holds_reporting_permission('reporting.open_investigation', NEW.scope_type, NEW.scope_id) THEN
      RAISE EXCEPTION 'reporting access is not granted' USING ERRCODE = '42501';
    END IF;
    PERFORM bomi.reporting_require_source(
      NEW.scope_type, NEW.scope_id, NEW.opening_source_module, NEW.opening_source_kind, NEW.opening_source_id
    );
    RETURN NEW;
  END IF;

  IF TG_TABLE_NAME = 'assurance_findings' THEN
    SELECT investigation.scope_type, investigation.scope_id
    INTO parent_scope_type, parent_scope_id
    FROM public.assurance_investigations AS investigation
    WHERE investigation.tenant_id = NEW.tenant_id AND investigation.id = NEW.investigation_id;
    IF parent_scope_type IS NULL THEN
      RAISE EXCEPTION 'a report source is not at this node' USING ERRCODE = '23514';
    END IF;
    NEW.scope_type := parent_scope_type;
    NEW.scope_id := parent_scope_id;
    IF NOT bomi.current_actor_holds_reporting_permission('reporting.record_finding', NEW.scope_type, NEW.scope_id) THEN
      RAISE EXCEPTION 'reporting access is not granted' USING ERRCODE = '42501';
    END IF;
    PERFORM bomi.reporting_require_source(NEW.scope_type, NEW.scope_id, NEW.source_module, NEW.source_kind, NEW.source_id);
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'a report record is not recognised' USING ERRCODE = '23514';
END
$$;

CREATE OR REPLACE FUNCTION bomi.enforce_management_report_sources()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  source_count integer;
  department_count integer;
BEGIN
  IF pg_catalog.pg_trigger_depth() < 1 THEN
    RAISE EXCEPTION 'a management report is checked by its constraint' USING ERRCODE = '42501';
  END IF;
  SELECT COUNT(*) INTO source_count
  FROM public.management_report_sources AS source
  WHERE source.tenant_id = NEW.tenant_id AND source.report_id = NEW.id;
  IF source_count < 1 THEN
    RAISE EXCEPTION 'a report must cite a record' USING ERRCODE = '23514';
  END IF;
  IF NEW.report_kind = 'departmental' THEN
    SELECT COUNT(*) INTO department_count
    FROM public.management_report_sources AS source
    WHERE source.tenant_id = NEW.tenant_id
      AND source.report_id = NEW.id
      AND source.source_kind = 'department';
    IF department_count < 1 THEN
      RAISE EXCEPTION 'a departmental report cites a department' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NULL;
END
$$;

CREATE OR REPLACE FUNCTION bomi.prepare_management_report(
  report_kind text,
  scope_type text,
  scope_id uuid,
  period_start date,
  period_end date,
  title text,
  sources jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  report_id uuid;
  source_record record;
BEGIN
  IF bomi.current_user_account_id() IS NULL
     OR NOT bomi.account_is_active_member(bomi.current_tenant_id(), bomi.current_user_account_id())
     OR NOT bomi.organisation_scope_exists(bomi.current_tenant_id(), scope_type, scope_id)
     OR NOT bomi.current_actor_holds_reporting_permission('reporting.prepare', scope_type, scope_id)
  THEN
    RAISE EXCEPTION 'reporting access is not granted' USING ERRCODE = '42501';
  END IF;
  IF report_kind NOT IN (
    'owner_executive', 'departmental', 'sales', 'expense', 'inventory',
    'production', 'workforce', 'exception_monitoring', 'performance'
  ) THEN
    RAISE EXCEPTION 'a report kind is not recognised' USING ERRCODE = '23514';
  END IF;
  IF sources IS NULL OR pg_catalog.jsonb_typeof(sources) <> 'array' OR pg_catalog.jsonb_array_length(sources) < 1 THEN
    RAISE EXCEPTION 'a report must cite a record' USING ERRCODE = '23514';
  END IF;
  report_id := pg_catalog.gen_random_uuid();
  PERFORM pg_catalog.set_config('bomi.reporting_record', 'open', true);
  INSERT INTO public.management_reports (
    id, tenant_id, report_kind, title, period_start, period_end, scope_type, scope_id, owner_user_account_id
  ) VALUES (
    report_id, bomi.current_tenant_id(), report_kind, title, period_start, period_end, scope_type, scope_id,
    bomi.current_user_account_id()
  );
  FOR source_record IN
    SELECT source.source_module, source.source_kind, source.source_id
    FROM pg_catalog.jsonb_to_recordset(sources) AS source(source_module text, source_kind text, source_id uuid)
  LOOP
    INSERT INTO public.management_report_sources (
      tenant_id, report_id, source_module, source_kind, source_id, scope_type, scope_id, owner_user_account_id
    ) VALUES (
      bomi.current_tenant_id(), report_id, source_record.source_module, source_record.source_kind, source_record.source_id,
      scope_type, scope_id, bomi.current_user_account_id()
    );
  END LOOP;
  PERFORM pg_catalog.set_config('bomi.reporting_record', '', true);
  RETURN report_id;
END
$$;

COMMENT ON FUNCTION bomi.prepare_management_report(text, text, uuid, date, date, text, jsonb) IS
  'Records one management report and the records it cites. It does not post a journal, move stock, or copy a balance.';

CREATE OR REPLACE FUNCTION bomi.record_operational_exception(
  source_module text,
  source_kind text,
  source_id uuid,
  scope_type text,
  scope_id uuid,
  description text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  exception_id uuid;
BEGIN
  IF bomi.current_user_account_id() IS NULL
     OR NOT bomi.account_is_active_member(bomi.current_tenant_id(), bomi.current_user_account_id())
     OR NOT bomi.current_actor_holds_reporting_permission('reporting.record_exception', scope_type, scope_id)
  THEN
    RAISE EXCEPTION 'reporting access is not granted' USING ERRCODE = '42501';
  END IF;
  PERFORM pg_catalog.set_config('bomi.reporting_record', 'open', true);
  INSERT INTO public.operational_exceptions (
    tenant_id, source_module, source_kind, source_id, description, scope_type, scope_id, owner_user_account_id
  ) VALUES (
    bomi.current_tenant_id(), source_module, source_kind, source_id, description, scope_type, scope_id,
    bomi.current_user_account_id()
  ) RETURNING id INTO exception_id;
  PERFORM pg_catalog.set_config('bomi.reporting_record', '', true);
  RETURN exception_id;
END
$$;

COMMENT ON FUNCTION bomi.record_operational_exception(text, text, uuid, text, uuid, text) IS
  'Records an exception against one existing record. It does not change that record.';

CREATE OR REPLACE FUNCTION bomi.review_operational_exception(
  exception_id uuid,
  finding text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  review_id uuid;
BEGIN
  PERFORM pg_catalog.set_config('bomi.reporting_record', 'open', true);
  INSERT INTO public.exception_reviews (
    tenant_id, exception_id, finding, scope_type, scope_id, owner_user_account_id
  ) VALUES (
    bomi.current_tenant_id(), review_operational_exception.exception_id, finding,
    'business', '00000000-0000-4000-8000-000000000000', bomi.current_user_account_id()
  ) RETURNING id INTO review_id;
  PERFORM pg_catalog.set_config('bomi.reporting_record', '', true);
  RETURN review_id;
END
$$;

COMMENT ON FUNCTION bomi.review_operational_exception(uuid, text) IS
  'Records a review by a different actor. It does not change the exception.';

CREATE OR REPLACE FUNCTION bomi.review_evidence(
  evidence_object_id uuid,
  finding text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  review_id uuid;
BEGIN
  PERFORM pg_catalog.set_config('bomi.reporting_record', 'open', true);
  INSERT INTO public.evidence_reviews (
    tenant_id, evidence_object_id, finding, scope_type, scope_id, owner_user_account_id
  ) VALUES (
    bomi.current_tenant_id(), review_evidence.evidence_object_id, finding,
    'business', '00000000-0000-4000-8000-000000000000', bomi.current_user_account_id()
  ) RETURNING id INTO review_id;
  PERFORM pg_catalog.set_config('bomi.reporting_record', '', true);
  RETURN review_id;
END
$$;

COMMENT ON FUNCTION bomi.review_evidence(uuid, text) IS
  'Records a review of one original. It does not change the original and it is not an annotation.';

CREATE OR REPLACE FUNCTION bomi.open_assurance_investigation(
  scope_type text,
  scope_id uuid,
  title text,
  source_module text,
  source_kind text,
  source_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  investigation_id uuid;
BEGIN
  IF bomi.current_user_account_id() IS NULL
     OR NOT bomi.account_is_active_member(bomi.current_tenant_id(), bomi.current_user_account_id())
     OR NOT bomi.current_actor_holds_reporting_permission('reporting.open_investigation', scope_type, scope_id)
  THEN
    RAISE EXCEPTION 'reporting access is not granted' USING ERRCODE = '42501';
  END IF;
  PERFORM pg_catalog.set_config('bomi.reporting_record', 'open', true);
  INSERT INTO public.assurance_investigations (
    tenant_id, title, opening_source_module, opening_source_kind, opening_source_id,
    scope_type, scope_id, owner_user_account_id
  ) VALUES (
    bomi.current_tenant_id(), title, source_module, source_kind, source_id, scope_type, scope_id,
    bomi.current_user_account_id()
  ) RETURNING id INTO investigation_id;
  PERFORM pg_catalog.set_config('bomi.reporting_record', '', true);
  RETURN investigation_id;
END
$$;

COMMENT ON FUNCTION bomi.open_assurance_investigation(text, uuid, text, text, text, uuid) IS
  'Opens an investigation that cites one record. It does not decide a task, post a journal, or move stock.';

CREATE OR REPLACE FUNCTION bomi.record_assurance_finding(
  investigation_id uuid,
  source_module text,
  source_kind text,
  source_id uuid,
  finding text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  finding_id uuid;
BEGIN
  PERFORM pg_catalog.set_config('bomi.reporting_record', 'open', true);
  INSERT INTO public.assurance_findings (
    tenant_id, investigation_id, source_module, source_kind, source_id, finding,
    scope_type, scope_id, owner_user_account_id
  ) VALUES (
    bomi.current_tenant_id(), record_assurance_finding.investigation_id, source_module, source_kind, source_id, finding,
    'business', '00000000-0000-4000-8000-000000000000', bomi.current_user_account_id()
  ) RETURNING id INTO finding_id;
  PERFORM pg_catalog.set_config('bomi.reporting_record', '', true);
  RETURN finding_id;
END
$$;

COMMENT ON FUNCTION bomi.record_assurance_finding(uuid, text, text, uuid, text) IS
  'Records a finding that cites a record. It does not change the investigation or the cited record.';

REVOKE ALL ON FUNCTION bomi.current_actor_holds_reporting_permission(text, text, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.reporting_require_source(text, uuid, text, text, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.reject_invalid_reporting_permission() FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.enforce_reporting_write() FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.enforce_management_report_sources() FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.prepare_management_report(text, text, uuid, date, date, text, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.record_operational_exception(text, text, uuid, text, uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.review_operational_exception(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.review_evidence(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.open_assurance_investigation(text, uuid, text, text, text, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.record_assurance_finding(uuid, text, text, uuid, text) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION bomi.current_actor_holds_reporting_permission(text, text, uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.reporting_require_source(text, uuid, text, text, uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.reject_invalid_reporting_permission() TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.enforce_reporting_write() TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.enforce_management_report_sources() TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.prepare_management_report(text, text, uuid, date, date, text, jsonb) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.record_operational_exception(text, text, uuid, text, uuid, text) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.review_operational_exception(uuid, text) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.review_evidence(uuid, text) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.open_assurance_investigation(text, uuid, text, text, text, uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.record_assurance_finding(uuid, text, text, uuid, text) TO bomi_app;

CREATE TRIGGER management_reports_enforce BEFORE INSERT OR UPDATE OR DELETE ON management_reports
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_reporting_write();
CREATE TRIGGER management_reports_audit AFTER INSERT OR UPDATE ON management_reports
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();
CREATE CONSTRAINT TRIGGER management_reports_must_cite
  AFTER INSERT ON management_reports
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  EXECUTE FUNCTION bomi.enforce_management_report_sources();

CREATE TRIGGER management_report_sources_enforce BEFORE INSERT OR UPDATE OR DELETE ON management_report_sources
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_reporting_write();
CREATE TRIGGER management_report_sources_audit AFTER INSERT OR UPDATE ON management_report_sources
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER operational_exceptions_enforce BEFORE INSERT OR UPDATE OR DELETE ON operational_exceptions
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_reporting_write();
CREATE TRIGGER operational_exceptions_audit AFTER INSERT OR UPDATE ON operational_exceptions
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER exception_reviews_enforce BEFORE INSERT OR UPDATE OR DELETE ON exception_reviews
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_reporting_write();
CREATE TRIGGER exception_reviews_audit AFTER INSERT OR UPDATE ON exception_reviews
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER evidence_reviews_enforce BEFORE INSERT OR UPDATE OR DELETE ON evidence_reviews
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_reporting_write();
CREATE TRIGGER evidence_reviews_audit AFTER INSERT OR UPDATE ON evidence_reviews
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER assurance_investigations_enforce BEFORE INSERT OR UPDATE OR DELETE ON assurance_investigations
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_reporting_write();
CREATE TRIGGER assurance_investigations_audit AFTER INSERT OR UPDATE ON assurance_investigations
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER assurance_findings_enforce BEFORE INSERT OR UPDATE OR DELETE ON assurance_findings
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_reporting_write();
CREATE TRIGGER assurance_findings_audit AFTER INSERT OR UPDATE ON assurance_findings
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER reporting_permission_grants_administer BEFORE INSERT OR UPDATE ON reporting_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_grant_administration();
CREATE TRIGGER reporting_permission_grants_owner BEFORE INSERT OR UPDATE ON reporting_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER reporting_permission_grants_scope BEFORE INSERT OR UPDATE ON reporting_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER reporting_permission_grants_permission BEFORE INSERT OR UPDATE ON reporting_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_invalid_reporting_permission();
CREATE TRIGGER reporting_permission_grants_audit AFTER INSERT OR UPDATE ON reporting_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();
