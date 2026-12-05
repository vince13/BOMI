-- BOMI-IMPL-014 WP01 R9 hardening.
-- The request roles must not manufacture temporary tables/triggers to reach
-- internal SECURITY DEFINER helpers. This is additive to 013_construction_rls.
-- No table policies are weakened; TEMP is revoked from PUBLIC and request roles.
DO $target_db$
DECLARE
  target_db text := pg_catalog.current_database();
BEGIN
  EXECUTE pg_catalog.format('REVOKE TEMPORARY ON DATABASE %I FROM PUBLIC', target_db);
  EXECUTE pg_catalog.format('REVOKE TEMPORARY ON DATABASE %I FROM bomi_app', target_db);
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'bomi_login') THEN
    EXECUTE pg_catalog.format('REVOKE TEMPORARY ON DATABASE %I FROM bomi_login', target_db);
  END IF;
END
$target_db$;

REVOKE CREATE ON SCHEMA public FROM PUBLIC, bomi_app;
REVOKE CREATE ON SCHEMA bomi FROM PUBLIC, bomi_app;
GRANT USAGE ON SCHEMA public TO bomi_app;
GRANT USAGE ON SCHEMA bomi TO bomi_app;

DO $login_role$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'bomi_login') THEN
    REVOKE CREATE ON SCHEMA public FROM bomi_login;
    REVOKE CREATE ON SCHEMA bomi FROM bomi_login;
    GRANT USAGE ON SCHEMA public TO bomi_login;
    GRANT USAGE ON SCHEMA bomi TO bomi_login;
  END IF;
END
$login_role$;
