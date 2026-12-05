-- BOMI-IMPL-011 AI management intelligence and AI-assisted configuration.
-- An analysis cites records. It stores assumptions, uncertainty, and interpretation apart from those records.
-- A configuration proposal stays a proposal. Activation records a human decision and does not create the organisation.
-- No provider is selected and no provider is contacted. A model version is a label, not a credential.
-- This file does not add a screen. authority_limits.enforcement stays not_enforced.

INSERT INTO permissions (id, code, name, duty_scope, description) VALUES
  ('11111111-1111-4111-8111-111111111155', 'ai.read', 'Read AI records', 'shared', 'Read AI analyses, configuration proposals, reviews, and activations at one organisational node.'),
  ('11111111-1111-4111-8111-111111111156', 'ai.record_analysis', 'Record an AI analysis', 'shared', 'Record an explanation, anomaly, risk, forecast, or recommendation that cites existing records. The analysis does not post a journal, move stock, decide a task, or change evidence.'),
  ('11111111-1111-4111-8111-111111111157', 'ai.review_output', 'Review an AI analysis', 'shared', 'Record a human conclusion on an analysis. The reviewer is not the actor who recorded the analysis. The review does not change the analysis.'),
  ('11111111-1111-4111-8111-111111111158', 'ai.propose_configuration', 'Propose a configuration', 'shared', 'Record a business description and a configuration proposal. The proposal does not create a department, a role, a workflow, or a grant.'),
  ('11111111-1111-4111-8111-111111111159', 'ai.review_proposal', 'Review a configuration proposal', 'shared', 'Record a human review of a configuration proposal. The reviewer is not the actor who recorded the proposal. The review does not change the proposal.'),
  ('11111111-1111-4111-8111-111111111160', 'ai.record_activation', 'Record activation of a proposal', 'shared', 'Record that a human accepted a reviewed proposal as advice. Activation does not create organisation rows, grants, journals, stock movements, or workflow decisions.'),
  ('11111111-1111-4111-8111-111111111161', 'ai.register_model', 'Register a model version', 'shared', 'Register a model label, a prompt version, and an evaluation note. No provider is contacted and no credential is stored.');

CREATE TABLE ai_model_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  provider_label text NOT NULL CHECK (length(btrim(provider_label)) > 0),
  version_label text NOT NULL CHECK (length(btrim(version_label)) > 0),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id)
);

COMMENT ON TABLE ai_model_versions IS
  'A model and prompt version label. It stores no credential, endpoint, or vendor selection. Recording it does not call a provider.';

CREATE TABLE ai_prompt_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  model_version_id uuid NOT NULL,
  prompt_text text NOT NULL CHECK (length(btrim(prompt_text)) > 0),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, model_version_id) REFERENCES ai_model_versions (tenant_id, id)
);

COMMENT ON TABLE ai_prompt_versions IS
  'One version of the prompt text used with one model label. The text is stored. It is not executed here.';

CREATE TABLE ai_evaluations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  prompt_version_id uuid NOT NULL,
  evaluation_note text NOT NULL CHECK (length(btrim(evaluation_note)) > 0),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, prompt_version_id) REFERENCES ai_prompt_versions (tenant_id, id)
);

COMMENT ON TABLE ai_evaluations IS
  'An evaluation note for one prompt version. It does not change the prompt, a journal, stock, or evidence.';

CREATE TABLE ai_analyses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  analysis_kind text NOT NULL CHECK (
    analysis_kind IN ('explanation', 'anomaly', 'risk', 'forecast', 'recommendation')
  ),
  model_version_id uuid NOT NULL,
  prompt_version_id uuid NOT NULL,
  assumptions text NOT NULL CHECK (length(btrim(assumptions)) > 0),
  uncertainty text NOT NULL CHECK (length(btrim(uncertainty)) > 0),
  interpretation text NOT NULL CHECK (length(btrim(interpretation)) > 0),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, model_version_id) REFERENCES ai_model_versions (tenant_id, id),
  FOREIGN KEY (tenant_id, prompt_version_id) REFERENCES ai_prompt_versions (tenant_id, id)
);

COMMENT ON TABLE ai_analyses IS
  'Generated analysis. Assumptions, uncertainty, and interpretation are separate from the cited records and from a later human review.';

CREATE TABLE ai_analysis_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  analysis_id uuid NOT NULL,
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
  UNIQUE (tenant_id, analysis_id, source_module, source_kind, source_id),
  FOREIGN KEY (tenant_id, analysis_id) REFERENCES ai_analyses (tenant_id, id)
);

COMMENT ON TABLE ai_analysis_sources IS
  'One cited record. A hospitality room, reservation, stay, or maintenance row can be cited. Construction is an accepted name and a citation fails until that module records the row.';

CREATE TABLE ai_output_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  analysis_id uuid NOT NULL,
  conclusion text NOT NULL CHECK (length(btrim(conclusion)) > 0),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, analysis_id) REFERENCES ai_analyses (tenant_id, id)
);

COMMENT ON TABLE ai_output_reviews IS
  'A human conclusion by a different actor. It does not change the analysis or the cited records.';

CREATE TABLE ai_configuration_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  business_description text NOT NULL CHECK (length(btrim(business_description)) > 0),
  evidence_object_id uuid,
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id)
);

COMMENT ON TABLE ai_configuration_requests IS
  'A business description and an optional original. Recording it does not create an organisation.';

CREATE TABLE ai_configuration_proposals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  request_id uuid NOT NULL,
  proposal_kind text NOT NULL CHECK (
    proposal_kind IN (
      'organisation_structure', 'department', 'position', 'workflow',
      'control', 'kpi', 'industry_requirement'
    )
  ),
  extracted_information text NOT NULL CHECK (length(btrim(extracted_information)) > 0),
  proposal_text text NOT NULL CHECK (length(btrim(proposal_text)) > 0),
  model_version_id uuid NOT NULL,
  prompt_version_id uuid NOT NULL,
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, request_id) REFERENCES ai_configuration_requests (tenant_id, id),
  FOREIGN KEY (tenant_id, model_version_id) REFERENCES ai_model_versions (tenant_id, id),
  FOREIGN KEY (tenant_id, prompt_version_id) REFERENCES ai_prompt_versions (tenant_id, id)
);

COMMENT ON TABLE ai_configuration_proposals IS
  'A proposed structure, department, position, workflow, control, KPI, or industry requirement. It does not insert those records.';

CREATE TABLE ai_proposal_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  proposal_id uuid NOT NULL,
  conclusion text NOT NULL CHECK (length(btrim(conclusion)) > 0),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, proposal_id) REFERENCES ai_configuration_proposals (tenant_id, id)
);

COMMENT ON TABLE ai_proposal_reviews IS
  'A human review by a different actor. It does not change the proposal.';

CREATE TABLE ai_proposal_activations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  proposal_id uuid NOT NULL,
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, proposal_id) REFERENCES ai_configuration_proposals (tenant_id, id)
);

COMMENT ON TABLE ai_proposal_activations IS
  'A human record that a reviewed proposal was accepted as advice. It does not create departments, roles, grants, journals, stock, tasks, or evidence.';

CREATE TABLE ai_permission_grants (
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

CREATE UNIQUE INDEX ai_permission_grants_active_key
  ON ai_permission_grants (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id)
  WHERE status = 'active';

COMMENT ON TABLE ai_permission_grants IS
  'One AI permission at one node. One permission does not imply another. The actor cannot grant themselves.';

CREATE INDEX ai_model_versions_scope_idx ON ai_model_versions (tenant_id, scope_id);
CREATE INDEX ai_prompt_versions_model_idx ON ai_prompt_versions (tenant_id, model_version_id);
CREATE INDEX ai_evaluations_prompt_idx ON ai_evaluations (tenant_id, prompt_version_id);
CREATE INDEX ai_analyses_scope_idx ON ai_analyses (tenant_id, scope_id);
CREATE INDEX ai_analysis_sources_analysis_idx ON ai_analysis_sources (tenant_id, analysis_id);
CREATE INDEX ai_output_reviews_scope_idx ON ai_output_reviews (tenant_id, scope_id);
CREATE INDEX ai_configuration_requests_scope_idx ON ai_configuration_requests (tenant_id, scope_id);
CREATE INDEX ai_configuration_proposals_request_idx ON ai_configuration_proposals (tenant_id, request_id);
CREATE INDEX ai_proposal_reviews_scope_idx ON ai_proposal_reviews (tenant_id, scope_id);
CREATE INDEX ai_proposal_activations_scope_idx ON ai_proposal_activations (tenant_id, scope_id);

CREATE OR REPLACE FUNCTION bomi.current_actor_holds_ai_permission(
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
    FROM public.ai_permission_grants AS access_grant
    JOIN public.permissions AS permission ON permission.id = access_grant.permission_id
    WHERE access_grant.tenant_id = bomi.current_tenant_id()
      AND access_grant.actor_user_account_id = bomi.current_user_account_id()
      AND permission.code = current_actor_holds_ai_permission.permission_code
      AND access_grant.scope_type = current_actor_holds_ai_permission.scope_type
      AND access_grant.scope_id IS NOT DISTINCT FROM current_actor_holds_ai_permission.scope_id
      AND access_grant.status = 'active'
  )
$$;

COMMENT ON FUNCTION bomi.current_actor_holds_ai_permission(text, text, uuid) IS
  'True only for the session actor, the named AI permission, and the same node. An AI permission does not grant finance, stock, evidence, workflow, or organisation authority.';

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
  ELSE
    RAISE EXCEPTION 'an analysis source is not recognised' USING ERRCODE = '23514';
  END IF;
END
$$;

COMMENT ON FUNCTION bomi.ai_require_source(text, uuid, text, text, uuid) IS
  'Proves one cited record exists at the analysis node and that the session actor can read it. A caller-supplied id is not authority.';

CREATE OR REPLACE FUNCTION bomi.reject_invalid_ai_permission()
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
    'ai.read',
    'ai.record_analysis',
    'ai.review_output',
    'ai.propose_configuration',
    'ai.review_proposal',
    'ai.record_activation',
    'ai.register_model'
  ) THEN
    RAISE EXCEPTION 'permission is outside ai access' USING ERRCODE = '23514';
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
      RAISE EXCEPTION 'an ai permission grant cannot be widened' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION bomi.enforce_ai_write()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
DECLARE
  parent_scope_type text;
  parent_scope_id uuid;
  parent_owner uuid;
  parent_model uuid;
  review_count integer;
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'an ai record cannot be removed' USING ERRCODE = '42501';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'an ai record cannot be changed' USING ERRCODE = '42501';
  END IF;
  IF pg_catalog.current_setting('bomi.ai_record', true) IS DISTINCT FROM 'open' THEN
    RAISE EXCEPTION 'an ai record is recorded through the ai function' USING ERRCODE = '42501';
  END IF;

  NEW.tenant_id := bomi.current_tenant_id();
  NEW.owner_user_account_id := bomi.current_user_account_id();
  IF NEW.tenant_id IS NULL OR NEW.owner_user_account_id IS NULL THEN
    RAISE EXCEPTION 'ai access is not granted' USING ERRCODE = '42501';
  END IF;
  IF NOT bomi.account_is_active_member(NEW.tenant_id, NEW.owner_user_account_id) THEN
    RAISE EXCEPTION 'ai access is not granted' USING ERRCODE = '42501';
  END IF;

  IF TG_TABLE_NAME = 'ai_model_versions' THEN
    IF NOT bomi.organisation_scope_exists(NEW.tenant_id, NEW.scope_type, NEW.scope_id) THEN
      RAISE EXCEPTION 'ai access is not granted' USING ERRCODE = '42501';
    END IF;
    IF NOT bomi.current_actor_holds_ai_permission('ai.register_model', NEW.scope_type, NEW.scope_id) THEN
      RAISE EXCEPTION 'ai access is not granted' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_TABLE_NAME = 'ai_prompt_versions' THEN
    SELECT model.scope_type, model.scope_id INTO parent_scope_type, parent_scope_id
    FROM public.ai_model_versions AS model
    WHERE model.tenant_id = NEW.tenant_id AND model.id = NEW.model_version_id;
    IF parent_scope_type IS NULL THEN
      RAISE EXCEPTION 'an analysis source is not at this node' USING ERRCODE = '23514';
    END IF;
    NEW.scope_type := parent_scope_type;
    NEW.scope_id := parent_scope_id;
    IF NOT bomi.current_actor_holds_ai_permission('ai.register_model', NEW.scope_type, NEW.scope_id) THEN
      RAISE EXCEPTION 'ai access is not granted' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_TABLE_NAME = 'ai_evaluations' THEN
    SELECT prompt.scope_type, prompt.scope_id INTO parent_scope_type, parent_scope_id
    FROM public.ai_prompt_versions AS prompt
    WHERE prompt.tenant_id = NEW.tenant_id AND prompt.id = NEW.prompt_version_id;
    IF parent_scope_type IS NULL THEN
      RAISE EXCEPTION 'an analysis source is not at this node' USING ERRCODE = '23514';
    END IF;
    NEW.scope_type := parent_scope_type;
    NEW.scope_id := parent_scope_id;
    IF NOT bomi.current_actor_holds_ai_permission('ai.register_model', NEW.scope_type, NEW.scope_id) THEN
      RAISE EXCEPTION 'ai access is not granted' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_TABLE_NAME = 'ai_analyses' THEN
    IF NOT bomi.organisation_scope_exists(NEW.tenant_id, NEW.scope_type, NEW.scope_id) THEN
      RAISE EXCEPTION 'ai access is not granted' USING ERRCODE = '42501';
    END IF;
    IF NOT bomi.current_actor_holds_ai_permission('ai.record_analysis', NEW.scope_type, NEW.scope_id) THEN
      RAISE EXCEPTION 'ai access is not granted' USING ERRCODE = '42501';
    END IF;
    SELECT model.id INTO parent_model
    FROM public.ai_model_versions AS model
    WHERE model.tenant_id = NEW.tenant_id
      AND model.id = NEW.model_version_id
      AND model.scope_type = NEW.scope_type
      AND model.scope_id = NEW.scope_id;
    IF parent_model IS NULL THEN
      RAISE EXCEPTION 'an analysis uses a model at this node' USING ERRCODE = '23514';
    END IF;
    SELECT prompt.model_version_id INTO parent_model
    FROM public.ai_prompt_versions AS prompt
    WHERE prompt.tenant_id = NEW.tenant_id
      AND prompt.id = NEW.prompt_version_id
      AND prompt.scope_type = NEW.scope_type
      AND prompt.scope_id = NEW.scope_id;
    IF parent_model IS NULL OR parent_model IS DISTINCT FROM NEW.model_version_id THEN
      RAISE EXCEPTION 'an analysis uses a prompt at this node' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_TABLE_NAME = 'ai_analysis_sources' THEN
    SELECT analysis.scope_type, analysis.scope_id INTO parent_scope_type, parent_scope_id
    FROM public.ai_analyses AS analysis
    WHERE analysis.tenant_id = NEW.tenant_id AND analysis.id = NEW.analysis_id;
    IF parent_scope_type IS NULL THEN
      RAISE EXCEPTION 'an analysis source is not at this node' USING ERRCODE = '23514';
    END IF;
    NEW.scope_type := parent_scope_type;
    NEW.scope_id := parent_scope_id;
    PERFORM bomi.ai_require_source(NEW.scope_type, NEW.scope_id, NEW.source_module, NEW.source_kind, NEW.source_id);
    RETURN NEW;
  END IF;

  IF TG_TABLE_NAME = 'ai_output_reviews' THEN
    SELECT analysis.scope_type, analysis.scope_id, analysis.owner_user_account_id
    INTO parent_scope_type, parent_scope_id, parent_owner
    FROM public.ai_analyses AS analysis
    WHERE analysis.tenant_id = NEW.tenant_id AND analysis.id = NEW.analysis_id;
    IF parent_scope_type IS NULL THEN
      RAISE EXCEPTION 'an analysis source is not at this node' USING ERRCODE = '23514';
    END IF;
    NEW.scope_type := parent_scope_type;
    NEW.scope_id := parent_scope_id;
    IF NOT bomi.current_actor_holds_ai_permission('ai.review_output', NEW.scope_type, NEW.scope_id) THEN
      RAISE EXCEPTION 'ai access is not granted' USING ERRCODE = '42501';
    END IF;
    IF parent_owner = NEW.owner_user_account_id THEN
      RAISE EXCEPTION 'an analysis review is a different actor' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_TABLE_NAME = 'ai_configuration_requests' THEN
    IF NOT bomi.organisation_scope_exists(NEW.tenant_id, NEW.scope_type, NEW.scope_id) THEN
      RAISE EXCEPTION 'ai access is not granted' USING ERRCODE = '42501';
    END IF;
    IF NOT bomi.current_actor_holds_ai_permission('ai.propose_configuration', NEW.scope_type, NEW.scope_id) THEN
      RAISE EXCEPTION 'ai access is not granted' USING ERRCODE = '42501';
    END IF;
    IF NEW.evidence_object_id IS NOT NULL THEN
      PERFORM bomi.ai_require_source(NEW.scope_type, NEW.scope_id, 'evidence', 'evidence_object', NEW.evidence_object_id);
    END IF;
    RETURN NEW;
  END IF;

  IF TG_TABLE_NAME = 'ai_configuration_proposals' THEN
    SELECT request.scope_type, request.scope_id INTO parent_scope_type, parent_scope_id
    FROM public.ai_configuration_requests AS request
    WHERE request.tenant_id = NEW.tenant_id AND request.id = NEW.request_id;
    IF parent_scope_type IS NULL THEN
      RAISE EXCEPTION 'an analysis source is not at this node' USING ERRCODE = '23514';
    END IF;
    NEW.scope_type := parent_scope_type;
    NEW.scope_id := parent_scope_id;
    IF NOT bomi.current_actor_holds_ai_permission('ai.propose_configuration', NEW.scope_type, NEW.scope_id) THEN
      RAISE EXCEPTION 'ai access is not granted' USING ERRCODE = '42501';
    END IF;
    SELECT model.id INTO parent_model
    FROM public.ai_model_versions AS model
    WHERE model.tenant_id = NEW.tenant_id
      AND model.id = NEW.model_version_id
      AND model.scope_type = NEW.scope_type
      AND model.scope_id = NEW.scope_id;
    IF parent_model IS NULL THEN
      RAISE EXCEPTION 'an analysis uses a model at this node' USING ERRCODE = '23514';
    END IF;
    SELECT prompt.model_version_id INTO parent_model
    FROM public.ai_prompt_versions AS prompt
    WHERE prompt.tenant_id = NEW.tenant_id
      AND prompt.id = NEW.prompt_version_id
      AND prompt.scope_type = NEW.scope_type
      AND prompt.scope_id = NEW.scope_id;
    IF parent_model IS NULL OR parent_model IS DISTINCT FROM NEW.model_version_id THEN
      RAISE EXCEPTION 'an analysis uses a prompt at this node' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_TABLE_NAME = 'ai_proposal_reviews' THEN
    SELECT proposal.scope_type, proposal.scope_id, proposal.owner_user_account_id
    INTO parent_scope_type, parent_scope_id, parent_owner
    FROM public.ai_configuration_proposals AS proposal
    WHERE proposal.tenant_id = NEW.tenant_id AND proposal.id = NEW.proposal_id;
    IF parent_scope_type IS NULL THEN
      RAISE EXCEPTION 'an analysis source is not at this node' USING ERRCODE = '23514';
    END IF;
    NEW.scope_type := parent_scope_type;
    NEW.scope_id := parent_scope_id;
    IF NOT bomi.current_actor_holds_ai_permission('ai.review_proposal', NEW.scope_type, NEW.scope_id) THEN
      RAISE EXCEPTION 'ai access is not granted' USING ERRCODE = '42501';
    END IF;
    IF parent_owner = NEW.owner_user_account_id THEN
      RAISE EXCEPTION 'a proposal review is a different actor' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_TABLE_NAME = 'ai_proposal_activations' THEN
    SELECT proposal.scope_type, proposal.scope_id, proposal.owner_user_account_id
    INTO parent_scope_type, parent_scope_id, parent_owner
    FROM public.ai_configuration_proposals AS proposal
    WHERE proposal.tenant_id = NEW.tenant_id AND proposal.id = NEW.proposal_id;
    IF parent_scope_type IS NULL THEN
      RAISE EXCEPTION 'an analysis source is not at this node' USING ERRCODE = '23514';
    END IF;
    NEW.scope_type := parent_scope_type;
    NEW.scope_id := parent_scope_id;
    IF NOT bomi.current_actor_holds_ai_permission('ai.record_activation', NEW.scope_type, NEW.scope_id) THEN
      RAISE EXCEPTION 'ai access is not granted' USING ERRCODE = '42501';
    END IF;
    IF parent_owner = NEW.owner_user_account_id THEN
      RAISE EXCEPTION 'an activation is a different actor' USING ERRCODE = '42501';
    END IF;
    SELECT COUNT(*) INTO review_count
    FROM public.ai_proposal_reviews AS review
    WHERE review.tenant_id = NEW.tenant_id
      AND review.proposal_id = NEW.proposal_id
      AND review.owner_user_account_id IS DISTINCT FROM parent_owner;
    IF review_count < 1 THEN
      RAISE EXCEPTION 'an activation follows a human review' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'an ai record is not recognised' USING ERRCODE = '23514';
END
$$;

CREATE OR REPLACE FUNCTION bomi.enforce_ai_analysis_sources()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  source_count integer;
BEGIN
  IF pg_catalog.pg_trigger_depth() < 1 THEN
    RAISE EXCEPTION 'an analysis is checked by its constraint' USING ERRCODE = '42501';
  END IF;
  SELECT COUNT(*) INTO source_count
  FROM public.ai_analysis_sources AS source
  WHERE source.tenant_id = NEW.tenant_id AND source.analysis_id = NEW.id;
  IF source_count < 1 THEN
    RAISE EXCEPTION 'an analysis must cite a record' USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END
$$;

CREATE OR REPLACE FUNCTION bomi.register_ai_model(
  scope_type text,
  scope_id uuid,
  provider_label text,
  version_label text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  model_id uuid;
BEGIN
  IF bomi.current_user_account_id() IS NULL
     OR NOT bomi.account_is_active_member(bomi.current_tenant_id(), bomi.current_user_account_id())
     OR NOT bomi.current_actor_holds_ai_permission('ai.register_model', scope_type, scope_id)
  THEN
    RAISE EXCEPTION 'ai access is not granted' USING ERRCODE = '42501';
  END IF;
  model_id := pg_catalog.gen_random_uuid();
  PERFORM pg_catalog.set_config('bomi.ai_record', 'open', true);
  INSERT INTO public.ai_model_versions (
    id, tenant_id, provider_label, version_label, scope_type, scope_id, owner_user_account_id
  ) VALUES (
    model_id, bomi.current_tenant_id(), provider_label, version_label, scope_type, scope_id,
    bomi.current_user_account_id()
  );
  PERFORM pg_catalog.set_config('bomi.ai_record', '', true);
  RETURN model_id;
END
$$;

COMMENT ON FUNCTION bomi.register_ai_model(text, uuid, text, text) IS
  'Records a model label and version. It does not store a credential and it does not contact a provider.';

CREATE OR REPLACE FUNCTION bomi.register_ai_prompt(
  model_version_id uuid,
  prompt_text text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  prompt_id uuid;
BEGIN
  PERFORM pg_catalog.set_config('bomi.ai_record', 'open', true);
  INSERT INTO public.ai_prompt_versions (
    tenant_id, model_version_id, prompt_text, scope_type, scope_id, owner_user_account_id
  ) VALUES (
    bomi.current_tenant_id(), register_ai_prompt.model_version_id, prompt_text,
    'business', '00000000-0000-4000-8000-000000000000', bomi.current_user_account_id()
  ) RETURNING id INTO prompt_id;
  PERFORM pg_catalog.set_config('bomi.ai_record', '', true);
  RETURN prompt_id;
END
$$;

COMMENT ON FUNCTION bomi.register_ai_prompt(uuid, text) IS
  'Records one prompt version for one model label. The prompt is stored and is not executed.';

CREATE OR REPLACE FUNCTION bomi.record_ai_evaluation(
  prompt_version_id uuid,
  evaluation_note text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  evaluation_id uuid;
BEGIN
  PERFORM pg_catalog.set_config('bomi.ai_record', 'open', true);
  INSERT INTO public.ai_evaluations (
    tenant_id, prompt_version_id, evaluation_note, scope_type, scope_id, owner_user_account_id
  ) VALUES (
    bomi.current_tenant_id(), record_ai_evaluation.prompt_version_id, evaluation_note,
    'business', '00000000-0000-4000-8000-000000000000', bomi.current_user_account_id()
  ) RETURNING id INTO evaluation_id;
  PERFORM pg_catalog.set_config('bomi.ai_record', '', true);
  RETURN evaluation_id;
END
$$;

COMMENT ON FUNCTION bomi.record_ai_evaluation(uuid, text) IS
  'Records an evaluation note for one prompt version. It does not change that prompt or any operational record.';

CREATE OR REPLACE FUNCTION bomi.record_ai_analysis(
  analysis_kind text,
  scope_type text,
  scope_id uuid,
  model_version_id uuid,
  prompt_version_id uuid,
  assumptions text,
  uncertainty text,
  interpretation text,
  sources jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  analysis_id uuid;
  source_record record;
BEGIN
  IF bomi.current_user_account_id() IS NULL
     OR NOT bomi.account_is_active_member(bomi.current_tenant_id(), bomi.current_user_account_id())
     OR NOT bomi.organisation_scope_exists(bomi.current_tenant_id(), scope_type, scope_id)
     OR NOT bomi.current_actor_holds_ai_permission('ai.record_analysis', scope_type, scope_id)
  THEN
    RAISE EXCEPTION 'ai access is not granted' USING ERRCODE = '42501';
  END IF;
  IF analysis_kind NOT IN ('explanation', 'anomaly', 'risk', 'forecast', 'recommendation') THEN
    RAISE EXCEPTION 'an analysis kind is not recognised' USING ERRCODE = '23514';
  END IF;
  IF sources IS NULL OR pg_catalog.jsonb_typeof(sources) <> 'array' OR pg_catalog.jsonb_array_length(sources) < 1 THEN
    RAISE EXCEPTION 'an analysis must cite a record' USING ERRCODE = '23514';
  END IF;
  analysis_id := pg_catalog.gen_random_uuid();
  PERFORM pg_catalog.set_config('bomi.ai_record', 'open', true);
  INSERT INTO public.ai_analyses (
    id, tenant_id, analysis_kind, model_version_id, prompt_version_id,
    assumptions, uncertainty, interpretation, scope_type, scope_id, owner_user_account_id
  ) VALUES (
    analysis_id, bomi.current_tenant_id(), analysis_kind, model_version_id, prompt_version_id,
    assumptions, uncertainty, interpretation, scope_type, scope_id, bomi.current_user_account_id()
  );
  FOR source_record IN
    SELECT source.source_module, source.source_kind, source.source_id
    FROM pg_catalog.jsonb_to_recordset(sources) AS source(source_module text, source_kind text, source_id uuid)
  LOOP
    INSERT INTO public.ai_analysis_sources (
      tenant_id, analysis_id, source_module, source_kind, source_id, scope_type, scope_id, owner_user_account_id
    ) VALUES (
      bomi.current_tenant_id(), analysis_id, source_record.source_module, source_record.source_kind, source_record.source_id,
      scope_type, scope_id, bomi.current_user_account_id()
    );
  END LOOP;
  PERFORM pg_catalog.set_config('bomi.ai_record', '', true);
  RETURN analysis_id;
END
$$;

COMMENT ON FUNCTION bomi.record_ai_analysis(text, text, uuid, uuid, uuid, text, text, text, jsonb) IS
  'Records one analysis and the records it cites. It does not post a journal, move stock, decide a task, or change evidence.';

CREATE OR REPLACE FUNCTION bomi.review_ai_output(
  analysis_id uuid,
  conclusion text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  review_id uuid;
BEGIN
  PERFORM pg_catalog.set_config('bomi.ai_record', 'open', true);
  INSERT INTO public.ai_output_reviews (
    tenant_id, analysis_id, conclusion, scope_type, scope_id, owner_user_account_id
  ) VALUES (
    bomi.current_tenant_id(), review_ai_output.analysis_id, conclusion,
    'business', '00000000-0000-4000-8000-000000000000', bomi.current_user_account_id()
  ) RETURNING id INTO review_id;
  PERFORM pg_catalog.set_config('bomi.ai_record', '', true);
  RETURN review_id;
END
$$;

COMMENT ON FUNCTION bomi.review_ai_output(uuid, text) IS
  'Records a human conclusion by a different actor. It does not change the analysis.';

CREATE OR REPLACE FUNCTION bomi.request_ai_configuration(
  scope_type text,
  scope_id uuid,
  business_description text,
  evidence_object_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  request_id uuid;
BEGIN
  IF bomi.current_user_account_id() IS NULL
     OR NOT bomi.account_is_active_member(bomi.current_tenant_id(), bomi.current_user_account_id())
     OR NOT bomi.current_actor_holds_ai_permission('ai.propose_configuration', scope_type, scope_id)
  THEN
    RAISE EXCEPTION 'ai access is not granted' USING ERRCODE = '42501';
  END IF;
  PERFORM pg_catalog.set_config('bomi.ai_record', 'open', true);
  INSERT INTO public.ai_configuration_requests (
    tenant_id, business_description, evidence_object_id, scope_type, scope_id, owner_user_account_id
  ) VALUES (
    bomi.current_tenant_id(), business_description, evidence_object_id, scope_type, scope_id,
    bomi.current_user_account_id()
  ) RETURNING id INTO request_id;
  PERFORM pg_catalog.set_config('bomi.ai_record', '', true);
  RETURN request_id;
END
$$;

COMMENT ON FUNCTION bomi.request_ai_configuration(text, uuid, text, uuid) IS
  'Records a business description and an optional original. It does not create an organisation.';

CREATE OR REPLACE FUNCTION bomi.propose_ai_configuration(
  request_id uuid,
  proposal_kind text,
  extracted_information text,
  proposal_text text,
  model_version_id uuid,
  prompt_version_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  proposal_id uuid;
BEGIN
  IF proposal_kind NOT IN (
    'organisation_structure', 'department', 'position', 'workflow',
    'control', 'kpi', 'industry_requirement'
  ) THEN
    RAISE EXCEPTION 'a proposal kind is not recognised' USING ERRCODE = '23514';
  END IF;
  PERFORM pg_catalog.set_config('bomi.ai_record', 'open', true);
  INSERT INTO public.ai_configuration_proposals (
    tenant_id, request_id, proposal_kind, extracted_information, proposal_text,
    model_version_id, prompt_version_id, scope_type, scope_id, owner_user_account_id
  ) VALUES (
    bomi.current_tenant_id(), propose_ai_configuration.request_id, proposal_kind, extracted_information, proposal_text,
    model_version_id, prompt_version_id, 'business', '00000000-0000-4000-8000-000000000000',
    bomi.current_user_account_id()
  ) RETURNING id INTO proposal_id;
  PERFORM pg_catalog.set_config('bomi.ai_record', '', true);
  RETURN proposal_id;
END
$$;

COMMENT ON FUNCTION bomi.propose_ai_configuration(uuid, text, text, text, uuid, uuid) IS
  'Records a proposal. Extracted information and the proposal stay separate. It does not create the proposed records.';

CREATE OR REPLACE FUNCTION bomi.review_ai_proposal(
  proposal_id uuid,
  conclusion text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  review_id uuid;
BEGIN
  PERFORM pg_catalog.set_config('bomi.ai_record', 'open', true);
  INSERT INTO public.ai_proposal_reviews (
    tenant_id, proposal_id, conclusion, scope_type, scope_id, owner_user_account_id
  ) VALUES (
    bomi.current_tenant_id(), review_ai_proposal.proposal_id, conclusion,
    'business', '00000000-0000-4000-8000-000000000000', bomi.current_user_account_id()
  ) RETURNING id INTO review_id;
  PERFORM pg_catalog.set_config('bomi.ai_record', '', true);
  RETURN review_id;
END
$$;

COMMENT ON FUNCTION bomi.review_ai_proposal(uuid, text) IS
  'Records a review by a different actor. It does not change the proposal.';

CREATE OR REPLACE FUNCTION bomi.record_ai_activation(
  proposal_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  activation_id uuid;
BEGIN
  PERFORM pg_catalog.set_config('bomi.ai_record', 'open', true);
  INSERT INTO public.ai_proposal_activations (
    tenant_id, proposal_id, scope_type, scope_id, owner_user_account_id
  ) VALUES (
    bomi.current_tenant_id(), record_ai_activation.proposal_id,
    'business', '00000000-0000-4000-8000-000000000000', bomi.current_user_account_id()
  ) RETURNING id INTO activation_id;
  PERFORM pg_catalog.set_config('bomi.ai_record', '', true);
  RETURN activation_id;
END
$$;

COMMENT ON FUNCTION bomi.record_ai_activation(uuid) IS
  'Records a human activation after a review by a different actor. It does not create organisation rows or operational records.';

REVOKE ALL ON FUNCTION bomi.current_actor_holds_ai_permission(text, text, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.ai_require_source(text, uuid, text, text, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.reject_invalid_ai_permission() FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.enforce_ai_write() FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.enforce_ai_analysis_sources() FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.register_ai_model(text, uuid, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.register_ai_prompt(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.record_ai_evaluation(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.record_ai_analysis(text, text, uuid, uuid, uuid, text, text, text, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.review_ai_output(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.request_ai_configuration(text, uuid, text, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.propose_ai_configuration(uuid, text, text, text, uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.review_ai_proposal(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.record_ai_activation(uuid) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION bomi.current_actor_holds_ai_permission(text, text, uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.ai_require_source(text, uuid, text, text, uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.reject_invalid_ai_permission() TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.enforce_ai_write() TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.enforce_ai_analysis_sources() TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.register_ai_model(text, uuid, text, text) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.register_ai_prompt(uuid, text) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.record_ai_evaluation(uuid, text) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.record_ai_analysis(text, text, uuid, uuid, uuid, text, text, text, jsonb) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.review_ai_output(uuid, text) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.request_ai_configuration(text, uuid, text, uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.propose_ai_configuration(uuid, text, text, text, uuid, uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.review_ai_proposal(uuid, text) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.record_ai_activation(uuid) TO bomi_app;

CREATE TRIGGER ai_model_versions_enforce BEFORE INSERT OR UPDATE OR DELETE ON ai_model_versions
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_ai_write();
CREATE TRIGGER ai_model_versions_audit AFTER INSERT OR UPDATE ON ai_model_versions
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER ai_prompt_versions_enforce BEFORE INSERT OR UPDATE OR DELETE ON ai_prompt_versions
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_ai_write();
CREATE TRIGGER ai_prompt_versions_audit AFTER INSERT OR UPDATE ON ai_prompt_versions
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER ai_evaluations_enforce BEFORE INSERT OR UPDATE OR DELETE ON ai_evaluations
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_ai_write();
CREATE TRIGGER ai_evaluations_audit AFTER INSERT OR UPDATE ON ai_evaluations
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER ai_analyses_enforce BEFORE INSERT OR UPDATE OR DELETE ON ai_analyses
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_ai_write();
CREATE TRIGGER ai_analyses_audit AFTER INSERT OR UPDATE ON ai_analyses
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();
CREATE CONSTRAINT TRIGGER ai_analyses_must_cite
  AFTER INSERT ON ai_analyses
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  EXECUTE FUNCTION bomi.enforce_ai_analysis_sources();

CREATE TRIGGER ai_analysis_sources_enforce BEFORE INSERT OR UPDATE OR DELETE ON ai_analysis_sources
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_ai_write();
CREATE TRIGGER ai_analysis_sources_audit AFTER INSERT OR UPDATE ON ai_analysis_sources
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER ai_output_reviews_enforce BEFORE INSERT OR UPDATE OR DELETE ON ai_output_reviews
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_ai_write();
CREATE TRIGGER ai_output_reviews_audit AFTER INSERT OR UPDATE ON ai_output_reviews
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER ai_configuration_requests_enforce BEFORE INSERT OR UPDATE OR DELETE ON ai_configuration_requests
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_ai_write();
CREATE TRIGGER ai_configuration_requests_audit AFTER INSERT OR UPDATE ON ai_configuration_requests
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER ai_configuration_proposals_enforce BEFORE INSERT OR UPDATE OR DELETE ON ai_configuration_proposals
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_ai_write();
CREATE TRIGGER ai_configuration_proposals_audit AFTER INSERT OR UPDATE ON ai_configuration_proposals
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER ai_proposal_reviews_enforce BEFORE INSERT OR UPDATE OR DELETE ON ai_proposal_reviews
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_ai_write();
CREATE TRIGGER ai_proposal_reviews_audit AFTER INSERT OR UPDATE ON ai_proposal_reviews
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER ai_proposal_activations_enforce BEFORE INSERT OR UPDATE OR DELETE ON ai_proposal_activations
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_ai_write();
CREATE TRIGGER ai_proposal_activations_audit AFTER INSERT OR UPDATE ON ai_proposal_activations
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER ai_permission_grants_administer BEFORE INSERT OR UPDATE ON ai_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_grant_administration();
CREATE TRIGGER ai_permission_grants_owner BEFORE INSERT OR UPDATE ON ai_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER ai_permission_grants_scope BEFORE INSERT OR UPDATE ON ai_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER ai_permission_grants_permission BEFORE INSERT OR UPDATE ON ai_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_invalid_ai_permission();
CREATE TRIGGER ai_permission_grants_audit AFTER INSERT OR UPDATE ON ai_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();
