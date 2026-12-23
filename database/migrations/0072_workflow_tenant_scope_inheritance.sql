-- Tenant-root workflow.approve / workflow.submit / workflow.read apply to child organisational scopes.
-- Enables TechMaloo reviewers with tenant Decide workflow to act on tenant-wide or node-scoped onboarding.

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
  OR (
    current_actor_holds_workflow_permission.scope_type IS DISTINCT FROM 'tenant'
    AND current_actor_holds_workflow_permission.permission_code IN (
      'workflow.approve',
      'workflow.submit',
      'workflow.read'
    )
    AND EXISTS (
      SELECT 1
      FROM public.workflow_permission_grants AS access_grant
      JOIN public.permissions AS permission ON permission.id = access_grant.permission_id
      WHERE access_grant.tenant_id = bomi.current_tenant_id()
        AND access_grant.actor_user_account_id = bomi.current_user_account_id()
        AND permission.code = current_actor_holds_workflow_permission.permission_code
        AND access_grant.scope_type = 'tenant'
        AND access_grant.scope_id IS NULL
        AND access_grant.status = 'active'
    )
  )
$$;

CREATE POLICY onboarding_revisions_select_workflow ON onboarding_revisions
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND EXISTS (
      SELECT 1
      FROM public.onboarding_sessions AS session
      WHERE session.id = onboarding_revisions.session_id
        AND session.tenant_id = onboarding_revisions.tenant_id
        AND (
          bomi.current_actor_holds_workflow_permission(
            'workflow.approve',
            session.scope_type,
            session.scope_id
          )
          OR bomi.current_actor_holds_workflow_permission(
            'workflow.submit',
            session.scope_type,
            session.scope_id
          )
        )
    )
  );