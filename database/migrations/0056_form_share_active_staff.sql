-- Share with team: real staff names, active staff only.
-- form_creator_profiles keeps the same signature so the live API can keep
-- selecting the original columns. Names fall back to an archived staff row
-- only when labelling someone already on a form.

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
       ORDER BY CASE WHEN candidate.status = 'active' THEN 0 ELSE 1 END,
                candidate.created_at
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

-- Dropdown source for form sharing. Ordinary members cannot read other
-- memberships, so this is SECURITY DEFINER and limited to the current tenant.
CREATE OR REPLACE FUNCTION bomi.form_share_candidates()
RETURNS TABLE (
  user_account_id uuid,
  legal_name text,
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
         account.supabase_user_id
    FROM public.tenant_memberships AS membership
    JOIN public.user_accounts AS account
      ON account.id = membership.user_account_id
     AND account.status = 'active'
    JOIN LATERAL (
      SELECT candidate.legal_name
        FROM public.workforce_members AS candidate
       WHERE candidate.tenant_id = membership.tenant_id
         AND candidate.user_account_id = membership.user_account_id
         AND candidate.status = 'active'
       ORDER BY candidate.created_at
       LIMIT 1
    ) AS member ON true
   WHERE membership.tenant_id = bomi.current_tenant_id()
     AND membership.status = 'active'
     AND membership.user_account_id <> bomi.current_user_account_id()
   ORDER BY NULLIF(btrim(member.legal_name), ''), membership.user_account_id;
END
$$;

REVOKE ALL ON FUNCTION bomi.form_share_candidates() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.form_share_candidates() TO bomi_app;
