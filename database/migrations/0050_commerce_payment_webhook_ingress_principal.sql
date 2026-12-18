-- SC-PAY INT-01: webhook DB ingress must not share bomi_app pool membership.
-- The owner provisions bomi_payment_webhook_login (LOGIN) separately on hosted environments.
-- This migration never creates a login role; it revokes app/web login paths from assuming bomi_payment_webhook.

DO $validate_role_attributes$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_roles
     WHERE rolname = 'bomi_payment_webhook_login'
       AND NOT (
         rolcanlogin = true AND rolsuper = false AND rolcreatedb = false
         AND rolcreaterole = false AND rolinherit = false AND rolbypassrls = false
         AND rolreplication = false
       )
  ) THEN
    RAISE EXCEPTION 'bomi_payment_webhook_login must be LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS NOREPLICATION'
      USING ERRCODE = '42501';
  END IF;
  IF EXISTS (
    SELECT 1
      FROM pg_catalog.pg_auth_members AS membership
      JOIN pg_catalog.pg_roles AS member_role ON member_role.oid = membership.member
      JOIN pg_catalog.pg_roles AS granted_role ON granted_role.oid = membership.roleid
     WHERE member_role.rolname = 'bomi_payment_webhook_login'
       AND granted_role.rolname <> 'bomi_payment_webhook'
  ) THEN
    RAISE EXCEPTION 'bomi_payment_webhook_login must be a member of bomi_payment_webhook only'
      USING ERRCODE = '42501';
  END IF;
END
$validate_role_attributes$;

DO $revoke_memberships$
DECLARE
  role_name text;
BEGIN
  FOREACH role_name IN ARRAY ARRAY[
    'bomi_app', 'bomi_login', 'anon', 'authenticated', 'service_role', 'authenticator'
  ] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = role_name) THEN
      EXECUTE pg_catalog.format('REVOKE bomi_payment_webhook FROM %I', role_name);
    END IF;
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'bomi_payment_webhook_login') THEN
    EXECUTE 'REVOKE bomi_payment_owner FROM bomi_payment_webhook_login';
    EXECUTE 'GRANT bomi_payment_webhook TO bomi_payment_webhook_login';
    EXECUTE 'GRANT USAGE ON SCHEMA bomi TO bomi_payment_webhook_login';
    EXECUTE 'GRANT USAGE ON SCHEMA public TO bomi_payment_webhook_login';
  END IF;
END
$revoke_memberships$;