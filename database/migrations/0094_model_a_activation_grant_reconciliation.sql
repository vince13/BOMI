-- Forward reconciliation for Model A activation grant paths (Tranche 3.1).
-- Apply on hosted only after owner review; do not assume 0021/0023 on hosted match disposable bundle.
-- Idempotent CREATE OR REPLACE only.

-- Re-apply onboarding_activation_grant_allowed with initiate path via access_permission_grants.
CREATE OR REPLACE FUNCTION bomi.onboarding_activation_grant_allowed(
  scope_type text,
  scope_id uuid,
  subject_id uuid,
  owner_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = pg_catalog
AS $$
  SELECT
    pg_catalog.current_setting('bomi.onboarding_activation', true) = '1'
    AND subject_id IS NOT NULL
    AND subject_id IS DISTINCT FROM owner_id
    AND owner_id = bomi.current_user_account_id()
    AND subject_id::text = pg_catalog.current_setting('bomi.onboarding_activation_subject', true)
    AND (
      bomi.current_actor_holds_workflow_permission('workflow.approve', 'tenant', NULL)
      OR EXISTS (
        SELECT 1
          FROM public.access_permission_grants AS g
          JOIN public.permissions AS p ON p.id = g.permission_id
         WHERE g.tenant_id = bomi.current_tenant_id()
           AND g.actor_user_account_id = bomi.current_user_account_id()
           AND g.status = 'active'
           AND g.scope_type = 'tenant'
           AND g.scope_id IS NULL
           AND p.code = 'shared.initiate_business_activation'
      )
    )
    AND (
      scope_type = 'tenant'
      OR (
        scope_type = 'business'
        AND scope_id IS NOT NULL
        AND bomi.organisation_scope_exists(bomi.current_tenant_id(), scope_type, scope_id)
      )
    )
$$;

CREATE OR REPLACE FUNCTION bomi.model_a_starter_self_grant_allowed(
  scope_type text,
  scope_id uuid,
  subject_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = pg_catalog, public
AS $$
  SELECT scope_type = 'business'
    AND scope_id IS NOT NULL
    AND subject_id = bomi.current_user_account_id()
    AND pg_catalog.current_setting('bomi.model_a_starter_grants', true) <> ''
    AND pg_catalog.current_setting('bomi.model_a_starter_grants', true) = scope_id::text
    AND EXISTS (
      SELECT 1
        FROM public.access_permission_grants AS g
        JOIN public.permissions AS p ON p.id = g.permission_id
       WHERE g.tenant_id = bomi.current_tenant_id()
         AND g.actor_user_account_id = bomi.current_user_account_id()
         AND g.status = 'active'
         AND g.scope_type = 'tenant'
         AND g.scope_id IS NULL
         AND p.code = 'shared.initiate_business_activation'
    )
$$;

REVOKE ALL ON FUNCTION bomi.model_a_starter_self_grant_allowed(text, uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.model_a_starter_self_grant_allowed(text, uuid, uuid) TO bomi_app;

CREATE OR REPLACE FUNCTION bomi.grant_write_allowed(
  scope_type text,
  scope_id uuid,
  subject_id uuid,
  root_may_appoint boolean
)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = pg_catalog
AS $$
  SELECT bomi.model_a_starter_self_grant_allowed(scope_type, scope_id, subject_id)
  OR (
    (
      subject_id IS NULL
      OR subject_id IS DISTINCT FROM bomi.current_user_account_id()
    )
    AND (
      bomi.current_actor_holds_grant_administration(scope_type, scope_id)
      OR (
        root_may_appoint
        AND scope_type IS DISTINCT FROM 'tenant'
        AND bomi.current_actor_holds_grant_administration('tenant', NULL)
      )
      OR bomi.onboarding_activation_grant_allowed(
        scope_type,
        scope_id,
        subject_id,
        bomi.current_user_account_id()
      )
    )
  )
$$;