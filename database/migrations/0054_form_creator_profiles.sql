-- Creator labels for forms the actor can already see.
-- workforce.read is not required: the form row is already visible, and the
-- profile is limited to active members of the current tenant.

CREATE OR REPLACE FUNCTION bomi.form_creator_profiles(target_ids uuid[])
RETURNS TABLE (
  user_account_id uuid,
  legal_name text,
  position_name text,
  department_name text,
  supabase_user_id uuid
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
BEGIN
  IF bomi.current_tenant_id() IS NULL
     OR NOT bomi.is_active_member(bomi.current_tenant_id()) THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT membership.user_account_id,
         NULLIF(btrim(member.legal_name), '') AS legal_name,
         NULLIF(btrim(position.name), '') AS position_name,
         NULLIF(btrim(department.name), '') AS department_name,
         account.supabase_user_id
    FROM unnest(COALESCE(target_ids, ARRAY[]::uuid[])) AS wanted(id)
    JOIN public.tenant_memberships AS membership
      ON membership.user_account_id = wanted.id
     AND membership.tenant_id = bomi.current_tenant_id()
     AND membership.status = 'active'
    JOIN public.user_accounts AS account
      ON account.id = membership.user_account_id
    LEFT JOIN LATERAL (
      SELECT candidate.id, candidate.legal_name
        FROM public.workforce_members AS candidate
       WHERE candidate.tenant_id = membership.tenant_id
         AND candidate.user_account_id = membership.user_account_id
         AND candidate.status = 'active'
       ORDER BY candidate.created_at
       LIMIT 1
    ) AS member ON true
    LEFT JOIN LATERAL (
      SELECT assignment.position_id, assignment.department_id
        FROM public.employments AS employment
        JOIN public.assignments AS assignment
          ON assignment.tenant_id = employment.tenant_id
         AND assignment.employment_id = employment.id
         AND assignment.status = 'active'
       WHERE employment.tenant_id = membership.tenant_id
         AND employment.workforce_member_id = member.id
         AND employment.status = 'active'
       ORDER BY assignment.created_at DESC
       LIMIT 1
    ) AS posting ON true
    LEFT JOIN public.positions AS position
      ON position.tenant_id = membership.tenant_id
     AND position.id = posting.position_id
    LEFT JOIN public.departments AS department
      ON department.tenant_id = membership.tenant_id
     AND department.id = posting.department_id;
END
$$;

REVOKE ALL ON FUNCTION bomi.form_creator_profiles(uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.form_creator_profiles(uuid[]) TO bomi_app;