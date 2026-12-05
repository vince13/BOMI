-- BOMI-IMPL-014 WP01 R9 hardening.
-- Additive: recreate trigger-only helpers without pg_trigger_depth() authorisation.
-- Generated from the post-0013 function definitions; reviewed in-source.

-- bomi.ai_require_source(text,uuid,text,text,uuid)
CREATE OR REPLACE FUNCTION bomi.ai_require_source(expected_scope_type text, expected_scope_id uuid, source_module text, source_kind text, source_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
  found_scope_type text;
  found_scope_id uuid;
BEGIN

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
$function$
;

-- bomi.append_audit_event(uuid,text,text,uuid,jsonb)
CREATE OR REPLACE FUNCTION bomi.append_audit_event(target_tenant uuid, action text, object_type text, object_id uuid, payload jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
BEGIN
  INSERT INTO public.audit_events (tenant_id, actor_user_account_id, action, object_type, object_id, payload)
  VALUES (
    target_tenant,
    bomi.current_user_account_id(),
    action,
    object_type,
    object_id,
    COALESCE(payload, '{}'::jsonb)
  );
END
$function$
;

-- bomi.construction_decision(uuid)
CREATE OR REPLACE FUNCTION bomi.construction_decision(reference_id uuid)
 RETURNS TABLE(scope_type text, scope_id uuid, task_id uuid, approved boolean, decided_by uuid)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
BEGIN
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
$function$
;

-- bomi.construction_reference(text,uuid)
CREATE OR REPLACE FUNCTION bomi.construction_reference(kind text, reference_id uuid)
 RETURNS TABLE(scope_type text, scope_id uuid, project_id uuid, work_package_id uuid, activity_id uuid, owner_user_account_id uuid, version_number integer, supersedes_id uuid, progress_method text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
BEGIN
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
$function$
;

-- bomi.effect_workflow_task_change(uuid,uuid,text,uuid,boolean)
CREATE OR REPLACE FUNCTION bomi.effect_workflow_task_change(target_tenant uuid, task_id uuid, next_status text, next_assignee uuid, change_assignee boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
BEGIN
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
$function$
;

-- bomi.enforce_ai_analysis_sources()
CREATE OR REPLACE FUNCTION bomi.enforce_ai_analysis_sources()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
  source_count integer;
BEGIN
  SELECT COUNT(*) INTO source_count
  FROM public.ai_analysis_sources AS source
  WHERE source.tenant_id = NEW.tenant_id AND source.analysis_id = NEW.id;
  IF source_count < 1 THEN
    RAISE EXCEPTION 'an analysis must cite a record' USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END
$function$
;

-- bomi.enforce_construction_baseline()
CREATE OR REPLACE FUNCTION bomi.enforce_construction_baseline()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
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
$function$
;

-- bomi.enforce_construction_dependency()
CREATE OR REPLACE FUNCTION bomi.enforce_construction_dependency()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
  predecessor_project uuid;
  successor_project uuid;
BEGIN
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
$function$
;

-- bomi.enforce_construction_progress_verification()
CREATE OR REPLACE FUNCTION bomi.enforce_construction_progress_verification()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
  reporter uuid;
  report_scope_type text;
  report_scope_id uuid;
BEGIN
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
$function$
;

-- bomi.enforce_construction_project_authorisation()
CREATE OR REPLACE FUNCTION bomi.enforce_construction_project_authorisation()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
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
$function$
;

-- bomi.enforce_construction_references()
CREATE OR REPLACE FUNCTION bomi.enforce_construction_references()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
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
$function$
;

-- bomi.enforce_construction_schedule_entry()
CREATE OR REPLACE FUNCTION bomi.enforce_construction_schedule_entry()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
  baseline_project uuid;
  activity_project uuid;
BEGIN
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
$function$
;

-- bomi.enforce_construction_scope_version()
CREATE OR REPLACE FUNCTION bomi.enforce_construction_scope_version()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
  previous_version integer;
  previous_project uuid;
  previous_scope_type text;
  previous_scope_id uuid;
BEGIN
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
$function$
;

-- bomi.enforce_construction_wbs_node()
CREATE OR REPLACE FUNCTION bomi.enforce_construction_wbs_node()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
  parent_project uuid;
BEGIN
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
$function$
;

-- bomi.enforce_fb_movement_claim()
CREATE OR REPLACE FUNCTION bomi.enforce_fb_movement_claim()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
  found_kind text;
  found_cause uuid;
  found_transaction bigint;
  found_item uuid;
  found_quantity numeric(20, 4);
  found_scope_type text;
  found_scope_id uuid;
  found_source uuid;
  found_destination uuid;
  batch_transaction bigint;
  batch_location uuid;
BEGIN
  IF TG_OP <> 'INSERT' THEN
    RETURN NEW;
  END IF;

  IF TG_TABLE_NAME = 'fb_production_consumptions' THEN
    SELECT movement.cause_kind, movement.cause_id, movement.cause_transaction, movement.item_id,
           movement.quantity, movement.scope_type, movement.scope_id, movement.source_location_id
    INTO found_kind, found_cause, found_transaction, found_item, found_quantity,
         found_scope_type, found_scope_id, found_source
    FROM public.inventory_movements AS movement
    WHERE movement.tenant_id = NEW.tenant_id AND movement.id = NEW.movement_id;
    SELECT batch.posting_transaction, batch.location_id
    INTO batch_transaction, batch_location
    FROM public.fb_production_batches AS batch
    WHERE batch.tenant_id = NEW.tenant_id AND batch.id = NEW.batch_id;
    IF found_kind IS DISTINCT FROM 'fb_production_consumption'
       OR found_cause IS DISTINCT FROM NEW.batch_id
       OR found_transaction IS DISTINCT FROM batch_transaction
       OR found_item IS DISTINCT FROM NEW.item_id
       OR found_quantity IS DISTINCT FROM NEW.quantity
       OR found_scope_type IS DISTINCT FROM NEW.scope_type
       OR found_scope_id IS DISTINCT FROM NEW.scope_id
       OR found_source IS DISTINCT FROM batch_location
    THEN
      RAISE EXCEPTION 'a consumption movement must belong to this production batch' USING ERRCODE = '23514';
    END IF;
  ELSIF TG_TABLE_NAME = 'fb_production_batches' THEN
    SELECT movement.cause_kind, movement.cause_id, movement.cause_transaction, movement.item_id,
           movement.quantity, movement.scope_type, movement.scope_id, movement.destination_location_id
    INTO found_kind, found_cause, found_transaction, found_item, found_quantity,
         found_scope_type, found_scope_id, found_destination
    FROM public.inventory_movements AS movement
    WHERE movement.tenant_id = NEW.tenant_id AND movement.id = NEW.output_movement_id;
    SELECT product.inventory_item_id INTO found_item
    FROM public.fb_products AS product
    WHERE product.tenant_id = NEW.tenant_id
      AND product.id = NEW.product_id
      AND product.inventory_item_id = found_item;
    IF found_kind IS DISTINCT FROM 'fb_production_yield'
       OR found_cause IS DISTINCT FROM NEW.id
       OR found_transaction IS DISTINCT FROM NEW.posting_transaction
       OR found_quantity IS DISTINCT FROM NEW.yield_quantity
       OR found_scope_type IS DISTINCT FROM NEW.scope_type
       OR found_scope_id IS DISTINCT FROM NEW.scope_id
       OR found_destination IS DISTINCT FROM NEW.location_id
       OR found_item IS NULL
    THEN
      RAISE EXCEPTION 'a yield movement must belong to this production batch' USING ERRCODE = '23514';
    END IF;
  ELSIF TG_TABLE_NAME = 'fb_waste_records' THEN
    SELECT movement.cause_kind, movement.cause_id, movement.cause_transaction, movement.item_id,
           movement.quantity, movement.scope_type, movement.scope_id, movement.source_location_id
    INTO found_kind, found_cause, found_transaction, found_item, found_quantity,
         found_scope_type, found_scope_id, found_source
    FROM public.inventory_movements AS movement
    WHERE movement.tenant_id = NEW.tenant_id AND movement.id = NEW.movement_id;
    IF found_kind IS DISTINCT FROM 'fb_waste'
       OR found_cause IS DISTINCT FROM NEW.id
       OR found_transaction IS DISTINCT FROM NEW.posting_transaction
       OR found_item IS DISTINCT FROM NEW.item_id
       OR found_quantity IS DISTINCT FROM NEW.quantity
       OR found_scope_type IS DISTINCT FROM NEW.scope_type
       OR found_scope_id IS DISTINCT FROM NEW.scope_id
       OR found_source IS DISTINCT FROM NEW.location_id
    THEN
      RAISE EXCEPTION 'a waste movement must belong to this waste record' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END
$function$
;

-- bomi.enforce_fb_production_stock()
CREATE OR REPLACE FUNCTION bomi.enforce_fb_production_stock()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
  consumption_count integer;
  yield_matches boolean;
BEGIN
  SELECT COUNT(*) INTO consumption_count
  FROM public.fb_production_consumptions AS consumption
  JOIN public.inventory_movements AS movement
    ON movement.tenant_id = consumption.tenant_id AND movement.id = consumption.movement_id
  WHERE consumption.tenant_id = NEW.tenant_id
    AND consumption.batch_id = NEW.id
    AND movement.movement_kind = 'issue'
    AND movement.cause_kind = 'fb_production_consumption'
    AND movement.cause_id = NEW.id
    AND movement.cause_transaction = NEW.posting_transaction
    AND movement.scope_type = NEW.scope_type
    AND movement.scope_id = NEW.scope_id
    AND movement.item_id = consumption.item_id
    AND movement.quantity = consumption.quantity
    AND movement.source_location_id = NEW.location_id;
  SELECT EXISTS (
    SELECT 1
    FROM public.inventory_movements AS movement
    JOIN public.fb_products AS product
      ON product.tenant_id = NEW.tenant_id AND product.id = NEW.product_id
    WHERE movement.tenant_id = NEW.tenant_id
      AND movement.id = NEW.output_movement_id
      AND movement.movement_kind = 'adjustment'
      AND movement.cause_kind = 'fb_production_yield'
      AND movement.cause_id = NEW.id
      AND movement.cause_transaction = NEW.posting_transaction
      AND movement.scope_type = NEW.scope_type
      AND movement.scope_id = NEW.scope_id
      AND movement.item_id = product.inventory_item_id
      AND movement.quantity = NEW.yield_quantity
      AND movement.destination_location_id = NEW.location_id
      AND movement.source_location_id IS NULL
  ) INTO yield_matches;
  IF consumption_count < 1 OR NOT yield_matches THEN
    RAISE EXCEPTION 'a production batch must record its stock' USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END
$function$
;

-- bomi.enforce_fb_settlement_journal()
CREATE OR REPLACE FUNCTION bomi.enforce_fb_settlement_journal()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
  debit_total numeric(20, 4);
BEGIN
  SELECT COALESCE(sum(line.debit_amount), 0) INTO debit_total
  FROM public.finance_journal_lines AS line
  JOIN public.finance_journals AS journal
    ON journal.tenant_id = line.tenant_id AND journal.id = line.journal_id
  WHERE line.tenant_id = NEW.tenant_id
    AND line.journal_id = NEW.journal_id
    AND journal.scope_type = NEW.scope_type
    AND journal.scope_id = NEW.scope_id
    AND journal.posting_transaction = NEW.posting_transaction;
  IF debit_total <> NEW.amount THEN
    RAISE EXCEPTION 'a service settlement must match the order' USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END
$function$
;

-- bomi.enforce_fb_waste_stock()
CREATE OR REPLACE FUNCTION bomi.enforce_fb_waste_stock()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.inventory_movements AS movement
    WHERE movement.tenant_id = NEW.tenant_id
      AND movement.id = NEW.movement_id
      AND movement.movement_kind = 'issue'
      AND movement.cause_kind = 'fb_waste'
      AND movement.cause_id = NEW.id
      AND movement.cause_transaction = NEW.posting_transaction
      AND movement.scope_type = NEW.scope_type
      AND movement.scope_id = NEW.scope_id
      AND movement.item_id = NEW.item_id
      AND movement.quantity = NEW.quantity
      AND movement.source_location_id = NEW.location_id
  ) THEN
    RAISE EXCEPTION 'waste must record the stock issued' USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END
$function$
;

-- bomi.enforce_hospitality_settlement()
CREATE OR REPLACE FUNCTION bomi.enforce_hospitality_settlement()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
  debit_total numeric(20, 4);
  quoted numeric(20, 4);
BEGIN
  SELECT reservation.quoted_amount INTO quoted
  FROM public.hospitality_departures AS departure
  JOIN public.hospitality_stays AS stay
    ON stay.tenant_id = departure.tenant_id AND stay.id = departure.stay_id
  JOIN public.hospitality_reservations AS reservation
    ON reservation.tenant_id = stay.tenant_id AND reservation.id = stay.reservation_id
  WHERE departure.tenant_id = NEW.tenant_id
    AND departure.id = NEW.departure_id
    AND departure.scope_type = NEW.scope_type
    AND departure.scope_id = NEW.scope_id;
  SELECT COALESCE(sum(line.debit_amount), 0) INTO debit_total
  FROM public.finance_journal_lines AS line
  JOIN public.finance_journals AS journal
    ON journal.tenant_id = line.tenant_id AND journal.id = line.journal_id
  WHERE line.tenant_id = NEW.tenant_id
    AND line.journal_id = NEW.journal_id
    AND journal.scope_type = NEW.scope_type
    AND journal.scope_id = NEW.scope_id
    AND journal.posting_transaction = NEW.posting_transaction;
  IF quoted IS NULL OR debit_total <> NEW.amount OR NEW.amount <> quoted THEN
    RAISE EXCEPTION 'a stay settlement must match the reservation' USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END
$function$
;

-- bomi.enforce_management_report_sources()
CREATE OR REPLACE FUNCTION bomi.enforce_management_report_sources()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
  source_count integer;
  department_count integer;
BEGIN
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
$function$
;

-- bomi.enforce_movement_cause()
CREATE OR REPLACE FUNCTION bomi.enforce_movement_cause()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
BEGIN
  IF NEW.cause_kind = 'fb_production_consumption' THEN
    IF NOT EXISTS (
      SELECT 1
      FROM public.fb_production_consumptions AS consumption
      JOIN public.fb_production_batches AS batch
        ON batch.tenant_id = consumption.tenant_id AND batch.id = consumption.batch_id
      WHERE consumption.tenant_id = NEW.tenant_id
        AND consumption.movement_id = NEW.id
        AND consumption.batch_id = NEW.cause_id
        AND batch.posting_transaction = NEW.cause_transaction
        AND batch.scope_type = NEW.scope_type
        AND batch.scope_id = NEW.scope_id
        AND consumption.item_id = NEW.item_id
        AND consumption.quantity = NEW.quantity
    ) THEN
      RAISE EXCEPTION 'a consumption movement must belong to its production batch' USING ERRCODE = '23514';
    END IF;
  ELSIF NEW.cause_kind = 'fb_production_yield' THEN
    IF NOT EXISTS (
      SELECT 1
      FROM public.fb_production_batches AS batch
      JOIN public.fb_products AS product
        ON product.tenant_id = batch.tenant_id AND product.id = batch.product_id
      WHERE batch.tenant_id = NEW.tenant_id
        AND batch.id = NEW.cause_id
        AND batch.output_movement_id = NEW.id
        AND batch.posting_transaction = NEW.cause_transaction
        AND batch.scope_type = NEW.scope_type
        AND batch.scope_id = NEW.scope_id
        AND product.inventory_item_id = NEW.item_id
        AND batch.yield_quantity = NEW.quantity
        AND batch.location_id = NEW.destination_location_id
    ) THEN
      RAISE EXCEPTION 'a yield movement must belong to its production batch' USING ERRCODE = '23514';
    END IF;
  ELSIF NEW.cause_kind = 'fb_waste' THEN
    IF NOT EXISTS (
      SELECT 1
      FROM public.fb_waste_records AS waste
      WHERE waste.tenant_id = NEW.tenant_id
        AND waste.id = NEW.cause_id
        AND waste.movement_id = NEW.id
        AND waste.posting_transaction = NEW.cause_transaction
        AND waste.scope_type = NEW.scope_type
        AND waste.scope_id = NEW.scope_id
        AND waste.item_id = NEW.item_id
        AND waste.quantity = NEW.quantity
        AND waste.location_id = NEW.source_location_id
    ) THEN
      RAISE EXCEPTION 'a waste movement must belong to its waste record' USING ERRCODE = '23514';
    END IF;
  ELSIF NEW.cause_kind = 'receipt' THEN
    IF NEW.cause_id IS DISTINCT FROM NEW.receipt_id OR NEW.movement_kind IS DISTINCT FROM 'receipt' THEN
      RAISE EXCEPTION 'a receipt movement must belong to its goods receipt' USING ERRCODE = '23514';
    END IF;
  ELSIF NEW.cause_kind IN ('transfer', 'issue', 'adjustment') THEN
    IF NEW.cause_id IS DISTINCT FROM NEW.id OR NEW.cause_kind IS DISTINCT FROM NEW.movement_kind THEN
      RAISE EXCEPTION 'a stock movement must name itself as its cause' USING ERRCODE = '23514';
    END IF;
  ELSE
    RAISE EXCEPTION 'a stock movement cause is not recognised' USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END
$function$
;

-- bomi.enforce_posted_journal_balance()
CREATE OR REPLACE FUNCTION bomi.enforce_posted_journal_balance()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
  debit_total numeric(20, 4);
  credit_total numeric(20, 4);
  line_count integer;
BEGIN
  SELECT COALESCE(sum(line.debit_amount), 0), COALESCE(sum(line.credit_amount), 0), COUNT(*)
  INTO debit_total, credit_total, line_count
  FROM public.finance_journal_lines AS line
  WHERE line.tenant_id = NEW.tenant_id
    AND line.journal_id = NEW.id;
  IF line_count < 2 OR debit_total <> credit_total OR debit_total <= 0 THEN
    RAISE EXCEPTION 'a journal must balance' USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END
$function$
;

-- bomi.enforce_receipt_posts_stock()
CREATE OR REPLACE FUNCTION bomi.enforce_receipt_posts_stock()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
  movement_count integer;
BEGIN
  SELECT COUNT(*) INTO movement_count
  FROM public.inventory_movements AS movement
  JOIN public.procurement_orders AS purchase_order
    ON purchase_order.tenant_id = NEW.tenant_id
   AND purchase_order.id = NEW.order_id
  WHERE movement.tenant_id = NEW.tenant_id
    AND movement.receipt_id = NEW.id
    AND movement.movement_kind = 'receipt'
    AND movement.item_id = purchase_order.item_id
    AND movement.quantity = purchase_order.quantity
    AND movement.destination_location_id = NEW.location_id;
  IF movement_count <> 1 THEN
    RAISE EXCEPTION 'a goods receipt must record the stock received' USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END
$function$
;

-- bomi.enforce_requisition_quantity()
CREATE OR REPLACE FUNCTION bomi.enforce_requisition_quantity()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
  authorised_quantity numeric(20, 4);
  requisition_item uuid;
  ordered_quantity numeric(20, 4);
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'a supply record cannot be removed' USING ERRCODE = '42501';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'a supply record cannot be changed' USING ERRCODE = '42501';
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(hashtextextended(NEW.requisition_id::text, 0));
  SELECT requisition.quantity, requisition.item_id
  INTO authorised_quantity, requisition_item
  FROM public.procurement_requisitions AS requisition
  WHERE requisition.tenant_id = NEW.tenant_id
    AND requisition.id = NEW.requisition_id
  FOR UPDATE;
  IF authorised_quantity IS NULL THEN
    RAISE EXCEPTION 'an order requires a requisition' USING ERRCODE = '23514';
  END IF;
  IF NEW.item_id IS DISTINCT FROM requisition_item THEN
    RAISE EXCEPTION 'an order must use the requisition item' USING ERRCODE = '23514';
  END IF;
  SELECT COALESCE(sum(purchase_order.quantity), 0)
  INTO ordered_quantity
  FROM public.procurement_orders AS purchase_order
  WHERE purchase_order.tenant_id = NEW.tenant_id
    AND purchase_order.requisition_id = NEW.requisition_id;
  IF ordered_quantity + NEW.quantity > authorised_quantity THEN
    RAISE EXCEPTION 'an order exceeds the requisition quantity' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END
$function$
;

-- bomi.enforce_stock_on_hand()
CREATE OR REPLACE FUNCTION bomi.enforce_stock_on_hand()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
  on_hand numeric(20, 4);
BEGIN
  IF NEW.source_location_id IS NOT NULL THEN
    SELECT COALESCE(sum(CASE WHEN movement.destination_location_id = NEW.source_location_id THEN movement.quantity ELSE 0 END), 0)
           - COALESCE(sum(CASE WHEN movement.source_location_id = NEW.source_location_id THEN movement.quantity ELSE 0 END), 0)
    INTO on_hand
    FROM public.inventory_movements AS movement
    WHERE movement.tenant_id = NEW.tenant_id
      AND movement.item_id = NEW.item_id
      AND (
        movement.destination_location_id = NEW.source_location_id
        OR movement.source_location_id = NEW.source_location_id
      );
    IF on_hand < 0 THEN
      RAISE EXCEPTION 'stock on hand cannot be negative' USING ERRCODE = '23514';
    END IF;
  END IF;
  IF NEW.destination_location_id IS NOT NULL THEN
    SELECT COALESCE(sum(CASE WHEN movement.destination_location_id = NEW.destination_location_id THEN movement.quantity ELSE 0 END), 0)
           - COALESCE(sum(CASE WHEN movement.source_location_id = NEW.destination_location_id THEN movement.quantity ELSE 0 END), 0)
    INTO on_hand
    FROM public.inventory_movements AS movement
    WHERE movement.tenant_id = NEW.tenant_id
      AND movement.item_id = NEW.item_id
      AND (
        movement.destination_location_id = NEW.destination_location_id
        OR movement.source_location_id = NEW.destination_location_id
      );
    IF on_hand < 0 THEN
      RAISE EXCEPTION 'stock on hand cannot be negative' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NULL;
END
$function$
;

-- bomi.fb_menu_scope(uuid)
CREATE OR REPLACE FUNCTION bomi.fb_menu_scope(menu_id uuid)
 RETURNS TABLE(scope_type text, scope_id uuid)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
BEGIN
  RETURN QUERY
  SELECT menu.scope_type, menu.scope_id
  FROM public.fb_menus AS menu
  WHERE menu.tenant_id = bomi.current_tenant_id()
    AND menu.id = fb_menu_scope.menu_id;
END
$function$
;

-- bomi.fb_order_scope(uuid)
CREATE OR REPLACE FUNCTION bomi.fb_order_scope(order_id uuid)
 RETURNS TABLE(scope_type text, scope_id uuid)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
BEGIN
  RETURN QUERY
  SELECT service_order.scope_type, service_order.scope_id
  FROM public.fb_service_orders AS service_order
  WHERE service_order.tenant_id = bomi.current_tenant_id()
    AND service_order.id = fb_order_scope.order_id;
END
$function$
;

-- bomi.fb_product_scope(uuid)
CREATE OR REPLACE FUNCTION bomi.fb_product_scope(product_id uuid)
 RETURNS TABLE(scope_type text, scope_id uuid, inventory_item_id uuid)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
BEGIN
  RETURN QUERY
  SELECT product.scope_type, product.scope_id, product.inventory_item_id
  FROM public.fb_products AS product
  WHERE product.tenant_id = bomi.current_tenant_id()
    AND product.id = fb_product_scope.product_id;
END
$function$
;

-- bomi.finance_account_is_in_scope(uuid,text,uuid)
CREATE OR REPLACE FUNCTION bomi.finance_account_is_in_scope(account_id uuid, scope_type text, scope_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
BEGIN
  RETURN EXISTS (
    SELECT 1
    FROM public.finance_ledger_accounts AS ledger_account
    WHERE ledger_account.tenant_id = bomi.current_tenant_id()
      AND ledger_account.id = finance_account_is_in_scope.account_id
      AND ledger_account.scope_type = finance_account_is_in_scope.scope_type
      AND ledger_account.scope_id = finance_account_is_in_scope.scope_id
      AND ledger_account.status = 'active'
  );
END
$function$
;

-- bomi.finance_invoice_scope(uuid)
CREATE OR REPLACE FUNCTION bomi.finance_invoice_scope(invoice_id uuid)
 RETURNS TABLE(scope_type text, scope_id uuid)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
BEGIN
  RETURN QUERY
  SELECT invoice.scope_type, invoice.scope_id
  FROM public.finance_invoices AS invoice
  WHERE invoice.tenant_id = bomi.current_tenant_id()
    AND invoice.id = finance_invoice_scope.invoice_id;
END
$function$
;

-- bomi.hospitality_reference(text,uuid)
CREATE OR REPLACE FUNCTION bomi.hospitality_reference(kind text, reference_id uuid)
 RETURNS TABLE(scope_type text, scope_id uuid, occupancy integer, room_id uuid, arrives_on date, departs_on date, quoted_amount numeric, currency_code text, has_stay boolean, has_cancellation boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
BEGIN
  IF pg_catalog.pg_trigger_depth() < 1 THEN
    RAISE EXCEPTION 'a hospitality reference is checked by its record' USING ERRCODE = '42501';
  END IF;
  IF kind = 'category' THEN
    RETURN QUERY
    SELECT category.scope_type, category.scope_id, NULL::integer, NULL::uuid, NULL::date, NULL::date, NULL::numeric, NULL::text, false, false
    FROM public.hospitality_room_categories AS category
    WHERE category.tenant_id = bomi.current_tenant_id() AND category.id = reference_id;
  ELSIF kind = 'room' THEN
    RETURN QUERY
    SELECT room.scope_type, room.scope_id, room.occupancy, room.id, NULL::date, NULL::date, NULL::numeric, NULL::text, false, false
    FROM public.hospitality_rooms AS room
    WHERE room.tenant_id = bomi.current_tenant_id() AND room.id = reference_id;
  ELSIF kind = 'guest' THEN
    RETURN QUERY
    SELECT guest.scope_type, guest.scope_id, NULL::integer, NULL::uuid, NULL::date, NULL::date, NULL::numeric, NULL::text, false, false
    FROM public.hospitality_guests AS guest
    WHERE guest.tenant_id = bomi.current_tenant_id() AND guest.id = reference_id;
  ELSIF kind = 'reservation' THEN
    RETURN QUERY
    SELECT reservation.scope_type, reservation.scope_id, NULL::integer, reservation.room_id, reservation.arrives_on, reservation.departs_on, reservation.quoted_amount, reservation.currency_code,
      EXISTS (
        SELECT 1 FROM public.hospitality_stays AS stay
        WHERE stay.tenant_id = reservation.tenant_id AND stay.reservation_id = reservation.id
      ),
      EXISTS (
        SELECT 1 FROM public.hospitality_reservation_cancellations AS cancellation
        WHERE cancellation.tenant_id = reservation.tenant_id AND cancellation.reservation_id = reservation.id
      )
    FROM public.hospitality_reservations AS reservation
    WHERE reservation.tenant_id = bomi.current_tenant_id() AND reservation.id = reference_id;
  ELSIF kind = 'block' THEN
    RETURN QUERY
    SELECT block.scope_type, block.scope_id, NULL::integer, block.room_id, block.starts_on, block.ends_on, NULL::numeric, NULL::text, false, false
    FROM public.hospitality_room_blocks AS block
    WHERE block.tenant_id = bomi.current_tenant_id() AND block.id = reference_id;
  ELSIF kind = 'stay' THEN
    RETURN QUERY
    SELECT stay.scope_type, stay.scope_id, NULL::integer, NULL::uuid, NULL::date, NULL::date, NULL::numeric, NULL::text, false, false
    FROM public.hospitality_stays AS stay
    WHERE stay.tenant_id = bomi.current_tenant_id() AND stay.id = reference_id;
  ELSIF kind = 'asset' THEN
    RETURN QUERY
    SELECT asset.scope_type, asset.scope_id, NULL::integer, NULL::uuid, NULL::date, NULL::date, NULL::numeric, NULL::text, false, false
    FROM public.assets AS asset
    WHERE asset.tenant_id = bomi.current_tenant_id() AND asset.id = reference_id;
  END IF;
END
$function$
;

-- bomi.record_count_snapshot()
CREATE OR REPLACE FUNCTION bomi.record_count_snapshot()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
BEGIN
  IF TG_TABLE_NAME = 'inventory_counts' THEN
    SELECT COALESCE(sum(
             CASE WHEN movement.destination_location_id = NEW.location_id THEN movement.quantity ELSE 0 END
           ), 0)
           - COALESCE(sum(
             CASE WHEN movement.source_location_id = NEW.location_id THEN movement.quantity ELSE 0 END
           ), 0)
    INTO NEW.on_hand_quantity
    FROM public.inventory_movements AS movement
    WHERE movement.tenant_id = NEW.tenant_id
      AND movement.item_id = NEW.item_id
      AND (
        movement.destination_location_id = NEW.location_id
        OR movement.source_location_id = NEW.location_id
      );
  END IF;
  RETURN NEW;
END
$function$
;

-- bomi.refuse_room_double_booking(uuid,date,date)
CREATE OR REPLACE FUNCTION bomi.refuse_room_double_booking(target_room uuid, span_start date, span_end date)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
BEGIN
  IF span_end IS NULL OR span_start IS NULL OR span_end <= span_start THEN
    RAISE EXCEPTION 'a stay needs an arrival before departure' USING ERRCODE = '23514';
  END IF;
  PERFORM 1
  FROM public.hospitality_rooms AS room
  WHERE room.tenant_id = bomi.current_tenant_id() AND room.id = target_room
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'the room is not at this node' USING ERRCODE = '23514';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM public.hospitality_reservations AS reservation
    WHERE reservation.tenant_id = bomi.current_tenant_id()
      AND reservation.room_id = target_room
      AND reservation.arrives_on < span_end
      AND span_start < reservation.departs_on
      AND NOT EXISTS (
        SELECT 1 FROM public.hospitality_reservation_cancellations AS cancellation
        WHERE cancellation.tenant_id = reservation.tenant_id
          AND cancellation.reservation_id = reservation.id
      )
  ) THEN
    RAISE EXCEPTION 'a room is already reserved' USING ERRCODE = '23514';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM public.hospitality_room_blocks AS block
    WHERE block.tenant_id = bomi.current_tenant_id()
      AND block.room_id = target_room
      AND block.starts_on < span_end
      AND span_start < block.ends_on
      AND NOT EXISTS (
        SELECT 1 FROM public.hospitality_block_releases AS release
        WHERE release.tenant_id = block.tenant_id AND release.block_id = block.id
      )
  ) THEN
    RAISE EXCEPTION 'a room is blocked' USING ERRCODE = '23514';
  END IF;
END
$function$
;

-- bomi.reporting_require_source(text,uuid,text,text,uuid)
CREATE OR REPLACE FUNCTION bomi.reporting_require_source(expected_scope_type text, expected_scope_id uuid, source_module text, source_kind text, source_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
  found_scope_type text;
  found_scope_id uuid;
BEGIN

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
$function$
;

-- bomi.supply_reference_scope(text,uuid)
CREATE OR REPLACE FUNCTION bomi.supply_reference_scope(reference_kind text, reference_id uuid)
 RETURNS TABLE(scope_type text, scope_id uuid)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
BEGIN
  IF reference_kind = 'supplier' THEN
    RETURN QUERY
    SELECT supplier.scope_type, supplier.scope_id
    FROM public.procurement_suppliers AS supplier
    WHERE supplier.tenant_id = bomi.current_tenant_id() AND supplier.id = reference_id;
  ELSIF reference_kind = 'requisition' THEN
    RETURN QUERY
    SELECT requisition.scope_type, requisition.scope_id
    FROM public.procurement_requisitions AS requisition
    WHERE requisition.tenant_id = bomi.current_tenant_id() AND requisition.id = reference_id;
  ELSIF reference_kind = 'item' THEN
    RETURN QUERY
    SELECT item.scope_type, item.scope_id
    FROM public.inventory_items AS item
    WHERE item.tenant_id = bomi.current_tenant_id() AND item.id = reference_id;
  ELSIF reference_kind = 'location' THEN
    RETURN QUERY
    SELECT stock_location.scope_type, stock_location.scope_id
    FROM public.inventory_locations AS stock_location
    WHERE stock_location.tenant_id = bomi.current_tenant_id() AND stock_location.id = reference_id;
  ELSIF reference_kind = 'receipt' THEN
    RETURN QUERY
    SELECT receipt.scope_type, receipt.scope_id
    FROM public.procurement_receipts AS receipt
    WHERE receipt.tenant_id = bomi.current_tenant_id() AND receipt.id = reference_id;
  ELSIF reference_kind = 'journal' THEN
    RETURN QUERY
    SELECT journal.scope_type, journal.scope_id
    FROM public.finance_journals AS journal
    WHERE journal.tenant_id = bomi.current_tenant_id() AND journal.id = reference_id;
  ELSE
    RAISE EXCEPTION 'supply reference is not recognised' USING ERRCODE = '23514';
  END IF;
END
$function$
;

-- bomi.workflow_task_state(uuid,uuid)
CREATE OR REPLACE FUNCTION bomi.workflow_task_state(target_tenant uuid, task_id uuid)
 RETURNS TABLE(status text, submitted_by uuid, scope_type text, scope_id uuid)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
BEGIN
  RETURN QUERY
  SELECT task.status, task.submitted_by, task.scope_type, task.scope_id
  FROM public.workflow_tasks AS task
  WHERE task.tenant_id = target_tenant
    AND task.id = workflow_task_state.task_id
    AND task.tenant_id = bomi.current_tenant_id();
END
$function$
;


-- R9 hardening: trigger-only SECURITY DEFINER helpers are not request-callable.
-- EXECUTE on the calling trigger function is checked at trigger creation; revoking
-- it does not remove already-created triggers and prevents a request role from
-- manufacturing a trigger to reach an internal resolver. `bomi_login` is revoked
-- as well by 014_r9_hardening_rls; it has no legitimate trigger-creation path.
-- PUBLIC is always revoked.
REVOKE EXECUTE ON FUNCTION bomi.ai_require_source(text, uuid, text, text, uuid) FROM PUBLIC, bomi_app;
REVOKE EXECUTE ON FUNCTION bomi.append_audit_event(uuid, text, text, uuid, jsonb) FROM PUBLIC, bomi_app;
REVOKE EXECUTE ON FUNCTION bomi.construction_decision(uuid) FROM PUBLIC, bomi_app;
REVOKE EXECUTE ON FUNCTION bomi.construction_reference(text, uuid) FROM PUBLIC, bomi_app;
REVOKE EXECUTE ON FUNCTION bomi.effect_workflow_task_change(uuid, uuid, text, uuid, boolean) FROM PUBLIC, bomi_app;
REVOKE EXECUTE ON FUNCTION bomi.enforce_ai_analysis_sources() FROM PUBLIC, bomi_app;
REVOKE EXECUTE ON FUNCTION bomi.enforce_construction_baseline() FROM PUBLIC, bomi_app;
REVOKE EXECUTE ON FUNCTION bomi.enforce_construction_dependency() FROM PUBLIC, bomi_app;
REVOKE EXECUTE ON FUNCTION bomi.enforce_construction_progress_verification() FROM PUBLIC, bomi_app;
REVOKE EXECUTE ON FUNCTION bomi.enforce_construction_project_authorisation() FROM PUBLIC, bomi_app;
REVOKE EXECUTE ON FUNCTION bomi.enforce_construction_schedule_entry() FROM PUBLIC, bomi_app;
REVOKE EXECUTE ON FUNCTION bomi.enforce_construction_scope_version() FROM PUBLIC, bomi_app;
REVOKE EXECUTE ON FUNCTION bomi.enforce_construction_wbs_node() FROM PUBLIC, bomi_app;
REVOKE EXECUTE ON FUNCTION bomi.enforce_fb_movement_claim() FROM PUBLIC, bomi_app;
REVOKE EXECUTE ON FUNCTION bomi.enforce_fb_production_stock() FROM PUBLIC, bomi_app;
REVOKE EXECUTE ON FUNCTION bomi.enforce_fb_settlement_journal() FROM PUBLIC, bomi_app;
REVOKE EXECUTE ON FUNCTION bomi.enforce_fb_waste_stock() FROM PUBLIC, bomi_app;
REVOKE EXECUTE ON FUNCTION bomi.enforce_hospitality_settlement() FROM PUBLIC, bomi_app;
REVOKE EXECUTE ON FUNCTION bomi.enforce_management_report_sources() FROM PUBLIC, bomi_app;
REVOKE EXECUTE ON FUNCTION bomi.enforce_movement_cause() FROM PUBLIC, bomi_app;
REVOKE EXECUTE ON FUNCTION bomi.enforce_posted_journal_balance() FROM PUBLIC, bomi_app;
REVOKE EXECUTE ON FUNCTION bomi.enforce_receipt_posts_stock() FROM PUBLIC, bomi_app;
REVOKE EXECUTE ON FUNCTION bomi.enforce_requisition_quantity() FROM PUBLIC, bomi_app;
REVOKE EXECUTE ON FUNCTION bomi.enforce_stock_on_hand() FROM PUBLIC, bomi_app;
REVOKE EXECUTE ON FUNCTION bomi.fb_menu_scope(uuid) FROM PUBLIC, bomi_app;
REVOKE EXECUTE ON FUNCTION bomi.fb_order_scope(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.fb_order_scope(uuid) TO bomi_app;
REVOKE EXECUTE ON FUNCTION bomi.fb_product_scope(uuid) FROM PUBLIC, bomi_app;
REVOKE EXECUTE ON FUNCTION bomi.finance_account_is_in_scope(uuid, text, uuid) FROM PUBLIC, bomi_app;
REVOKE EXECUTE ON FUNCTION bomi.finance_invoice_scope(uuid) FROM PUBLIC, bomi_app;
REVOKE EXECUTE ON FUNCTION bomi.hospitality_reference(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.hospitality_reference(text, uuid) TO bomi_app;
REVOKE EXECUTE ON FUNCTION bomi.record_count_snapshot() FROM PUBLIC, bomi_app;
REVOKE EXECUTE ON FUNCTION bomi.refuse_room_double_booking(uuid, date, date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.refuse_room_double_booking(uuid, date, date) TO bomi_app;
REVOKE EXECUTE ON FUNCTION bomi.reporting_require_source(text, uuid, text, text, uuid) FROM PUBLIC, bomi_app;
REVOKE EXECUTE ON FUNCTION bomi.supply_reference_scope(text, uuid) FROM PUBLIC, bomi_app;
REVOKE EXECUTE ON FUNCTION bomi.workflow_task_state(uuid, uuid) FROM PUBLIC, bomi_app;

-- `append_audit_event` is called by `record_organisation_change`. Make that
-- trigger owner-bound so revoking EXECUTE on append_audit_event does not break
-- legitimate audit chains. search_path is pinned; no request-role marker is used.
ALTER FUNCTION bomi.record_organisation_change() SECURITY DEFINER;
ALTER FUNCTION bomi.record_organisation_change() SET search_path = pg_catalog;

-- `enforce_workflow_write` calls workflow_task_state/effect_workflow_task_change.
-- Make that calling trigger definer and pin search_path. `CURRENT_USER` inside a
-- definer function is the owner, so use the session role GUC for the established
-- bomi_app request boundary. The session actor is never read from request input.
ALTER FUNCTION bomi.enforce_workflow_write() SECURITY DEFINER;
ALTER FUNCTION bomi.enforce_workflow_write() SET search_path = pg_catalog;

DO $role_rewrite$
DECLARE
  definition text;
BEGIN
  definition := pg_catalog.pg_get_functiondef('bomi.enforce_workflow_write()'::pg_catalog.regprocedure);
  definition := pg_catalog.replace(definition, 'CURRENT_USER = ''bomi_app''', 'pg_catalog.current_setting(''role'', true) = ''bomi_app''');
  EXECUTE definition;
END
$role_rewrite$;

REVOKE EXECUTE ON FUNCTION bomi.record_organisation_change() FROM PUBLIC, bomi_app;
REVOKE EXECUTE ON FUNCTION bomi.enforce_workflow_write() FROM PUBLIC, bomi_app;

REVOKE EXECUTE ON FUNCTION bomi.reject_unauthorised_annotation() FROM PUBLIC, bomi_app;

-- `enforce_finance_write` calls internal resolver helpers. It is trigger-only;
-- owner-bound execution preserves its effective-role check without EXECUTE on
-- those resolvers for request roles.
ALTER FUNCTION bomi.enforce_finance_write() SECURITY DEFINER;
ALTER FUNCTION bomi.enforce_finance_write() SET search_path = pg_catalog;
DO $finance_role_rewrite$
DECLARE
  definition text;
BEGIN
  definition := pg_catalog.pg_get_functiondef('bomi.enforce_finance_write()'::pg_catalog.regprocedure);
  definition := pg_catalog.replace(definition, 'current_user <> ''bomi_app''', 'pg_catalog.current_setting(''role'', true) <> ''bomi_app''');
  definition := pg_catalog.replace(definition, 'CURRENT_USER <> ''bomi_app''', 'pg_catalog.current_setting(''role'', true) <> ''bomi_app''');
  EXECUTE definition;
END
$finance_role_rewrite$;
REVOKE EXECUTE ON FUNCTION bomi.enforce_finance_write() FROM PUBLIC, bomi_app;

-- `enforce_supply_write` calls supply_reference_scope. Owner-bound execution
-- keeps legitimate procurement triggers working after revoking helper EXECUTE.
ALTER FUNCTION bomi.enforce_supply_write() SECURITY DEFINER;
ALTER FUNCTION bomi.enforce_supply_write() SET search_path = pg_catalog;
DO $supply_role_rewrite$
DECLARE
  definition text;
BEGIN
  definition := pg_catalog.pg_get_functiondef('bomi.enforce_supply_write()'::pg_catalog.regprocedure);
  definition := pg_catalog.replace(definition, 'current_user <> ''bomi_app''', 'pg_catalog.current_setting(''role'', true) <> ''bomi_app''');
  definition := pg_catalog.replace(definition, 'CURRENT_USER <> ''bomi_app''', 'pg_catalog.current_setting(''role'', true) <> ''bomi_app''');
  EXECUTE definition;
END
$supply_role_rewrite$;
REVOKE EXECUTE ON FUNCTION bomi.enforce_supply_write() FROM PUBLIC, bomi_app;

-- `enforce_fb_write` also calls supply_reference_scope. It is trigger-only and
-- owner-bound; effective-role checks use the session role, not definer CURRENT_USER.
ALTER FUNCTION bomi.enforce_fb_write() SECURITY DEFINER;
ALTER FUNCTION bomi.enforce_fb_write() SET search_path = pg_catalog;
DO $fb_role_rewrite$
DECLARE
  definition text;
BEGIN
  definition := pg_catalog.pg_get_functiondef('bomi.enforce_fb_write()'::pg_catalog.regprocedure);
  definition := pg_catalog.replace(definition, 'current_user <> ''bomi_app''', 'pg_catalog.current_setting(''role'', true) <> ''bomi_app''');
  definition := pg_catalog.replace(definition, 'CURRENT_USER <> ''bomi_app''', 'pg_catalog.current_setting(''role'', true) <> ''bomi_app''');
  EXECUTE definition;
END
$fb_role_rewrite$;
REVOKE EXECUTE ON FUNCTION bomi.enforce_fb_write() FROM PUBLIC, bomi_app;

