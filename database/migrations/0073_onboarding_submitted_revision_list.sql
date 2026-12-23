-- Explicit submitted-revision listing for reviewers/submitters (SECURITY DEFINER; same rules as review).

CREATE OR REPLACE FUNCTION bomi.onboarding_list_submitted_revisions(target_session uuid)
RETURNS TABLE (
  id uuid,
  session_id uuid,
  revision_number bigint,
  kind text,
  content jsonb,
  submitted_by uuid,
  submitted_at timestamptz,
  created_at timestamptz,
  created_by uuid,
  tenant_id uuid
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT r.id,
         r.session_id,
         r.revision_number,
         r.kind,
         r.content,
         r.submitted_by,
         r.submitted_at,
         r.created_at,
         r.created_by,
         r.tenant_id
    FROM public.onboarding_revisions AS r
    JOIN public.onboarding_sessions AS s
      ON s.id = r.session_id
     AND s.tenant_id = r.tenant_id
   WHERE r.session_id = target_session
     AND r.kind = 'submitted'
     AND s.tenant_id = bomi.current_tenant_id()
     AND bomi.is_active_member(s.tenant_id)
     AND (
       s.owner_user_account_id = bomi.current_user_account_id()
       OR bomi.current_actor_holds_workflow_permission(
            'workflow.approve',
            s.scope_type,
            s.scope_id
          )
       OR bomi.current_actor_holds_workflow_permission(
            'workflow.submit',
            s.scope_type,
            s.scope_id
          )
     )
   ORDER BY r.revision_number DESC, r.id;
$$;

REVOKE ALL ON FUNCTION bomi.onboarding_list_submitted_revisions(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.onboarding_list_submitted_revisions(uuid) TO bomi_app;