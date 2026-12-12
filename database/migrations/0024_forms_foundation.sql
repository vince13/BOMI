-- BOMI forms foundation (Phase 1). Additive; prepared for review, not applied to hosted here.
-- Root platform capability: templates + instances + attachments + document links.
-- Reuses tenants, users, evidence_objects, workflow and audit. No new ledger/permission store.

CREATE TABLE form_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NULL REFERENCES tenants (id),
  code text NOT NULL,
  version integer NOT NULL CHECK (version >= 1),
  title text NOT NULL,
  industry text NULL,
  schema jsonb NOT NULL CHECK (jsonb_typeof(schema) = 'object'),
  print_layout jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(print_layout) = 'object'),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('draft','active','retired')),
  created_by uuid NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE form_templates IS 'Versioned form definitions. tenant_id NULL = platform pack; instances pin a version.';

CREATE UNIQUE INDEX form_templates_platform_code_version
  ON form_templates (COALESCE(tenant_id, '00000000-0000-0000-0000-000000000000'::uuid), code, version);

CREATE TABLE form_instances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  template_id uuid NOT NULL REFERENCES form_templates (id),
  template_code text NOT NULL,
  template_version integer NOT NULL,
  scope_type text NOT NULL CHECK (scope_type IN ('tenant','legal_entity','business','brand','branch','location')),
  scope_id uuid NULL,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','submitted','under_review','approved','rejected','clarification_required','void')),
  revision integer NOT NULL DEFAULT 1 CHECK (revision >= 1),
  data jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(data) = 'object'),
  subtotal numeric(18,4) NULL CHECK (subtotal IS NULL OR subtotal >= 0),
  tax numeric(18,4) NULL CHECK (tax IS NULL OR tax >= 0),
  total numeric(18,4) NULL CHECK (total IS NULL OR total >= 0),
  currency text NULL,
  submitter_name text NULL,
  submitter_phone text NULL,
  submitted_by uuid NULL REFERENCES user_accounts (id),
  submitted_at timestamptz NULL,
  approved_by uuid NULL REFERENCES user_accounts (id),
  approved_at timestamptz NULL,
  reviewed_by uuid NULL REFERENCES user_accounts (id),
  reviewed_at timestamptz NULL,
  review_reason text NULL,
  public_token_hash text NULL,
  token_expires_at timestamptz NULL,
  channel text NOT NULL DEFAULT 'internal' CHECK (channel IN ('internal','public_link')),
  workflow_task_id uuid NULL,
  void_reason text NULL,
  created_by uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  CHECK ((scope_type = 'tenant' AND scope_id IS NULL) OR (scope_type <> 'tenant' AND scope_id IS NOT NULL)),
  CHECK (status NOT IN ('submitted','under_review','approved') OR (submitted_at IS NOT NULL AND (submitted_by IS NOT NULL OR channel = 'public_link'))),
  CHECK (status <> 'approved' OR (approved_by IS NOT NULL AND approved_at IS NOT NULL)),
  CHECK (approved_by IS NULL OR submitted_by IS NULL OR approved_by <> submitted_by),
  CHECK (approved_by IS NULL OR approved_by <> created_by),
  CHECK (reviewed_by IS NULL OR reviewed_by <> created_by)
);
COMMENT ON TABLE form_instances IS 'One filled form. Only approved rows count or post money. Approved data is immutable; corrections use void/new revision.';
CREATE UNIQUE INDEX form_instances_public_token ON form_instances (public_token_hash) WHERE public_token_hash IS NOT NULL;
CREATE INDEX form_instances_tenant_status_idx ON form_instances (tenant_id, status, created_at DESC);
CREATE INDEX form_instances_tenant_scope_idx ON form_instances (tenant_id, scope_type, scope_id);
CREATE INDEX form_instances_tenant_template_idx ON form_instances (tenant_id, template_code, created_at DESC);

CREATE TABLE form_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  instance_id uuid NOT NULL,
  evidence_object_id uuid NOT NULL,
  kind text NOT NULL DEFAULT 'supporting' CHECK (kind IN ('scan','photo','pdf','supporting')),
  created_by uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, instance_id, evidence_object_id),
  FOREIGN KEY (tenant_id, instance_id) REFERENCES form_instances (tenant_id, id),
  FOREIGN KEY (tenant_id, evidence_object_id) REFERENCES evidence_objects (tenant_id, id)
);
COMMENT ON TABLE form_attachments IS 'Links a form to retained evidence metadata. Evidence metadata is not proof of upload/retention.';

CREATE TABLE document_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  instance_id uuid NOT NULL,
  entity_type text NOT NULL CHECK (entity_type IN ('procurement_order','procurement_receipt','finance_invoice','finance_payment','finance_journal','employment','asset','supplier','other')),
  entity_id uuid NOT NULL,
  relation text NOT NULL DEFAULT 'source' CHECK (relation IN ('source','supports','created_from','settles')),
  created_by uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, instance_id, entity_type, entity_id),
  FOREIGN KEY (tenant_id, instance_id) REFERENCES form_instances (tenant_id, id)
);
COMMENT ON TABLE document_links IS 'Generic link from a form to a canonical record. No duplicate canonical store.';

-- Status transitions, immutability, server-derived identity and scope checks.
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

  IF OLD.status IN ('submitted','under_review','approved')
     AND NEW.data IS DISTINCT FROM OLD.data THEN
    RAISE EXCEPTION 'submitted or approved form data is immutable' USING ERRCODE = '42501';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    allowed := CASE OLD.status
      WHEN 'draft' THEN NEW.status IN ('submitted','void')
      WHEN 'clarification_required' THEN NEW.status IN ('draft','submitted','void')
      WHEN 'submitted' THEN NEW.status IN ('under_review','approved','rejected','clarification_required','void')
      WHEN 'under_review' THEN NEW.status IN ('approved','rejected','clarification_required','void')
      WHEN 'approved' THEN NEW.status IN ('void')
      WHEN 'rejected' THEN NEW.status IN ('void')
      WHEN 'void' THEN false
      ELSE false
    END;
    IF NOT allowed THEN
      RAISE EXCEPTION 'invalid form transition % -> %', OLD.status, NEW.status USING ERRCODE = '23514';
    END IF;
    IF NEW.status IN ('approved','rejected','clarification_required')
       AND OLD.status IN ('submitted','under_review') THEN
      IF NEW.reviewed_by IS NULL THEN
        RAISE EXCEPTION 'reviewer is required' USING ERRCODE = '23514';
      END IF;
      IF NEW.reviewed_by = NEW.submitted_by OR NEW.reviewed_by = NEW.created_by THEN
        RAISE EXCEPTION 'the submitter cannot review the form' USING ERRCODE = '42501';
      END IF;
      IF NEW.status <> 'approved'
         AND (NEW.review_reason IS NULL OR pg_catalog.length(pg_catalog.btrim(NEW.review_reason)) = 0) THEN
        RAISE EXCEPTION 'review reason is required' USING ERRCODE = '23514';
      END IF;
      IF NEW.status = 'approved' AND NEW.approved_by IS DISTINCT FROM NEW.reviewed_by THEN
        RAISE EXCEPTION 'approved_by must equal the reviewer' USING ERRCODE = '23514';
      END IF;
    END IF;
  END IF;

  NEW.revision := OLD.revision + 1;
  NEW.updated_at := pg_catalog.now();
  RETURN NEW;
END
$$;

CREATE TRIGGER form_instances_enforce BEFORE INSERT OR UPDATE ON form_instances
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_form_instance_write();
CREATE TRIGGER form_instances_audit AFTER INSERT OR UPDATE ON form_instances
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();
CREATE TRIGGER form_attachments_audit AFTER INSERT ON form_attachments
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();
CREATE TRIGGER document_links_audit AFTER INSERT ON document_links
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

REVOKE ALL ON FUNCTION bomi.enforce_form_instance_write() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.enforce_form_instance_write() TO bomi_app;

INSERT INTO form_templates (code, version, title, industry, schema, status) VALUES
  ('purchase_order', 1, 'Purchase order', 'F&B', $schema${"sections": [{"key": "header", "title": "Order", "fields": [{"key": "supplier", "label": "Supplier", "type": "text", "required": true}, {"key": "supplierContact", "label": "Supplier contact", "type": "text"}, {"key": "supplierAddress", "label": "Supplier address", "type": "textarea"}, {"key": "orderDate", "label": "Order date", "type": "date", "required": true}, {"key": "requiredDate", "label": "Required delivery date", "type": "date"}, {"key": "deliveryLocation", "label": "Delivery location", "type": "text"}, {"key": "paymentTerms", "label": "Payment terms", "type": "text"}]}, {"key": "items", "title": "Items", "type": "line_items", "columns": [{"key": "description", "label": "Item / specification", "type": "text", "required": true}, {"key": "qty", "label": "Qty", "type": "number", "required": true}, {"key": "unit", "label": "Unit", "type": "text"}, {"key": "unitCost", "label": "Unit cost", "type": "money"}, {"key": "lineTotal", "label": "Line total", "type": "money"}]}, {"key": "totals", "title": "Totals", "fields": [{"key": "subtotal", "label": "Subtotal", "type": "money"}, {"key": "delivery", "label": "Delivery", "type": "money"}, {"key": "tax", "label": "Tax", "type": "money"}, {"key": "total", "label": "Total", "type": "money", "required": true}]}, {"key": "footer", "title": "Notes and signatures", "fields": [{"key": "instructions", "label": "Special instructions", "type": "textarea"}, {"key": "requestedBy", "label": "Requested by", "type": "text"}, {"key": "approvedBy", "label": "Approved by", "type": "text"}, {"key": "supplierAcceptance", "label": "Supplier acceptance", "type": "text"}]}]}$schema$::jsonb, 'active'),
  ('goods_received_note', 1, 'Goods received note', 'F&B', $schema${"sections": [{"key": "header", "title": "Delivery", "fields": [{"key": "poNumber", "label": "Related PO number", "type": "text", "required": true}, {"key": "supplier", "label": "Supplier", "type": "text", "required": true}, {"key": "deliveryNoteNumber", "label": "Delivery note / invoice no.", "type": "text"}, {"key": "dateReceived", "label": "Date received", "type": "date", "required": true}, {"key": "receivedAt", "label": "Received at", "type": "text"}, {"key": "receivedBy", "label": "Received by", "type": "text"}]}, {"key": "items", "title": "Items", "type": "line_items", "columns": [{"key": "description", "label": "Item", "type": "text", "required": true}, {"key": "qtyOrdered", "label": "Qty ordered", "type": "number"}, {"key": "qtyReceived", "label": "Qty received", "type": "number", "required": true}, {"key": "condition", "label": "Condition / discrepancy", "type": "text"}, {"key": "acceptedQty", "label": "Accepted qty", "type": "number"}]}, {"key": "footer", "title": "Discrepancies and signatures", "fields": [{"key": "discrepancies", "label": "Discrepancies / damaged / short-delivered", "type": "textarea"}, {"key": "storekeeper", "label": "Storekeeper", "type": "text"}, {"key": "supervisor", "label": "Supervisor", "type": "text"}]}]}$schema$::jsonb, 'active'),
  ('supplier_invoice_control', 1, 'Supplier invoice / payment control', 'F&B', $schema${"sections": [{"key": "header", "title": "Invoice", "fields": [{"key": "supplier", "label": "Supplier", "type": "text", "required": true}, {"key": "invoiceNumber", "label": "Invoice number", "type": "text", "required": true}, {"key": "invoiceDate", "label": "Invoice date", "type": "date"}, {"key": "poNumber", "label": "Purchase order number", "type": "text"}, {"key": "grnNumber", "label": "Goods received note number", "type": "text"}, {"key": "amount", "label": "Invoice amount", "type": "money", "required": true}, {"key": "currency", "label": "Currency", "type": "text"}, {"key": "checkedAgainstDelivery", "label": "Checked against delivery", "type": "select", "options": ["yes", "no"]}, {"key": "discrepancy", "label": "Discrepancy / query", "type": "textarea"}, {"key": "paymentDueDate", "label": "Payment due date", "type": "date"}, {"key": "paymentStatus", "label": "Payment status", "type": "select", "options": ["unpaid", "part_paid", "paid"]}, {"key": "paymentReference", "label": "Payment reference", "type": "text"}]}, {"key": "footer", "title": "Signatures", "fields": [{"key": "checkedBy", "label": "Checked by", "type": "text"}, {"key": "approvedBy", "label": "Approved by", "type": "text"}]}]}$schema$::jsonb, 'active'),
  ('payment_voucher', 1, 'Payment voucher', 'F&B', $schema${"sections": [{"key": "header", "title": "Payment", "fields": [{"key": "voucherNumber", "label": "Voucher number", "type": "text"}, {"key": "date", "label": "Date", "type": "date", "required": true}, {"key": "payee", "label": "Payee / supplier", "type": "text", "required": true}, {"key": "department", "label": "Department", "type": "text"}, {"key": "purpose", "label": "Purpose / description", "type": "textarea", "required": true}, {"key": "amount", "label": "Amount", "type": "money", "required": true}, {"key": "amountWords", "label": "Amount in words", "type": "text"}, {"key": "method", "label": "Payment method", "type": "select", "options": ["cash", "transfer", "pos", "cheque"]}, {"key": "reference", "label": "Reference / account details", "type": "text"}, {"key": "supportingDocuments", "label": "Supporting documents", "type": "select", "options": ["invoice", "receipt", "other"]}]}, {"key": "footer", "title": "Signatures", "fields": [{"key": "preparedBy", "label": "Prepared by", "type": "text"}, {"key": "checkedBy", "label": "Checked by", "type": "text"}, {"key": "approvedBy", "label": "Approved by", "type": "text"}, {"key": "receivedBy", "label": "Received by", "type": "text"}]}]}$schema$::jsonb, 'active'),
  ('petty_cash', 1, 'Petty cash requisition and retirement', 'F&B', $schema${"sections": [{"key": "request", "title": "Request", "fields": [{"key": "formNumber", "label": "Form number", "type": "text"}, {"key": "date", "label": "Date", "type": "date", "required": true}, {"key": "requestedBy", "label": "Requested by", "type": "text", "required": true}, {"key": "department", "label": "Department", "type": "text"}, {"key": "amountRequested", "label": "Amount requested", "type": "money", "required": true}, {"key": "purpose", "label": "Purpose", "type": "textarea", "required": true}, {"key": "decision", "label": "Decision", "type": "select", "options": ["approved", "declined"]}, {"key": "approvedAmount", "label": "Approved amount", "type": "money"}, {"key": "authorisedBy", "label": "Authorised by", "type": "text"}]}, {"key": "items", "title": "Items", "type": "line_items", "columns": [{"key": "date", "label": "Date", "type": "date"}, {"key": "description", "label": "Expense description", "type": "text", "required": true}, {"key": "receiptNumber", "label": "Receipt no.", "type": "text"}, {"key": "amount", "label": "Amount", "type": "money", "required": true}]}, {"key": "retirement", "title": "Retirement", "fields": [{"key": "totalSpent", "label": "Total spent", "type": "money"}, {"key": "balanceReturned", "label": "Balance returned", "type": "money"}, {"key": "amountDue", "label": "Amount due", "type": "money"}, {"key": "checkedBy", "label": "Checked by", "type": "text"}, {"key": "cashReceivedBy", "label": "Cash returned / received by", "type": "text"}]}]}$schema$::jsonb, 'active');


-- Public link access (no session actor). Token is hashed; expiry and status are enforced here.
CREATE OR REPLACE FUNCTION bomi.form_public_get(p_token_hash text)
RETURNS TABLE (
  form_id uuid, template_code text, template_version integer, title text, schema jsonb, data jsonb,
  status text, scope_type text, scope_id uuid, expires_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT i.id, i.template_code, i.template_version, t.title, t.schema, i.data,
         i.status, i.scope_type, i.scope_id, i.token_expires_at
    FROM public.form_instances AS i
    JOIN public.form_templates AS t ON t.id = i.template_id
   WHERE i.public_token_hash = p_token_hash
     AND i.token_expires_at > pg_catalog.now()
     AND i.status IN ('draft','clarification_required')
$$;

CREATE OR REPLACE FUNCTION bomi.form_public_submit(
  p_token_hash text,
  p_data jsonb,
  p_name text,
  p_phone text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  v_id uuid;
  v_status text;
BEGIN
  SELECT i.id, i.status INTO v_id, v_status
    FROM public.form_instances AS i
   WHERE i.public_token_hash = p_token_hash
     AND i.token_expires_at > pg_catalog.now()
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'form link is invalid or expired' USING ERRCODE = '42501';
  END IF;
  IF v_status NOT IN ('draft','clarification_required') THEN
    RAISE EXCEPTION 'form link is no longer open' USING ERRCODE = '42501';
  END IF;
  IF p_data IS NULL OR pg_catalog.jsonb_typeof(p_data) <> 'object' THEN
    RAISE EXCEPTION 'form data must be an object' USING ERRCODE = '23514';
  END IF;
  IF p_name IS NULL OR pg_catalog.length(pg_catalog.btrim(p_name)) = 0 THEN
    RAISE EXCEPTION 'submitter name is required' USING ERRCODE = '23514';
  END IF;
  UPDATE public.form_instances
     SET data = p_data,
         submitter_name = pg_catalog.btrim(p_name),
         submitter_phone = NULLIF(pg_catalog.btrim(COALESCE(p_phone, '')), ''),
         channel = 'public_link',
         status = 'submitted',
         submitted_at = pg_catalog.now(),
         reviewed_by = NULL,
         reviewed_at = NULL,
         review_reason = NULL,
         public_token_hash = NULL
   WHERE id = v_id;
  RETURN v_id;
END
$$;

REVOKE ALL ON FUNCTION bomi.form_public_get(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.form_public_submit(text, jsonb, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.form_public_get(text) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.form_public_submit(text, jsonb, text, text) TO bomi_app;
