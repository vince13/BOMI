-- Slice 4 completion: concurrency-visible posting state.

ALTER TABLE form_instances DROP CONSTRAINT IF EXISTS form_instances_status_check;

ALTER TABLE form_instances
  ADD CONSTRAINT form_instances_status_check
  CHECK (status IN (
    'draft',
    'submitted',
    'under_review',
    'approved',
    'approved_pending_posting',
    'posting_in_progress',
    'posted',
    'posting_failed',
    'rejected',
    'clarification_required',
    'void'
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

  IF OLD.status IN ('submitted','under_review','approved','approved_pending_posting','posting_in_progress','posted','posting_failed')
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
      WHEN 'approved_pending_posting' THEN NEW.status IN ('posting_in_progress','posted','posting_failed','void')
      WHEN 'posting_in_progress' THEN NEW.status IN ('posted','posting_failed','void')
      WHEN 'posting_failed' THEN NEW.status IN ('posting_in_progress','posted','void')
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