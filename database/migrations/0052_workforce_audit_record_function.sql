-- Workforce audit recording: SECURITY DEFINER insert with fixed event vocabulary.
-- Membership, access grants and admin promotion use trigger path bomi.record_organisation_change
-- -> bomi.append_audit_event (object_type = grant table name, action = insert|update).

CREATE OR REPLACE FUNCTION bomi.workforce_audit_event_allowed(target_action text, target_object_type text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = pg_catalog
AS $$
  SELECT CASE
    WHEN target_action = 'workforce.department.updated' AND target_object_type = 'department' THEN true
    WHEN target_action = 'workforce.team.updated' AND target_object_type = 'team' THEN true
    WHEN target_action = 'workforce.position.updated' AND target_object_type = 'position' THEN true
    WHEN target_action = 'workforce.employment.updated' AND target_object_type = 'employment' THEN true
    WHEN target_action = 'workforce.assignment.updated' AND target_object_type = 'assignment' THEN true
    WHEN target_action = 'workforce.member.updated' AND target_object_type = 'workforce_member' THEN true
    ELSE false
  END;
$$;

CREATE OR REPLACE FUNCTION bomi.record_workforce_audit(
  target_action text,
  target_object_type text,
  target_object_id uuid,
  target_payload jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  actor uuid;
BEGIN
  actor := bomi.current_user_account_id();
  IF actor IS NULL OR NOT bomi.is_active_member(bomi.current_tenant_id()) THEN
    RAISE EXCEPTION 'workforce audit requires an active tenant member actor' USING ERRCODE = '42501';
  END IF;
  IF target_object_id IS NULL THEN
    RAISE EXCEPTION 'workforce audit requires object id' USING ERRCODE = '23502';
  END IF;
  IF NOT bomi.workforce_audit_event_allowed(target_action, target_object_type) THEN
    RAISE EXCEPTION 'workforce audit event is not permitted' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.audit_events (tenant_id, actor_user_account_id, action, object_type, object_id, payload)
  VALUES (
    bomi.current_tenant_id(),
    actor,
    record_workforce_audit.target_action,
    record_workforce_audit.target_object_type,
    record_workforce_audit.target_object_id,
    COALESCE(record_workforce_audit.target_payload, '{}'::jsonb)
  );
END
$$;

REVOKE ALL ON FUNCTION bomi.workforce_audit_event_allowed(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.workforce_audit_event_allowed(text, text) TO bomi_app;

REVOKE ALL ON FUNCTION bomi.record_workforce_audit(text, text, uuid, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.record_workforce_audit(text, text, uuid, jsonb) TO bomi_app;