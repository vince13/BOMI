-- BOMI invitation resend audit (0027).
-- Additive: one SECURITY DEFINER audit helper. No table grant is widened.
-- The API records the attempt before calling Supabase; no membership, grant or
-- assignment row is changed by this function.

CREATE OR REPLACE FUNCTION bomi.record_invitation_resend(
  target_user_account_id uuid,
  target_email text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  v_tenant uuid := bomi.current_tenant_id();
  v_actor uuid := bomi.current_user_account_id();
  v_event uuid;
  v_status text;
BEGIN
  IF v_tenant IS NULL OR v_actor IS NULL THEN
    RAISE EXCEPTION 'tenant and actor are required' USING ERRCODE = '42501';
  END IF;
  IF NOT bomi.current_actor_holds_grant_administration('tenant', NULL) THEN
    RAISE EXCEPTION 'tenant access administration is required' USING ERRCODE = '42501';
  END IF;
  SELECT status INTO v_status
    FROM public.tenant_memberships
   WHERE tenant_id = v_tenant
     AND user_account_id = target_user_account_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'membership not found' USING ERRCODE = '23503';
  END IF;
  IF v_status <> 'active' THEN
    RAISE EXCEPTION 'membership is not active' USING ERRCODE = '23514';
  END IF;
  IF target_email IS NULL OR pg_catalog.length(pg_catalog.btrim(target_email)) = 0 THEN
    RAISE EXCEPTION 'email is required' USING ERRCODE = '23514';
  END IF;

  INSERT INTO public.audit_events (tenant_id, actor_user_account_id, action, object_type, object_id, payload)
  VALUES (
    v_tenant,
    v_actor,
    'invite_resend',
    'user_accounts',
    target_user_account_id,
    pg_catalog.jsonb_build_object('email', pg_catalog.btrim(target_email))
  )
  RETURNING id INTO v_event;
  RETURN v_event;
END
$$;

COMMENT ON FUNCTION bomi.record_invitation_resend(uuid, text) IS
  'Audits an explicit invitation resend attempt. It does not change membership, permissions or assignments.';

REVOKE ALL ON FUNCTION bomi.record_invitation_resend(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.record_invitation_resend(uuid, text) TO bomi_app;
