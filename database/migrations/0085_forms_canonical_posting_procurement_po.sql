-- Forms slice 4: posting lifecycle, multi-line purchase orders, document linkage.
-- Backward compatible: legacy procurement_orders without purchase_order_id unchanged.

ALTER TABLE form_instances
  DROP CONSTRAINT IF EXISTS form_instances_status_check;

ALTER TABLE form_instances
  ADD COLUMN IF NOT EXISTS posting_error text NULL,
  ADD COLUMN IF NOT EXISTS posting_attempted_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS posted_at timestamptz NULL;

ALTER TABLE form_instances
  ADD CONSTRAINT form_instances_status_check
  CHECK (status IN (
    'draft',
    'submitted',
    'under_review',
    'approved',
    'approved_pending_posting',
    'posted',
    'posting_failed',
    'rejected',
    'clarification_required',
    'void'
  ));

COMMENT ON COLUMN form_instances.posting_error IS
  'Last canonical posting failure message. Cleared on successful post.';

CREATE TABLE IF NOT EXISTS form_posting_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  instance_id uuid NOT NULL,
  idempotency_key text NOT NULL,
  status text NOT NULL CHECK (status IN ('in_progress', 'succeeded', 'failed')),
  error_message text NULL,
  created_by uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz NULL,
  UNIQUE (tenant_id, instance_id, idempotency_key),
  FOREIGN KEY (tenant_id, instance_id) REFERENCES form_instances (tenant_id, id)
);

COMMENT ON TABLE form_posting_attempts IS
  'Durable idempotency guard for canonical posting. One succeeded attempt per instance+key.';

CREATE INDEX IF NOT EXISTS form_posting_attempts_instance_idx
  ON form_posting_attempts (tenant_id, instance_id, created_at DESC);

CREATE TABLE procurement_purchase_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  supplier_id uuid NOT NULL,
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  document_number text NOT NULL DEFAULT '',
  order_date date NULL,
  required_date date NULL,
  delivery_location text NOT NULL DEFAULT '',
  payment_terms text NOT NULL DEFAULT '',
  currency text NOT NULL DEFAULT 'NGN',
  subtotal numeric(18, 4) NULL CHECK (subtotal IS NULL OR subtotal >= 0),
  tax numeric(18, 4) NULL CHECK (tax IS NULL OR tax >= 0),
  total numeric(18, 4) NULL CHECK (total IS NULL OR total >= 0),
  source_form_instance_id uuid NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, source_form_instance_id),
  FOREIGN KEY (tenant_id, supplier_id) REFERENCES procurement_suppliers (tenant_id, id)
);

COMMENT ON TABLE procurement_purchase_orders IS
  'Multi-line purchase order header. One header per approved PO form. Legacy single-item orders may omit this.';

CREATE TABLE procurement_purchase_order_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  purchase_order_id uuid NOT NULL,
  line_number integer NOT NULL CHECK (line_number >= 1),
  item_id uuid NULL,
  description text NOT NULL CHECK (length(btrim(description)) > 0),
  quantity numeric(20, 4) NOT NULL CHECK (quantity > 0),
  unit text NOT NULL DEFAULT '',
  unit_cost numeric(18, 4) NULL CHECK (unit_cost IS NULL OR unit_cost >= 0),
  line_total numeric(18, 4) NULL CHECK (line_total IS NULL OR line_total >= 0),
  fulfillment_order_id uuid NULL,
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, purchase_order_id, line_number),
  FOREIGN KEY (tenant_id, purchase_order_id) REFERENCES procurement_purchase_orders (tenant_id, id),
  FOREIGN KEY (tenant_id, item_id) REFERENCES inventory_items (tenant_id, id),
  FOREIGN KEY (tenant_id, fulfillment_order_id) REFERENCES procurement_orders (tenant_id, id)
);

COMMENT ON TABLE procurement_purchase_order_lines IS
  'Line on a purchase order. Stock lines reference inventory_items; fulfillment_order_id binds legacy order row.';

ALTER TABLE procurement_orders
  ADD COLUMN IF NOT EXISTS purchase_order_id uuid NULL;

ALTER TABLE procurement_orders
  DROP CONSTRAINT IF EXISTS procurement_orders_purchase_order_id_fkey;

ALTER TABLE procurement_orders
  ADD CONSTRAINT procurement_orders_purchase_order_id_fkey
  FOREIGN KEY (tenant_id, purchase_order_id)
  REFERENCES procurement_purchase_orders (tenant_id, id);

ALTER TABLE document_links
  DROP CONSTRAINT IF EXISTS document_links_entity_type_check;

ALTER TABLE document_links
  ADD CONSTRAINT document_links_entity_type_check
  CHECK (entity_type IN (
    'procurement_purchase_order',
    'procurement_order',
    'procurement_receipt',
    'finance_invoice',
    'finance_payment',
    'finance_journal',
    'employment',
    'asset',
    'supplier',
    'other'
  ));

CREATE OR REPLACE FUNCTION bomi.enforce_form_instance_write()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
DECLARE allowed boolean := false;
BEGIN
  IF TG_OP = 'INSERT' AND CURRENT_USER = 'bomi_app' THEN
    NEW.tenant_id := bomi.current_tenant_id();
    NEW.created_by := bomi.current_user_account_id();
    NEW.status := 'draft';
    NEW.revision := 1;
    NEW.submitted_by := NULL; NEW.submitted_at := NULL;
    NEW.approved_by := NULL; NEW.approved_at := NULL;
    NEW.created_at := pg_catalog.now(); NEW.updated_at := pg_catalog.now();
  END IF;

  IF CURRENT_USER = 'bomi_app' THEN
    IF NOT bomi.is_active_member(NEW.tenant_id) THEN
      RAISE EXCEPTION 'active tenant membership required' USING ERRCODE = '42501';
    END IF;
    IF NOT bomi.organisation_scope_exists(NEW.tenant_id, NEW.scope_type, NEW.scope_id) THEN
      RAISE EXCEPTION 'organisation scope is not visible in this tenant' USING ERRCODE = '23514';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM public.form_templates t
       WHERE t.id = NEW.template_id AND t.status = 'active'
         AND (t.tenant_id IS NULL OR t.tenant_id = NEW.tenant_id)
    ) THEN
      RAISE EXCEPTION 'form template is not active for this tenant' USING ERRCODE = '23514';
    END IF;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.scope_type <> 'tenant' AND NEW.scope_id IS NULL THEN
      RAISE EXCEPTION 'scope id is required' USING ERRCODE = '23514';
    END IF;
    NEW.updated_at := pg_catalog.now();
    RETURN NEW;
  END IF;

  IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
     OR NEW.id IS DISTINCT FROM OLD.id
     OR NEW.template_id IS DISTINCT FROM OLD.template_id
     OR NEW.template_code IS DISTINCT FROM OLD.template_code
     OR NEW.template_version IS DISTINCT FROM OLD.template_version
     OR NEW.created_by IS DISTINCT FROM OLD.created_by
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'form identity cannot change' USING ERRCODE = '42501';
  END IF;

  IF OLD.status IN ('submitted','under_review','approved','approved_pending_posting','posted','posting_failed')
     AND NEW.data IS DISTINCT FROM OLD.data THEN
    RAISE EXCEPTION 'submitted or approved form data is immutable' USING ERRCODE = '42501';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    allowed := CASE OLD.status
      WHEN 'draft' THEN NEW.status IN ('submitted','void')
      WHEN 'clarification_required' THEN NEW.status IN ('draft','submitted','void')
      WHEN 'submitted' THEN NEW.status IN ('under_review','approved','approved_pending_posting','rejected','clarification_required','void')
      WHEN 'under_review' THEN NEW.status IN ('approved','approved_pending_posting','rejected','clarification_required','void')
      WHEN 'approved' THEN NEW.status IN ('void')
      WHEN 'approved_pending_posting' THEN NEW.status IN ('posted','posting_failed','void')
      WHEN 'posting_failed' THEN NEW.status IN ('approved_pending_posting','posted','void')
      WHEN 'posted' THEN NEW.status IN ('void')
      WHEN 'rejected' THEN NEW.status IN ('void')
      WHEN 'void' THEN false
      ELSE false
    END;
    IF NOT allowed THEN
      RAISE EXCEPTION 'invalid form transition % -> %', OLD.status, NEW.status USING ERRCODE = '23514';
    END IF;
    IF NEW.status IN ('approved','approved_pending_posting','rejected','clarification_required')
       AND OLD.status IN ('submitted','under_review') THEN
      IF NEW.reviewed_by IS NULL THEN
        RAISE EXCEPTION 'reviewer is required' USING ERRCODE = '23514';
      END IF;
      IF NEW.reviewed_by = NEW.submitted_by OR NEW.reviewed_by = NEW.created_by THEN
        RAISE EXCEPTION 'the submitter cannot review the form' USING ERRCODE = '42501';
      END IF;
      IF NEW.status NOT IN ('approved','approved_pending_posting')
         AND (NEW.review_reason IS NULL OR pg_catalog.length(pg_catalog.btrim(NEW.review_reason)) = 0) THEN
        RAISE EXCEPTION 'review reason is required' USING ERRCODE = '23514';
      END IF;
      IF NEW.status IN ('approved','approved_pending_posting')
         AND NEW.approved_by IS DISTINCT FROM NEW.reviewed_by THEN
        RAISE EXCEPTION 'approved_by must equal the reviewer' USING ERRCODE = '23514';
      END IF;
    END IF;
    IF NEW.status = 'posted' AND NEW.posted_at IS NULL THEN
      NEW.posted_at := pg_catalog.now();
    END IF;
  END IF;

  NEW.revision := OLD.revision + 1;
  NEW.updated_at := pg_catalog.now();
  RETURN NEW;
END
$$;

REVOKE ALL ON FUNCTION bomi.enforce_form_instance_write() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.enforce_form_instance_write() TO bomi_app;

ALTER TABLE form_instances DROP CONSTRAINT IF EXISTS form_instances_check5;
ALTER TABLE form_instances ADD CONSTRAINT form_instances_check5
  CHECK (status NOT IN ('approved','approved_pending_posting','posted')
         OR (approved_by IS NOT NULL AND approved_at IS NOT NULL));

REVOKE ALL ON TABLE form_posting_attempts, procurement_purchase_orders, procurement_purchase_order_lines FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE ON form_posting_attempts, procurement_purchase_orders, procurement_purchase_order_lines TO bomi_app;

ALTER TABLE form_posting_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE form_posting_attempts FORCE ROW LEVEL SECURITY;
ALTER TABLE procurement_purchase_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE procurement_purchase_orders FORCE ROW LEVEL SECURITY;
ALTER TABLE procurement_purchase_order_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE procurement_purchase_order_lines FORCE ROW LEVEL SECURITY;

CREATE POLICY form_posting_attempts_tenant ON form_posting_attempts
  FOR ALL TO bomi_app
  USING (tenant_id = bomi.current_tenant_id())
  WITH CHECK (tenant_id = bomi.current_tenant_id());

CREATE POLICY procurement_purchase_orders_select ON procurement_purchase_orders
  FOR SELECT TO bomi_app
  USING (
    tenant_id = bomi.current_tenant_id()
    AND EXISTS (
      SELECT 1 FROM procurement_permission_grants g
      WHERE g.tenant_id = procurement_purchase_orders.tenant_id
        AND g.actor_user_account_id = bomi.current_user_account_id()
        AND g.permission_id = (SELECT id FROM permissions WHERE code = 'procurement.read')
        AND g.scope_type = procurement_purchase_orders.scope_type
        AND g.scope_id = procurement_purchase_orders.scope_id
        AND g.revoked_at IS NULL
    )
  );

CREATE POLICY procurement_purchase_orders_insert ON procurement_purchase_orders
  FOR INSERT TO bomi_app
  WITH CHECK (
    tenant_id = bomi.current_tenant_id()
    AND EXISTS (
      SELECT 1 FROM procurement_permission_grants g
      WHERE g.tenant_id = procurement_purchase_orders.tenant_id
        AND g.actor_user_account_id = bomi.current_user_account_id()
        AND g.permission_id = (SELECT id FROM permissions WHERE code = 'procurement.order')
        AND g.scope_type = procurement_purchase_orders.scope_type
        AND g.scope_id = procurement_purchase_orders.scope_id
        AND g.revoked_at IS NULL
    )
  );

CREATE POLICY procurement_purchase_order_lines_tenant ON procurement_purchase_order_lines
  FOR ALL TO bomi_app
  USING (tenant_id = bomi.current_tenant_id())
  WITH CHECK (tenant_id = bomi.current_tenant_id());