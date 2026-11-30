-- Maps a verified Supabase subject to a BOMI user account.
-- The caller must already have checked the token. This function does not.
-- It returns an id or null. It does not return rows from another tenant.

CREATE OR REPLACE FUNCTION bomi.user_account_for_subject(subject uuid)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT account.id
  FROM public.user_accounts AS account
  WHERE account.supabase_user_id = subject
    AND account.status = 'active'
$$;

REVOKE ALL ON FUNCTION bomi.user_account_for_subject(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.user_account_for_subject(uuid) TO bomi_app;
