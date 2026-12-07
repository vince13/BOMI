-- BOMI-IMPL-017 WP02 additive enforcement. NOT WP01 rewrite. Proposed+applied only disposable local after owner. No onboarding.*. No access.manage_grants substitute. No PUBLIC. No BYPASSRLS. No automatic activation. No canonical. R9 OPEN; RES-1-8 OPEN; R2; RES-2; not_enforced.
-- ordering after 0015 + policy 015; policy 016 afterwards.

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
      AND access_grant.scope_id IS NOT DISTINCT FROM current_actor_holds_workflow_permission.scope_id
      AND access_grant.status = 'active'
      AND (current_actor_holds_workflow_permission.scope_type <> 'tenant' OR access_grant.scope_id IS NULL)
  )
$$;

-- explicit tenant workflow.approve; ordinary membership insufficient
ALTER TABLE workflow_permission_grants DROP CONSTRAINT IF EXISTS workflow_permission_grants_scope_type_check;
ALTER TABLE workflow_permission_grants ALTER COLUMN scope_id DROP NOT NULL;
ALTER TABLE workflow_permission_grants
  ADD CONSTRAINT workflow_permission_grants_scope_type_check
  CHECK (
    scope_type IN ('tenant','legal_entity','business','brand','branch','location')
    AND ((scope_type='tenant' AND scope_id IS NULL) OR (scope_type<>'tenant' AND scope_id IS NOT NULL))
  );

CREATE UNIQUE INDEX IF NOT EXISTS workflow_permission_grants_tenant_workflow_approve_one_active
  ON workflow_permission_grants (tenant_id, actor_user_account_id, permission_id, scope_type)
  WHERE scope_type='tenant' AND scope_id IS NULL AND status='active';

CREATE UNIQUE INDEX IF NOT EXISTS onboarding_reviews_one_decision_per_revision_reviewer
  ON onboarding_reviews (tenant_id, revision_id, reviewer_user_account_id, decision)
  WHERE reviewer_user_account_id IS NOT NULL;

CREATE OR REPLACE FUNCTION bomi.enforce_onboarding_review()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
DECLARE
  session_owner uuid; session_scope_type text; session_scope_id uuid; session_tenant uuid;
  revision_kind text; revision_session uuid; revision_submitted_by uuid;
BEGIN
  IF CURRENT_USER='bomi_app' THEN
    NEW.tenant_id := bomi.current_tenant_id();
    NEW.reviewer_user_account_id := bomi.current_user_account_id();
    NEW.reviewed_at := pg_catalog.now(); NEW.created_at := pg_catalog.now();
  END IF;

  SELECT session.owner_user_account_id, session.scope_type, session.scope_id, session.tenant_id,
         session.id, revision.kind, revision.submitted_by
    INTO session_owner, session_scope_type, session_scope_id, session_tenant, revision_session, revision_kind, revision_submitted_by
  FROM public.onboarding_sessions AS session
  JOIN public.onboarding_revisions AS revision ON revision.id=NEW.revision_id AND revision.tenant_id=session.tenant_id AND revision.session_id=session.id
  WHERE session.id=NEW.session_id AND session.tenant_id=NEW.tenant_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'reviewed revision not found in session' USING ERRCODE='23514'; END IF;

  NEW.scope_type := session_scope_type; NEW.scope_id := session_scope_id;
  IF NEW.session_id IS DISTINCT FROM revision_session THEN RAISE EXCEPTION 'review session mismatch' USING ERRCODE='23514'; END IF;
  IF revision_kind IS DISTINCT FROM 'submitted' THEN RAISE EXCEPTION 'only submitted revisions can be reviewed' USING ERRCODE='23514'; END IF;
  IF NEW.reviewer_user_account_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.tenant_memberships AS membership
    WHERE membership.tenant_id=NEW.tenant_id AND membership.user_account_id=NEW.reviewer_user_account_id AND membership.status='active'
  ) THEN RAISE EXCEPTION 'reviewer must be an active member' USING ERRCODE='42501'; END IF;
  IF NOT bomi.onboarding_scope_ok(NEW.tenant_id, session_scope_type, session_scope_id) THEN RAISE EXCEPTION 'organisation scope is not visible in this tenant' USING ERRCODE='42501'; END IF;
  IF NEW.reviewer_user_account_id=revision_submitted_by OR NEW.reviewer_user_account_id=session_owner THEN
    RAISE EXCEPTION 'no self-approval; reviewer cannot review own submission/session' USING ERRCODE='42501';
  END IF;

  -- WP02 additive: explicit tenant OR node @workflow.approve; ordinary membership insufficient; no @access.manage_grants.
  IF CURRENT_USER='bomi_app' AND NOT bomi.current_actor_holds_workflow_permission('workflow.approve', session_scope_type, session_scope_id) THEN
    RAISE EXCEPTION 'reviewer lacks workflow.approve at exact scope' USING ERRCODE='42501';
  END IF;
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION bomi.onboarding_submit_revision(
  target_tenant uuid, target_session uuid, expected_revision bigint
)
RETURNS uuid
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
DECLARE session_row public.onboarding_sessions%ROWTYPE; new_revision_id uuid; next_revision_number bigint;
BEGIN
  IF target_tenant IS NULL OR target_tenant IS DISTINCT FROM bomi.current_tenant_id() THEN RAISE EXCEPTION 'tenant isolation violation' USING ERRCODE='42501'; END IF;
  IF NOT bomi.is_active_member(target_tenant) THEN RAISE EXCEPTION 'active tenant membership required' USING ERRCODE='42501'; END IF;

  SELECT * INTO session_row FROM public.onboarding_sessions AS session
  WHERE session.id=target_session AND session.tenant_id=target_tenant FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'onboarding session not found in tenant' USING ERRCODE='42501'; END IF;
  IF NOT bomi.onboarding_scope_ok(session_row.tenant_id, session_row.scope_type, session_row.scope_id) THEN RAISE EXCEPTION 'organisation scope is not visible in this tenant' USING ERRCODE='42501'; END IF;
  IF session_row.revision IS DISTINCT FROM expected_revision THEN RAISE EXCEPTION 'stale onboarding revision; conflict' USING ERRCODE='40001'; END IF;
  IF session_row.status NOT IN ('draft','in_progress','saved','clarification_required') THEN RAISE EXCEPTION 'session not submittable in status %', session_row.status USING ERRCODE='23514'; END IF;

  -- WP02 additive A-WP02-04: workflow.submit; membership + scope alone insufficient; @append-only.
  IF CURRENT_USER='bomi_app' AND NOT bomi.current_actor_holds_workflow_permission('workflow.submit', session_row.scope_type, session_row.scope_id) THEN
    RAISE EXCEPTION 'submitter lacks workflow.submit at exact scope' USING ERRCODE='42501';
  END IF;

  SELECT COALESCE(MAX(revision_number),0)+1 INTO next_revision_number FROM public.onboarding_revisions
  WHERE tenant_id=target_tenant AND session_id=target_session AND kind='submitted';
  INSERT INTO public.onboarding_revisions (tenant_id, session_id, revision_number, kind, content, created_by, created_at, submitted_by, submitted_at)
  VALUES (target_tenant, target_session, next_revision_number, 'submitted', session_row.draft_content,
          bomi.current_user_account_id(), pg_catalog.now(), bomi.current_user_account_id(), pg_catalog.now()) RETURNING id INTO new_revision_id;
  UPDATE public.onboarding_sessions SET status='submitted', revision=session_row.revision+1, updated_at=pg_catalog.now()
  WHERE id=target_session AND tenant_id=target_tenant AND revision=expected_revision;
  IF NOT FOUND THEN RAISE EXCEPTION 'stale onboarding revision; conflict' USING ERRCODE='40001'; END IF;
  RETURN new_revision_id;
END
$$;

CREATE OR REPLACE FUNCTION bomi.enforce_onboarding_revision_write()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  IF TG_OP='INSERT' AND CURRENT_USER='bomi_app' THEN
    NEW.tenant_id := bomi.current_tenant_id(); NEW.created_by := bomi.current_user_account_id(); NEW.created_at := pg_catalog.now();
    IF NEW.kind='submitted' THEN NEW.submitted_by := bomi.current_user_account_id(); NEW.submitted_at := pg_catalog.now();
    ELSE NEW.submitted_by := NULL; NEW.submitted_at := NULL; END IF;
  END IF;
  IF CURRENT_USER='bomi_app' AND NOT bomi.is_active_member(NEW.tenant_id) THEN RAISE EXCEPTION 'active tenant membership required' USING ERRCODE='42501'; END IF;
  IF TG_OP='INSERT' AND NEW.kind='submitted' AND CURRENT_USER='bomi_app' AND NOT bomi.onboarding_scope_ok(NEW.tenant_id, (SELECT scope_type FROM public.onboarding_sessions WHERE id=NEW.session_id AND tenant_id=NEW.tenant_id), (SELECT scope_id FROM public.onboarding_sessions WHERE id=NEW.session_id AND tenant_id=NEW.tenant_id)) THEN
    RAISE EXCEPTION 'organisation scope is not visible in this tenant' USING ERRCODE='42501';
  END IF;
  IF TG_OP='INSERT' AND NEW.kind='submitted' AND CURRENT_USER='bomi_app'
     AND NOT bomi.current_actor_holds_workflow_permission('workflow.submit', (SELECT scope_type FROM public.onboarding_sessions WHERE id=NEW.session_id AND tenant_id=NEW.tenant_id), (SELECT scope_id FROM public.onboarding_sessions WHERE id=NEW.session_id AND tenant_id=NEW.tenant_id)) THEN
    RAISE EXCEPTION 'submitter lacks workflow.submit at exact scope' USING ERRCODE='42501';
  END IF;
  IF TG_OP='UPDATE' THEN
    IF OLD.kind='submitted' THEN RAISE EXCEPTION 'submitted revision is immutable' USING ERRCODE='42501'; END IF;
    IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id OR NEW.session_id IS DISTINCT FROM OLD.session_id OR NEW.id IS DISTINCT FROM OLD.id
       OR NEW.revision_number IS DISTINCT FROM OLD.revision_number OR NEW.kind IS DISTINCT FROM OLD.kind OR NEW.created_by IS DISTINCT FROM OLD.created_by
       OR NEW.created_at IS DISTINCT FROM OLD.created_at OR NEW.submitted_by IS DISTINCT FROM OLD.submitted_by OR NEW.submitted_at IS DISTINCT FROM OLD.submitted_at THEN
      RAISE EXCEPTION 'only draft revision content may change' USING ERRCODE='42501';
    END IF;
  END IF;
  RETURN NEW;
END
$$;

REVOKE ALL ON FUNCTION bomi.onboarding_submit_revision(uuid,uuid,bigint) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.enforce_onboarding_review() FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.enforce_onboarding_revision_write() FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.current_actor_holds_workflow_permission(text,text,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.onboarding_submit_revision(uuid,uuid,bigint) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.enforce_onboarding_review() TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.enforce_onboarding_revision_write() TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.current_actor_holds_workflow_permission(text,text,uuid) TO bomi_app;
