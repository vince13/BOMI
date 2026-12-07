-- BOMI-IMPL-017 WP01 persistent reusable onboarding foundation.
-- PROPOSED migration for separate independent review. NOT executed against any shared or live database.
-- Additive only. Creates no canonical organisation/location, no membership, no permission, no activation, no module change.
-- Reuses existing tenants, organisations, legal_entities/businesses/brands/branches/locations, user_accounts,
-- evidence_objects, audit_events, workflow_permission_grants + workflow.submit/workflow.approve. No parallel truth.
-- No PUBLIC grant, no BYPASSRLS, no RLS bypass, no client actor/tenant injection, no self-approval, no silent rewrite.
-- R9 OPEN; RES-1..RES-8 OPEN; authority_limits.enforcement=not_enforced. No R2/RES-2 or hosted proof. No P22.
-- Draft kind revisions are editable; submitted revisions, sources, references-created history and reviews are append-only.
-- Submitted snapshot creation + session transition must run in ONE transaction with row locking (see bomi.onboarding_submit_revision).
-- ordering: apply after 0014_r9_hardening.sql; policy file database/policies/015_onboarding_rls.sql applied afterwards.
-- Rollback: drop in reverse order children-first (reviews, sources, references, revisions, sessions), then onboarding triggers/functions; no canonical object touched; nothing auto-runs; audit_events retained. Additive; no data loss to existing objects. Independent review + separate authorisation before any execution.

CREATE SCHEMA IF NOT EXISTS bomi;

CREATE TABLE onboarding_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  scope_type text NOT NULL DEFAULT 'tenant'
    CHECK (scope_type IN ('tenant', 'legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NULL,
  organisation_id uuid NULL REFERENCES organisations (id),
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN (
      'draft', 'in_progress', 'saved', 'submitted', 'under_validation',
      'clarification_required', 'verified', 'reviewed', 'approved',
      'rejected', 'withdrawn', 'archived', 'activated'
    )),
  revision bigint NOT NULL DEFAULT 1 CHECK (revision >= 1),
  draft_content jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(draft_content) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  CHECK ((scope_type = 'tenant' AND scope_id IS NULL)
      OR (scope_type <> 'tenant' AND scope_id IS NOT NULL))
);

COMMENT ON TABLE onboarding_sessions IS
  'Editable onboarding draft + lifecycle. Not canonical; no auto activation. organisation scope uses existing canonical nodes.';
COMMENT ON COLUMN onboarding_sessions.status IS
  'draft/submitted/verified/approved/activated distinct. submitted not verified; verified not approved; approved not activated. activated never set automatically in WP01.';
COMMENT ON COLUMN onboarding_sessions.revision IS
  'Optimistic concurrency. UPDATE must require revision = expected and set revision = old + 1. Server-side transaction + SELECT FOR UPDATE.';

CREATE TABLE onboarding_revisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  session_id uuid NOT NULL,
  revision_number bigint NOT NULL CHECK (revision_number >= 1),
  kind text NOT NULL CHECK (kind IN ('draft', 'submitted')),
  content jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(content) = 'object'),
  created_by uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  submitted_by uuid NULL REFERENCES user_accounts (id),
  submitted_at timestamptz NULL,
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, session_id, kind, revision_number),
  FOREIGN KEY (tenant_id, session_id) REFERENCES onboarding_sessions (tenant_id, id),
  CHECK ((kind = 'draft' AND submitted_by IS NULL AND submitted_at IS NULL)
      OR (kind = 'submitted' AND submitted_by IS NOT NULL AND submitted_at IS NOT NULL))
);

COMMENT ON TABLE onboarding_revisions IS
  'kind=draft editable working revision; kind=submitted immutable historically traceable snapshot. Corrections append new submitted revision; no silent rewrite; append-only audit.';

CREATE TABLE onboarding_references (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  session_id uuid NOT NULL,
  reference_type text NOT NULL
    CHECK (reference_type IN ('organisation', 'tenant', 'legal_entity', 'business', 'brand', 'branch', 'location')),
  reference_id uuid NULL,
  reference_state text NOT NULL DEFAULT 'resolved'
    CHECK (reference_state IN ('resolved', 'unresolved', 'unknown')),
  unresolved_detail text NULL,
  created_by uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, session_id) REFERENCES onboarding_sessions (tenant_id, id),
  CHECK ((reference_state = 'resolved' AND reference_id IS NOT NULL)
      OR (reference_state <> 'resolved' AND reference_id IS NULL))
);

COMMENT ON TABLE onboarding_references IS
  'Explicit canonical reference, read-only. Unresolved = reference_state unresolved/unknown + NULL reference_id + unresolved_detail; no canonical creation. No duplicate.';

CREATE UNIQUE INDEX onboarding_references_resolved_unique
  ON onboarding_references (tenant_id, session_id, reference_type, reference_id)
  WHERE reference_id IS NOT NULL;

CREATE TABLE onboarding_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  session_id uuid NOT NULL,
  revision_id uuid NULL,
  source_type text NOT NULL CHECK (length(btrim(source_type)) > 0),
  source_scope text NULL,
  source_reference text NULL,
  source_supplier text NULL,
  submitted_by uuid NOT NULL REFERENCES user_accounts (id),
  submitted_at timestamptz NOT NULL DEFAULT now(),
  evidence_object_id uuid NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, session_id) REFERENCES onboarding_sessions (tenant_id, id),
  FOREIGN KEY (tenant_id, revision_id) REFERENCES onboarding_revisions (tenant_id, id),
  FOREIGN KEY (tenant_id, evidence_object_id) REFERENCES evidence_objects (tenant_id, id)
);

COMMENT ON TABLE onboarding_sources IS
  'Append-only provenance. submitted_by server-derived actor; submitted_at server time. source_supplier free text not auth. evidence_object reference metadata is not proof of upload/verification/retention (no R2/RES-2). submitted not verified.';

CREATE TABLE onboarding_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  session_id uuid NOT NULL,
  revision_id uuid NOT NULL,
  decision text NOT NULL CHECK (decision IN ('approve', 'reject', 'request-clarification')),
  reason text NULL,
  reviewer_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  reviewed_at timestamptz NOT NULL DEFAULT now(),
  scope_type text NOT NULL CHECK (scope_type IN ('tenant', 'legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, session_id) REFERENCES onboarding_sessions (tenant_id, id),
  FOREIGN KEY (tenant_id, revision_id) REFERENCES onboarding_revisions (tenant_id, id),
  CHECK ((decision = 'approve') OR (reason IS NOT NULL AND length(btrim(reason)) > 0))
);

COMMENT ON TABLE onboarding_reviews IS
  'Append-only owner review + decision history. reviewer server-derived active actor; no self-approval/self-review; approve/reject/request-clarification; submission not approval; approval not activation.';

CREATE INDEX onboarding_sessions_tenant_idx ON onboarding_sessions (tenant_id, scope_type, scope_id);
CREATE INDEX onboarding_sessions_owner_idx ON onboarding_sessions (tenant_id, owner_user_account_id);
CREATE INDEX onboarding_sessions_status_idx ON onboarding_sessions (tenant_id, status);
CREATE INDEX onboarding_revisions_session_idx ON onboarding_revisions (tenant_id, session_id, kind, revision_number);
CREATE INDEX onboarding_references_session_idx ON onboarding_references (tenant_id, session_id, reference_type);
CREATE INDEX onboarding_sources_session_idx ON onboarding_sources (tenant_id, session_id, revision_id);
CREATE INDEX onboarding_reviews_session_idx ON onboarding_reviews (tenant_id, session_id, revision_id);
CREATE INDEX onboarding_reviews_reviewer_idx ON onboarding_reviews (tenant_id, reviewer_user_account_id);

CREATE OR REPLACE FUNCTION bomi.reject_onboarding_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  RAISE EXCEPTION 'onboarding % is append-only; no silent update or delete', TG_TABLE_NAME USING ERRCODE = '42501';
END
$$;

CREATE OR REPLACE FUNCTION bomi.onboarding_scope_ok(target_tenant uuid, scope_type text, scope_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = pg_catalog
AS $$
  SELECT target_tenant IS NOT NULL
     AND target_tenant = bomi.current_tenant_id()
     AND bomi.organisation_scope_exists(target_tenant, onboarding_scope_ok.scope_type, onboarding_scope_ok.scope_id)
$$;

CREATE OR REPLACE FUNCTION bomi.enforce_onboarding_session_write()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  IF TG_OP = 'INSERT' AND CURRENT_USER = 'bomi_app' THEN
    NEW.tenant_id := bomi.current_tenant_id();
    NEW.owner_user_account_id := bomi.current_user_account_id();
    NEW.status := 'draft';
    NEW.revision := 1;
    NEW.created_at := pg_catalog.now();
    NEW.updated_at := pg_catalog.now();
  END IF;

  IF CURRENT_USER = 'bomi_app' THEN
    IF NOT bomi.is_active_member(NEW.tenant_id) THEN
      RAISE EXCEPTION 'active tenant membership required' USING ERRCODE = '42501';
    END IF;
    IF NOT bomi.onboarding_scope_ok(NEW.tenant_id, NEW.scope_type, NEW.scope_id) THEN
      RAISE EXCEPTION 'organisation scope is not visible in this tenant' USING ERRCODE = '23514';
    END IF;
    IF NEW.organisation_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM public.organisations AS organisation
      WHERE organisation.id = NEW.organisation_id AND organisation.tenant_id = NEW.tenant_id
    ) THEN
      RAISE EXCEPTION 'organisation is not a canonical organisation in this tenant' USING ERRCODE = '23514';
    END IF;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.tenant_memberships AS membership
      WHERE membership.tenant_id = NEW.tenant_id
        AND membership.user_account_id = NEW.owner_user_account_id
        AND membership.status = 'active'
    ) THEN
      RAISE EXCEPTION 'onboarding owner must be an active member' USING ERRCODE = '42501';
    END IF;
  ELSE
    IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
       OR NEW.id IS DISTINCT FROM OLD.id
       OR NEW.owner_user_account_id IS DISTINCT FROM OLD.owner_user_account_id THEN
      RAISE EXCEPTION 'onboarding tenant, id, owner cannot change' USING ERRCODE = '42501';
    END IF;
  END IF;

  NEW.updated_at := pg_catalog.now();
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION bomi.onboarding_session_transition()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
DECLARE
  allowed boolean := false;
BEGIN
  IF NEW.revision IS DISTINCT FROM OLD.revision + 1 THEN
    RAISE EXCEPTION 'stale onboarding revision; conflict. expected %, got %', OLD.revision + 1, NEW.revision USING ERRCODE = '40001';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    allowed := CASE OLD.status
      WHEN 'draft' THEN NEW.status IN ('in_progress', 'saved', 'submitted', 'withdrawn', 'archived')
      WHEN 'in_progress' THEN NEW.status IN ('saved', 'submitted', 'withdrawn', 'archived')
      WHEN 'saved' THEN NEW.status IN ('in_progress', 'submitted', 'withdrawn', 'archived')
      WHEN 'submitted' THEN NEW.status IN ('under_validation', 'clarification_required', 'verified', 'reviewed', 'approved', 'rejected', 'withdrawn')
      WHEN 'under_validation' THEN NEW.status IN ('clarification_required', 'verified', 'reviewed', 'approved', 'rejected')
      WHEN 'clarification_required' THEN NEW.status IN ('in_progress', 'saved', 'submitted', 'withdrawn', 'archived')
      WHEN 'verified' THEN NEW.status IN ('approved', 'rejected', 'reviewed')
      WHEN 'reviewed' THEN NEW.status IN ('approved', 'rejected', 'clarification_required')
      WHEN 'approved' THEN NEW.status IN ('activated', 'archived')
      WHEN 'rejected' THEN NEW.status IN ('in_progress', 'saved', 'withdrawn', 'archived')
      WHEN 'withdrawn' THEN NEW.status IN ('archived')
      ELSE false
    END;
    IF NOT allowed THEN
      RAISE EXCEPTION 'invalid onboarding transition % -> %', OLD.status, NEW.status USING ERRCODE = '23514';
    END IF;
  END IF;

  IF OLD.status IN ('submitted', 'under_validation', 'verified', 'reviewed', 'approved', 'activated')
     AND NEW.draft_content IS DISTINCT FROM OLD.draft_content
     AND NEW.status = OLD.status THEN
    RAISE EXCEPTION 'submitted onboarding content is immutable; append new revision' USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION bomi.enforce_onboarding_revision_write()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  IF TG_OP = 'INSERT' AND CURRENT_USER = 'bomi_app' THEN
    NEW.tenant_id := bomi.current_tenant_id();
    NEW.created_by := bomi.current_user_account_id();
    NEW.created_at := pg_catalog.now();
    IF NEW.kind = 'submitted' THEN
      NEW.submitted_by := bomi.current_user_account_id();
      NEW.submitted_at := pg_catalog.now();
    ELSE
      NEW.submitted_by := NULL;
      NEW.submitted_at := NULL;
    END IF;
  END IF;

  IF CURRENT_USER = 'bomi_app' AND NOT bomi.is_active_member(NEW.tenant_id) THEN
    RAISE EXCEPTION 'active tenant membership required' USING ERRCODE = '42501';
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF OLD.kind = 'submitted' THEN
      RAISE EXCEPTION 'submitted revision is immutable' USING ERRCODE = '42501';
    END IF;
    IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
       OR NEW.session_id IS DISTINCT FROM OLD.session_id
       OR NEW.id IS DISTINCT FROM OLD.id
       OR NEW.revision_number IS DISTINCT FROM OLD.revision_number
       OR NEW.kind IS DISTINCT FROM OLD.kind
       OR NEW.created_by IS DISTINCT FROM OLD.created_by
       OR NEW.created_at IS DISTINCT FROM OLD.created_at
       OR NEW.submitted_by IS DISTINCT FROM OLD.submitted_by
       OR NEW.submitted_at IS DISTINCT FROM OLD.submitted_at THEN
      RAISE EXCEPTION 'only draft revision content may change' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION bomi.validate_onboarding_reference()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  IF CURRENT_USER = 'bomi_app' THEN
    NEW.tenant_id := bomi.current_tenant_id();
    NEW.created_by := bomi.current_user_account_id();
    IF NOT bomi.is_active_member(NEW.tenant_id) THEN
      RAISE EXCEPTION 'active tenant membership required' USING ERRCODE = '42501';
    END IF;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.onboarding_sessions AS session
    WHERE session.id = NEW.session_id AND session.tenant_id = NEW.tenant_id
  ) THEN
    RAISE EXCEPTION 'onboarding session not found in tenant' USING ERRCODE = '23514';
  END IF;

  IF NEW.reference_state = 'resolved' THEN
    IF NEW.reference_type = 'tenant' THEN
      IF NEW.reference_id IS DISTINCT FROM NEW.tenant_id THEN
        RAISE EXCEPTION 'tenant reference must equal session tenant' USING ERRCODE = '23514';
      END IF;
    ELSIF NEW.reference_type = 'organisation' THEN
      IF NOT EXISTS (
        SELECT 1 FROM public.organisations AS organisation
        WHERE organisation.id = NEW.reference_id AND organisation.tenant_id = NEW.tenant_id
      ) THEN
        RAISE EXCEPTION 'organisation reference is not canonical in this tenant' USING ERRCODE = '23514';
      END IF;
    ELSIF NEW.reference_type = 'legal_entity' THEN
      IF NOT EXISTS (SELECT 1 FROM public.legal_entities n WHERE n.id = NEW.reference_id AND n.tenant_id = NEW.tenant_id) THEN
        RAISE EXCEPTION 'legal_entity reference is not canonical in this tenant' USING ERRCODE = '23514';
      END IF;
    ELSIF NEW.reference_type = 'business' THEN
      IF NOT EXISTS (SELECT 1 FROM public.businesses n WHERE n.id = NEW.reference_id AND n.tenant_id = NEW.tenant_id) THEN
        RAISE EXCEPTION 'business reference is not canonical in this tenant' USING ERRCODE = '23514';
      END IF;
    ELSIF NEW.reference_type = 'brand' THEN
      IF NOT EXISTS (SELECT 1 FROM public.brands n WHERE n.id = NEW.reference_id AND n.tenant_id = NEW.tenant_id) THEN
        RAISE EXCEPTION 'brand reference is not canonical in this tenant' USING ERRCODE = '23514';
      END IF;
    ELSIF NEW.reference_type = 'branch' THEN
      IF NOT EXISTS (SELECT 1 FROM public.branches n WHERE n.id = NEW.reference_id AND n.tenant_id = NEW.tenant_id) THEN
        RAISE EXCEPTION 'branch reference is not canonical in this tenant' USING ERRCODE = '23514';
      END IF;
    ELSIF NEW.reference_type = 'location' THEN
      IF NOT EXISTS (SELECT 1 FROM public.locations n WHERE n.id = NEW.reference_id AND n.tenant_id = NEW.tenant_id) THEN
        RAISE EXCEPTION 'location reference is not canonical in this tenant' USING ERRCODE = '23514';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION bomi.validate_onboarding_source()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  IF CURRENT_USER = 'bomi_app' THEN
    NEW.tenant_id := bomi.current_tenant_id();
    NEW.submitted_by := bomi.current_user_account_id();
    NEW.submitted_at := pg_catalog.now();
    IF NOT bomi.is_active_member(NEW.tenant_id) THEN
      RAISE EXCEPTION 'active tenant membership required' USING ERRCODE = '42501';
    END IF;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.onboarding_sessions AS session
    WHERE session.id = NEW.session_id AND session.tenant_id = NEW.tenant_id
  ) THEN
    RAISE EXCEPTION 'onboarding session not found in tenant' USING ERRCODE = '23514';
  END IF;

  IF NEW.revision_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.onboarding_revisions AS revision
    WHERE revision.id = NEW.revision_id AND revision.tenant_id = NEW.tenant_id AND revision.session_id = NEW.session_id
  ) THEN
    RAISE EXCEPTION 'source revision not found in session' USING ERRCODE = '23514';
  END IF;

  IF NEW.evidence_object_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.evidence_objects AS evidence
    WHERE evidence.id = NEW.evidence_object_id AND evidence.tenant_id = NEW.tenant_id
  ) THEN
    RAISE EXCEPTION 'evidence reference is not in this tenant' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION bomi.enforce_onboarding_review()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
DECLARE
  session_owner uuid;
  session_scope_type text;
  session_scope_id uuid;
  session_tenant uuid;
  revision_kind text;
  revision_session uuid;
  revision_submitted_by uuid;
BEGIN
  IF CURRENT_USER = 'bomi_app' THEN
    NEW.tenant_id := bomi.current_tenant_id();
    NEW.reviewer_user_account_id := bomi.current_user_account_id();
    NEW.reviewed_at := pg_catalog.now();
    NEW.created_at := pg_catalog.now();
  END IF;

  SELECT session.owner_user_account_id, session.scope_type, session.scope_id, session.tenant_id,
         session.id, revision.kind, revision.submitted_by
    INTO session_owner, session_scope_type, session_scope_id, session_tenant,
         revision_session, revision_kind, revision_submitted_by
  FROM public.onboarding_sessions AS session
  JOIN public.onboarding_revisions AS revision
    ON revision.id = NEW.revision_id
   AND revision.tenant_id = session.tenant_id
   AND revision.session_id = session.id
  WHERE session.id = NEW.session_id AND session.tenant_id = NEW.tenant_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'reviewed revision not found in session' USING ERRCODE = '23514';
  END IF;

  NEW.scope_type := session_scope_type;
  NEW.scope_id := session_scope_id;

  IF NEW.session_id IS DISTINCT FROM revision_session THEN
    RAISE EXCEPTION 'review session mismatch' USING ERRCODE = '23514';
  END IF;
  IF revision_kind IS DISTINCT FROM 'submitted' THEN
    RAISE EXCEPTION 'only submitted revisions can be reviewed' USING ERRCODE = '23514';
  END IF;
  IF NEW.reviewer_user_account_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.tenant_memberships AS membership
    WHERE membership.tenant_id = NEW.tenant_id
      AND membership.user_account_id = NEW.reviewer_user_account_id
      AND membership.status = 'active'
  ) THEN
    RAISE EXCEPTION 'reviewer must be an active member' USING ERRCODE = '42501';
  END IF;
  IF NOT bomi.onboarding_scope_ok(NEW.tenant_id, session_scope_type, session_scope_id) THEN
    RAISE EXCEPTION 'organisation scope is not visible in this tenant' USING ERRCODE = '42501';
  END IF;

  -- No self-approval / no self-review.
  IF NEW.reviewer_user_account_id = revision_submitted_by
     OR NEW.reviewer_user_account_id = session_owner THEN
    RAISE EXCEPTION 'no self-approval; reviewer cannot review own submission/session' USING ERRCODE = '42501';
  END IF;

  -- Existing workflow permission; no parallel onboarding permission. Conservative for tenant-scope (flag independent review).
  IF CURRENT_USER = 'bomi_app' AND session_scope_type <> 'tenant'
     AND NOT bomi.current_actor_holds_workflow_permission('workflow.approve', session_scope_type, session_scope_id) THEN
    RAISE EXCEPTION 'reviewer lacks workflow.approve at exact node' USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END
$$;

-- Atomic submission: lock session, optimistic revision check, immutable submitted snapshot + status transition in ONE transaction.
CREATE OR REPLACE FUNCTION bomi.onboarding_submit_revision(
  target_tenant uuid,
  target_session uuid,
  expected_revision bigint
)
RETURNS uuid
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
DECLARE
  session_row public.onboarding_sessions%ROWTYPE;
  new_revision_id uuid;
  next_revision_number bigint;
BEGIN
  IF target_tenant IS NULL OR target_tenant IS DISTINCT FROM bomi.current_tenant_id() THEN
    RAISE EXCEPTION 'tenant isolation violation' USING ERRCODE = '42501';
  END IF;
  IF NOT bomi.is_active_member(target_tenant) THEN
    RAISE EXCEPTION 'active tenant membership required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO session_row
  FROM public.onboarding_sessions AS session
  WHERE session.id = target_session AND session.tenant_id = target_tenant
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'onboarding session not found in tenant' USING ERRCODE = '42501';
  END IF;
  IF NOT bomi.onboarding_scope_ok(session_row.tenant_id, session_row.scope_type, session_row.scope_id) THEN
    RAISE EXCEPTION 'organisation scope is not visible in this tenant' USING ERRCODE = '42501';
  END IF;
  IF session_row.revision IS DISTINCT FROM expected_revision THEN
    RAISE EXCEPTION 'stale onboarding revision; conflict' USING ERRCODE = '40001';
  END IF;
  IF session_row.status NOT IN ('draft', 'in_progress', 'saved', 'clarification_required') THEN
    RAISE EXCEPTION 'session not submittable in status %', session_row.status USING ERRCODE = '23514';
  END IF;

  SELECT COALESCE(MAX(revision_number), 0) + 1 INTO next_revision_number
  FROM public.onboarding_revisions
  WHERE tenant_id = target_tenant AND session_id = target_session AND kind = 'submitted';

  INSERT INTO public.onboarding_revisions (
    tenant_id, session_id, revision_number, kind, content, created_by, created_at, submitted_by, submitted_at
  ) VALUES (
    target_tenant, target_session, next_revision_number, 'submitted', session_row.draft_content,
    bomi.current_user_account_id(), pg_catalog.now(), bomi.current_user_account_id(), pg_catalog.now()
  )
  RETURNING id INTO new_revision_id;

  UPDATE public.onboarding_sessions
  SET status = 'submitted', revision = session_row.revision + 1, updated_at = pg_catalog.now()
  WHERE id = target_session AND tenant_id = target_tenant AND revision = expected_revision;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'stale onboarding revision; conflict' USING ERRCODE = '40001';
  END IF;

  RETURN new_revision_id;
END
$$;

CREATE TRIGGER onboarding_sessions_enforce BEFORE INSERT OR UPDATE ON onboarding_sessions
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_onboarding_session_write();
CREATE TRIGGER onboarding_sessions_transition BEFORE UPDATE ON onboarding_sessions
  FOR EACH ROW EXECUTE FUNCTION bomi.onboarding_session_transition();
CREATE TRIGGER onboarding_sessions_audit AFTER INSERT OR UPDATE ON onboarding_sessions
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER onboarding_revisions_enforce BEFORE INSERT OR UPDATE ON onboarding_revisions
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_onboarding_revision_write();
CREATE TRIGGER onboarding_revisions_no_delete BEFORE DELETE ON onboarding_revisions
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_onboarding_mutation();
CREATE TRIGGER onboarding_revisions_audit AFTER INSERT OR UPDATE ON onboarding_revisions
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER onboarding_references_validate BEFORE INSERT ON onboarding_references
  FOR EACH ROW EXECUTE FUNCTION bomi.validate_onboarding_reference();
CREATE TRIGGER onboarding_references_no_mutation BEFORE UPDATE OR DELETE ON onboarding_references
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_onboarding_mutation();
CREATE TRIGGER onboarding_references_audit AFTER INSERT ON onboarding_references
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER onboarding_sources_validate BEFORE INSERT ON onboarding_sources
  FOR EACH ROW EXECUTE FUNCTION bomi.validate_onboarding_source();
CREATE TRIGGER onboarding_sources_no_mutation BEFORE UPDATE OR DELETE ON onboarding_sources
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_onboarding_mutation();
CREATE TRIGGER onboarding_sources_audit AFTER INSERT ON onboarding_sources
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER onboarding_reviews_enforce BEFORE INSERT ON onboarding_reviews
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_onboarding_review();
CREATE TRIGGER onboarding_reviews_no_mutation BEFORE UPDATE OR DELETE ON onboarding_reviews
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_onboarding_mutation();
CREATE TRIGGER onboarding_reviews_audit AFTER INSERT ON onboarding_reviews
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

REVOKE ALL ON FUNCTION bomi.reject_onboarding_mutation() FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.onboarding_scope_ok(uuid, text, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.enforce_onboarding_session_write() FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.onboarding_session_transition() FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.enforce_onboarding_revision_write() FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.validate_onboarding_reference() FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.validate_onboarding_source() FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.enforce_onboarding_review() FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.onboarding_submit_revision(uuid, uuid, bigint) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION bomi.reject_onboarding_mutation() TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.onboarding_scope_ok(uuid, text, uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.enforce_onboarding_session_write() TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.onboarding_session_transition() TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.enforce_onboarding_revision_write() TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.validate_onboarding_reference() TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.validate_onboarding_source() TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.enforce_onboarding_review() TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.onboarding_submit_revision(uuid, uuid, bigint) TO bomi_app;
