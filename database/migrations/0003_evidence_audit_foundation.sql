-- BOMI-IMPL-006 evidence and audit foundation.
-- Original metadata stays distinct from later annotations.
-- The request role cannot insert audit history. A change trigger appends it.
-- Catalogue rows are inserted here by the migration role. The request role still cannot write the catalogue.
-- This file does not create a storage bucket and does not verify object bytes.

ALTER TABLE evidence_objects
  ADD COLUMN scope_type text,
  ADD COLUMN scope_id uuid,
  ADD CONSTRAINT evidence_objects_scope_pair CHECK (
    (scope_type IS NULL AND scope_id IS NULL)
    OR (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location') AND scope_id IS NOT NULL)
  ),
  ADD CONSTRAINT evidence_objects_tenant_id_unique UNIQUE (tenant_id, id);

COMMENT ON TABLE evidence_objects IS
  'Registration of an original object. It is not proof that the bytes were stored or that the event happened. Annotations live in evidence_annotations and do not change this row.';

CREATE TABLE evidence_annotations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  evidence_object_id uuid NOT NULL,
  note text NOT NULL CHECK (length(btrim(note)) > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id) REFERENCES tenants (id),
  FOREIGN KEY (tenant_id, evidence_object_id) REFERENCES evidence_objects (tenant_id, id)
);

COMMENT ON TABLE evidence_annotations IS
  'A later note about an original. It has no actor column. It cannot replace the original checksum, key, or bytes.';

CREATE INDEX evidence_annotations_tenant_idx ON evidence_annotations (tenant_id, evidence_object_id);

CREATE TABLE evidence_permission_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  actor_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  permission_id uuid NOT NULL REFERENCES permissions (id),
  scope_type text NOT NULL CHECK (scope_type IN ('tenant', 'legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid,
  status text NOT NULL CHECK (status IN ('active', 'revoked')),
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (scope_type = 'tenant' AND scope_id IS NULL)
    OR (scope_type <> 'tenant' AND scope_id IS NOT NULL)
  )
);

COMMENT ON TABLE evidence_permission_grants IS
  'Assigns one catalogue permission to one actor at one exact scope. Capture does not imply read or annotation. A node grant does not cover another node. This table does not approve work.';

CREATE UNIQUE INDEX evidence_permission_grants_one_active
  ON evidence_permission_grants (
    tenant_id,
    actor_user_account_id,
    permission_id,
    scope_type,
    (COALESCE(scope_id, '00000000-0000-0000-0000-000000000000'::uuid))
  )
  WHERE status = 'active';

CREATE INDEX evidence_permission_grants_tenant_idx
  ON evidence_permission_grants (tenant_id, actor_user_account_id);

INSERT INTO permissions (id, code, name, duty_scope, description) VALUES
  ('11111111-1111-4111-8111-111111111109', 'evidence.capture', 'Capture evidence', 'shared', 'Register an original evidence object at one organisational node.'),
  ('11111111-1111-4111-8111-111111111110', 'evidence.read', 'Read evidence', 'shared', 'Read an original and its annotations at one organisational node.'),
  ('11111111-1111-4111-8111-111111111111', 'evidence.annotate', 'Annotate evidence', 'shared', 'Add a note to an original without changing the original.'),
  ('11111111-1111-4111-8111-111111111112', 'audit.read', 'Read audit history', 'shared', 'Read append-only audit history for the selected tenant.');

CREATE OR REPLACE FUNCTION bomi.append_audit_event(
  target_tenant uuid,
  action text,
  object_type text,
  object_id uuid,
  payload jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
BEGIN
  IF pg_catalog.pg_trigger_depth() < 1 THEN
    RAISE EXCEPTION 'audit history is written by the change trigger' USING ERRCODE = '42501';
  END IF;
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
$$;

CREATE OR REPLACE FUNCTION bomi.record_organisation_change()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  PERFORM bomi.append_audit_event(
    NEW.tenant_id,
    lower(TG_OP),
    TG_TABLE_NAME,
    NEW.id,
    pg_catalog.to_jsonb(NEW)
  );
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION bomi.reject_direct_audit_insert()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  IF CURRENT_USER = 'bomi_app' THEN
    RAISE EXCEPTION 'audit history is written by the change trigger' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION bomi.current_actor_holds_catalogue_permission(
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
    FROM public.evidence_permission_grants AS access_grant
    JOIN public.permissions AS permission ON permission.id = access_grant.permission_id
    WHERE access_grant.tenant_id = bomi.current_tenant_id()
      AND access_grant.actor_user_account_id = bomi.current_user_account_id()
      AND permission.code = current_actor_holds_catalogue_permission.permission_code
      AND access_grant.scope_type = current_actor_holds_catalogue_permission.scope_type
      AND access_grant.scope_id IS NOT DISTINCT FROM current_actor_holds_catalogue_permission.scope_id
      AND access_grant.status = 'active'
  )
$$;

COMMENT ON FUNCTION bomi.current_actor_holds_catalogue_permission(text, text, uuid) IS
  'True only for the session actor, the named catalogue permission, and the same scope. A parent node does not cover a child. One permission does not imply another.';

CREATE OR REPLACE FUNCTION bomi.reject_invalid_evidence_permission()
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
  IF permission_code IN ('evidence.capture', 'evidence.read', 'evidence.annotate') THEN
    IF NEW.scope_type = 'tenant' THEN
      RAISE EXCEPTION 'evidence permission requires an organisational node' USING ERRCODE = '23514';
    END IF;
  ELSIF permission_code = 'audit.read' THEN
    IF NEW.scope_type <> 'tenant' OR NEW.scope_id IS NOT NULL THEN
      RAISE EXCEPTION 'audit read is tenant scoped' USING ERRCODE = '23514';
    END IF;
  ELSE
    RAISE EXCEPTION 'permission is outside evidence and audit access' USING ERRCODE = '23514';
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
      RAISE EXCEPTION 'an evidence permission grant cannot be widened' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION bomi.protect_evidence_original()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  IF TG_OP <> 'INSERT' THEN
    RAISE EXCEPTION 'original evidence cannot be changed' USING ERRCODE = '42501';
  END IF;
  IF CURRENT_USER <> 'bomi_app' THEN
    RETURN NEW;
  END IF;
  NEW.tenant_id := bomi.current_tenant_id();
  NEW.created_by := bomi.current_user_account_id();
  IF NEW.scope_type IS NULL OR NEW.scope_id IS NULL THEN
    RAISE EXCEPTION 'evidence scope is required' USING ERRCODE = '23514';
  END IF;
  IF NEW.object_key IS NULL
     OR pg_catalog.strpos(NEW.object_key, bomi.current_tenant_id()::text || '/') <> 1
     OR pg_catalog.strpos(NEW.object_key, '..') > 0
     OR pg_catalog.strpos(NEW.object_key, E'\\') > 0
     OR pg_catalog.strpos(NEW.object_key, '%') > 0
     OR pg_catalog.strpos(NEW.object_key, '//') > 0
     OR pg_catalog.right(NEW.object_key, 1) = '/'
  THEN
    RAISE EXCEPTION 'evidence object key is outside the tenant' USING ERRCODE = '42501';
  END IF;
  IF NOT bomi.organisation_scope_exists(NEW.tenant_id, NEW.scope_type, NEW.scope_id) THEN
    RAISE EXCEPTION 'organisation scope is not visible in this tenant' USING ERRCODE = '23514';
  END IF;
  IF NOT bomi.current_actor_holds_catalogue_permission('evidence.capture', NEW.scope_type, NEW.scope_id) THEN
    RAISE EXCEPTION 'evidence capture is not granted' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION bomi.reject_unauthorised_annotation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  original_scope_type text;
  original_scope_id uuid;
BEGIN
  IF TG_OP <> 'INSERT' THEN
    RAISE EXCEPTION 'an evidence annotation cannot be changed' USING ERRCODE = '42501';
  END IF;
  SELECT original.scope_type, original.scope_id
  INTO original_scope_type, original_scope_id
  FROM public.evidence_objects AS original
  WHERE original.id = NEW.evidence_object_id
    AND original.tenant_id = bomi.current_tenant_id();
  NEW.tenant_id := bomi.current_tenant_id();
  IF NOT FOUND OR NOT EXISTS (
    SELECT 1
    FROM public.evidence_permission_grants AS access_grant
    JOIN public.permissions AS permission ON permission.id = access_grant.permission_id
    WHERE access_grant.tenant_id = bomi.current_tenant_id()
      AND access_grant.actor_user_account_id = bomi.current_user_account_id()
      AND permission.code = 'evidence.annotate'
      AND access_grant.scope_type = original_scope_type
      AND access_grant.scope_id IS NOT DISTINCT FROM original_scope_id
      AND access_grant.status = 'active'
  ) THEN
    RAISE EXCEPTION 'evidence annotation is not granted' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$$;

REVOKE ALL ON FUNCTION bomi.append_audit_event(uuid, text, text, uuid, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.record_organisation_change() FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.reject_direct_audit_insert() FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.current_actor_holds_catalogue_permission(text, text, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.reject_invalid_evidence_permission() FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.protect_evidence_original() FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.reject_unauthorised_annotation() FROM PUBLIC;

GRANT EXECUTE ON FUNCTION bomi.append_audit_event(uuid, text, text, uuid, jsonb) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.record_organisation_change() TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.reject_direct_audit_insert() TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.current_actor_holds_catalogue_permission(text, text, uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.reject_invalid_evidence_permission() TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.protect_evidence_original() TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.reject_unauthorised_annotation() TO bomi_app;

CREATE TRIGGER evidence_objects_protect
  BEFORE INSERT OR UPDATE OR DELETE ON evidence_objects
  FOR EACH ROW EXECUTE FUNCTION bomi.protect_evidence_original();

CREATE TRIGGER evidence_objects_audit
  AFTER INSERT OR UPDATE ON evidence_objects
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER evidence_annotations_grant
  BEFORE INSERT OR UPDATE ON evidence_annotations
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unauthorised_annotation();

CREATE TRIGGER evidence_annotations_audit
  AFTER INSERT OR UPDATE ON evidence_annotations
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER evidence_permission_grants_owner
  BEFORE INSERT OR UPDATE ON evidence_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();

CREATE TRIGGER evidence_permission_grants_scope
  BEFORE INSERT OR UPDATE ON evidence_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();

CREATE TRIGGER evidence_permission_grants_permission
  BEFORE INSERT OR UPDATE ON evidence_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_invalid_evidence_permission();

CREATE TRIGGER evidence_permission_grants_audit
  AFTER INSERT OR UPDATE ON evidence_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER audit_events_direct_insert
  BEFORE INSERT ON audit_events
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_direct_audit_insert();
