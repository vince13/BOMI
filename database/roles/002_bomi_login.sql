-- Request connection role. It is not a superuser and it does not inherit table grants.
-- LOGIN is not granted and no password is set. A deployed project must not use the migration
-- superuser for request traffic. Issuing LOGIN and a password is a later operations decision.
-- The holder of that future password can SET ROLE bomi_app and choose an actor. NOLOGIN on
-- bomi_app does not remove that residual trust boundary.

DO $body$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'bomi_login') THEN
    CREATE ROLE bomi_login NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
  END IF;
END
$body$;

ALTER ROLE bomi_login NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;

GRANT bomi_app TO bomi_login;
