-- Maps a subject uuid to an active BOMI user account id (provision-only: set supabase_user_id administratively).
-- Login must not create accounts, memberships, or grants. This function only looks up existing rows.
-- The application must already have checked the token. This function does not.
-- It returns an id or null. Disabled accounts return null. It does not return other columns.
-- SECURITY DEFINER is required because user_accounts row-level security only allows a user
-- to read their own row, and the actor is not known until this id is returned.
-- The owner stays the migration role. search_path is pg_catalog so name resolution cannot
-- be redirected. EXECUTE is granted only to bomi_app.

CREATE OR REPLACE FUNCTION bomi.user_account_for_subject(subject uuid)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT account.id
  FROM public.user_accounts AS account
  WHERE account.supabase_user_id = subject
    AND account.status = 'active'
$$;

REVOKE ALL ON FUNCTION bomi.user_account_for_subject(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.user_account_for_subject(uuid) TO bomi_app;
